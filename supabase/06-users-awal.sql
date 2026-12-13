-- ============================================================
-- SIREK v2 — AKUN AWAL STAF (superadmin, operator, penguji,
-- wawancara, kapdus) — TANPA PELAMAR
-- Jalankan SETELAH 05-seed.sql di SQL Editor (Supabase Dashboard).
-- Idempotent: aman dijalankan berulang (akun yang sudah ada dilewati).
-- ------------------------------------------------------------------
-- PELAMAR TIDAK dibuat di sini. Pelamar mendaftar sendiri lewat halaman
-- Daftar → akun langsung aktif (tanpa verifikasi email / persetujuan):
-- RPC sirek_daftar_pelamar (02b-rpc-auth.sql) membuat auth.users + users +
-- profiles dalam SATU transaksi atomik.
--
-- CATATAN SCHEMA (fix error 428C9): pada Supabase baru, kolom `email` di
-- auth.identities adalah GENERATED ALWAYS AS (identity_data->>'email')
-- STORED — nilainya diisi otomatis dan TIDAK BOLEH di-INSERT eksplisit.
-- Beberapa versi juga menjadikan `provider` kolom generated. Script ini
-- mendeteksi jenis kolom lewat information_schema (sekali di awal) dan
-- hanya mengisi kolom yang boleh diisi — aman pada schema lama & baru.
--
-- SEBELUM RUN — SUNTING 2 HAL DI BAWAH INI:
--   1. Blok "DATA AKUN"  : ganti nama & email sesuai staf instansi Anda
--      (tiap baris = 1 akun; salin baris untuk menambah staf lain).
--   2. Variabel v_sandi  : GANTI sandi default sebelum dijalankan.
--
-- SETELAH RUN:
--   Bagikan email + sandi awal ke masing-masing staf, lalu minta mereka
--   login dan segera ganti sandi. Superadmin juga dapat mengganti sandi
--   siapa pun lewat menu Superadmin → Pengguna → Reset Kata Sandi.
--   AKTIFKAN 2FA/TOTP untuk superadmin bila memungkinkan.
-- ============================================================

do $$
declare
  -- >>> GANTI SANDI INI SEBELUM DIJALANKAN DI PRODUKSI <<<
  v_sandi text := 'Ganti@Sandi2026';

  au uuid;
  acct record;
  v_idata        jsonb;
  v_ins_provider boolean;
  v_ins_email    boolean;
begin
  -- ---------- DETEKSI SCHEMA auth.identities (sekali di awal) ----------
  -- v_ins_* = true hanya bila kolom ADA dan bukan kolom generated
  -- (is_generated <> 'ALWAYS'); bila generated/tidak ada → false → kolom
  -- dilewati, nilainya diisi otomatis PostgreSQL dari identity_data.
  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'provider' and is_generated <> 'ALWAYS')
    into v_ins_provider;
  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'email' and is_generated <> 'ALWAYS')
    into v_ins_email;
  -- ================== DATA AKUN (SUNTING DI SINI) ==================
  -- (id, nama, email, role)
  for acct in
    select * from (values
      ('u-sa-awal', 'Dr. Hana Wijaya, M.M.'       , 'superadmin@sirek.go.id' , 'superadmin'),
      ('u-op-awal', 'Rina Marlina'                , 'operator@sirek.go.id'   , 'operator'),
      ('u-pg-awal', 'drg. Yusuf Hakim, M.P.H.'    , 'penguji@sirek.go.id'    , 'penguji'),
      ('u-wa-awal', 'Indah Permata, M.Psi.'       , 'wawancara@sirek.go.id'  , 'wawancara'),
      ('u-kd-awal', 'dr. Bastian Nugraha'         , 'kadus@sirek.go.id'      , 'kapdus')
    ) as t(id, nama, email, role)
  loop
    -- 1) Lewati bila akun aplikasi sudah ada (email ATAU id sudah terpakai)
    if exists (select 1 from users where lower(email) = lower(acct.email)) then
      raise notice 'LEWATI  : % — email sudah terdaftar di users', acct.email;
      continue;
    end if;
    if exists (select 1 from users where id = acct.id) then
      raise notice 'LEWATI  : id % sudah terpakai di users', acct.id;
      continue;
    end if;

    -- 2) Siapkan user Supabase Auth: pakai yang sudah ada, atau buat baru
    select id into au from auth.users where lower(email) = lower(acct.email) limit 1;
    if au is null then
      au := gen_random_uuid();
      v_idata := json_build_object('sub', au::text, 'email', lower(acct.email),
                                   'email_verified', true)::jsonb;
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new)
      values ('00000000-0000-0000-0000-000000000000', au, 'authenticated', 'authenticated',
        lower(acct.email), crypt(v_sandi, gen_salt('bf', 10)), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        json_build_object('name', acct.nama)::jsonb, now(), now(), '', '', '', '');
      -- INSERT identities menyesuaikan schema: kolom generated TIDAK diisi
      -- (diisi otomatis dari identity_data oleh PostgreSQL). provider_id
      -- memakai UUID user (konvensi GoTrue = identity_data->>'sub').
      if v_ins_provider and v_ins_email then
        insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider, email)
        values (au, au, au::text, v_idata, now(), now(), now(), 'email', lower(acct.email));
      elsif v_ins_provider then
        insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider)
        values (au, au, au::text, v_idata, now(), now(), now(), 'email');
      elsif v_ins_email then
        insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, email)
        values (au, au, au::text, v_idata, now(), now(), now(), lower(acct.email));
      else
        insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at)
        values (au, au, au::text, v_idata, now(), now(), now());
      end if;
      raise notice 'BUAT    : % (%) — sandi awal sesuai v_sandi', acct.email, acct.role;
    else
      raise notice 'Tautkan : % — sudah ada di auth.users (sandinya TIDAK diubah)', acct.email;
    end if;

    -- 3) Baris akun aplikasi (users) — staf tidak butuh baris profiles
    insert into users (id, auth_uid, name, email, role, active, roles)
    values (acct.id, au, acct.nama, lower(acct.email), acct.role, true,
            to_jsonb(array[acct.role]::text[]))
    on conflict (id) do nothing;
  end loop;

  perform sirek_log_event('SEED_USERS', 'akun-awal-staf',
    'Akun awal staf dibuat/dipastikan ada (superadmin, operator, penguji, wawancara, kapdus)');
end $$;

-- ============================================================
-- VERIFIKASI — daftar akun staf yang aktif (bukan pelamar)
-- ============================================================
select id, name, email, role, active, created_at
from users
where role <> 'pelamar'
order by case role
  when 'superadmin' then 1
  when 'operator'   then 2
  when 'penguji'    then 3
  when 'wawancara'  then 4
  when 'kapdus'     then 5
end, email;
