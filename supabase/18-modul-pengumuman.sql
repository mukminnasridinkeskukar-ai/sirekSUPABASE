-- ============================================================
-- SIREK v2.3.0 — MODUL PENGUMUMAN (announcements + announcement_reads)
-- Jalankan di: Supabase Dashboard → SQL Editor → tempel SELURUH isi → Run.
-- IDEMPOTENT. ADDITIVE — hanya MENAMBAH 2 tabel baru, 1 bucket Storage
-- privat, helper, indeks, dan kebijakan RLS. TIDAK mengubah, menghapus,
-- atau membangun ulang tabel/kebijakan sistem yang sudah berjalan
-- (arsitektur mengikuti 03-rls-policies.sql & 04-storage.sql & patch 17).
-- ------------------------------------------------------------------
-- Ringkasan:
--   announcements     pengumuman Superadmin (draft / terbit / arsip),
--                     prioritas segera|penting|biasa, sasaran per role,
--                     lampiran PDF (Storage privat, metadata saja di DB).
--   announcement_reads status "sudah dibaca" per pengguna per pengumuman
--                     (UNIQUE 1 baris per pasangan) — konsisten lintas
--                     perangkat karena tersimpan di database, bukan lokal.
--
-- SASARAN PENERIMA (recipient_roles, jsonb array of role keys):
--   '*'          → SEMUA AKUN
--   pelamar      → Pelamar
--   operator     → Operator Verifikasi Berkas (Operator Berkas; operator
--                  unit kerja memakai role yang sama dengan lingkup unit)
--   penguji      → Tim Penguji
--   wawancara    → Tim Wawancara
--   kapdus       → Kepala Dinas (observer/monitoring)
--   superadmin   → Superadmin (implisit selalu melihat semua via RLS)
-- Role diambil dari identitas SIREK yang SUDAH ADA (users.roles jsonb,
-- fallback users.role) — TIDAK ada sistem identitas baru.
-- ============================================================

-- ---------- 1. TABEL ----------
create table if not exists announcements (
  id              uuid primary key default gen_random_uuid(),
  title           text not null,
  content         text not null,
  priority        text not null default 'biasa'
                  check (priority in ('segera','penting','biasa')),
  recipient_roles jsonb not null default '["*"]'::jsonb
                  check (jsonb_typeof(recipient_roles) = 'array'),
  attachment_path text,
  attachment_name text,
  attachment_size bigint,
  status          text not null default 'draft'
                  check (status in ('draft','terbit','arsip')),
  created_by      text references users(id) on delete set null
                  default sirek_app_id(),
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists announcement_reads (
  id              bigint generated always as identity primary key,
  announcement_id uuid not null references announcements(id) on delete cascade,
  user_id         text not null references users(id) on delete cascade,
  read_at         timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  -- SATU catatan pembacaan per pengguna untuk setiap pengumuman
  unique (announcement_id, user_id)
);

create index if not exists idx_ann_publik
  on announcements (status, published_at desc);
create index if not exists idx_ann_reads_pengguna
  on announcement_reads (user_id, read_at desc);
create index if not exists idx_ann_reads_ann
  on announcement_reads (announcement_id);

-- ---------- 2. TRIGGER updated_at ----------
create or replace function sirek_ann_touch() returns trigger as $fn$
begin
  new.updated_at := now();
  return new;
end $fn$ language plpgsql set search_path = public, extensions;

do $$ begin
  drop trigger if exists trg_sirek_ann_touch on announcements;
  create trigger trg_sirek_ann_touch
    before update on announcements
    for each row execute function sirek_ann_touch();
end $$;

-- ---------- 3. HELPER VISIBILITAS (security definer — RLS & Storage) ----------
-- Role sesi pengguna dari identitas SIREK yang sudah ada
-- (pola sama dengan 02-functions.sql baris 40).
create or replace function sirek_ann_roles() returns text[] as $fn$
  select coalesce(
    array(select x from jsonb_array_elements_text(
      coalesce((sirek_app_user()).roles, to_jsonb(array[(sirek_app_user()).role]::text[]))
    ) x),
    array[]::text[]
  );
$fn$ language sql stable security definer set search_path = public, extensions;

-- Pengumuman terlihat pengguna (BUKAN superadmin): status terbit, waktu
-- publikasi telah tiba, dan role sesi termasuk sasaran ('*' = semua akun).
create or replace function sirek_ann_is_visible(p_id uuid) returns boolean as $fn$
  select exists (
    select 1 from announcements a
    where a.id = p_id
      and a.status = 'terbit'
      and (a.published_at is null or a.published_at <= now())
      and exists (
        select 1 from jsonb_array_elements_text(a.recipient_roles) r
        where r = '*' or r = any (sirek_ann_roles())
      )
  );
$fn$ language sql stable security definer set search_path = public, extensions;

-- ---------- 4. RLS ----------
alter table announcements enable row level security;
alter table announcement_reads enable row level security;

-- BACA: superadmin melihat SEMUA (termasuk draft & arsip); pengguna lain
-- hanya yang diterbitkan dan menjadi sasarannya.
drop policy if exists "ann read" on announcements;
create policy "ann read" on announcements for select to authenticated
using (
  sirek_is_superadmin()
  or (
    status = 'terbit'
    and (published_at is null or published_at <= now())
    and exists (
      select 1 from jsonb_array_elements_text(recipient_roles) r
      where r = '*' or r = any (sirek_ann_roles())
    )
  )
);

-- KELOLA (insert / update / delete): HANYA Superadmin. Draft, arsip,
-- terbitkan, ganti sasaran & lampiran — semuanya lewat kebijakan ini.
drop policy if exists "ann insert" on announcements;
create policy "ann insert" on announcements for insert to authenticated
with check (sirek_is_superadmin());

drop policy if exists "ann update" on announcements;
create policy "ann update" on announcements for update to authenticated
using (sirek_is_superadmin());

drop policy if exists "ann delete" on announcements;
create policy "ann delete" on announcements for delete to authenticated
using (sirek_is_superadmin());

-- STATUS BACA: pengguna hanya melihat/menulis catatan miliknya sendiri;
-- superadmin membaca seluruh catatan untuk statistik pembacaan.
drop policy if exists "ann reads read" on announcement_reads;
create policy "ann reads read" on announcement_reads for select to authenticated
using (user_id = sirek_app_id() or sirek_is_superadmin());

drop policy if exists "ann reads insert" on announcement_reads;
create policy "ann reads insert" on announcement_reads for insert to authenticated
with check (
  user_id = sirek_app_id()
  and sirek_ann_is_visible(announcement_id)
);

-- ---------- 5. STORAGE: BUCKET PRIVAT 'pengumuman' ----------
-- Hanya PDF, maksimal 5 MB (5242880 byte) — ditolak Storage sebelum
-- tersentuh aplikasi. Metadata saja yang tersimpan di tabel announcements
-- (attachment_path / attachment_name); isi berkas TIDAK pernah dijadikan
-- Base64 di database. Akses isi selalu via SIGNED URL berumur terbatas.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pengumuman', 'pengumuman', false, 5242880, array['application/pdf'])
on conflict (id) do update
  set file_size_limit   = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- BACA objek: Superadmin, atau pengguna yang berhak membaca pengumuman
-- pemilik objek (pemeriksaan hak akses di backend, bukan sekadar UI).
drop policy if exists "sirek pengumuman read" on storage.objects;
create policy "sirek pengumuman read" on storage.objects for select to authenticated
using (
  bucket_id = 'pengumuman'
  and (
    sirek_storage_is_super()
    or exists (
      select 1 from announcements a
      where a.attachment_path = name
        and sirek_ann_is_visible(a.id)
    )
  )
);

-- TULIS / GANTI / HAPUS lampiran: hanya Superadmin.
drop policy if exists "sirek pengumuman insert" on storage.objects;
create policy "sirek pengumuman insert" on storage.objects for insert to authenticated
with check (bucket_id = 'pengumuman' and sirek_storage_is_super());

drop policy if exists "sirek pengumuman update" on storage.objects;
create policy "sirek pengumuman update" on storage.objects for update to authenticated
using (bucket_id = 'pengumuman' and sirek_storage_is_super());

drop policy if exists "sirek pengumuman delete" on storage.objects;
create policy "sirek pengumuman delete" on storage.objects for delete to authenticated
using (bucket_id = 'pengumuman' and sirek_storage_is_super());

-- ---------- 6. VERIFIKASI OTOMATIS ----------
do $$
declare v int;
begin
  select count(*) into v from information_schema.tables
   where table_schema = 'public' and table_name = 'announcements';
  if v = 0 then raise notice 'CEK 1 GAGAL: tabel announcements belum ada'; else raise notice 'CEK 1 OK  : tabel announcements siap (draft/terbit/arsip, prioritas 3 kategori)'; end if;

  select count(*) into v from information_schema.tables
   where table_schema = 'public' and table_name = 'announcement_reads';
  if v = 0 then raise notice 'CEK 2 GAGAL: tabel announcement_reads belum ada'; else raise notice 'CEK 2 OK  : announcement_reads siap (UNIQUE 1 baca per pengguna per pengumuman)'; end if;

  select count(*) into v from pg_proc where proname in ('sirek_ann_roles','sirek_ann_is_visible','sirek_ann_touch');
  if v < 3 then raise notice 'CEK 3 GAGAL: helper belum lengkap (%/3)', v; else raise notice 'CEK 3 OK  : helper visibilitas + trigger updated_at terpasang'; end if;

  select count(*) into v from pg_policies
   where schemaname = 'public' and tablename in ('announcements','announcement_reads');
  if v < 6 then raise notice 'CEK 4 PERINGATAN: kebijakan RLS belum lengkap (% kebijakan)', v; else raise notice 'CEK 4 OK  : RLS aktif — baca sesuai sasaran, kelola hanya Superadmin'; end if;

  select count(*) into v from storage.buckets where id = 'pengumuman';
  if v = 0 then raise notice 'CEK 5 GAGAL: bucket pengumuman belum ada'; else raise notice 'CEK 5 OK  : bucket privat pengumuman siap (PDF, maks 5 MB)'; end if;

  perform sirek_log_event('PATCH_18', 'modul-pengumuman', 'Tabel announcements + announcement_reads + bucket privat pengumuman terpasang (RLS sesuai sasaran role)');
end $$;

-- ============================================================
-- AKHIR PATCH 18 — pasca Run, refresh halaman SIREK:
-- menu "Pengumuman" tampil di SEMUA akun; Superadmin mendapat menu
-- "Kelola Pengumuman" pada grup Sistem di sidebar.
-- ============================================================
