-- ============================================================
-- SIREK v2 — RPC AUTENTIKASI, AKUN & AUDIT (Supabase Auth bridge)
-- Jalankan SETELAH 02-functions.sql. Idempotent.
-- ------------------------------------------------------------------
-- Auth kata sandi penuh milik Supabase Auth (auth.users, bcrypt via pgcrypto
-- crypt/gen_salt). Fungsi SECURITY DEFINER di sini hanya menjembatani:
--   - registrasi mandiri pelamar — ATOMIK, langsung aktif tanpa verifikasi
--     email dan tanpa persetujuan superadmin (sirek_daftar_pelamar)
--   - pembuatan akun staf oleh Superadmin (tanpa service key di frontend)
--   - reset/verifikasi kata sandi (parity /api/pass, /api/reset, forgot)
--   - pencabutan sesi (auth.refresh_tokens) — parity bumpSessionVer
-- Catatan: seluruh fungsi memakai search_path = public, extensions agar
-- pgcrypto (crypt, gen_salt, gen_random_bytes, digest) selalu terlihat
-- — mencegah error 42883 "function gen_random_bytes does not exist".
-- ============================================================

-- Audit berantai hash (parity auditSrv — src='server')
create or replace function sirek_log_event(p_action text, p_target text default null, p_detail text default null) returns void as $fn$
declare row_id text; ts_now timestamptz; uname text; uid text; urole text; prev_hash text; payload text; row_hash text;
begin
  select id, name, role into uid, uname, urole from sirek_app_user() limit 1;
  uid := coalesce(uid, 'system');
  uname := coalesce(uname, '-');
  urole := coalesce(urole, 'server');
  row_id := 'srv-' || replace(encode(gen_random_bytes(10), 'base64'), '+', '_') || replace(encode(gen_random_bytes(2), 'base64'), '/', '_');
  select a.row_hash into prev_hash from audit a where a.src = 'server' and a.row_hash is not null order by a.ts desc, a.id desc limit 1;
  payload := row_id || '|' || coalesce(uid, 'system') || '|' || uname || '|' || urole || '|' || p_action || '|' || coalesce(p_target, '') || '|' || coalesce(p_detail, '');
  row_hash := encode(digest(coalesce(prev_hash, '') || '|' || payload, 'sha256'), 'hex');
  insert into audit (id, ts, user_id, user_name, role, action, target, detail, src, prev_hash, row_hash)
  values (row_id, now(), uid, uname, urole, p_action, p_target, p_detail, 'server', prev_hash, row_hash);
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Pasca-login sukses: catat waktu & jejak LOGIN_OK (parity /api/login)
create or replace function sirek_after_login() returns void as $fn$
declare au users;
begin
  select * into au from sirek_app_user();
  if au.id is null then return; end if;
  update users set last_login_at = now() where id = au.id;
  perform sirek_log_event('LOGIN_OK', au.email, 'Login berhasil (Supabase Auth)');
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Registrasi mandiri pelamar — ATOMIK & LANGSUNG AKTIF
-- (tanpa verifikasi email, tanpa persetujuan superadmin):
--   SATU transaksi membuat auth.users (email_confirmed_at langsung terisi —
--   status terkonfirmasi apa pun setelan "Confirm email" di dashboard) +
--   auth.identities + users (role DIPAKSA 'pelamar' — tidak ada parameter
--   role dari pemanggil) + profiles. Kegagalan langkah mana pun menggugurkan
--   SEMUanya, sehingga mustahil terjadi akun Auth aktif tanpa profil.
--   Anti duplikasi: email ditolak bila sudah ada di users maupun auth.users
--   (termasuk baris legacy belum ber-auth_uid — registrasi tidak mengambil
--   alih akun lama karena tanpa verifikasi email).
create or replace function sirek_daftar_pelamar(p_name text, p_email text, p_pass text, p_phone text default '') returns jsonb as $fn$
declare au uuid; new_id text; u users;
        v_ins_provider boolean; v_ins_email boolean;
begin
  p_name  := btrim(coalesce(p_name, ''));
  p_email := lower(btrim(coalesce(p_email, '')));
  p_phone := btrim(coalesce(p_phone, ''));
  -- Validasi server-side (parity form registrasi)
  if length(p_name) < 3 or length(p_name) > 120 then
    raise exception 'VALIDASI: Nama minimal 3 karakter (maksimal 120).';
  end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 160 then
    raise exception 'VALIDASI: Format email tidak valid.';
  end if;
  if length(coalesce(p_pass, '')) < 8 or length(p_pass) > 128 then
    raise exception 'VALIDASI: Kata sandi minimal 8 karakter (maksimal 128).';
  end if;
  if p_phone <> '' and length(regexp_replace(p_phone, '\D', '', 'g')) < 9 then
    raise exception 'VALIDASI: Nomor WhatsApp tidak valid.';
  end if;
  if exists (select 1 from users where lower(email) = p_email) then
    raise exception '409: Email sudah terdaftar — silakan masuk dengan akun tersebut.';
  end if;
  if exists (select 1 from auth.users where lower(email) = p_email) then
    raise exception '409: Email sudah terdaftar — silakan masuk dengan akun tersebut.';
  end if;
  -- Supabase Auth: akun baru LANGSUNG terkonfirmasi + bcrypt server-side
  au := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token,
                          email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', au, 'authenticated', 'authenticated', p_email,
          crypt(p_pass, gen_salt('bf', 10)), now(),
          '{"provider":"email","providers":["email"]}'::jsonb,
          json_build_object('name', p_name, 'phone', p_phone)::jsonb,
          now(), now(), '', '', '', '');
  -- auth.identities adaptif (kolom generated tidak di-INSERT — fix 428C9)
  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'provider' and is_generated <> 'ALWAYS') into v_ins_provider;
  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'email' and is_generated <> 'ALWAYS') into v_ins_email;
  if v_ins_provider and v_ins_email then
    insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider, email)
    values (au, au, au::text, json_build_object('sub', au::text, 'email', p_email, 'email_verified', true), now(), now(), now(), 'email', p_email);
  elsif v_ins_provider then
    insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider)
    values (au, au, au::text, json_build_object('sub', au::text, 'email', p_email, 'email_verified', true), now(), now(), now(), 'email');
  elsif v_ins_email then
    insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, email)
    values (au, au, au::text, json_build_object('sub', au::text, 'email', p_email, 'email_verified', true), now(), now(), now(), p_email);
  else
    insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at)
    values (au, au, au::text, json_build_object('sub', au::text, 'email', p_email, 'email_verified', true), now(), now(), now());
  end if;
  -- Akun aplikasi + profil pelamar kosong siap diisi
  new_id := 'u-' || substr(replace(encode(gen_random_bytes(6), 'base64'), '+', ''), 1, 10);
  insert into users (id, auth_uid, name, email, role, active, foto, created_at, roles)
  values (new_id, au, p_name, p_email, 'pelamar', true, null, now(), '["pelamar"]'::jsonb)
  returning * into u;
  insert into profiles (user_id, phone, pendidikan, pengalaman, org)
  values (new_id, nullif(p_phone, ''), '[]'::jsonb, '[]'::jsonb, '[]'::jsonb);
  perform sirek_log_event('REGISTER', p_email, 'Registrasi mandiri pelamar — akun langsung aktif (tanpa verifikasi email / persetujuan)');
  return json_build_object('id', u.id, 'name', u.name, 'email', u.email, 'role', u.role,
    'roles', to_jsonb(array['pelamar']::text[]), 'active', u.active,
    'createdAt', extract(epoch from u.created_at) * 1000);
end $fn$ language plpgsql security definer set search_path = public, extensions;

drop function if exists sirek_register_profile(text, text);

-- Verifikasi kata sandi lama (parity /api/pass sebelum updateUser)
create or replace function sirek_verify_pass(p_pass text) returns boolean as $fn$
declare au uuid := sirek_auth_uid(); stored text;
begin
  if au is null then return false; end if;
  select encrypted_password into stored from auth.users where id = au;
  return stored is not null and crypt(p_pass, stored) = stored;
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Cabut seluruh refresh token pengguna (parity bumpSessionVer)
-- FIX 42883: tipe kolom auth.refresh_tokens.user_id TIDAK selalu uuid pada sebagian
-- project (terdeteksi character varying) — perbandingan uuid = varchar memicu
-- "operator does not exist". Deteksi tipe dulu; jalur cepat uuid tetap memakai
-- perbandingan langsung (memakai index), tipe lain memakai cast dinamis.
create or replace function sirek_revoke_sessions(p_auth_uid uuid) returns void as $fn$
declare v_rt_tipe text;
begin
  if p_auth_uid is null then return; end if;
  select data_type into v_rt_tipe from information_schema.columns
    where table_schema = 'auth' and table_name = 'refresh_tokens' and column_name = 'user_id';
  if v_rt_tipe is null then return; end if;  -- tabel/kolom tidak ada — tidak ada yang dicabut
  if v_rt_tipe = 'uuid' then
    delete from auth.refresh_tokens where user_id = p_auth_uid;
  else
    execute format('delete from auth.refresh_tokens where user_id = %L::%s', p_auth_uid::text, v_rt_tipe);
  end if;
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Pembuatan akun oleh Superadmin (parity /api/user — hash di server)
create or replace function sirek_admin_create_user(p_id text, p_name text, p_email text, p_pass text, p_active boolean default true, p_roles jsonb default '["pelamar"]'::jsonb, p_phone text default '') returns jsonb as $fn$
declare rs text[]; au uuid; u users; primary_role text;
        v_ins_provider boolean; v_ins_email boolean;
begin
  if not sirek_is_superadmin() then
    raise exception 'FORBIDDEN: Pembuatan akun hanya dapat dilakukan oleh Superadmin.';
  end if;
  if p_id !~ '^u-[0-9a-z]{4,24}$' then raise exception 'ID pengguna tidak valid.'; end if;
  if length(coalesce(p_name,'')) < 3 or length(p_name) > 120 then raise exception 'Nama minimal 3 karakter (maksimal 120).'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 160 then raise exception 'Format email tidak valid.'; end if;
  if length(p_pass) < 8 or length(p_pass) > 128 then raise exception 'Kata sandi minimal 8 karakter (maksimal 128).'; end if;
  select array_agg(x) into rs from jsonb_array_elements_text(p_roles) x;
  if rs is null or array_length(rs,1) < 1 or array_length(rs,1) > 3
     or (select count(distinct x) from unnest(rs) x) <> array_length(rs,1)
     or exists (select 1 from unnest(rs) x where x not in ('pelamar','operator','penguji','wawancara','kapdus','superadmin')) then
    raise exception 'ROLES_INVALID: Kombinasi role tidak valid — maksimal 3 role per pengguna dan hanya role resmi yang diperbolehkan.';
  end if;
  primary_role := rs[1];
  if exists (select 1 from users where lower(email) = lower(p_email)) then
    raise exception '409: Email sudah terdaftar — silakan masuk dengan akun tersebut.';
  end if;
  if exists (select 1 from users where id = p_id) then
    raise exception '409: ID pengguna sudah dipakai.';
  end if;
  au := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token,
                          email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', au, 'authenticated', 'authenticated', lower(p_email),
          crypt(p_pass, gen_salt('bf', 10)), now(),
          '{"provider":"email","providers":["email"]}'::jsonb,
          json_build_object('name', p_name, 'phone', p_phone)::jsonb,
          now(), now(), '', '', '', '')
  returning id into au;
  -- auth.identities adaptif (kolom generated tidak di-INSERT — fix 428C9)
  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'provider' and is_generated <> 'ALWAYS') into v_ins_provider;
  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'email' and is_generated <> 'ALWAYS') into v_ins_email;
  if v_ins_provider and v_ins_email then
    insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider, email)
    values (au, au, au::text, json_build_object('sub', au::text, 'email', lower(p_email), 'email_verified', true), now(), now(), now(), 'email', lower(p_email));
  elsif v_ins_provider then
    insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider)
    values (au, au, au::text, json_build_object('sub', au::text, 'email', lower(p_email), 'email_verified', true), now(), now(), now(), 'email');
  elsif v_ins_email then
    insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, email)
    values (au, au, au::text, json_build_object('sub', au::text, 'email', lower(p_email), 'email_verified', true), now(), now(), now(), lower(p_email));
  else
    insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at)
    values (au, au, au::text, json_build_object('sub', au::text, 'email', lower(p_email), 'email_verified', true), now(), now(), now());
  end if;
  insert into users (id, auth_uid, name, email, role, active, foto, created_at, roles)
  values (p_id, au, p_name, lower(p_email), primary_role, p_active, null, now(), p_roles)
  returning * into u;
  if 'pelamar' = any(rs) then
    insert into profiles (user_id, phone, pendidikan, pengalaman, org)
    values (p_id, nullif(btrim(p_phone), ''), '[]'::jsonb, '[]'::jsonb, '[]'::jsonb)
    on conflict (user_id) do nothing;
  end if;
  perform sirek_log_event('AKUN_BARU_ADMIN', lower(p_email), 'Akun dibuat oleh Superadmin — role: ' || array_to_string(rs, ', ') || ' (bcrypt server-side)');
  return json_build_object('ok', true, 'id', u.id, 'name', u.name, 'email', u.email, 'role', u.role,
    'roles', u.roles, 'active', u.active, 'created_at', u.created_at);
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Reset sandi oleh Superadmin (parity /api/pass target uid) — sesi lama dicabut
create or replace function sirek_admin_reset_pass(p_uid text, p_pass text) returns jsonb as $fn$
declare au uuid; umail text;
begin
  if not sirek_is_superadmin() then
    raise exception 'FORBIDDEN: Reset kata sandi hanya dapat dilakukan oleh Superadmin.';
  end if;
  if length(p_pass) < 8 or length(p_pass) > 128 then raise exception 'Kata sandi minimal 8 karakter (maksimal 128).'; end if;
  select auth_uid, email into au, umail from users where id = p_uid;
  if au is null then raise exception 'NO_USER: Pengguna tidak ditemukan.'; end if;
  update auth.users set encrypted_password = crypt(p_pass, gen_salt('bf', 10)), updated_at = now() where id = au;
  perform sirek_revoke_sessions(au);
  update users set reset_token = null, reset_expires = null where id = p_uid;
  perform sirek_log_event('RESET_SANDI_ADMIN', p_uid, 'Kata sandi direset oleh Superadmin — seluruh sesi lama pengguna ditutup');
  return json_build_object('ok', true, 'revoked', true);
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Pembaruan akun oleh Superadmin via kelola pengguna (nama/role/units/aktif/foto)
-- FIX AUDIT 14 Des 2026: perubahan email kini DISINKRONKAN ke Supabase Auth
-- (auth.users.email + auth.identities email). Sebelumnya hanya users.email
-- yang berubah, sehingga login tetap memakai email lama dan baris users
-- menampilkan email yang tidak pernah bisa dipakai masuk.
create or replace function sirek_user_admin_upsert(p_row jsonb) returns jsonb as $fn$
declare u users; rs text[]; cur_rs jsonb; au uuid; new_email text; old_email text;
        v_idata jsonb; v_ins_provider boolean; v_ins_email boolean;
begin
  if not sirek_is_superadmin() then
    raise exception 'USERS_WRITE_FORBIDDEN: Perubahan akun hanya dapat dilakukan melalui menu Profil dan Registrasi resmi.';
  end if;
  -- Pembaruan parsial: tanpa roles pada payload → pertahankan role eksisting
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
    -- Email baru tidak boleh sudah dipakai akun lain di users maupun auth.users
    if exists (select 1 from users where lower(email) = new_email and id <> p_row->>'id')
       or exists (select 1 from auth.users where lower(email) = new_email and id <> (select auth_uid from users where id = p_row->>'id')) then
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
  -- Sinkronkan perubahan email ke akun Auth (identitas login ikut berubah)
  if new_email is distinct from old_email then
    select auth_uid into au from users where id = u.id;
    if au is not null then
      update auth.users set email = new_email, updated_at = now() where id = au;
      -- auth.identities.email dapat berupa kolom GENERATED (Supabase baru):
      -- identifikasi dulu; bila generated, identity_data yang diubah.
      select exists (select 1 from information_schema.columns
                     where table_schema = 'auth' and table_name = 'identities'
                       and column_name = 'email' and is_generated = 'ALWAYS') into v_ins_email;
      if v_ins_email then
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

-- Penerbitan token pemulihan sandi (parity /api/forgot-request — Superadmin)
create or replace function sirek_admin_issue_reset(p_email text) returns jsonb as $fn$
declare u users; raw_token text;
begin
  if not sirek_is_superadmin() then
    raise exception 'FORBIDDEN: Hanya Superadmin yang dapat menerbitkan token pemulihan sandi.';
  end if;
  select * into u from users where lower(email) = lower(btrim(p_email));
  if not found then raise exception 'NO_USER: Akun dengan email tersebut tidak ditemukan.'; end if;
  if not u.active then raise exception 'INACTIVE: Akun sedang nonaktif — aktifkan akun sebelum reset sandi.'; end if;
  raw_token := encode(gen_random_bytes(32), 'hex');
  update users set reset_token = encode(digest(raw_token, 'sha256'), 'hex'), reset_expires = now() + interval '15 minutes' where id = u.id;
  perform sirek_log_event('RESET_TOKEN_ISSUED', u.email, 'Token pemulihan sandi diterbitkan (hash tersimpan, TTL 15 menit, sekali pakai)');
  return json_build_object('ok', true, 'email', u.email, 'ttlMinutes', 15, 'token', raw_token);
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Pemakaian token pemulihan di halaman publik #/reset (parity /api/reset)
create or replace function sirek_reset_pass(p_token text, p_pass text) returns jsonb as $fn$
declare u users; au uuid;
begin
  if length(p_pass) < 8 or length(p_pass) > 72 then
    raise exception 'BAD_REQUEST: Tautan pemulihan tidak valid atau kata sandi baru tidak memenuhi syarat (minimal 8 karakter).';
  end if;
  select * into u from users where reset_token = encode(digest(btrim(p_token), 'sha256'), 'hex');
  if not found then
    raise exception 'BAD_TOKEN: Tautan pemulihan tidak valid atau sudah digunakan. Minta token baru kepada Superadmin.';
  end if;
  if not u.active or u.reset_expires is null or now() > u.reset_expires then
    raise exception 'EXPIRED_TOKEN: Tautan pemulihan telah kedaluwarsa. Minta token baru kepada Superadmin.';
  end if;
  select auth_uid into au from users where id = u.id;
  update auth.users set encrypted_password = crypt(p_pass, gen_salt('bf', 10)), updated_at = now() where id = au;
  perform sirek_revoke_sessions(au);
  update users set reset_token = null, reset_expires = null, sess_ver = sess_ver + 1 where id = u.id;
  perform sirek_log_event('RESET_OK', u.email, 'Kata sandi diatur ulang via token sekali pakai — seluruh sesi lama dicabut');
  return json_build_object('ok', true, 'message', 'Kata sandi berhasil diatur ulang. Silakan masuk dengan kata sandi baru Anda.');
end $fn$ language plpgsql security definer set search_path = public, extensions;
