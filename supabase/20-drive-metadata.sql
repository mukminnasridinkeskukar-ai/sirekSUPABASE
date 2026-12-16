-- ============================================================
-- SIREK v2.4.0 — PATCH 20: METADATA GOOGLE DRIVE (BACKEND DOKUMEN BARU)
-- Jalankan di: Supabase Dashboard → SQL Editor (New query → paste → Run)
-- Idempotent: aman dijalankan berulang. ADDITIVE — tidak mengubah
-- struktur/kolom apa pun pada tabel existing, tidak menyentuh data lama.
-- ------------------------------------------------------------------
-- Konteks rebuild (brief backend SIREK):
--   - Google Drive = SATU-SATUNYA tempat penyimpanan dokumen & file.
--   - Supabase hanya menyimpan METADATA + identitas file/folder Drive.
--   - Tidak ada isi dokumen (binary/base64) baru yang ditulis ke Supabase;
--     isi fisik lama (Storage / kolom legacy data, data_b) tetap utuh
--     sampai migrasi Drive dinyatakan berhasil dan tervalidasi.
--
-- Tabel baru (SEMUA di-REVOKE dari anon & authenticated — hanya
-- service_role yang boleh membaca/menulis, dipakai Edge Functions):
--   drive_folders        — cache/registry folder Drive (anti duplikat).
--                          Drive Folder ID tiap level disimpan di sini.
--   drive_files          — identitas fisik berkas Drive per dokumen logis
--                          (files/templates/avatar): drive_file_id,
--                          drive_folder_id, penautan file_id → files.id.
--   drive_recycle        — catatan pemindahan berkas ke folder recycle
--                          Drive (parity mekanisme recycle-bin lama).
--   drive_migration_log  — hasil per-berkas migrasi Storage→Drive
--                          (laporan berhasil/gagal/perlu pemeriksaan).
--
-- Guard tambahan (brief §7): maksimal 4 unit penugasan per akun staf
-- (operator/penguji/wawancara/kapdus) — ditegakkan di database.
-- ============================================================

-- ============================================================
-- 1) DRIVE_FOLDERS — registry folder Drive
-- drive_key format:
--   'root'                                → folder akar DOKUMEN_PELAMAR_SIREK
--   'arsip-root'                          → folder akar ARSIP_SIREK (avatar/recycle)
--   'template-root'                       → folder akar TEMPLATE_DOKUMEN_SIREK
--   'formasi:<lowongan_id>'               → folder pengajuan: <Jabatan> — <Unit Tujuan>
--   'pelamar:<users.id>'                  → folder pengajuan pelamar (di bawah formasi)
--                                           atau di bawah 'belumpengajuan-root'
--   'belumpengajuan-root'                 → folder penampung sementara dokumen
--                                           pelamar yang belum punya pengajuan
--   'kat:<parent_key>:<kategori>'         → 7 folder kategori resmi
--   'avatar:<users.id>'                   → folder avatar milik akun
--   'recycle:<files.id>'                  → folder recycle per berkas
-- ============================================================
create table if not exists drive_folders (
  drive_key  text primary key,
  parent_key text,
  name       text not null,
  folder_id  text not null,
  created_at timestamptz not null default now()
);
do $$ begin
  create unique index if not exists uniq_drive_folders_folder_id on drive_folders (folder_id);
exception when others then null; end $$;
-- Parent tidak dijadikan FK agar pembuatan folder anak-anak berurutan
-- tidak butuh commit berlapis; integritas dijaga alat/Edge Function.

-- ============================================================
-- 2) DRIVE_FILES — identitas berkas fisik Drive
-- Satu baris per dokumen logis:
--   kind='dokumen'  → dokumen pelamar (doc_key = files.key, user_id = pemilik)
--   kind='template' → template panitia (doc_key = templates.key, user_id='_sistem')
--   kind='avatar'   → foto profil (doc_key = path logis avatar)
-- file_id nullable: diisi setelah baris files/templates terbentuk (drive-bind);
-- migrasi mengisi file_id langsung (baris files sudah ada).
-- ============================================================
create table if not exists drive_files (
  id              bigserial primary key,
  kind            text not null check (kind in ('dokumen','template','avatar')),
  user_id         text not null default '_sistem',
  doc_key         text not null,
  file_id         bigint references files(id) on delete set null,
  drive_file_id   text not null,
  drive_folder_id text,
  storage_path    text,                 -- mirror path logis (monitor dokumen)
  name            text,
  mime            text,
  size            bigint,
  checksum        text,
  migrated        boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
do $$ begin
  alter table drive_files add constraint uniq_drive_files_kind_user_key
    unique nulls not distinct (kind, user_id, doc_key);
exception when duplicate_object then null; when others then
  begin
    create unique index if not exists uniq_drive_files_kind_user_key
      on drive_files (kind, user_id, doc_key);
  exception when others then null;
  end;
end $$;
do $$ begin
  create index if not exists idx_drive_files_file on drive_files (file_id);
  create index if not exists idx_drive_files_user on drive_files (user_id);
  create index if not exists idx_drive_files_dpath on drive_files (storage_path);
exception when others then null; end $$;

-- ============================================================
-- 3) DRIVE_RECYCLE — jejak pemindahan ke folder recycle Drive
-- ============================================================
create table if not exists drive_recycle (
  id                 bigserial primary key,
  user_id            text not null,
  doc_key            text not null,
  kind               text not null default 'dokumen',
  drive_file_id      text not null,
  drive_recycle_path text,
  name               text,
  mime               text,
  size               bigint,
  recycled_by        text,
  recycled_at        timestamptz not null default now()
);
do $$ begin
  create index if not exists idx_drive_recycle_user on drive_recycle (user_id, doc_key);
exception when others then null; end $$;

-- ============================================================
-- 4) DRIVE_MIGRATION_LOG — laporan per berkas migrasi
-- ============================================================
create table if not exists drive_migration_log (
  id             bigserial primary key,
  source_bucket  text,
  source_path    text,
  source_kind    text,
  target_folder  text,
  drive_file_id  text,
  size_bytes     bigint,
  checksum       text,
  status         text not null,          -- 'ok' | 'gagal' | 'periksa'
  detail         text,
  at             timestamptz not null default now()
);
do $$ begin
  create index if not exists idx_dml_status on drive_migration_log (status);
  create index if not exists idx_dml_path   on drive_migration_log (source_path);
exception when others then null; end $$;

-- ============================================================
-- 5) KEAMANAN — hanya service_role (Edge Functions / alat migrasi)
-- Tidak ada kebijakan RLS → tanpa grant, anon/authenticated tidak bisa
-- apa-apa (default deny). REVOKE eksplisit sebagai tahan-kelalaian bila
-- patch lain pernah menjalankan GRANT ALL.
-- ============================================================
do $$ declare t text;
begin
  foreach t in array array['drive_folders','drive_files','drive_recycle','drive_migration_log'] loop
    execute format('revoke all on table %I from anon', t);
    execute format('revoke all on table %I from authenticated', t);
  end loop;
exception when others then null; end $$;

-- ============================================================
-- 6) GUARD: MAKSIMAL 4 UNIT PENUGASAN PER AKUN STAF (brief §7)
-- Berlaku untuk seluruh jalur penulisan users (termasuk RPC
-- sirek_user_admin_upsert) karena trigger BEFORE UPDATE/INSERT.
-- Superadmin tetap dapat menetapkan unit; hanya JUMLAH yang dibatasi.
-- Role yang terikat unit: operator, penguji, wawancara, kapdus
-- (pelamar/superadmin tidak memakai pembatasan unit).
-- ============================================================
create or replace function sirek_guard_units_max() returns trigger as $fn$
declare
  v_roles jsonb;
  v_unit_scoped boolean := false;
  v_r text;
begin
  v_roles := coalesce(new.roles, to_jsonb(array[new.role]::text[]));
  if jsonb_typeof(v_roles) <> 'array' then v_roles := to_jsonb(array[new.role]::text[]); end if;
  foreach v_r in array array['operator','penguji','wawancara','kapdus'] loop
    if exists (select 1 from jsonb_array_elements_text(v_roles) x where x = v_r) then
      v_unit_scoped := true; exit;
    end if;
  end loop;
  if v_unit_scoped then
    if jsonb_typeof(coalesce(new.units,'[]'::jsonb)) <> 'array'
       or jsonb_array_length(coalesce(new.units,'[]'::jsonb)) > 4 then
      raise exception 'UNITS_MAX: Maksimal 4 unit penugasan per akun staf — kurangi daftar unit terlebih dahulu.';
    end if;
  end if;
  return new;
end $fn$ language plpgsql security definer set search_path = public, extensions;
drop trigger if exists trg_sirek_units_max on users;
create trigger trg_sirek_units_max
  before insert or update of units, roles, role on users
  for each row execute function sirek_guard_units_max();

-- ============================================================
-- 7) VERIFIKASI (SQL Editor → jalankan bagian ini untuk memeriksa)
-- ============================================================
-- CEK 1: tabel metadata Drive ada
select
  (to_regclass('public.drive_folders')      is not null) as cek_drive_folders,
  (to_regclass('public.drive_files')        is not null) as cek_drive_files,
  (to_regclass('public.drive_recycle')      is not null) as cek_drive_recycle,
  (to_regclass('public.drive_migration_log') is not null) as cek_drive_migration_log;
-- CEK 2: guard unit terpasang
select count(*) as cek_trigger_units
  from pg_trigger where tgname = 'trg_sirek_units_max' and not tgisdisabled;
