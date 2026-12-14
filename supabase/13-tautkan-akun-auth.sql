-- ============================================================
-- SIREK v2 — TAUTKAN AKUN APLIKASI DENGAN SUPABASE AUTH
-- (13-tautkan-akun-auth.sql — perbaikan "login selain superadmin gagal")
-- Jalankan di Supabase SQL Editor. IDEMPOTENT — aman diulang.
-- ------------------------------------------------------------------
-- AKAR MASALAH
--   1121 dari 1326 baris tabel `users` (1.107 pelamar, 9 operator,
--   3 penguji, 1 kapdus, 1 superadmin legacy) diimpor dari sistem lama
--   TANPA akun Supabase Auth dan/atau tanpa kolom auth_uid. Akibatnya:
--     - Tanpa akun Auth        → GoTrue menjawab 400 "Invalid login
--       credentials" padahal email+data pengguna ADA di aplikasi.
--     - Ada akun Auth tapi
--       auth_uid NULL          → login berhasil, lalu fetchAppUser()
--       tidak menemukan baris  → aplikasi sign-out + "Email tidak
--       terdaftar." — padahal akun jelas terdaftar.
--   Bukti nyata di tabel audit: LOGIN_GAGAL amel87.sdmk@gmail.com
--   (operator, auth_uid NULL) — sementara akun yang sudah tertaut
--   (205 akun) login normal.
--
-- YANG DILAKUKAN (per baris users dengan auth_uid IS NULL):
--   1) auth.users SUDAH ada dengan email sama      → cukup TAUTKAN
--      (update users.auth_uid). Kata sandi lama pengguna tetap sah.
--   2) auth.users BELUM ada                        → BUAT akun Auth
--      (bcrypt v_sandi, langsung terkonfirmasi) + auth.identities
--      + tautkan. Pola identik dengan 06-users-awal.sql dan
--      07-import-users-neon.sql yang sudah teruji di project ini.
--
-- KEAMANAN:
--   - Baris role 'superadmin' dengan auth_uid NULL DILEWATI secara
--     bawaan (v_buat_superadmin=false): superadmin resmi yang sah
--     sudah ada (superadmin@sirek.go.id). Mengaktifkan otomatis akun
--     superadmin legacy dengan sandi awal yang sama dengan akun massal
--     berarti membuka akses superadmin ke siapa pun yang tahu sandi
--     awal — jangan, kecuali memang sengaja (flip flag di bawah).
--   - Pencocokan email memakai lower() di kedua sisi; tidak ada
--     duplikat email/auth_uid pada data saat ini (terverifikasi).
--   - Setiap baris hanya disentuh bila auth_uid-nya masih NULL.
--
-- CATATAN WAKTU: ±1.120 akun × bcrypt (cost 10) ≈ 1–3 menit di SQL
-- Editor. Jangan tutup tab sebelum RINGKASAN muncul.
--
-- SETELAH RUN:
--   Semua staf & pelamar masuk dengan SANDI AWAL (v_sandi di bawah)
--   kecuali akun yang sudah pernah menetapkan sandinya sendiri.
--   WAJIB: minta setiap pengguna ganti sandi setelah login pertama
--   (Profil → Kata Sandi), atau reset via Superadmin → Pengguna.
-- ============================================================

do $$
declare
  -- >>> GANTI SANDI AWAL INI SEBELUM DIJALANKAN (bila perlu) <<<
  v_sandi text := 'Ganti@Sandi2026';
  -- false (bawaan) = baris superadmin legacy (auth_uid NULL) DILEWATI.
  -- true           = ikut dibuatkan akun Auth + sandi awal v_sandi.
  v_buat_superadmin boolean := false;

  au uuid;
  acct record;
  v_idata        jsonb;
  v_ins_provider boolean;
  v_ins_email    boolean;
  n_taut   int := 0;   -- akun Auth sudah ada → cukup diisi auth_uid
  n_buat   int := 0;   -- akun Auth baru dibuat (+ identities)
  n_lewati int := 0;   -- dilewati (superadmin legacy saat flag false)
begin
  -- Deteksi schema auth.identities (kolom generated tidak di-INSERT —
  -- pola sama dengan 06/07: fix error 428C9)
  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'provider' and is_generated <> 'ALWAYS')
    into v_ins_provider;
  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'email' and is_generated <> 'ALWAYS')
    into v_ins_email;

  -- Superadmin legacy diproses paling akhir agar laporan staf muncul dulu
  for acct in
    select u.id, u.email, u.name, u.role
    from users u
    where u.auth_uid is null
      and u.email is not null and btrim(u.email) <> ''
    order by (u.role = 'superadmin'), u.role, u.created_at
  loop
    -- 0) Pengecualian keamanan: superadmin legacy dilewati bila flag false
    if acct.role = 'superadmin' and not v_buat_superadmin then
      n_lewati := n_lewati + 1;
      raise notice 'LEWATI  : % (% — role superadmin; set v_buat_superadmin=true bila memang ingin diaktifkan)', acct.email, acct.id;
      continue;
    end if;

    -- 1) Akun Auth dengan email sama sudah ada? → TAUTKAN saja
    select id into au from auth.users where lower(email) = lower(btrim(acct.email)) limit 1;
    if au is not null then
      update users set auth_uid = au where id = acct.id and auth_uid is null;
      n_taut := n_taut + 1;
      raise notice 'TAUT    : % (% — akun Auth sudah ada, sandi lama tetap sah)', acct.email, acct.id;
    else
      -- 2) BUAT akun Auth baru (sandi awal v_sandi, langsung terkonfirmasi)
      au := gen_random_uuid();
      v_idata := json_build_object('sub', au::text, 'email', lower(btrim(acct.email)),
                                   'email_verified', true)::jsonb;
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new)
      values ('00000000-0000-0000-0000-000000000000', au, 'authenticated', 'authenticated',
        lower(btrim(acct.email)), crypt(v_sandi, gen_salt('bf', 10)), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        json_build_object('name', acct.name)::jsonb, now(), now(), '', '', '', '');
      if v_ins_provider and v_ins_email then
        insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider, email)
        values (au, au, au::text, v_idata, now(), now(), now(), 'email', lower(btrim(acct.email)));
      elsif v_ins_provider then
        insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider)
        values (au, au, au::text, v_idata, now(), now(), now(), 'email');
      elsif v_ins_email then
        insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, email)
        values (au, au, au::text, v_idata, now(), now(), now(), lower(btrim(acct.email)));
      else
        insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at)
        values (au, au, au::text, v_idata, now(), now(), now());
      end if;
      update users set auth_uid = au where id = acct.id and auth_uid is null;
      n_buat := n_buat + 1;
      raise notice 'BUAT    : % (% — akun Auth baru, sandi awal v_sandi)', acct.email, acct.id;
    end if;
  end loop;

  perform sirek_log_event('TAUT_AKUN_AUTH', 'auth_uid-kosong',
    format('Penautan akun aplikasi ↔ Supabase Auth: %s ditautkan, %s akun Auth baru (sandi awal), %s dilewati',
           n_taut, n_buat, n_lewati));
  raise notice 'RINGKASAN: % ditautkan (akun Auth sudah ada), % akun Auth baru dibuat, % dilewati', n_taut, n_buat, n_lewati;
  if n_buat > 0 then
    raise notice 'WAJIB: bagikan sandi awal (%) ke pengguna terkait & minta mereka menggantinya setelah login pertama.', v_sandi;
  end if;
end $$;

-- ============================================================
-- VERIFIKASI
-- ============================================================

-- 1) Tidak ada lagi auth_uid NULL (kecuali superadmin legacy bila dilewati):
select role,
       count(*)                                as total,
       count(*) filter (where auth_uid is not null) as sudah_taut,
       count(*) filter (where auth_uid is null)     as tanpa_auth
from users
group by role
order by total desc;

-- 2) Seluruh akun staf harus sudah tertaut (kolom tanpa_auth = 0):
select id, email, name, role, active, auth_uid is not null as tertaut
from users
where role <> 'pelamar'
order by case role
  when 'superadmin' then 1 when 'kapdus' then 2 when 'operator' then 3
  when 'penguji' then 4 when 'wawancara' then 5
end, email;

-- 3) Uji cepat login salah satu akun yang tadinya gagal
--    (lihat PANDUAN-TAUTKAN-AKUN-AUTH.md langkah 4).
