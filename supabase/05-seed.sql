-- ============================================================
-- SIREK v2 — SEED AWAL (idempotent, ON CONFLICT DO NOTHING)
-- Jalankan SETELAH 04-storage.sql di SQL Editor.
-- ------------------------------------------------------------------
-- (A) Master Posisi/Jabatan (formasi) — 19 kode profesi berlaku
--     (persis seed versi Neon; tidak pernah menimpa hasil suntingan Superadmin)
-- (B) Pengaturan instansi default (id=1) — bila tabel settings masih kosong
-- (C) Counter nomor lamaran
-- (D) PERIODE default 2026 (aktif) — bila tabel periode masih kosong
-- (E) OPSIONAL: akun demo — BLOK DI BAWAH SENGAJA DIKOMENTARI.
--     Sandi demo publik tidak boleh ada di produksi. Aktifkan hanya untuk
--     pengujian, lalu nonaktifkan/ganti sandi segera.
--     >>> Untuk akun staf PRODUKSI (superadmin, operator, penguji,
--     wawancara, kapdus — tanpa pelamar), gunakan 06-users-awal.sql.
-- ============================================================

-- ---------- (A) Master formasi ----------
insert into formasi_master (id, nama, kode, aktif, created_by) values
  ('fm-spog','Dokter Spesialis Obstetri dan Ginekologi','SPOG',true,'system'),
  ('fm-spb','Dokter Spesialis Bedah','SPB',true,'system'),
  ('fm-sppk','Dokter Spesialis Patologi Klinik','SPPK',true,'system'),
  ('fm-sprad','Dokter Spesialis Radiologi','SPRAD',true,'system'),
  ('fm-span','Dokter Spesialis Anestesiologi dan Terapi Intensif','SPAN',true,'system'),
  ('fm-spa','Dokter Spesialis Anak','SPA',true,'system'),
  ('fm-sppd','Dokter Spesialis Penyakit Dalam','SPPD',true,'system'),
  ('fm-spn','Dokter Spesialis Neurologi','SPN',true,'system'),
  ('fm-dru','Dokter Umum','DRU',true,'system'),
  ('fm-drg','Dokter Gigi','DRG',true,'system'),
  ('fm-prw-p','Perawat Profesi','PRW-P',true,'system'),
  ('fm-prw-v','Perawat Vokasional','PRW-V',true,'system'),
  ('fm-bdn-p','Bidan Profesi','BDN-P',true,'system'),
  ('fm-apt','Apoteker','APT',true,'system'),
  ('fm-elm','Teknisi Elektromedis','ELM',true,'system'),
  ('fm-psi-k','Psikolog Klinis','PSI-K',true,'system'),
  ('fm-ftr','Fisioterapis','FTR',true,'system'),
  ('fm-giz','Tenaga Gizi','GIZ',true,'system'),
  ('fm-rmik','Perekam Medis dan Informasi Kesehatan','RMIK',true,'system')
on conflict (id) do nothing;

-- ---------- (B) Pengaturan default ----------
insert into settings (id, data)
select 1, '{
  "appName":"SIREK",
  "instansi":"Dinas Kesehatan Kabupaten Kutai Kartanegara",
  "periode":"2026",
  "weights":{"kompetensi":40,"wawancara":30,"kesehatan":30},
  "wWawancara":{"kepribadian":60,"loyalitas":40},
  "wKesehatan":{"mmpi":40,"lab":60},
  "cbt":{"jmlUmum":20,"jmlKhusus":100,"durMin":60,"kesulitan":"semua","acakSoal":true,"acakOpsi":false},
  "passingGrade":70,
  "sanggahDays":3,
  "resultsPublished":false,
  "publishedAt":null
}'::jsonb
where not exists (select 1 from settings where id = 1);

-- ---------- (C) Counter ----------
insert into counters (key, value) values ('lam', 0) on conflict (key) do nothing;

-- ---------- (D) Periode default ----------
insert into periode (id, nama, mulai, selesai, aktif)
select 'p-2026', '2026', '2026-01-01', '2026-12-31', true
where not exists (select 1 from periode) and not exists (select 1 from periode where aktif);

-- ============================================================
-- (E) OPSIONAL — AKUN DEMO (JANGAN AKTIFKAN DI PRODUKSI)
-- ============================================================
-- Akun demo dibuat melalui jalur yang SAMA dengan produksi: auth.users
-- (bcrypt via pgcrypto) + baris users + profiles. Sandi semua akun demo:
--   Sirek@2026
-- PENTING: sandi ini terdokumentasi publik — setelah pengujian, GANTI seluruh
-- sandi lewat Superadmin → Pengguna (Reset Kata Sandi) atau hapus akun demo.
--
-- Untuk mengaktifkan, hapus tanda "--" pada seluruh blok berikut lalu Run:
--
-- do $$
-- declare
--   au uuid;
--   acct record;
-- begin
--   for acct in
--     select * from (values
--       ('u-sa' , 'Dr. Hana Wijaya, M.M.', 'superadmin@sirek.go.id' , 'superadmin'),
--       ('u-op' , 'Rina Marlina'          , 'operator@sirek.go.id'  , 'operator'),
--       ('u-pg' , 'drg. Yusuf Hakim, S.Kep.', 'penguji@sirek.go.id'  , 'penguji'),
--       ('u-wa' , 'Indah Permata, M.Psi.' , 'wawancara@sirek.go.id' , 'wawancara'),
--       ('u-kd' , 'dr. Bastian Nugraha'   , 'kadis@sirek.go.id'     , 'kapdus'),
--       ('u-p1' , 'Budi Santoso'          , 'pelamar@sirek.go.id'   , 'pelamar')
--     ) as t(id, nama, email, role)
--   loop
--     if not exists (select 1 from users where email = acct.email) then
--       au := gen_random_uuid();
--       insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
--         email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
--         confirmation_token, recovery_token, email_change, email_change_token_new)
--       values ('00000000-0000-0000-0000-000000000000', au, 'authenticated', 'authenticated',
--         acct.email, crypt('Sirek@2026', gen_salt('bf', 10)), now(),
--         '{"provider":"email","providers":["email"]}'::jsonb,
--         json_build_object('name', acct.nama)::jsonb, now(), now(), '', '', '', '');
--       -- PENTING (fix 428C9): kolom `email` auth.identities adalah kolom
--       -- GENERATED pada Supabase baru (diisi otomatis dari identity_data
--       -- ->>'email') — JANGAN di-INSERT eksplisit. `provider` juga bisa
--       -- generated di sebagian versi. provider_id = UUID user (konvensi
--       -- GoTrue, = identity_data->>'sub'). Versi aman untuk schema baru:
--       insert into auth.identities (id, user_id, provider_id, identity_data, last_sign_in_at, created_at, updated_at, provider)
--       values (au, au, au::text, json_build_object('sub', au::text, 'email', acct.email, 'email_verified', true), now(), now(), now(), 'email');
--       insert into users (id, auth_uid, name, email, role, active, roles)
--       values (acct.id, au, acct.nama, acct.email, acct.role, true, to_jsonb(array[acct.role]::text[]))
--       on conflict (id) do nothing;
--       if acct.role = 'pelamar' then
--         insert into profiles (user_id, phone, pendidikan, pengalaman, org)
--         values (acct.id, null, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb)
--         on conflict (user_id) do nothing;
--       end if;
--     end if;
--   end loop;
-- end $$;
