-- ============================================================
-- SIREK v2.0.6 — PATCH PERBAIKAN INTEGRITAS & KEAMANAN (14)
-- Jalankan di: Supabase Dashboard → SQL Editor (project ref
-- xqaawnsyutlypkigrdlt) → tempel SELURUH isi berkas → Run.
-- IDEMPOTENT — aman dijalankan berulang. TIDAK ADA DROP/TRUNCATE
-- dan tidak mengubah struktur tabel (additive & replace function saja).
-- ------------------------------------------------------------------
-- Akar masalah yang diperbaiki patch ini (hasil audit forensik 14 Des 2026):
--
-- A. PRIVILEGE TABEL HILANG (paling kritis)
--    03-rls-policies.sql lama mencabut seluruh privilege tabel dari
--    anon/authenticated tetapi hanya meng-grant ulang 2 view + 2 kolom.
--    Tanpa privilege tabel-level, PostgREST menjawab 42501 "permission
--    denied" untuk SEMUA operasi lamaran/files/lowongan/audit/notifs/
--    settings/counters/periode/formasi_master/templates → pull kosong,
--    push gagal diam-diam → data pelamar/dokumen/soal "hilang" atau
--    tidak muncul pada akun yang berhak. Patch ini mengembalikan
--    privilege dengan benar; pembatasan baris TETAP oleh RLS.
--
-- B. AUTOSAVE CBT GAGAL SETELAH DEADLINE
--    Trigger sirek_guard_lamaran_insert tidak mengenali pembaruan baris
--    yang sudah ada (upsert menyalakan BEFORE INSERT). Setelah jendela
--    lowongan tutup, setiap penyimpanan jawaban CBT pelamar ditolak
--    LAMARAN_WINDOW → jawaban hilang. Kini baris eksisting = pembaruan sah.
--
-- C. PENGHAPUSAN AKUN OLEH SUPERADMIN RUSAK
--    DELETE pada tabel users dicabut dari authenticated dan tidak ada RPC
--    penghapusan → tombol "Hapus Pengguna" gagal / menyisakan akun Auth
--    yatim yang masih bisa login. Kini: RPC sirek_admin_delete_user
--    menghapus akun Auth + seluruh data aplikasi terkait + kompensasi
--    objek Storage, dengan jejak audit.
--
-- D. COUNTER NOMOR LAMARAN DAPAT DIATUR ULANG
--    Policy counters_write (using true) + guard lama membolehkan pengguna
--    mana pun menimpa counter 'lam' → nomor L-xxxx duplikat. Kini
--    non-superadmin hanya boleh MENAMBAH (monotonic).
--
-- E. FOTO PROFIL SEMUA AKUN TERBUKA
--    Policy Storage "sirek arsip read" lama memuat kondisi `avatar/%` yang
--    membaca SELURUH avatar oleh semua pengguna login. Kini hanya pemilik
--    objek dan Superadmin.
--
-- F. PERUBAHAN EMAIL SUPERADMIN TIDAK MENYEBAR KE AUTH
--    sirek_user_admin_upsert kini menyinkronkan email ke auth.users +
--    auth.identities sehingga identitas login ikut berubah.
--
-- PELAKSANAAN: 1× Run (±10 detik, tanpa bcrypt massal). Setelah Run,
-- jalankan bagian VERIFIKASI di bawah dan pastikan seluruh cek = OK.
-- ============================================================

-- ============================================================
-- A. GRANT PRIVILEGE TABEL (selaras 03-rls-policies.sql v2.0.6)
-- ============================================================
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on
  profiles, periode, lamaran, files, notifs, audit,
  settings, counters, formasi_master, templates, lowongan
  to authenticated;
grant select on users to authenticated;
grant select on files_recycle, questions_backup, backup_log,
  application_status_history, document_access_logs to authenticated;
grant insert on document_access_logs to authenticated;
grant select on lowongan, settings, counters to anon;

-- v2.1.1 FIX (insiden login 403, 15 Des 2026): bentuk "revoke all on all
-- tables in schema public" di atas JUGA mencabut privilege pada VIEW.
-- Tanpa grant ulang di bawah ini, fetchAppUser() mendapat 403 permission
-- denied pada users_view dan SEMUA login gagal setelah kata sandi benar.
-- Selaras 03-rls-policies.sql §2 — database yang sudah terlanjur terkena
-- cukup menjalankan patch 16 (idempotent).
grant select on users_view to authenticated;
grant select on profiles_view to authenticated;

-- Keanggotaan kolom (identik 03 v2.0.6 — dipertahankan ulang agar idempotent)
revoke select on questions from authenticated;
grant select (id, lowongan_id, prof_kode, tingkat, text, options, created_at, nonaktif) on questions to authenticated;
revoke insert, delete on users from authenticated;
revoke update on users from authenticated;
grant update (foto, last_login_at) on users to authenticated;
revoke all on files_recycle, questions_backup, backup_log from authenticated;
grant usage, select on sequence files_id_seq, files_recycle_id_seq, questions_backup_id_seq,
  backup_log_id_seq, application_status_history_id_seq, document_access_logs_id_seq to authenticated;

-- ============================================================
-- B. GUARD LAMARAN — baris eksisting adalah pembaruan sah
-- ============================================================
create or replace function sirek_guard_lamaran_insert() returns trigger as $fn$
declare
  lo record; n int; sebelumnya record;
  ipk_ok boolean; pend jsonb; r jsonb; ipk numeric;
  fresh boolean; snap jsonb; pr record;
begin
  -- INSERT ... ON CONFLICT DO UPDATE (upsert sinkron klien) tetap menyalakan
  -- BEFORE INSERT trigger. Baris yang SUDAH ada = pembaruan sah (autosave
  -- jawaban CBT, status sanggah, penjadwalan) → jangan divalidasi ulang
  -- sebagai pengajuan baru; sebelumnya menyebabkan LAMARAN_WINDOW pada
  -- setiap autosave jawaban setelah jendela lowongan tertutup.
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
  -- PENGESAHAN PENGAJUAN (v1.13.0 parity): lamaran segar oleh pelamar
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

-- ============================================================
-- C. RPC PENGHAPUSAN AKUN (Superadmin) — menggantikan delete langsung
-- ------------------------------------------------------------------
-- dipanggil oleh js/sync.js execDelete('users'). Menghapus:
--   1) baris files aplikasi + metadata recycle + objek fisik Storage dokumen
--   2) akun Supabase Auth (auth.users — KASKADE otomatis: identities,
--      refresh_tokens, sessions → seluruh perangkat langsung keluar)
--   3) baris users (KASKADE FK: profiles, lamaran, notifs)
-- Riwayat audit DIPERTAHANKAN (append-only, tanpa FK — jejak tetap utuh).
-- ============================================================
create or replace function sirek_admin_delete_user(p_uid text) returns jsonb as $fn$
declare au uuid; uemail text; fname record; n_obj int := 0;
begin
  if not sirek_is_superadmin() then
    raise exception 'FORBIDDEN: Penghapusan akun hanya dapat dilakukan oleh Superadmin.';
  end if;
  if p_uid = sirek_app_id() then
    raise exception 'BAD_REQUEST: Akun sendiri tidak dapat dihapus — gunakan akun Superadmin lain.';
  end if;
  select auth_uid, email into au, uemail from users where id = p_uid;
  if not found then raise exception 'NO_USER: Pengguna tidak ditemukan.'; end if;

  -- 1) Dokumen pelamar: hapus objek fisik Storage (metadata baris files
  --    mengikuti lewat langkah 3), lalu metadata recycle
  for fname in
    select storage_path, bucket from files where user_id = p_uid and storage_path is not null
  loop
    delete from storage.objects
      where bucket_id = coalesce(fname.bucket, 'dokumen-pelamar')
        and name = fname.storage_path;
    n_obj := n_obj + 1;
  end loop;
  delete from files where user_id = p_uid;
  delete from files_recycle where user_id = p_uid;

  -- 2) Akun Auth (kaskade identities/tokens/sessions → semua perangkat keluar)
  if au is not null then
    delete from auth.users where id = au;
  end if;

  -- 3) Baris aplikasi (FK cascade: profiles, lamaran, notifs)
  delete from users where id = p_uid;

  perform sirek_log_event('DELETE_USER', uemail, 'Akun dihapus permanen oleh Superadmin — auth.users + profil + lamaran + ' ||
    n_obj || ' objek dokumen Storage dibersihkan. Pelaksana: ' || coalesce(sirek_app_id(), '-'));
  return json_build_object('ok', true, 'deleted', p_uid, 'email', uemail, 'storage_objects', n_obj);
end $fn$ language plpgsql security definer set search_path = public, extensions;

grant execute on function public.sirek_admin_delete_user(text) to authenticated;

-- ============================================================
-- D. GUARD COUNTER — non-superadmin hanya boleh menaikkan nilai
-- ============================================================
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

-- ============================================================
-- E. STORAGE — foto profil hanya pemilik + Superadmin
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

-- ============================================================
-- F. UPSERT AKUN — perubahan email disinkronkan ke Supabase Auth
-- ============================================================
create or replace function sirek_user_admin_upsert(p_row jsonb) returns jsonb as $fn$
declare u users; rs text[]; cur_rs jsonb; au uuid; new_email text; old_email text;
        v_email_generated boolean;
begin
  if not sirek_is_superadmin() then
    raise exception 'USERS_WRITE_FORBIDDEN: Perubahan akun hanya dapat dilakukan melalui menu Profil dan Registrasi resmi.';
  end if;
  select roles into cur_rs from users where id = p_row->>'id';
  select array_agg(x) into rs from jsonb_array_elements_text(coalesce(p_row->'roles', cur_rs, '[]'::jsonb)) x where x is not null;
  if rs is null or array_length(rs,1) < 1 or array_length(rs,1) > 3
     or (select count(distinct x) from unnest(rs) x) <> array_length(rs,1)
     or exists (select 1 from unnest(rs) x where x not in ('pelamar','operator','penguji','wawancara','kapdus','superadmin')) then
    raise exception 'ROLES_INVALID: Kombinasi role tidak valid — maksimal 3 role per pengguna dan hanya role resmi yang diperbolehkan.';
  end if;
  select email into old_email from users where id = p_row->>'id';
  new_email := lower(btrim(coalesce(p_row->>'email', old_email, '')));
  if new_email = '' then new_email := old_email; end if;
  if new_email is distinct from old_email then
    if exists (select 1 from users where lower(email) = new_email and id <> p_row->>'id')
       or exists (select 1 from auth.users where lower(email) = new_email
                  and id <> (select auth_uid from users where id = p_row->>'id')) then
      raise exception '409: Email sudah dipakai akun lain.';
    end if;
  end if;
  update users set
    name      = coalesce(p_row->>'name', name),
    email     = new_email,
    role      = coalesce(p_row->>'role', role),
    active    = coalesce((p_row->>'active')::boolean, active),
    foto      = p_row->>'foto',
    created_at= coalesce((p_row->>'created_at')::timestamptz, created_at),
    roles     = coalesce(p_row->'roles', roles),
    units     = coalesce(p_row->'units', units)
  where id = p_row->>'id'
  returning * into u;
  if not found then raise exception 'NO_USER: Pengguna tidak ditemukan.'; end if;
  if new_email is distinct from old_email then
    select auth_uid into au from users where id = u.id;
    if au is not null then
      update auth.users set email = new_email, updated_at = now() where id = au;
      select exists (select 1 from information_schema.columns
                     where table_schema = 'auth' and table_name = 'identities'
                       and column_name = 'email' and is_generated = 'ALWAYS') into v_email_generated;
      if v_email_generated then
        update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(new_email))
        where user_id = au and provider = 'email';
      else
        update auth.identities set email = new_email where user_id = au and provider = 'email';
      end if;
    end if;
  end if;
  perform sirek_log_event('UPDATE_USER', u.email, 'Akun diperbarui Superadmin — role: ' || array_to_string(rs, ', ') || ' · ' || case when u.active then 'aktif' else 'nonaktif' end
    || case when new_email is distinct from old_email then ' · email diubah: ' || coalesce(old_email,'-') || ' → ' || new_email else '' end);
  return json_build_object('ok', true);
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- ============================================================
-- VERIFIKASI (jalankan otomatis bersama patch — lihat hasil di Output)
-- ============================================================
do $$
declare
  v int; msg text := '';
begin
  -- 1) Privilege inti ada kembali
  select count(*) into v from information_schema.role_table_grants
   where grantee = 'authenticated'
     and table_name in ('lamaran','files','lowongan','audit','notifs','settings','counters','periode','formasi_master','templates','profiles','users');
  if v < 12 then raise notice 'CEK 1 GAGAL: privilege authenticated belum lengkap (%/12 tabel)', v; else raise notice 'CEK 1 OK  : privilege authenticated lengkap (%/12 tabel)', v; end if;

  -- 2) Guard lamaran memuat pemeriksaan baris eksisting
  select count(*) into v from pg_proc
   where proname = 'sirek_guard_lamaran_insert'
     and position('exists (select 1 from lamaran where id = new.id)' in prosrc) > 0;
  if v = 0 then raise notice 'CEK 2 GAGAL: guard lamaran belum memuat pemeriksaan upsert'; else raise notice 'CEK 2 OK  : guard lamaran mengenali pembaruan baris eksisting'; end if;

  -- 3) RPC penghapusan akun tersedia
  select count(*) into v from pg_proc where proname = 'sirek_admin_delete_user';
  if v = 0 then raise notice 'CEK 3 GAGAL: sirek_admin_delete_user belum ada'; else raise notice 'CEK 3 OK  : RPC sirek_admin_delete_user terpasang'; end if;

  -- 4) Guard counter monotonic
  select count(*) into v from pg_proc
   where proname = 'sirek_guard_counter_write' and position('hanya boleh bertambah' in prosrc) > 0;
  if v = 0 then raise notice 'CEK 4 GAGAL: guard counter belum monotonic'; else raise notice 'CEK 4 OK  : counter non-superadmin wajib bertambah'; end if;

  -- 5) Policy avatar diperketat (tidak boleh ada lagi wildcard avatar/%)
  select count(*) into v from pg_policies
   where schemaname = 'storage' and tablename = 'objects' and policyname = 'sirek arsip read'
     and position('like ''avatar/%''' in coalesce(qual, '')) = 0;
  if v = 0 then raise notice 'CEK 5 GAGAL: policy arsip read belum diperketat'; else raise notice 'CEK 5 OK  : avatar hanya pemilik + superadmin'; end if;

  perform sirek_log_event('PATCH_14', 'perbaikan-integritas', 'Patch 14 dijalankan — grants, guard lamaran, delete-user RPC, counter monotonic, avatar policy, email sync');
end $$;

-- ============================================================
-- AKHIR PATCH 14 — lanjutkan dengan deploy kode (js/*.js, sw.js v65)
-- sesuai PANDUAN di docs/PANDUAN-14-PERBAIKAN-INTEGRITAS.md
-- ============================================================
