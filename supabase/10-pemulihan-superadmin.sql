-- ============================================================
-- SIREK v2 — PEMULIHAN AKSES SUPERADMIN (DARURAT)
-- ============================================================
-- Kapan dipakai: login superadmin@sirek.go.id selalu gagal dengan
-- "Email atau kata sandi salah." padahal koneksi Supabase normal
-- (hasil uji live 14 Des 2026: GoTrue 400 invalid_credentials untuk
-- sandi yang diberikan DAN sandi default paket).
--
-- Skrip ini IDEMPOTENT dan menangani KEDUA kemungkinan:
--   KASUS A — akun belum ada di auth.users (06-users-awal.sql belum
--             dijalankan / gagal)  → akun dibuat dengan sandi baru.
--   KASUS B — akun ada tetapi sandi tidak diketahui → sandi direset,
--             seluruh sesi lama dibuang.
-- Ditambah: memastikan baris aplikasi `users` ada & terhubung, serta
-- menghapus konfigurasi 2FA lama (bila authenticator hilang).
--
-- CARA PAKAI (SQL Editor Supabase Dashboard):
--   1. GANTI v_sandi di bawah dengan sandi baru yang kuat.
--   2. Jalankan seluruh isi berkas ini SEKALI.
--   3. Login dengan email + sandi baru, lalu SEGERA ganti sandi lewat
--      Profil di aplikasi (menu ubah sandi memverifikasi sandi lama).
--   4. Aktifkan kembali 2FA untuk superadmin setelah masuk.
-- ============================================================

do $$
declare
  -- >>> WAJIB DIGANTI SEBELUM DIJALANKAN DI PRODUKSI <<<
  -- FIX KEAMANAN (audit 14 Des 2026): sandi lama sempat tertulis di berkas ini
  -- dan di repositori publik → dianggap BOCOR. Skrip kini MENOLAK dijalankan
  -- selama sandi masih placeholder; isi sandi baru yang kuat di baris bawah,
  -- lalu setelah login segera ganti lagi lewat Profil (sandinya mungkin sudah
  -- sempat dipakai orang lain selama masa ekspos).
  v_sandi text := 'GANTI-SANDI-SEBELUM-RUN';

  v_email text := lower('superadmin@sirek.go.id');
  v_nama  text := 'Superadmin SIREK';

  au uuid;
  v_idata        jsonb;
  v_ins_provider boolean;
  v_ins_email    boolean;
  v_baris_lain   int;
  v_rt_tipe       text;
begin
  -- Pengaman: jangan jalankan dengan sandi placeholder / sandi yang pernah bocor.
  if v_sandi in ('GANTI-SANDI-SEBELUM-RUN', 'Aida2007###') then
    raise exception 'AMAN-TERHENTI: ganti v_sandi dengan kata sandi baru yang kuat sebelum menjalankan skrip pemulihan ini (sandi lama sudah ter-ekspose di repositori).';
  end if;
  -- ---------- 1) Pastikan akun Supabase Auth ada ----------
  select id into au from auth.users where lower(email) = v_email limit 1;

  if au is null then
    -- KASUS A: buat akun auth baru (paritas 06-users-awal.sql)
    raise notice 'KASUS A: % TIDAK ADA di auth.users — akun dibuat dengan sandi baru', v_email;
    au := gen_random_uuid();
    v_idata := json_build_object('sub', au::text, 'email', v_email,
                                 'email_verified', true)::jsonb;
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new)
    values ('00000000-0000-0000-0000-000000000000', au, 'authenticated', 'authenticated',
      v_email, crypt(v_sandi, gen_salt('bf', 10)), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      json_build_object('name', v_nama)::jsonb, now(), now(), '', '', '', '');
    -- Deteksi kolom generated pada auth.identities (fix 428C9)
    select exists (select 1 from information_schema.columns
                   where table_schema = 'auth' and table_name = 'identities'
                     and column_name = 'provider' and is_generated <> 'ALWAYS')
      into v_ins_provider;
    select exists (select 1 from information_schema.columns
                   where table_schema = 'auth' and table_name = 'identities'
                     and column_name = 'email' and is_generated <> 'ALWAYS')
      into v_ins_email;
    if v_ins_provider and v_ins_email then
      insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider, email)
      values (au, au, au::text, v_idata, now(), now(), now(), 'email', v_email);
    elsif v_ins_provider then
      insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider)
      values (au, au, au::text, v_idata, now(), now(), now(), 'email');
    elsif v_ins_email then
      insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, email)
      values (au, au, au::text, v_idata, now(), now(), now(), v_email);
    else
      insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at)
      values (au, au, au::text, v_idata, now(), now(), now());
    end if;
  else
    -- KASUS B: akun ada — reset sandi + buang seluruh sesi lama
    raise notice 'KASUS B: % ADA di auth.users — sandi direset, sesi lama dibuang', v_email;
    update auth.users
      set encrypted_password = crypt(v_sandi, gen_salt('bf', 10)), updated_at = now()
      where id = au;
    /* FIX 42883: tipe kolom auth.refresh_tokens.user_id TIDAK selalu uuid —
       pada sebagian project kolomnya character varying, sehingga
       perbandingan uuid = varchar memicu 'operator does not exist'.
       Deteksi tipe dulu; jalur cepat uuid tetap dipakai bila memang uuid. */
    select data_type into v_rt_tipe from information_schema.columns
      where table_schema = 'auth' and table_name = 'refresh_tokens'
        and column_name = 'user_id';
    raise notice 'auth.refresh_tokens.user_id bertipe: %', coalesce(v_rt_tipe, '(tidak ditemukan)');
    if v_rt_tipe = 'uuid' then
      delete from auth.refresh_tokens where user_id = au;
    elsif v_rt_tipe is not null then
      execute format('delete from auth.refresh_tokens where user_id = %L::%s', au::text, v_rt_tipe);
    end if;
  end if;

  -- ---------- 2) Pastikan baris aplikasi `users` ada & terhubung ----------
  update users
    set auth_uid = au, active = true
    where lower(email) = v_email;
  if not found then
    -- Lepas tautan auth_uid dari baris lain yang kebetulan menunjuk akun auth ini
    update users set auth_uid = null where auth_uid = au and lower(email) <> v_email;
    insert into users (id, auth_uid, name, email, role, active, roles)
    values ('u-sa-awal', au, v_nama, v_email, 'superadmin', true,
            to_jsonb(array['superadmin']::text[]))
    on conflict (id) do update
      set auth_uid = excluded.auth_uid, email = excluded.email,
          name = excluded.name, active = true;
    raise notice 'users: baris aplikasi dibuat baru (u-sa-awal)';
  else
    raise notice 'users: baris aplikasi ditemukan & ditautkan ke akun auth';
  end if;

  -- ---------- 3) Hapus konfigurasi 2FA lama (authenticator hilang) ----------
  update users set totp_secret_enc = null, totp_last = null
    where lower(email) = v_email and (totp_secret_enc is not null or totp_last is not null);
  if found then
    raise notice '2FA lama dihapus — login tanpa OTP; aktifkan kembali setelah masuk';
  end if;

  perform sirek_log_event('PEMULIHAN_SUPERADMIN', v_email,
    'Kata sandi superadmin dipulihkan via SQL Editor — sesi lama & 2FA lama dibersihkan');
  raise notice 'SELESAI. Login: % + sandi baru. SEGERA ganti sandi di aplikasi setelah masuk.', v_email;
end $$;

-- ============================================================
-- VERIFIKASI — harus 1 baris dengan auth_ada = true
-- ============================================================
select u.id, u.name, u.email, u.role, u.active,
       (a.id is not null) as auth_ada,
       (a.encrypted_password is not null) as sandi_terpasang
from users u
left join auth.users a on a.id = u.auth_uid
where u.role = 'superadmin';
