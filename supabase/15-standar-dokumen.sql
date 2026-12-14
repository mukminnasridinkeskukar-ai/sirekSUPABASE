-- ============================================================
-- SIREK v2.1.0 — PATCH 15: STANDAR DOKUMEN RESMI (5 KATEGORI)
-- Jalankan di: Supabase Dashboard → SQL Editor → tempel SELURUH isi → Run.
-- IDEMPOTENT. TANPA DROP TABLE / TRUNCATE / penghapusan data.
-- Data historis (jenis dokumen lama) DIPERTAHANKAN sebagai arsip.
-- ------------------------------------------------------------------
-- Ringkasan standar (satu-satunya standar unggahan pelamar):
--   1. surat_lamaran                    PDF  maks. 100 KB
--   2. identitas_ktp_npwp_kk            PDF  maks. 100 KB (KTP, NPWP, KK)
--   3. pendidikan_ijazah_transkrip_str  PDF  maks. 100 KB (Ijazah, Transkrip, STR)
--   4. cv_sertifikat_pengalaman         PDF  maks. 100 KB (CV, Sertifikat, Pengalaman)
--   5. pasfoto                          JPG/JPEG/PNG  50–200 KB (latar biru, 4x6 cm)
--
-- YANG DILAKUKAN PATCH INI (validasi sisi server, ketentuan C):
--   A. Kolom files.updated_at (metadata pembaruan dokumen) — ADD COLUMN
--      IF NOT EXISTS, tidak mengubah kolom lain.
--   B. Trigger sirek_guard_files_write pada tabel files:
--        - INSERT baru hanya menerima 5 document_type resmi (jenis lama
--          DITOLAK untuk baris baru; baris historis tetap utuh);
--        - MIME diperiksa per jenis (PDF / JPEG / PNG) — tidak hanya
--          dipercaya dari ekstensi; ukuran byte diperiksa ulang dengan
--          batas inklusif yang PERSIS sama dengan validasi browser;
--        - storage_path wajib berada di bawah folder milik pemilik
--          (pelamar/<user_id>/...) — nama/lokasi tidak dapat dimanipulasi
--          untuk menunjuk berkas pengguna lain;
--        - updated_at diisi otomatis pada setiap pembaruan.
--   C. Penguatan bucket dokumen-pelamar (Defense in depth di Storage):
--        - file_size_limit = 204800 byte (200 KB — ambang tertinggi standar);
--        - allowed_mime_types = PDF/JPEG/PNG — isi di luar ini ditolak
--          oleh Storage sebelum tersentuh aplikasi.
--   D. Pemetaan metadata (tabel files TIDAK diduplikasi):
--        key=document_type · name=original_filename · mime=mime_type ·
--        size=file_size · bucket=storage_bucket · storage_path=object path ·
--        user_id=akun pelamar · lamaran_id=application_id (mengikuti pola
--        pengikatan verifikasi lamaran.berkas.docs) · uploaded_at · updated_at.
--      verification_status / verification_notes tersimpan pada metadata
--      verifikasi lamaran (lamaran.berkas.docs[k].status/.note) — satu sumber
--      kebenaran yang sudah dipakai operator & superadmin.
-- ============================================================

-- ---------- A. Kolom updated_at ----------
alter table files add column if not exists updated_at timestamptz;

-- ---------- B. Guard server-side ----------
create or replace function sirek_guard_files_write() returns trigger as $fn$
declare
  v_resmi text[] := array['surat_lamaran','identitas_ktp_npwp_kk',
                          'pendidikan_ijazah_transkrip_str',
                          'cv_sertifikat_pengalaman','pasfoto'];
  v_pdf_max  int := 100  * 1024;  -- 102400 byte, inklusif
  v_foto_min int := 50   * 1024;  -- 51200 byte, inklusif
  v_foto_max int := 200  * 1024;  -- 204800 byte, inklusif
begin
  -- Lokasi fisik wajib di dalam folder milik pemilik (anti manipulasi path)
  if new.storage_path is not null then
    if left(new.storage_path, length('pelamar/' || new.user_id || '/')) <> ('pelamar/' || new.user_id || '/') then
      raise exception 'FILE_VALIDATION: Lokasi penyimpanan tidak sesuai folder pemilik dokumen.';
    end if;
  end if;

  if new.key = any(v_resmi) then
    -- MIME per jenis (tidak dipercaya dari ekstensi)
    if new.key = 'pasfoto' then
      if new.mime not in ('image/jpeg','image/png') then
        raise exception 'Pasfoto harus menggunakan format JPG, JPEG, atau PNG.';
      end if;
      if new.size is null or new.size < v_foto_min then
        raise exception 'Ukuran pasfoto minimal 50 KB.';
      end if;
      if new.size > v_foto_max then
        raise exception 'Ukuran pasfoto maksimal 200 KB.';
      end if;
    else
      if new.mime <> 'application/pdf' then
        raise exception 'Format dokumen harus PDF.';
      end if;
      if new.size is null or new.size > v_pdf_max then
        raise exception 'Ukuran maksimal dokumen adalah 100 KB.';
      end if;
      if new.size <= 0 then
        raise exception 'FILE_VALIDATION: Berkas kosong — unggah ulang berkas yang sah.';
      end if;
    end if;
  else
    -- Jenis di luar 5 kategori resmi: hanya baris HISTORIS yang sudah ada
    -- boleh diperbarui (pengarsipan). Baris BARU dengan jenis lama ditolak.
    if tg_op = 'INSERT' then
      raise exception 'FILE_VALIDATION: Jenis dokumen "%" bukan bagian dari 5 kategori resmi SIREK (surat_lamaran, identitas_ktp_npwp_kk, pendidikan_ijazah_transkrip_str, cv_sertifikat_pengalaman, pasfoto).', new.key;
    end if;
  end if;

  new.updated_at := now();
  return new;
end $fn$ language plpgsql security definer set search_path = public, extensions;

drop trigger if exists trg_sirek_files_guard on files;
create trigger trg_sirek_files_guard
  before insert or update on files
  for each row execute function sirek_guard_files_write();

-- ---------- C. Penguatan bucket (Storage) ----------
update storage.buckets
   set file_size_limit = 204800,
       allowed_mime_types = array['application/pdf','image/jpeg','image/png']
 where id = 'dokumen-pelamar';

-- ---------- VERIFIKASI OTOMATIS ----------
do $$
declare v int;
begin
  select count(*) into v from information_schema.columns
   where table_schema = 'public' and table_name = 'files' and column_name = 'updated_at';
  if v = 0 then raise notice 'CEK 1 GAGAL: kolom files.updated_at belum ada'; else raise notice 'CEK 1 OK  : kolom files.updated_at tersedia'; end if;

  select count(*) into v from pg_proc
   where proname = 'sirek_guard_files_write'
     and position('surat_lamaran' in prosrc) > 0 and position('Ukuran pasfoto maksimal 200 KB.' in prosrc) > 0;
  if v = 0 then raise notice 'CEK 2 GAGAL: guard files belum terpasang dengan aturan standar'; else raise notice 'CEK 2 OK  : trigger sirek_guard_files_write aktif (whitelist 5 jenis + mime + ukuran + path)'; end if;

  select count(*) into v from pg_trigger where tgname = 'trg_sirek_files_guard' and tgenabled <> 'D';
  if v = 0 then raise notice 'CEK 3 GAGAL: trigger belum aktif'; else raise notice 'CEK 3 OK  : trigger trg_sirek_files_guard aktif pada INSERT/UPDATE files'; end if;

  select count(*) into v from storage.buckets
   where id = 'dokumen-pelamar' and file_size_limit = 204800
     and allowed_mime_types @> array['application/pdf','image/jpeg','image/png'];
  if v = 0 then raise notice 'CEK 4 GAGAL: bucket dokumen-pelamar belum diperkuat'; else raise notice 'CEK 4 OK  : bucket dokumen-pelamar (limit 200 KB, PDF/JPEG/PNG)'; end if;

  perform sirek_log_event('PATCH_15', 'standar-dokumen', 'Patch 15 dijalankan — 5 kategori resmi, guard server-side files, bucket diperkuat');
end $$;

-- ============================================================
-- AKHIR PATCH 15 — lanjutkan deploy kode v2.1.0 (sw v66) sesuai
-- PANDUAN-15-STANDAR-DOKUMEN.md
-- ============================================================
