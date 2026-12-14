-- ============================================================
-- SIREK v2 — FUNGSI DATABASE, TRIGGER VALIDASI & RPC (Supabase)
-- Jalankan SETELAH 01-schema.sql di SQL Editor. Idempotent.
-- ------------------------------------------------------------------
-- Isi:
--   A. Helper RBAC (dibaca dari users per permintaan — tanpa cache)
--   B. Trigger validasi (port validate* dari api/_lib.js)
--   C. RPC autentikasi & administrasi akun (Supabase Auth + audit)
--   D. RPC bank soal & CBT (kunci jawaban tidak pernah turun ke pelamar)
--   E. RPC pemeliharaan (health, sidik jari sync, log audit berantai)
-- ============================================================

-- ============================================================
-- A. HELPER RBAC
-- ============================================================

-- UID auth Supabase pengguna aktif (null untuk tamu/anon)
create or replace function sirek_auth_uid() returns uuid as $fn$
  select auth.uid();
$fn$ language sql stable security definer set search_path = public, extensions;

-- Baris pengguna aplikasi milik sesi aktif (join via auth_uid)
create or replace function sirek_app_user() returns users as $fn$
  select u.* from users u where u.auth_uid = sirek_auth_uid() limit 1;
$fn$ language sql stable security definer set search_path = public, extensions;

create or replace function sirek_app_id() returns text as $fn$
  select (sirek_app_user()).id;
$fn$ language sql stable security definer set search_path = public, extensions;

create or replace function sirek_role() returns text as $fn$
  select coalesce((sirek_app_user()).role, 'guest');
$fn$ language sql stable security definer set search_path = public, extensions;

-- Seluruh role (fallback [role] utk baris lama) — superadmin mengembalikan semua role
create or replace function sirek_roles() returns text[] as $fn$
declare rs text[];
begin
  select array_agg(x) into rs
    from jsonb_array_elements_text(coalesce((sirek_app_user()).roles, to_jsonb(array[(sirek_app_user()).role]::text[]))) x
    where x is not null;
  if rs is null or array_length(rs, 1) is null then
    rs := array[coalesce((sirek_app_user()).role, 'guest')];
  end if;
  if 'superadmin' = any(rs) then
    rs := array['pelamar','operator','penguji','wawancara','kapdus','superadmin'];
  end if;
  return rs;
end $fn$ language plpgsql stable security definer set search_path = public, extensions;

create or replace function sirek_is_superadmin() returns boolean as $fn$
  select coalesce('superadmin' = any(sirek_roles()), false);
$fn$ language sql stable security definer set search_path = public, extensions;

create or replace function sirek_is_staff() returns boolean as $fn$
  select coalesce(sirek_role() in ('operator','penguji','wawancara','kapdus') or sirek_is_superadmin(), false);
$fn$ language sql stable security definer set search_path = public, extensions;

create or replace function sirek_has_role(r text) returns boolean as $fn$
  select coalesce(r = any(sirek_roles()), false);
$fn$ language sql stable security definer set search_path = public, extensions;

-- Kewenangan unit pengguna (UBAC v1.9.0) — dibaca per permintaan
create or replace function sirek_units() returns text[] as $fn$
  select coalesce((select array_agg(x) from jsonb_array_elements_text((sirek_app_user()).units) x), array[]::text[]);
$fn$ language sql stable security definer set search_path = public, extensions;

create or replace function sirek_unit_scoped() returns boolean as $fn$
  -- hanya operator/penguji/wawancara yang diikat unit; superadmin/kapdus bebas
  select coalesce(sirek_role() in ('operator','penguji','wawancara') and not sirek_is_superadmin(), false);
$fn$ language sql stable security definer set search_path = public, extensions;

-- Apakah PELAMAR p (users.id) berada dalam lingkup unit pengguna aktif.
-- Lowongan tanpa unit = umum (semua staf berwenang) — parity rewriteStaffUnitPull.
create or replace function sirek_pelamar_in_unit_scope(p_uid text) returns boolean as $fn$
begin
  if not sirek_unit_scoped() then return true; end if;
  return exists (
    select 1 from lamaran l join lowongan lo on lo.id = l.lowongan_id
    where l.pelamar_id = p_uid
      and (lo.unit is null or lo.unit = '' or lo.unit = any(sirek_units()))
  );
end $fn$ language plpgsql stable security definer set search_path = public, extensions;

-- Apakah LAMARAN l berada dalam lingkup unit pengguna aktif.
create or replace function sirek_lamaran_in_unit_scope(p_lamaran_id text) returns boolean as $fn$
begin
  if not sirek_unit_scoped() then return true; end if;
  return exists (
    select 1 from lamaran l join lowongan lo on lo.id = l.lowongan_id
    where l.id = p_lamaran_id
      and (lo.unit is null or lo.unit = '' or lo.unit = any(sirek_units()))
  );
end $fn$ language plpgsql stable security definer set search_path = public, extensions;

-- ============================================================
-- B. TRIGGER VALIDASI (port api/_lib.js — server-side, fail-closed)
-- ============================================================

-- B1. files → recycle-bin metadata sebelum delete (parity v1.9.9)
create or replace function sirek_files_recycle_row() returns trigger as $fn$
begin
  insert into files_recycle (user_id, lamaran_id, key, name, mime, size, storage_path, bucket, checksum, data, uploaded_at, recycled_by, reason)
  values (old.user_id, old.lamaran_id, old.key, old.name, old.mime, old.size, old.storage_path, old.bucket, old.checksum, old.data, old.uploaded_at,
          coalesce(sirek_app_id(), 'system'), 'auto-recycle-before-delete');
  return old;
end $fn$ language plpgsql security definer set search_path = public, extensions;
do $$ begin drop trigger if exists trg_sirek_files_recycle on files;
create trigger trg_sirek_files_recycle before delete on files for each row execute function sirek_files_recycle_row();
exception when others then null; end $$;

-- B2. Guard INSERT lamaran oleh pelamar (validateLamaranWrite):
--     IPK ≥ 3,00 · lowongan aktif · jendela buka/tutup (WITA) · 1 lamaran per periode.
--     Pesan error memakai prefiks kode resmi (dipetakan klien):
--     LAMARAN_LIMIT / LAMARAN_WINDOW / LAMARAN_CLOSED / LAMARAN_NOLO / IPK_MINIMUM.
create or replace function sirek_guard_lamaran_insert() returns trigger as $fn$
declare
  lo record; n int; sebelumnya record;
  ipk_ok boolean; pend jsonb; r jsonb; ipk numeric;
  fresh boolean; snap jsonb; pr record;
begin
  -- FIX AUDIT 14 Des 2026: INSERT ... ON CONFLICT DO UPDATE (upsert sinkron
  -- klien) tetap menyalakan BEFORE INSERT trigger. Tanpa pemeriksaan ini,
  -- PEMBARUAN baris lamaran yang sudah ada (autosave jawaban CBT, status
  -- sanggah, dst.) oleh pemiliknya divalidasi ulang sebagai pengajuan BARU:
  -- setelah jendela lowongan tertutup, setiap penyimpanan jawaban CBT gagal
  -- dengan LAMARAN_WINDOW → jawaban peserta tidak pernah tersimpan.
  -- Baris yang SUDAH ada = pembaruan sah → lanjutkan tanpa validasi pengajuan.
  if exists (select 1 from lamaran where id = new.id) then return new; end if;
  if not sirek_has_role('pelamar') then return new; end if;      -- staf = tindakan admin
  if new.pelamar_id <> sirek_app_id() then return new; end if;   -- hanya baris sendiri

  select pendidikan into pend from profiles where user_id = new.pelamar_id;
  ipk_ok := false;
  if pend is not null then
    for r in select * from jsonb_array_elements(pend) loop
      if r->>'institusi' is not null and btrim(r->>'institusi') <> '' then
        begin ipk := (r->>'ipk')::numeric; exception when others then ipk := null; end;
        if ipk is null or ipk < 3 or ipk > 4 then
          raise exception 'IPK_MINIMUM: Maaf, pengajuan tidak dapat dilanjutkan karena IPK minimal yang dipersyaratkan adalah 3,00.';
        end if;
        ipk_ok := true;
      end if;
    end loop;
  end if;
  if not ipk_ok then
    raise exception 'IPK_MINIMUM: Riwayat Pendidikan belum tersimpan. Buka menu Biodata, lengkapi riwayat pendidikan (Jenjang, Institusi, dan IPK minimal 3,00), lalu simpan sebelum mengajukan lamaran.';
  end if;

  select * into lo from lowongan where id = new.lowongan_id;
  if not found then
    raise exception 'LAMARAN_NOLO: Lowongan tidak ditemukan — muat ulang halaman, lalu ajukan lagi.';
  end if;
  if lo.status <> 'aktif' then
    raise exception 'LAMARAN_CLOSED: Lowongan tidak sedang aktif — pengajuan tidak dapat diproses.';
  end if;
  if lo.buka is not null and now() < lo.buka then
    raise exception 'LAMARAN_WINDOW: Lowongan belum dibuka. Pengajuan dibuka pada %.', to_char((lo.buka at time zone 'Asia/Makassar'), 'DD Mon YYYY HH24:MI') || ' WITA';
  end if;
  if lo.deadline is not null and now() > lo.deadline then
    raise exception 'LAMARAN_WINDOW: Batas waktu pengajuan lowongan ini telah berlalu (%).', to_char((lo.deadline at time zone 'Asia/Makassar'), 'DD Mon YYYY HH24:MI') || ' WITA';
  end if;
  if lo.periode_id is not null then
    select count(*) into n from lamaran l join lowongan lo2 on lo2.id = l.lowongan_id
      where l.pelamar_id = new.pelamar_id and lo2.periode_id = lo.periode_id and l.id <> new.id;
    if n > 0 then
      select l.id, lo2.jabatan, lo2.kode into sebelumnya from lamaran l join lowongan lo2 on lo2.id = l.lowongan_id
        where l.pelamar_id = new.pelamar_id and lo2.periode_id = lo.periode_id and l.id <> new.id limit 1;
      raise exception 'LAMARAN_LIMIT: Anda sudah mengajukan lamaran pada periode rekrutmen ini. Setiap pelamar hanya diperbolehkan memilih satu jenis formasi dalam satu periode.% (%)',
        coalesce(' Lamaran Anda: ' || sebelumnya.id || ' — ' || sebelumnya.jabatan || coalesce(' (' || sebelumnya.kode || ')', ''), ''), '';
    end if;
  end if;
  -- v1.13.0 PENGESAHAN PENGAJUAN (parity sql.js): lamaran segar oleh pelamar
  -- (created_at < 15 menit) → submitted_at + snapshot biodata tercatat server.
  begin
    fresh := coalesce(extract(epoch from (now() - new.created_at)) < 900, false);
    if fresh and sirek_has_role('pelamar') and new.pelamar_id = sirek_app_id() then
      select * into pr from profiles where user_id = new.pelamar_id;
      snap := jsonb_build_object(
        'profile', case when pr.user_id is null then null else to_jsonb(pr) end,
        'pengajuan', json_build_object('id', new.id, 'lowongan_id', new.lowongan_id, 'stage', new.stage, 'berkas', new.berkas),
        'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
      new.submitted_at := now();
      new.snapshot := snap;
      insert into application_status_history (lamaran_id, from_stage, to_stage, changed_by, role, note)
      values (new.id, null, new.stage, new.pelamar_id, 'pelamar', 'Pengajuan disahkan — waktu & snapshot biodata tercatat di database');
    end if;
  end;
  return new;
end $fn$ language plpgsql security definer set search_path = public, extensions;
do $$ begin drop trigger if exists trg_sirek_guard_lamaran on lamaran;
create trigger trg_sirek_guard_lamaran before insert on lamaran for each row execute function sirek_guard_lamaran_insert();
exception when others then null; end $$;

-- B3. Guard penyimpanan biodata (validateProfileWrite): format nilai +
--     anti-hapus kolom wajib yang sudah terisi + IPK per baris.
create or replace function sirek_guard_profiles_write() returns trigger as $fn$
declare r jsonb; old_row profiles;
begin
  -- Konteks tanpa sesi login (SQL Editor / alat migrasi) = operasi server-side
  if sirek_auth_uid() is null then return new; end if;
  if sirek_has_role('superadmin') then return new; end if;      -- admin bebas memperbaiki
  if new.user_id <> sirek_app_id() then
    raise exception 'PROFILE_VALIDATION: Anda hanya dapat menyimpan biodata milik akun Anda sendiri.';
  end if;
  if new.nik is not null and new.nik <> '' and new.nik !~ '^\d{16}$' then
    raise exception 'PROFILE_VALIDATION: NIK harus 16 digit angka.';
  end if;
  if new.gender is not null and new.gender <> '' and new.gender not in ('L','P') then
    raise exception 'PROFILE_VALIDATION: Jenis kelamin tidak valid.';
  end if;
  if new.tgl_lahir is not null and new.tgl_lahir::text !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'PROFILE_VALIDATION: Format Tanggal Lahir tidak valid.';
  end if;
  if new.tinggi is not null and (new.tinggi < 100 or new.tinggi > 220) then
    raise exception 'PROFILE_VALIDATION: Tinggi badan harus berupa angka yang wajar (100-220).';
  end if;
  if new.berat is not null and (new.berat < 30 or new.berat > 200) then
    raise exception 'PROFILE_VALIDATION: Berat badan harus berupa angka yang wajar (30-200).';
  end if;
  if new.phone is not null and new.phone <> '' and (regexp_replace(new.phone, '\D', '', 'g') is null or length(regexp_replace(new.phone, '\D', '', 'g')) < 9) then
    raise exception 'PROFILE_VALIDATION: Nomor WhatsApp tidak valid.';
  end if;
  for r in select * from jsonb_array_elements(coalesce(new.pendidikan, '[]'::jsonb)) loop
    if r->>'institusi' is not null and btrim(r->>'institusi') <> '' then
      declare ipk numeric;
      begin
        begin ipk := (r->>'ipk')::numeric; exception when others then ipk := null; end;
        if ipk is null or ipk < 0 or ipk > 4 then
          raise exception 'PROFILE_VALIDATION: Format IPK tidak valid — contoh penulisan yang benar: 3,25 (skala 0,00-4,00).';
        end if;
        if ipk < 3 then
          raise exception 'PROFILE_VALIDATION: Maaf, pengajuan tidak dapat dilanjutkan karena IPK minimal yang dipersyaratkan adalah 3,00.';
        end if;
      end;
    end if;
  end loop;
  -- anti-hapus diam-diam (kolom wajib yang sudah terisi tidak boleh dikosongkan)
  select * into old_row from profiles where user_id = new.user_id;
  if found then
    if coalesce(old_row.nik,'') <> '' and (new.nik is null or new.nik = '') then
      raise exception 'PROFILE_VALIDATION: Penyimpanan ditolak: kolom wajib NIK tidak boleh dikosongkan. Muat ulang halaman, pastikan kolom terisi, lalu simpan lagi.';
    end if;
    if coalesce(old_row.phone,'') <> '' and (new.phone is null or new.phone = '') then
      raise exception 'PROFILE_VALIDATION: Penyimpanan ditolak: kolom wajib No. WhatsApp tidak boleh dikosongkan. Muat ulang halaman, pastikan kolom terisi, lalu simpan lagi.';
    end if;
    if jsonb_array_length(coalesce(old_row.pendidikan,'[]'::jsonb)) > 0 and jsonb_array_length(coalesce(new.pendidikan,'[]'::jsonb)) = 0 then
      raise exception 'PROFILE_VALIDATION: Penyimpanan ditolak: Riwayat Pendidikan tidak boleh dikosongkan. Muat ulang halaman, lalu simpan lagi.';
    end if;
  end if;
  return new;
end $fn$ language plpgsql security definer set search_path = public, extensions;
do $$ begin drop trigger if exists trg_sirek_guard_profiles on profiles;
create trigger trg_sirek_guard_profiles before insert or update on profiles for each row execute function sirek_guard_profiles_write();
exception when others then null; end $$;

-- B4. Guard penulisan users langsung lewat tabel:
--     - kolom roles/units hanya Superadmin (anti-eskalasi v1.4.0/v1.9.0)
--     - owner hanya boleh menyentuh barisnya (RLS) dan hanya kolom foto
--       (kolom lain di-revoke — lihat 03-rls-policies.sql)
create or replace function sirek_guard_users_write() returns trigger as $fn$
begin
  -- Konteks tanpa sesi login (SQL Editor, alat migrasi, service role) = operasi
  -- administratif server-side → diteruskan. Klien tanpa sesi tidak dapat
  -- menulis lewat API (tanpa grant/RLS), jadi bypass ini aman.
  if sirek_auth_uid() is null then return new; end if;
  if sirek_is_superadmin() then return new; end if;
  if new.id <> sirek_app_id() then
    raise exception 'USERS_WRITE_FORBIDDEN: Perubahan akun hanya dapat dilakukan melalui menu Profil dan Registrasi resmi.';
  end if;
  if tg_op = 'UPDATE' then
    if new.roles is distinct from old.roles then
      raise exception 'ROLES_FORBIDDEN: Hanya Superadmin yang dapat menetapkan role pengguna.';
    end if;
    if new.units is distinct from old.units then
      raise exception 'UNITS_FORBIDDEN: Hanya Superadmin yang dapat menetapkan unit/penempatan pengguna.';
    end if;
    if new.role is distinct from old.role or new.email is distinct from old.email
       or new.name is distinct from old.name or new.active is distinct from old.active then
      raise exception 'USERS_WRITE_FORBIDDEN: Perubahan akun hanya dapat dilakukan melalui menu Profil dan Registrasi resmi.';
    end if;
  end if;
  if new.roles is null or jsonb_typeof(new.roles) <> 'array' then
    new.roles := to_jsonb(array[new.role]::text[]);
  end if;
  declare rs text[];
  begin
    select array_agg(x) into rs from jsonb_array_elements_text(new.roles) x;
    if rs is null or array_length(rs,1) is null or array_length(rs,1) > 3
       or exists (select 1 from unnest(rs) x where x not in ('pelamar','operator','penguji','wawancara','kapdus','superadmin'))
       or (select count(distinct x) from unnest(rs) x) <> array_length(rs,1) then
      raise exception 'ROLES_INVALID: Kombinasi role tidak valid — maksimal 3 role per pengguna dan hanya role resmi yang diperbolehkan.';
    end if;
    -- INSERT oleh pemegang sesi non-superadmin hanya boleh ber-role pelamar
    -- (registrasi mandiri); UPDATE dengan role tetap sudah ditolak di atas.
    if tg_op = 'INSERT' and rs <> array['pelamar'] then
      raise exception 'ROLES_FORBIDDEN: Hanya Superadmin yang dapat menetapkan role pengguna.';
    end if;
  end;
  return new;
end $fn$ language plpgsql security definer set search_path = public, extensions;
do $$ begin drop trigger if exists trg_sirek_guard_users on users;
create trigger trg_sirek_guard_users before insert or update on users for each row execute function sirek_guard_users_write();
exception when others then null; end $$;

-- B5. Guard notifikasi (validateNotifWrite): pelamar hanya boleh mengirim
--     ke dirinya sendiri ATAU ke akun staf (alur sah).
create or replace function sirek_guard_notif_write() returns trigger as $fn$
declare target_role text; target_roles jsonb; ok boolean;
begin
  if sirek_is_superadmin() then return new; end if;
  if length(new.id) > 80 or length(coalesce(new.title,'')) > 200 or length(coalesce(new.body,'')) > 1000 then
    raise exception 'NOTIF_VALIDATION: Isi notifikasi terlalu panjang.';
  end if;
  if new.link is not null and new.link !~ '^#/([a-z0-9\-/]*)$' then
    raise exception 'NOTIF_VALIDATION: Tautan notifikasi tidak valid.';
  end if;
  if new.type not in ('info','ok','warn','dan','err') then
    raise exception 'NOTIF_VALIDATION: Jenis notifikasi tidak dikenal.';
  end if;
  if new.user_id is null then
    raise exception 'NOTIF_VALIDATION: Notifikasi harus melekat pada pengguna.';
  end if;
  if sirek_has_role('pelamar') and not (sirek_has_role('operator') or sirek_has_role('penguji') or sirek_has_role('wawancara') or sirek_has_role('kapdus')) then
    if new.user_id = sirek_app_id() then return new; end if;
    select role, roles into target_role, target_roles from users where id = new.user_id;
    ok := false;
    if target_role in ('operator','penguji','wawancara','kapdus') then ok := true; end if;
    if not ok and target_roles is not null then
      ok := exists (select 1 from jsonb_array_elements_text(target_roles) x
                    where x::text in ('operator','penguji','wawancara','kapdus'));
    end if;
    if not ok then
      raise exception 'NOTIF_VALIDATION: Penerima notifikasi tidak valid.';
    end if;
  end if;
  return new;
end $fn$ language plpgsql security definer set search_path = public, extensions;
do $$ begin drop trigger if exists trg_sirek_guard_notifs on notifs;
create trigger trg_sirek_guard_notifs before insert or update on notifs for each row execute function sirek_guard_notif_write();
exception when others then null; end $$;

-- B6. Guard audit (validateAuditWrite): pelamar hanya jejak miliknya.
create or replace function sirek_guard_audit_write() returns trigger as $fn$
begin
  if sirek_is_superadmin() then return new; end if;
  if length(coalesce(new.action,'')) > 60 or length(coalesce(new.target,'')) > 120
     or length(coalesce(new.detail,'')) > 400 or length(coalesce(new.user_name,'')) > 120 then
    raise exception 'AUDIT_VALIDATION: Isi jejak audit terlalu panjang.';
  end if;
  if sirek_has_role('pelamar') and not (sirek_has_role('operator') or sirek_has_role('penguji') or sirek_has_role('wawancara') or sirek_has_role('kapdus')) then
    if new.user_id = sirek_app_id() and (new.role = 'pelamar' or new.role = 'system') then return new; end if;
    if lower(coalesce(new.user_id,'')) = 'system' and lower(coalesce(new.role,'')) = 'system' then return new; end if;
    raise exception 'AUDIT_VALIDATION: Jejak audit harus atas nama akun Anda sendiri.';
  end if;
  return new;
end $fn$ language plpgsql security definer set search_path = public, extensions;
do $$ begin drop trigger if exists trg_sirek_guard_audit on audit;
create trigger trg_sirek_guard_audit before insert or update on audit for each row execute function sirek_guard_audit_write();
exception when others then null; end $$;

-- B7. Guard counter (validateCounterWrite): hanya 'lam', integer wajar.
--     FIX AUDIT 14 Des 2026: non-superadmin kini juga WAJIB menaikkan nilai
--     (monotonic) saat UPDATE — sebelumnya policy counters_write using(true)
--     membolehkan siapa pun MENGATUR ULANG counter 'lam' (mis. ke 0), yang
--     menghasilkan nomor lamaran L-xxxx duplikat di seluruh sistem.
create or replace function sirek_guard_counter_write() returns trigger as $fn$
begin
  if sirek_is_superadmin() then return new; end if;
  if new.key <> 'lam' then
    raise exception 'COUNTER_VALIDATION: Counter tidak dikenal.';
  end if;
  if new.value < 0 or new.value > 1000000 then
    raise exception 'COUNTER_VALIDATION: Nilai counter tidak valid.';
  end if;
  if tg_op = 'UPDATE' and new.value <= old.value then
    raise exception 'COUNTER_VALIDATION: Counter nomor lamaran hanya boleh bertambah.';
  end if;
  return new;
end $fn$ language plpgsql security definer set search_path = public, extensions;
do $$ begin drop trigger if exists trg_sirek_guard_counters on counters;
create trigger trg_sirek_guard_counters before insert or update on counters for each row execute function sirek_guard_counter_write();
exception when others then null; end $$;

-- B8. Guard lowongan (validateLowonganWrite): kode unik + prof_kode anggota master.
create or replace function sirek_guard_lowongan_write() returns trigger as $fn$
declare cnt int;
begin
  if sirek_is_superadmin() then
    if exists (select 1 from lowongan where lower(kode) = lower(new.kode) and id <> new.id) then
      raise exception 'LOWONGAN_KODE_DUPLICATE: Kode lowongan "%" sudah dipakai oleh lowongan lain. Setiap jenis lowongan wajib memiliki satu kode unik.', new.kode;
    end if;
    if new.prof_kode is not null and btrim(new.prof_kode) <> '' then
      select count(*) into cnt from formasi_master where lower(kode) = lower(btrim(new.prof_kode));
      if cnt = 0 and new.prof_kode not in ('SPOG','SPB','SPPK','SPRAD','SPAN','SPA','SPPD','SPN','DRU','DRG','PRW-P','PRW-V','BDN-P','APT','ELM','PSI-K','FTR','GIZ','RMIK') then
        raise exception 'SOAL_PROF_KODE_INVALID: Kode profesi "%" tidak dikenal. Gunakan kode dari master formasi (Kelola Lowongan → Master Posisi/Jabatan) atau kosongkan.', new.prof_kode;
      end if;
      new.prof_kode := upper(btrim(new.prof_kode));
    end if;
  end if;
  return new;
end $fn$ language plpgsql security definer set search_path = public, extensions;
do $$ begin drop trigger if exists trg_sirek_guard_lowongan on lowongan;
create trigger trg_sirek_guard_lowongan before insert or update on lowongan for each row execute function sirek_guard_lowongan_write();
exception when others then null; end $$;

-- B9. Guard master formasi (validateFormasiWrite).
create or replace function sirek_guard_formasi_write() returns trigger as $fn$
declare n1 int; n2 int;
begin
  if sirek_is_superadmin() then
    if length(btrim(new.nama)) < 2 or length(btrim(new.nama)) > 120 then
      raise exception 'FORBIDDEN_FORMASI: Nama posisi/jabatan wajib 2-120 karakter.';
    end if;
    if btrim(new.kode) !~ '^[A-Z0-9][A-Z0-9-]{0,15}$' then
      raise exception 'FORBIDDEN_FORMASI: Kode formasi wajib 1-16 karakter huruf/angka/tanda hubung (contoh: SPI, PRW-P).';
    end if;
    select count(*) into n1 from formasi_master where lower(kode) = lower(new.kode) and id <> new.id;
    if n1 > 0 then
      raise exception 'FORBIDDEN_FORMASI: Kode formasi "%" sudah dipakai posisi/jabatan lain. Gunakan kode yang berbeda.', upper(btrim(new.kode));
    end if;
    select count(*) into n2 from formasi_master where lower(nama) = lower(btrim(new.nama)) and id <> new.id;
    if n2 > 0 then
      raise exception 'FORBIDDEN_FORMASI: Nama posisi/jabatan sudah tercatat di master (hindari duplikasi).';
    end if;
    new.kode := upper(btrim(new.kode));
    new.nama := btrim(new.nama);
  end if;
  return new;
end $fn$ language plpgsql security definer set search_path = public, extensions;
do $$ begin drop trigger if exists trg_sirek_guard_formasi on formasi_master;
create trigger trg_sirek_guard_formasi before insert or update on formasi_master for each row execute function sirek_guard_formasi_write();
exception when others then null; end $$;
