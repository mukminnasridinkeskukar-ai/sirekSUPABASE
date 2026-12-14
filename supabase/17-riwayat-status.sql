-- ============================================================
-- SIREK v2.1.1 — PATCH 17: RIWAYAT STATUS SERVER-SIDE
-- (application_status_history untuk seluruh transisi lamaran)
-- Jalankan di: Supabase Dashboard → SQL Editor → tempel SELURUH isi → Run.
-- IDEMPOTENT. ADDITIVE — tanpa DROP tabel, tanpa perubahan struktur, tanpa
-- sentuhan data. Tidak mengubah perilaku aplikasi apa pun (klien tidak
-- membaca tabel ini; nilainya untuk forensik & kepatuhan audit trail).
-- ------------------------------------------------------------------
-- LATAR (audit 14 Des 2026, ketentuan E):
--   Transisi tahap/keputusan berkas oleh staf (operator memverifikasi,
--   superadmin memajukan stage, sanggah diproses) sebelumnya hanya tercatat
--   pada tabel audit (log klien). Pengesahan pengajuan pelamar SUDAH dicatat
--   server-side oleh sirek_guard_lamaran_insert. Patch ini melengkapi sisi
--   server: SETIAP perubahan stage atau keputusan berkas pada lamaran
--   tercatat permanen di application_status_history — pelaku (auth.uid),
--   dari/tahap, catatan, waktu — tidak dapat dihapus dari klien
--   (tabel tanpa grant INSERT/UPDATE/DELETE untuk authenticated; hanya
--   trigger SECURITY DEFINER yang menulis; baca superadmin saja).
--
--   Anti-spam: autosave CBT menulis ulang baris lamaran berkali-kali
--   (jawaban/nilai kompetensi) — trigger HANYA menyala bila `stage`
--   atau `berkas` (keputusan + catatan + status per dokumen) benar-benar
--   berubah. Draft verifikasi berulang tetap terekam (itu memang riwayat).
-- ============================================================

create or replace function sirek_lamaran_stage_hist() returns trigger as $fn$
begin
  if new.stage is distinct from old.stage
     or new.berkas is distinct from old.berkas then
    insert into application_status_history
      (lamaran_id, from_stage, to_stage, changed_by, role, note)
    values (
      new.id,
      old.stage,
      new.stage,
      coalesce(auth.uid()::text, 'system'),
      case
        when coalesce(auth.uid()::text, '') = '' then 'system'
        else coalesce((
          select u.role from users u where u.auth_uid = auth.uid() limit 1
        ), 'unknown')
      end,
      case
        when new.berkas is distinct from old.berkas then
          'berkas: ' || coalesce(new.berkas->>'status', '-')
          || case when coalesce(new.berkas->>'note','') <> coalesce(old.berkas->>'note','')
                  then ' · catatan diubah' else '' end
          || case when new.stage is distinct from old.stage
                  then ' · stage: ' || coalesce(old.stage,'-') || ' → ' || coalesce(new.stage,'-')
                  else '' end
        else 'stage: ' || coalesce(old.stage,'-') || ' → ' || coalesce(new.stage,'-')
      end
    );
  end if;
  return null; -- AFTER trigger: return value diabaikan
end $fn$ language plpgsql security definer set search_path = public, extensions;

do $$ begin
  drop trigger if exists trg_sirek_lamaran_stage_hist on lamaran;
  create trigger trg_sirek_lamaran_stage_hist
    after update on lamaran
    for each row execute function sirek_lamaran_stage_hist();
end $$;

-- ---------- VERIFIKASI OTOMATIS ----------
do $$
declare v int;
begin
  select count(*) into v from pg_proc
   where proname = 'sirek_lamaran_stage_hist';
  if v = 0 then raise notice 'CEK 1 GAGAL: fungsi riwayat belum terpasang'; else raise notice 'CEK 1 OK  : sirek_lamaran_stage_hist terpasang (anti-spam: hanya stage/berkas yang berubah)'; end if;

  select count(*) into v from pg_trigger
   where tgname = 'trg_sirek_lamaran_stage_hist' and not tgisinternal;
  if v = 0 then raise notice 'CEK 2 GAGAL: trigger belum aktif pada lamaran'; else raise notice 'CEK 2 OK  : trigger AFTER UPDATE aktif pada lamaran'; end if;

  select count(*) into v from information_schema.table_privileges
   where table_schema = 'public' and table_name = 'application_status_history'
     and grantee in ('anon','authenticated') and privilege_type in ('INSERT','UPDATE','DELETE');
  if v > 0 then raise notice 'CEK 3 PERINGATAN: ada grant tulis ke klien pada application_status_history (seharusnya tidak ada)'; else raise notice 'CEK 3 OK  : application_status_history tidak dapat ditulis/dihapus dari klien — riwayat kekal (baca: superadmin)'; end if;

  perform sirek_log_event('PATCH_17', 'riwayat-status', 'Trigger riwayat transisi lamaran terpasang (server-side audit trail)');
end $$;

-- ============================================================
-- AKHIR PATCH 17 — pasca Run, verifikasi berkas terverifikasi berikutnya
-- akan memunculkan baris baru di application_status_history (baca via SQL
-- Editor: select * from application_status_history order by id desc limit 10).
-- ============================================================
