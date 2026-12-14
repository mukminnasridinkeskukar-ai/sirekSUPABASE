-- ============================================================
-- SIREK v2 — SKEMA DATABASE SUPABASE
-- Jalankan di: Supabase Dashboard → SQL Editor (New query → paste → Run)
-- Idempotent: aman dijalankan berulang.
-- ------------------------------------------------------------------
-- Migrasi 1:1 dari api/_db/schema.sql + SCHEMA_UPGRADES versi Neon:
-- seluruh nama kolom, tipe data, PK/FK, constraint, index, trigger,
-- dan histori data dipertahankan. Tambahan khusus infrastruktur baru:
--   users.auth_uid        — tautan akun ke Supabase Auth (auth.users)
--   users.foto            — kini menyimpan STORAGE PATH (metadata, bukan isi)
--   files.bucket/storage_path — lokasi fisik berkas di Supabase Storage
--   files.data/data_b     — DIPERTAHANKAN untuk kompatibilitas data lama,
--                           tidak pernah diisi pada unggahan baru
--   templates.bucket/storage_path — idem
--   lamaran.submitted_at, lamaran.snapshot — dari v1.13.0 (dipertahankan)
--   users.last_login_at, profiles wilayah/STR, audit src/prev_hash/row_hash,
--   questions.nonaktif, formasi_master — semua dari versi asli.
-- ============================================================

-- Ekstensi yang dibutuhkan (kripto untuk hash/token/TOTP & UUID)
create extension if not exists pgcrypto;

-- ============================================================
-- 1) PENGGUNA & AUTH
-- ============================================================
create table if not exists users (
  id              text primary key,
  auth_uid        uuid unique,
  name            text not null,
  email           text not null unique,
  role            text not null check (role in ('pelamar','operator','penguji','wawancara','kapdus','superadmin')),
  roles           jsonb,
  units           jsonb not null default '[]'::jsonb,
  active          boolean not null default true,
  pass            text,                    -- legacy Neon (tidak dipakai auth Supabase); nullable
  foto            text,                    -- storage path avatar (metadata)
  sess_ver        int not null default 0,
  last_login_at   timestamptz,
  totp_secret_enc text,
  totp_last       text,
  totp_rc_hash    jsonb,
  reset_token     text,
  reset_expires   timestamptz,
  created_at      timestamptz not null default now()
);
do $$ begin
  alter table users add constraint users_role_chk check (role in ('pelamar','operator','penguji','wawancara','kapdus','superadmin'));
exception when duplicate_object then null; when others then null; end $$;

-- ============================================================
-- 2) PROFIL PELAMAR
-- ============================================================
create table if not exists profiles (
  user_id      text primary key references users(id) on delete cascade,
  nik          text,
  tempat_lahir text,
  tgl_lahir    date,
  gender       text check (gender in ('L','P')),
  agama        text,
  status_nikah text,
  tinggi       int,
  berat        int,
  alamat       text,
  domisili     text,
  phone        text,
  pendidikan   jsonb not null default '[]',
  pengalaman   jsonb not null default '[]',
  org          jsonb not null default '[]',
  provinsi     text,
  kabupaten    text,
  kecamatan    text,
  kelurahan    text,
  profesi      text,
  str_no       text,
  str_expired  date,
  updated_at   timestamptz
);

-- ============================================================
-- 2b) PERIODE REKRUTMEN (satu periode aktif — partial unique index)
-- ============================================================
create table if not exists periode (
  id         text primary key,
  nama       text not null,
  mulai      date,
  selesai    date,
  aktif      boolean not null default false,
  created_at timestamptz not null default now()
);
do $$ begin create unique index if not exists uniq_periode_aktif on periode (aktif) where aktif; exception when others then null; end $$;

-- ============================================================
-- 3) LOWONGAN (multi-jalur: BLUD / Penugasan Khusus / BKKD / Kontrak / Pihak Ketiga)
-- ============================================================
create table if not exists lowongan (
  id          text primary key,
  kode        text not null,
  jabatan     text not null,
  jalur       text not null,
  unit        text,
  kuota       int not null default 0,
  kualifikasi text,
  deskripsi   text,
  syarat      text,
  nakes       boolean not null default false,
  certs       jsonb default '[]'::jsonb,
  prof_kode   text,
  deadline    timestamptz,
  buka        timestamptz,
  periode_id  text references periode(id) on delete set null,
  status      text not null default 'aktif',
  created_at  timestamptz not null default now()
);
do $$ begin create unique index if not exists uniq_lowongan_kode on lowongan (lower(kode)); exception when others then null; end $$;

-- ============================================================
-- 4) BANK SOAL CBT
-- ============================================================
create table if not exists questions (
  id          text primary key,
  lowongan_id text references lowongan(id) on delete set null,
  prof_kode   text,
  text        text not null,
  options     jsonb not null,
  answer      int not null default 0,
  tingkat     int,
  nonaktif    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- 5) LAMARAN (jsonb tahapan — model aplikasi 1:1)
-- ============================================================
create table if not exists lamaran (
  id           text primary key,
  pelamar_id   text not null references users(id) on delete cascade,
  lowongan_id  text not null references lowongan(id) on delete cascade,
  periode_id   text,
  stage        text not null default 'berkas',
  created_at   timestamptz not null default now(),
  submitted_at timestamptz,
  snapshot     jsonb,
  berkas       jsonb,
  sanggah      jsonb,
  kompetensi   jsonb,
  wawancara    jsonb,
  kesehatan    jsonb,
  hasil        jsonb
);
do $$ begin create unique index if not exists uniq_lamaran_pelamar_periode on lamaran (pelamar_id, periode_id) where periode_id is not null; exception when others then null; end $$;

-- Trigger: periode_id lamaran SELALU diturunkan dari lowongan (klien tidak dipercaya).
create or replace function sirek_set_lamaran_periode() returns trigger as $fn$
declare pid text;
begin
  if exists (select 1 from lamaran where id = new.id) then return new; end if;
  select periode_id into pid from lowongan where id = new.lowongan_id;
  new.periode_id := pid;
  return new;
end $fn$ language plpgsql;
do $$ begin drop trigger if exists trg_sirek_lamaran_periode on lamaran; create trigger trg_sirek_lamaran_periode before insert on lamaran for each row execute function sirek_set_lamaran_periode(); exception when others then null; end $$;

-- ============================================================
-- 6) BERKAS/DOKUMEN TERUNGGAH — METADATA SAJA (fisik di Storage)
-- Pemetaan metadata standar (v2.1.0): key=document_type (5 kategori resmi:
-- surat_lamaran, identitas_ktp_npwp_kk, pendidikan_ijazah_transkrip_str,
-- cv_sertifikat_pengalaman, pasfoto) · name=original_filename · mime=mime_type ·
-- size=file_size · bucket=storage_bucket · storage_path=object path ·
-- lamaran_id=application linkage · uploaded_at/updated_at.
-- Jenis dokumen lama pada baris historis dipertahankan sebagai arsip;
-- baris BARU divalidasi trigger sirek_guard_files_write (patch 15).
-- ============================================================
create table if not exists files (
  id           bigserial primary key,
  user_id      text not null,
  lamaran_id   text,
  key          text not null,
  name         text,
  mime         text,
  size         int,
  bucket       text not null default 'dokumen-pelamar',
  storage_path text,
  checksum     text,
  uploaded_at  timestamptz not null default now(),
  updated_at   timestamptz,
  restored_at  timestamptz,
  data         text,   -- legacy Neon (dataURL) — tidak diisi pada unggahan baru
  data_b       bytea   -- legacy Neon (bytea terenkripsi) — tidak diisi pada unggahan baru
);
do $$ begin
  alter table files add constraint files_uniq_key unique nulls not distinct (user_id, lamaran_id, key);
exception when duplicate_object then null; when others then
  begin
    create unique index if not exists uniq_files_user_key on files (user_id, lamaran_id, key);
  exception when others then null;
  end;
end $$;

-- Recycle-bin metadata (parity v1.9.9): baris files dihapus → metadata
-- terselamatkan ke sini oleh trigger (didefinisikan di 02-functions.sql,
-- setelah fungsi sirek_files_recycle_row tersedia).
create table if not exists files_recycle (
  id            bigserial primary key,
  user_id       text not null,
  lamaran_id    text,
  key           text not null,
  name          text,
  mime          text,
  size          int,
  storage_path  text,
  bucket        text,
  checksum      text,
  data          text,          -- legacy
  uploaded_at   timestamptz,
  recycled_at   timestamptz not null default now(),
  recycled_by   text,
  reason        text
);
-- (Trigger recycle + seluruh trigger validasi didefinisikan di 02-functions.sql)

-- ============================================================
-- 6b) TEMPLATE DOKUMEN (unggah superadmin, unduh pelamar) — metadata saja
-- ============================================================
create table if not exists templates (
  key          text primary key,
  name         text,
  mime         text,
  size         int,
  bucket       text not null default 'template-dokumen',
  storage_path text,
  data         text,          -- legacy
  uploaded_at  timestamptz not null default now()
);

-- ============================================================
-- 7) NOTIFIKASI
-- ============================================================
create table if not exists notifs (
  id      text primary key,
  user_id text not null references users(id) on delete cascade,
  title   text not null,
  body    text,
  ts      timestamptz not null default now(),
  read    boolean not null default false,
  type    text not null default 'info',
  link    text
);

-- ============================================================
-- 8) AUDIT LOG (append-only; rantai hash utk jejak server)
-- ============================================================
create table if not exists audit (
  id        text primary key,
  ts        timestamptz not null default now(),
  user_id   text,
  user_name text,
  role      text,
  action    text not null,
  target    text,
  detail    text,
  ip        text,
  src       text,
  prev_hash text,
  row_hash  text
);

-- ============================================================
-- 9) PENGATURAN INSTANSI (bobot, passing grade, konfigurasi CBT)
-- ============================================================
create table if not exists settings (
  id   int primary key default 1,
  data jsonb not null
);

-- ============================================================
-- 10) COUNTER (nomor lamaran berikutnya)
-- ============================================================
create table if not exists counters (
  key   text primary key,
  value bigint not null default 0
);

-- ============================================================
-- 11) MASTER POSISI/JABATAN (FORMASI)
-- ============================================================
create table if not exists formasi_master (
  id         text primary key,
  nama       text not null,
  kode       text not null,
  aktif      boolean not null default true,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
do $$ begin create unique index if not exists uniq_formasi_kode on formasi_master (lower(kode)); exception when others then null; end $$;
do $$ begin create unique index if not exists uniq_formasi_nama on formasi_master (lower(nama)); exception when others then null; end $$;

-- ============================================================
-- 12) FORENSIK & BACKUP (parity v1.12.0)
-- ============================================================
create table if not exists questions_backup (
  id          bigserial primary key,
  snapshot_at timestamptz not null default now(),
  reason      text not null,
  rows        int not null,
  data        jsonb not null,
  by_user     text
);
create table if not exists backup_log (
  id            bigserial primary key,
  taken_at      timestamptz not null default now(),
  kind          text not null,
  rows_users    int,
  rows_profiles int,
  rows_lamaran  int,
  rows_questions int,
  rows_files    int,
  rows_formasi  int,
  alert         text,
  detail        jsonb
);

-- ============================================================
-- 13) RIWAYAT STATUS & LOG AKSES DOKUMEN (parity v1.13.0)
-- ============================================================
create table if not exists application_status_history (
  id         bigserial primary key,
  lamaran_id text not null,
  from_stage text,
  to_stage   text,
  changed_by text,
  role       text,
  note       text,
  at         timestamptz not null default now()
);
create index if not exists idx_ash_lamaran on application_status_history (lamaran_id);
create table if not exists document_access_logs (
  id         bigserial primary key,
  file_id    bigint,
  user_id    text,
  actor_id   text,
  actor_role text,
  action     text,
  at         timestamptz not null default now(),
  ok         boolean,
  ip         text
);
create index if not exists idx_dal_file on document_access_logs (file_id);

-- ============================================================
-- INDEX (seluruh index pencarian & relasi versi asli)
-- ============================================================
create index if not exists idx_lamaran_pelamar  on lamaran(pelamar_id);
create index if not exists idx_lamaran_lowongan on lamaran(lowongan_id);
create index if not exists idx_notifs_user      on notifs(user_id, read);
create index if not exists idx_audit_ts         on audit(ts desc);
create index if not exists idx_questions_jalur  on questions(lowongan_id);
create index if not exists idx_questions_prof   on questions(prof_kode);
create index if not exists idx_files_user       on files(user_id);
create index if not exists idx_files_lamaran    on files(lamaran_id);
create index if not exists idx_users_auth       on users(auth_uid);
create index if not exists idx_lowongan_periode on lowongan(periode_id);
create index if not exists idx_files_recycle_u  on files_recycle(user_id, key);

-- ============================================================
-- TRIGGER: profiles.updated_at diisi SERVER setiap biodata tersimpan
-- ============================================================
create or replace function sirek_touch_profile_updated() returns trigger as $fn$
begin
  if new.updated_at is null or new.updated_at = old.updated_at then
    new.updated_at := now();
  end if;
  return new;
end $fn$ language plpgsql;
do $$ begin drop trigger if exists trg_sirek_profiles_updated on profiles;
create trigger trg_sirek_profiles_updated before update on profiles for each row execute function sirek_touch_profile_updated();
exception when others then null; end $$;
