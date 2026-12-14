-- ============================================================
-- SIREK v2.1.1 — PATCH 16: PERBAIKAN LOGIN (403 users_view) +
-- PENAUTAN AKUN MANDIRI SAAT LOGIN
-- Jalankan di: Supabase Dashboard → SQL Editor → tempel SELURUH isi → Run.
-- IDEMPOTENT. TANPA DROP TABLE / TRUNCATE / penghapusan data.
-- ------------------------------------------------------------------
-- AKAR MASALAH (terverifikasi live 15 Des 2026, anon probe):
--   users_view  → 42501 "permission denied for view users_view"
--   lowongan    → 200 (tabel normal)
--
--   Patch 14 menjalankan "revoke all on all tables in schema public"
--   dan di PostgreSQL bentuk ini JUGA mencabut privilege pada VIEW.
--   Patch 14 hanya meng-grant ulang TABEL — SELECT pada users_view dan
--   profiles_view tidak dikembalikan. Akibatnya, SETELAH kata sandi
--   benar dan sesi Auth terbuka, fetchAppUser() meng-query users_view
--   → PostgREST menjawab 403 permission denied → aplikasi menutup sesi
--   dan menampilkan pesan menyesatkan "auth_uid kosong / belum tertaut"
--   — padahal penyebab sesungguhnya adalah grant view yang hilang.
--   Efek: SEMUA login gagal (superadmin, operator, pelamar), dengan
--   galat konsol "Failed to load resource: 403".
--
-- YANG DILAKUKAN PATCH INI:
--   A. GRANT ulang SELECT kedua view kepada authenticated
--      (idempotent; mengembalikan perilaku 03-rls-policies.sql §2).
--      Pembatasan baris TETAP oleh WHERE view + RLS users di bawahnya.
--   B. RPC sirek_tautkan_akun_saya() — penautan MANDIRI yang aman saat
--      login, untuk akun impor dengan auth_uid NULL yang SUDAH punya
--      akun Supabase Auth dengan email sama:
--        - hanya mengubah users.auth_uid milik baris yang dicocokkan
--          EMAIL (lower) dengan pemanggil; tanpa argumen dari klien;
--        - menolak: tamu (tanpa sesi), email Auth NULL, baris duplikat
--          (email sama > 1), baris yang sudah tertaut ke auth_uid lain,
--          dan baris role superadmin (penautan superadmin tetap via
--          skrip 13/10 oleh panitia — prinsip kehati-hatian);
--        - menulis audit (TAUT_AKUN_MANDIRI) dan mengembalikan boolean.
--   C. VERIFIKASI otomatis (4 cek) — wajib semua OK sebelum deploy.
--
-- CATATAN: pesan lama pada aplikasi yang menyalahkan "auth_uid kosong"
--   untuk galat ini SUDAH diperbaiki pada kode v2.1.1 (sw v67) — kini
--   galat grant tampil jujur sebagai kegagalan akses server, dan kasus
--   belum-tertaut sungguhan mencoba penautan mandiri otomatis (B).
-- ============================================================

-- ---------- A. GRANT VIEW (perbaikan 403) ----------
grant select on users_view to authenticated;
grant select on profiles_view to authenticated;

-- ---------- B. RPC PENAUTAN MANDIRI ----------
create or replace function sirek_tautkan_akun_saya() returns boolean as $fn$
declare
  v_email_auth text;
  v_row        record;
  v_count      int;
begin
  if auth.uid() is null then
    return false; -- tamu tanpa sesi: tidak ada yang bisa ditautkan
  end if;

  select email into v_email_auth from auth.users where id = auth.uid();
  if v_email_auth is null or btrim(v_email_auth) = '' then
    return false; -- identitas Auth tanpa email — tidak bisa dicocokkan
  end if;

  -- ambang aman: baris kandidat harus TUNGGAL
  select count(*) into v_count from users u
   where lower(u.email) = lower(v_email_auth) and u.auth_uid is null;
  if v_count <> 1 then
    return false; -- 0 = memang belum ada baris; >1 = ambigu (jangan menebak)
  end if;

  select u.id, u.role, u.email into v_row from users u
   where lower(u.email) = lower(v_email_auth) and u.auth_uid is null
   limit 1;

  -- role superadmin tidak pernah ditautkan otomatis (parity skrip 13):
  -- penautan superadmin hanya via prosedur panitia (10/13).
  if v_row.role = 'superadmin' then
    perform sirek_log_event('TAUT_AKUN_MANDIRI', v_row.id,
      'DITOLAK — baris superadmin legacy tidak ditautkan otomatis; gunakan skrip 13/10');
    return false;
  end if;

  -- auth_uid pemanggil tidak boleh sudah dipakai baris lain
  select count(*) into v_count from users u where u.auth_uid = auth.uid();
  if v_count > 0 then
    return false; -- sudah tertaut ke baris lain — jangan dipindah di sini
  end if;

  update users set auth_uid = auth.uid() where id = v_row.id and auth_uid is null;
  perform sirek_log_event('TAUT_AKUN_MANDIRI', v_row.id,
    'auth_uid ditautkan otomatis saat login (email cocok, non-superadmin)');
  return found;
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- RPC boleh dipanggil pengguna ber-sesi (penautan diri sendiri)
grant execute on function sirek_tautkan_akun_saya() to authenticated;

-- ---------- C. VERIFIKASI OTOMATIS ----------
do $$
declare v int;
begin
  select count(*) into v from information_schema.role_table_grants
   where grantee = 'authenticated' and table_schema = 'public'
     and table_name = 'users_view' and privilege_type = 'SELECT';
  if v = 0 then raise notice 'CEK 1 GAGAL: grant users_view belum kembali'; else raise notice 'CEK 1 OK  : users_view dapat dibaca authenticated (baris tetap diatur WHERE view + RLS)'; end if;

  select count(*) into v from information_schema.role_table_grants
   where grantee = 'authenticated' and table_schema = 'public'
     and table_name = 'profiles_view' and privilege_type = 'SELECT';
  if v = 0 then raise notice 'CEK 2 GAGAL: grant profiles_view belum kembali'; else raise notice 'CEK 2 OK  : profiles_view dapat dibaca authenticated'; end if;

  select count(*) into v from pg_proc
   where proname = 'sirek_tautkan_akun_saya'
     and position('superadmin' in prosrc) > 0 and position('auth.users' in prosrc) > 0;
  if v = 0 then raise notice 'CEK 3 GAGAL: RPC penautan mandiri belum terpasang'; else raise notice 'CEK 3 OK  : RPC sirek_tautkan_akun_saya terpasang (aman: email-match tunggal, non-superadmin)'; end if;

  select count(*) into v from information_schema.routine_privileges
   where grantee = 'authenticated' and routine_schema = 'public'
     and routine_name = 'sirek_tautkan_akun_saya' and privilege_type = 'EXECUTE';
  if v = 0 then raise notice 'CEK 4 GAGAL: EXECUTE RPC belum diberikan'; else raise notice 'CEK 4 OK  : EXECUTE sirek_tautkan_akun_saya untuk authenticated'; end if;

  perform sirek_log_event('PATCH_16', 'perbaikan-login', 'Patch 16 dijalankan — grant view dikembalikan + RPC penautan mandiri');
end $$;

-- ============================================================
-- AKHIR PATCH 16 — setelah Run, deploy kode v2.1.1 (sw v67) sesuai
-- docs/PANDUAN-16-PERBAIKAN-LOGIN.md, lalu uji login pelamar/operator.
-- ============================================================
