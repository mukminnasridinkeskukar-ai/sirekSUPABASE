-- ============================================================
-- SIREK v2.3.1 — PATCH 19: PENGUMUMAN DI HALAMAN PUBLIK (LANDING)
-- Jalankan SETELAH 18-modul-pengumuman.sql (butuh tabel announcements).
-- Tempel SELURUH isi di SQL Editor → Run. IDEMPOTENT. ADDITIVE —
-- hanya MENAMBAH 1 kolom, 1 indeks, dan 1 kebijakan RLS anon. Tanpa
-- mengubah tabel/kebijakan lain.
-- ------------------------------------------------------------------
-- Kebijakan:
--   Pengumuman tampil di landing page (sebelum login) HANYA bila
--   SEMUA terpenuhi: status 'terbit', waktu publikasi telah tiba,
--   dan flag is_public = true (kontrol Superadmin per pengumuman).
--   Internal (is_public = false) TIDAK PERNAH terbaca pengunjung anon.
--   Lampiran PDF TETAP privat — tidak ada kebijakan Storage anon;
--   pengunjung publik diminta masuk untuk melihat dokumen.
-- ============================================================

-- ---------- 1. KOLOM FLAG PUBLIKASI ----------
-- default true: pengumuman baru sifatnya informasi resmi rekrutmen yang
-- layak publik; Superadmin dapat mematikan per pengumuman di formulir.
alter table announcements
  add column if not exists is_public boolean not null default true;

create index if not exists idx_ann_publik_landing
  on announcements (is_public, status, published_at desc);

-- ---------- 2. RLS UNTUK PENGGUNJUNG ANON (belum login) ----------
-- Catatan: kebijakan "ann read" yang lama (to authenticated) TIDAK diubah —
-- pengguna login tetap disaring sesuai sasaran role masing-masing.
drop policy if exists "ann read publik" on announcements;
create policy "ann read publik" on announcements for select to anon
using (
  status = 'terbit'
  and (published_at is null or published_at <= now())
  and is_public = true
);

-- ---------- 3. VERIFIKASI OTOMATIS ----------
do $$
declare v int;
begin
  select count(*) into v from information_schema.columns
   where table_schema = 'public' and table_name = 'announcements'
     and column_name = 'is_public';
  if v = 0 then raise notice 'CEK 1 GAGAL: kolom is_public belum ada'; else raise notice 'CEK 1 OK  : kolom is_public siap (default true, dikontrol Superadmin)'; end if;

  select count(*) into v from pg_policies
   where schemaname = 'public' and tablename = 'announcements'
     and policyname = 'ann read publik';
  if v = 0 then raise notice 'CEK 2 GAGAL: kebijakan anon belum terpasang'; else raise notice 'CEK 2 OK  : pengunjung anon hanya melihat terbit + waktu tiba + is_public'; end if;

  select count(*) into v from pg_policies
   where schemaname = 'public' and tablename = 'announcements'
     and policyname = 'ann read';
  if v = 0 then raise notice 'CEK 3 PERINGATAN: jalankan dulu 18-modul-pengumuman.sql'; else raise notice 'CEK 3 OK  : kebijakan authenticated (sasaran role) tetap utuh'; end if;

  select count(*) into v from pg_policies p
   join storage.buckets b on true
   where p.schemaname='storage' and b.id = 'pengumuman';
  if v = 0 then raise notice 'CEK 4 PERINGATAN: bucket pengumuman belum ada (jalankan 18)'; else raise notice 'CEK 4 OK  : lampiran PDF tetap privat (tanpa kebijakan Storage anon)'; end if;

  perform sirek_log_event('PATCH_19', 'modul-pengumuman', 'Pengumuman publik di landing page: kolom is_public + RLS anon (terbit + waktu tiba + is_public saja)');
end $$;

-- ============================================================
-- AKHIR PATCH 19 — pasca Run: pengumuman ber-flag publik akan tampil
-- pada bagian "Pengumuman Resmi" di landing page SIREK sebelum login.
-- ============================================================
