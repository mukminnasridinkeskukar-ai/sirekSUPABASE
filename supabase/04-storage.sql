-- ============================================================
-- SIREK v2 — SUPABASE STORAGE: BUCKET & KEBIJAKAN AKSES
-- Jalankan SETELAH 03-rls-policies.sql. Idempotent.
-- ------------------------------------------------------------------
-- Seluruh dokumen & berkas fisik SIREK tersimpan di Storage (privat);
-- database hanya menyimpan metadata (bucket, storage_path, pemilik,
-- kategori, ukuran, timestamp). Akses isi selalu melalui SIGNED URL
-- berumur terbatas yang dibuatkan klien atas nama pengguna berhak
-- (RLS Storage menegakkan kewenangan per objek).
--
--   dokumen-pelamar/   pelamar/<users.id>/umum/<key>-<ts>.<ext>   — dokumen pelamar
--   template-dokumen/  templates/<key>-<ts>.<ext>                  — template panitia
--   arsip-sirek/       avatar/<users.id>/<ts>.jpg                 — foto profil
--                      recycle/<files.id>/<nama>                  — recycle-bin fisik
-- ============================================================

-- v2.1.0 STANDAR DOKUMEN: bucket privat dengan penegakan server-side Storage —
-- ukuran maksimum 204800 byte (200 KB, ambang tertinggi standar; PDF wajib
-- ≤ 100 KB dan pasfoto 50–200 KB divalidasi lebih ketat oleh trigger
-- sirek_guard_files_write pada tabel files — patch 15), MIME terbatas
-- PDF/JPEG/PNG. Isi di luar ini ditolak Storage sebelum tersentuh aplikasi.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dokumen-pelamar', 'dokumen-pelamar', false, 204800,
        array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('template-dokumen', 'template-dokumen', false, null, null)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('arsip-sirek', 'arsip-sirek', false, null, null)
on conflict (id) do nothing;

-- Helper: baris users milik sesi (dipakai kebijakan Storage)
create or replace function sirek_storage_app_id() returns text as $fn$
  select sirek_app_id();
$fn$ language sql stable security definer set search_path = public, extensions;

create or replace function sirek_storage_is_super() returns boolean as $fn$
  select sirek_is_superadmin();
$fn$ language sql stable security definer set search_path = public, extensions;

create or replace function sirek_storage_is_staff() returns boolean as $fn$
  select sirek_is_staff();
$fn$ language sql stable security definer set search_path = public, extensions;

-- Staf ter-unit hanya berkas pelamar dalam lingkup unit
-- (path: pelamar/<users.id>/... — unit dihitung dari lamaran → lowongan.unit)
create or replace function sirek_storage_in_unit_scope(p_owner text) returns boolean as $fn$
begin
  if not sirek_unit_scoped() then return true; end if;
  return exists (
    select 1 from lamaran l join lowongan lo on lo.id = l.lowongan_id
    where l.pelamar_id = p_owner
      and (lo.unit is null or lo.unit = '' or lo.unit = any(sirek_units()))
  );
end $fn$ language plpgsql stable security definer set search_path = public, extensions;

-- ============================================================
-- KEBIJAKAN OBJEK — dokumen-pelamar
-- ============================================================
drop policy if exists "sirek dokumen read" on storage.objects;
create policy "sirek dokumen read" on storage.objects for select to authenticated
using (
  bucket_id = 'dokumen-pelamar'
  and (
    (name like 'pelamar/' || sirek_storage_app_id()::text || '/%')
    or sirek_storage_is_super()
    or (sirek_storage_is_staff() and sirek_storage_in_unit_scope(
          split_part(name, '/', 2)))
  )
);

drop policy if exists "sirek dokumen insert" on storage.objects;
create policy "sirek dokumen insert" on storage.objects for insert to authenticated
with check (
  bucket_id = 'dokumen-pelamar'
  and (name like 'pelamar/' || sirek_storage_app_id()::text || '/%' or sirek_storage_is_super())
);

drop policy if exists "sirek dokumen update" on storage.objects;
create policy "sirek dokumen update" on storage.objects for update to authenticated
using (
  bucket_id = 'dokumen-pelamar'
  and ((name like 'pelamar/' || sirek_storage_app_id()::text || '/%') or sirek_storage_is_super())
);

drop policy if exists "sirek dokumen delete" on storage.objects;
create policy "sirek dokumen delete" on storage.objects for delete to authenticated
using (
  bucket_id = 'dokumen-pelamar'
  and ((name like 'pelamar/' || sirek_storage_app_id()::text || '/%') or sirek_storage_is_super())
);

-- ============================================================
-- KEBIJAKAN OBJEK — template-dokumen (baca semua akun; tulis superadmin)
-- ============================================================
drop policy if exists "sirek template read" on storage.objects;
create policy "sirek template read" on storage.objects for select to authenticated
using (bucket_id = 'template-dokumen');

drop policy if exists "sirek template write" on storage.objects;
create policy "sirek template write" on storage.objects for insert to authenticated
with check (bucket_id = 'template-dokumen' and sirek_storage_is_super());

drop policy if exists "sirek template update" on storage.objects;
create policy "sirek template update" on storage.objects for update to authenticated
using (bucket_id = 'template-dokumen' and sirek_storage_is_super());

drop policy if exists "sirek template delete" on storage.objects;
create policy "sirek template delete" on storage.objects for delete to authenticated
using (bucket_id = 'template-dokumen' and sirek_storage_is_super());

-- ============================================================
-- KEBIJAKAN OBJEK — arsip-sirek (avatar milik sendiri; recycle superadmin)
-- FIX AUDIT 14 Des 2026: kondisi lama `name like 'avatar/%'` membuka
-- SELURUH foto profil semua akun ke semua pengguna terotentikasi. Foto
-- avatar kini hanya dapat dibaca pemiliknya dan Superadmin (selaras dengan
-- users_view yang hanya mengekspos kolom foto untuk diri sendiri/superadmin).
-- ============================================================
drop policy if exists "sirek arsip read" on storage.objects;
create policy "sirek arsip read" on storage.objects for select to authenticated
using (
  bucket_id = 'arsip-sirek'
  and (
    (name like 'avatar/' || sirek_storage_app_id()::text || '/%')
    or sirek_storage_is_super()
  )
);

drop policy if exists "sirek arsip write" on storage.objects;
create policy "sirek arsip write" on storage.objects for insert to authenticated
with check (
  bucket_id = 'arsip-sirek'
  and ((name like 'avatar/' || sirek_storage_app_id()::text || '/%') or sirek_storage_is_super())
);

drop policy if exists "sirek arsip update" on storage.objects;
create policy "sirek arsip update" on storage.objects for update to authenticated
using (
  bucket_id = 'arsip-sirek'
  and ((name like 'avatar/' || sirek_storage_app_id()::text || '/%') or sirek_storage_is_super())
);

drop policy if exists "sirek arsip delete" on storage.objects;
create policy "sirek arsip delete" on storage.objects for delete to authenticated
using (
  bucket_id = 'arsip-sirek'
  and ((name like 'avatar/' || sirek_storage_app_id()::text || '/%') or sirek_storage_is_super())
);

-- Catatan: pemindahan fisik berkas ke recycle-bin (arsip-sirek/recycle/…)
-- dilakukan oleh adapter frontend (js/sync.js) pada saat penghapusan:
-- download objek → upload ke arsip → hapus asal. Metadata barisnya
-- diselamatkan otomatis oleh trigger trg_sirek_files_recycle.
