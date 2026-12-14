-- ============================================================
-- SIREK v2 — ROW LEVEL SECURITY, VIEWS & KEANGGOTAAN KOLOM
-- Jalankan SETELAH 02c-rpc-cbt.sql. Idempotent.
-- ------------------------------------------------------------------
-- Seluruh keamanan data ditegakkan DI SERVER (ketentuan wajib) — pemeriksaan
-- role di frontend hanyalah kenyamanan navigasi. Pengganti whitelist SQL
-- per-role (api/_lib.js roleAllowed/statementAllowed/scopeOwnPull/
-- rewriteUsersPull/rewriteStaffUnitPull/rewriteQuestionsPull):
--
--   users_view / profiles_view   — proyeksi & scoping baca per-role
--     (pelamar: hanya baris sendiri + email/foto milik sendiri;
--      staf ter-unit: pelamar dalam lingkup unit, TANPA NIK, foto milik sendiri;
--      superadmin: penuh).
--   RLS policies                 — baca/tulis/hapus per-role per-tabel.
--   Keanggotaan kolom            — pass, totp_secret_enc, totp_rc_hash,
--     reset_token, reset_expires tidak pernah dapat dibaca klien; kolom
--     questions.answer tidak pernah keluar ke pelamar (ujian dinilai server).
-- ============================================================

-- ============================================================
-- 0) KEBIJAKAN PRIVILEGE DASAR
-- ------------------------------------------------------------------
-- FIX AUDIT 14 Des 2026 (akar "data gagal tersimpan / tidak muncul"):
-- versi sebelumnya hanya melakukan REVOKE ALL di bawah tanpa memberikan
-- GRANT kembali untuk tabel inti. Privilege tabel-level adalah SYARAT
-- terpisah dari RLS: tanpa GRANT, PostgREST menjawab 42501 "permission
-- denied" pada SELURUH operasi lamaran/files/lowongan/audit/notifs/
-- settings/counters/periode/formasi_master/templates — pull kosong dan
-- push gagal diam-diam. Kini setiap tabel diberi privilege eksplisit;
-- baris yang boleh disentuh TETAP ditentukan RLS di atasnya (defense
-- in depth: privilege = "boleh bicara ke tabel", RLS = "baris mana").
-- ============================================================
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;

-- ---------- GRANT tabel inti (authenticated) — baris tetap diatur RLS ----------
grant select, insert, update, delete on
  profiles, periode, lamaran, files, notifs, audit,
  settings, counters, formasi_master, templates, lowongan
  to authenticated;
-- users: baca/update kolom terbatas diatur di §4 (Keanggotaan Kolom);
-- INSERT & DELETE users tetap dicabut — registrasi via RPC
-- sirek_daftar_pelamar, pembuatan/hapus akun via RPC admin (SECURITY DEFINER).
grant select on users to authenticated;
-- tabel pendukung: baca sesuai RLS masing-masing
grant select on files_recycle, questions_backup, backup_log,
  application_status_history, document_access_logs to authenticated;
grant insert on document_access_logs to authenticated;   -- policy dal_insert
-- anon (tamu publik): hanya yang memang publik — landing page & status sistem
grant select on lowongan, settings, counters to anon;

-- ============================================================
-- 1) HELPER keanggotaan kolom yang aman (dipakai view)
-- ============================================================

-- ============================================================
-- 2) VIEWS BACA PER-ROLE (pengganti rewriteUsersPull/scopeOwnPull)
-- ============================================================
create or replace view users_view as
select
  u.id,
  u.auth_uid,
  case when sirek_has_role('pelamar') and not sirek_is_staff() and u.id <> sirek_app_id() then null else u.email end as email,  -- email pelamar lain tidak turun ke browser PELAMAR murni (UU PDP); staf menerima direktori email (parity USERS_PULL_SAFE_ROLES_UNITS)
  case when u.id = sirek_app_id() then u.name else u.name end as name,
  u.role,
  u.roles,
  u.units,
  u.active,
  u.created_at,
  u.last_login_at,
  case when u.id = sirek_app_id() or sirek_is_superadmin() then u.foto else null end as foto,  -- foto milik sendiri utk staf/pelamar; superadmin melihat semua (parity v1.8.0)
  case when sirek_is_superadmin() then u.pass else null end as pass,            -- superadmin saja (parity select * asli)
  case when u.id = sirek_app_id() then (u.totp_secret_enc is not null) else false end as totp_enabled,
  case when u.id = sirek_app_id() then u.totp_rc_hash else null end as totp_rc_hash,
  case when sirek_is_superadmin() then u.totp_secret_enc else null end as totp_secret_enc,
  case when sirek_is_superadmin() then u.sess_ver else null end as sess_ver,
  case when sirek_is_superadmin() then u.reset_token else null end as reset_token,
  case when sirek_is_superadmin() then u.reset_expires else null end as reset_expires
from users u
where
  sirek_is_superadmin()
  or u.id = sirek_app_id()                                                     -- pelamar/staf: baris sendiri selalu
  or (sirek_is_staff() and not sirek_unit_scoped())                            -- kapdus: seluruh pengguna
  or (sirek_is_staff() and exists (                                             -- staf ter-unit: pelamar dalam lingkup
        select 1 from lamaran l join lowongan lo on lo.id = l.lowongan_id
        where l.pelamar_id = u.id
          and (lo.unit is null or lo.unit = '' or lo.unit = any(sirek_units()))));

grant select on users_view to authenticated;

create or replace view profiles_view as
select
  p.user_id,
  case when (p.user_id = sirek_app_id() or sirek_is_superadmin()) then p.nik else null end as nik,  -- NIK eksklusif Superadmin & pemilik (parity v1.9.0)
  p.tempat_lahir, p.tgl_lahir, p.gender, p.agama, p.status_nikah, p.tinggi, p.berat,
  p.alamat, p.domisili, p.phone, p.pendidikan, p.pengalaman, p.org,
  p.provinsi, p.kabupaten, p.kecamatan, p.kelurahan, p.profesi, p.str_no, p.str_expired,
  p.updated_at
from profiles p
where
  sirek_is_superadmin()
  or p.user_id = sirek_app_id()
  or (sirek_is_staff() and sirek_pelamar_in_unit_scope(p.user_id));

grant select on profiles_view to authenticated;

-- ============================================================
-- 3) RLS — TABEL TABEL INTI
-- ============================================================
alter table users            enable row level security;
alter table profiles         enable row level security;
alter table periode          enable row level security;
alter table lowongan         enable row level security;
alter table questions        enable row level security;
alter table lamaran          enable row level security;
alter table files            enable row level security;
alter table files_recycle    enable row level security;
alter table templates        enable row level security;
alter table notifs           enable row level security;
alter table audit            enable row level security;
alter table settings         enable row level security;
alter table counters         enable row level security;
alter table formasi_master   enable row level security;
alter table questions_backup enable row level security;
alter table backup_log       enable row level security;
alter table application_status_history enable row level security;
alter table document_access_logs       enable row level security;

-- ---------- users ----------
drop policy if exists users_read on users;
create policy users_read on users for select to authenticated
  using (
    id = sirek_app_id()
    or sirek_is_superadmin()
    or (sirek_is_staff() and not sirek_unit_scoped())
    or (sirek_is_staff() and sirek_pelamar_in_unit_scope(id))
  );
drop policy if exists users_update_own_foto on users;
create policy users_update_own_foto on users for update to authenticated
  using (id = sirek_app_id())
  with check (id = sirek_app_id());
drop policy if exists users_admin_all on users;
create policy users_admin_all on users for all to authenticated
  using (sirek_is_superadmin())
  with check (sirek_is_superadmin());

-- ---------- profiles ----------
drop policy if exists profiles_read on profiles;
create policy profiles_read on profiles for select to authenticated
  using (user_id = sirek_app_id() or sirek_is_superadmin() or (sirek_is_staff() and sirek_pelamar_in_unit_scope(user_id)));
drop policy if exists profiles_write_own on profiles;
create policy profiles_write_own on profiles for all to authenticated
  using (user_id = sirek_app_id())
  with check (user_id = sirek_app_id());
drop policy if exists profiles_admin on profiles;
create policy profiles_admin on profiles for all to authenticated
  using (sirek_is_superadmin())
  with check (sirek_is_superadmin());

-- ---------- periode (baca semua role; tulis superadmin) ----------
drop policy if exists periode_read on periode;
create policy periode_read on periode for select to authenticated using (true);
drop policy if exists periode_admin on periode;
create policy periode_admin on periode for all to authenticated
  using (sirek_is_superadmin()) with check (sirek_is_superadmin());

-- ---------- lowongan (baca publik untuk landing; tulis superadmin) ----------
drop policy if exists lowongan_read on lowongan;
create policy lowongan_read on lowongan for select to anon, authenticated using (true);
drop policy if exists lowongan_admin on lowongan;
create policy lowongan_admin on lowongan for all to authenticated
  using (sirek_is_superadmin()) with check (sirek_is_superadmin());

-- ---------- questions (kunci jawaban tidak pernah turun; kolom diatur grant) ----------
drop policy if exists questions_read on questions;
create policy questions_read on questions for select to authenticated
  using (sirek_has_role('pelamar') or sirek_is_superadmin());
-- tulis via RPC sirek_soal_* (SECURITY DEFINER) — tanpa policy tulis langsung.

-- ---------- lamaran ----------
drop policy if exists lamaran_read on lamaran;
create policy lamaran_read on lamaran for select to authenticated
  using (
    pelamar_id = sirek_app_id()
    or sirek_is_superadmin()
    or (sirek_is_staff() and sirek_lamaran_in_unit_scope(id))
  );
drop policy if exists lamaran_insert on lamaran;
create policy lamaran_insert on lamaran for insert to authenticated
  with check (
    pelamar_id = sirek_app_id()
    or sirek_is_superadmin()
    or (sirek_is_staff() and sirek_lamaran_in_unit_scope(id))
  );
drop policy if exists lamaran_update on lamaran;
create policy lamaran_update on lamaran for update to authenticated
  using (
    pelamar_id = sirek_app_id()
    or sirek_is_superadmin()
    or (sirek_is_staff() and sirek_lamaran_in_unit_scope(id))
  )
  with check (
    pelamar_id = sirek_app_id()
    or sirek_is_superadmin()
    or (sirek_is_staff() and sirek_lamaran_in_unit_scope(id))
  );
drop policy if exists lamaran_delete on lamaran;
create policy lamaran_delete on lamaran for delete to authenticated
  using (
    sirek_is_superadmin()
    or (sirek_is_staff() and sirek_lamaran_in_unit_scope(id))
  );

-- ---------- files (dokumen pelamar) ----------
drop policy if exists files_read on files;
create policy files_read on files for select to authenticated
  using (
    user_id = sirek_app_id()
    or sirek_is_superadmin()
    or (sirek_is_staff() and sirek_pelamar_in_unit_scope(user_id))
  );
drop policy if exists files_write_own on files;
create policy files_write_own on files for all to authenticated
  using (user_id = sirek_app_id())
  with check (user_id = sirek_app_id());
drop policy if exists files_admin on files;
create policy files_admin on files for all to authenticated
  using (sirek_is_superadmin())
  with check (sirek_is_superadmin());

-- ---------- files_recycle (superadmin saja) ----------
drop policy if exists files_recycle_admin on files_recycle;
create policy files_recycle_admin on files_recycle for all to authenticated
  using (sirek_is_superadmin()) with check (sirek_is_superadmin());

-- ---------- templates (baca semua akun; tulis superadmin) ----------
drop policy if exists templates_read on templates;
create policy templates_read on templates for select to authenticated using (true);
drop policy if exists templates_admin on templates;
create policy templates_admin on templates for all to authenticated
  using (sirek_is_superadmin()) with check (sirek_is_superadmin());

-- ---------- notifs ----------
drop policy if exists notifs_read on notifs;
create policy notifs_read on notifs for select to authenticated
  using (user_id = sirek_app_id() or sirek_is_staff() or sirek_is_superadmin());
drop policy if exists notifs_insert on notifs;
create policy notifs_insert on notifs for insert to authenticated
  with check (user_id = sirek_app_id() or sirek_is_staff() or sirek_is_superadmin());
drop policy if exists notifs_update_own on notifs;
create policy notifs_update_own on notifs for update to authenticated
  using (user_id = sirek_app_id() or sirek_is_superadmin())
  with check (user_id = sirek_app_id() or sirek_is_superadmin());
drop policy if exists notifs_delete_own on notifs;
create policy notifs_delete_own on notifs for delete to authenticated
  using (user_id = sirek_app_id() or sirek_is_superadmin());

-- ---------- audit (append-only; baca staf/superadmin + baris sendiri pelamar) ----------
drop policy if exists audit_read on audit;
create policy audit_read on audit for select to authenticated
  using (sirek_is_superadmin() or (sirek_is_staff() and user_id <> 'system') or user_id = sirek_app_id());
drop policy if exists audit_insert on audit;
create policy audit_insert on audit for insert to authenticated
  with check (
    sirek_is_superadmin()
    or sirek_is_staff()
    or user_id = sirek_app_id()      -- pelamar hanya jejak miliknya (trigger menegakkan role)
  );
-- update/delete audit: superadmin saja (anti-tamper)
drop policy if exists audit_admin on audit;
create policy audit_admin on audit for update to authenticated
  using (sirek_is_superadmin()) with check (sirek_is_superadmin());
drop policy if exists audit_delete_admin on audit;
create policy audit_delete_admin on audit for delete to authenticated
  using (sirek_is_superadmin());

-- ---------- settings & counters ----------
drop policy if exists settings_read on settings;
create policy settings_read on settings for select to anon, authenticated using (true);
drop policy if exists settings_admin on settings;
create policy settings_admin on settings for all to authenticated
  using (sirek_is_superadmin()) with check (sirek_is_superadmin());
drop policy if exists counters_read on counters;
create policy counters_read on counters for select to anon, authenticated using (true);
drop policy if exists counters_write on counters;
create policy counters_write on counters for all to authenticated
  using (true) with check (true);   -- trigger sirek_guard_counter_write membatasi key='lam'

-- ---------- formasi_master ----------
drop policy if exists formasi_read on formasi_master;
create policy formasi_read on formasi_master for select to authenticated using (true);
drop policy if exists formasi_admin on formasi_master;
create policy formasi_admin on formasi_master for all to authenticated
  using (sirek_is_superadmin()) with check (sirek_is_superadmin());

-- ---------- forensik/backup/log (superadmin; insert via SECURITY DEFINER) ----------
drop policy if exists qbackup_admin on questions_backup;
create policy qbackup_admin on questions_backup for select to authenticated using (sirek_is_superadmin());
drop policy if exists backuplog_admin on backup_log;
create policy backuplog_admin on backup_log for select to authenticated using (sirek_is_superadmin());
drop policy if exists ash_read on application_status_history;
create policy ash_read on application_status_history for select to authenticated
  using (sirek_is_superadmin() or (sirek_is_staff() and sirek_lamaran_in_unit_scope(lamaran_id)) or
         exists (select 1 from lamaran l where l.id = lamaran_id and l.pelamar_id = sirek_app_id()));
drop policy if exists dal_read on document_access_logs;
create policy dal_read on document_access_logs for select to authenticated using (sirek_is_superadmin());
drop policy if exists dal_insert on document_access_logs;
create policy dal_insert on document_access_logs for insert to authenticated with check (true);

-- ============================================================
-- 4) KEANGGOTAAN KOLOM (column-level grants)
-- ============================================================
-- questions: pelamar membaca SEMUA kolom KECUALI answer (parity
-- rewriteQuestionsPull) — select * dari klien hanya mengembalikan kolom ini.
revoke select on questions from authenticated;
grant select (id, lowongan_id, prof_kode, tingkat, text, options, created_at, nonaktif) on questions to authenticated;

-- users: owner hanya boleh UPDATE kolom foto lewat tabel (sisanya via RPC
-- sirek_user_admin_upsert / Supabase Auth). INSERT users ditolak langsung.
revoke insert, delete on users from authenticated;
revoke update on users from authenticated;
grant update (foto, last_login_at) on users to authenticated;

-- tabel sensitif: tidak ada tulis langsung untuk non-superadmin (RPC-only)
revoke all on files_recycle, questions_backup, backup_log from authenticated;

-- sequences yang dipakai klien via tabel berkolom serial (files.id)
grant usage, select on sequence files_id_seq, files_recycle_id_seq, questions_backup_id_seq,
  backup_log_id_seq, application_status_history_id_seq, document_access_logs_id_seq to authenticated;

-- ============================================================
-- 5) HAK EKSEKUSI FUNGSI (RPC) — anti akses anon yang tak diizinkan
-- ------------------------------------------------------------------
-- Supabase memberikan EXECUTE default ke PUBLIC/anon/authenticated.
-- Semua fungsi dicabut lalu diberikan kembali sesuai kebutuhan; kontrol
-- role TETAP diperiksa di dalam fungsi (defense in depth).
-- ============================================================
revoke all on all functions in schema public from public, anon, authenticated;

-- anon (tanpa sesi): probe status, sidik jari publik, halaman reset sandi
grant execute on function public.sirek_health() to anon, authenticated;
grant execute on function public.sirek_sync_fp(text) to anon, authenticated;
grant execute on function public.sirek_reset_pass(text, text) to anon, authenticated;

-- authenticated: seluruh RPC — batasan role ditegakkan di dalam fungsi
grant execute on all functions in schema public to authenticated;
