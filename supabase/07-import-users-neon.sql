-- ============================================================
-- SIREK v2 — IMPOR USERS DARI EKSPOR CSV SISTEM LAMA (NEON)
-- Sumber  : public.users.loaded-rows.csv (200 akun:
--           197 pelamar, 3 staf — TIDAK ada superadmin)
-- Jalankan di SQL Editor SETELAH 06-users-awal.sql. Idempotent.
-- ------------------------------------------------------------------
-- YANG DILAKUKAN (per baris CSV, jalur produksi sama dgn 06):
--   auth.users (bcrypt dgn v_sandi) + auth.identities (adaptif schema:
--   kolom generated email/provider tidak di-INSERT — fix error 428C9)
--   + users (id lama dipertahankan) + profiles utk pelamar.
--
-- PEMETAAN & KEPUTUSAN (data lama yang tidak kompatibel):
--   pass   -> TIDAK diimpor. Hash lama (80 char, bukan bcrypt) tidak bisa
--             diverifikasi Supabase Auth -> SEMUA akun memakai sandi awal
--             v_sandi di bawah. WAJIB ganti sandi setelah login pertama.
--   foto   -> NULL (nilai lama dataURL JPEG 20 akun; skema baru pakai
--             path Storage — dataURL akan merusak render avatar).
--   unit, perms, reset_*, totp_* -> dibuang (kosong semua / tak dipakai).
--   id lama dipertahankan agar dapat menautkan data lamaran lama nanti.
--
-- URUTAN & PENGATURAN:
--   1. Sunting v_sandi di bawah (GANTI default!).
--   2. v_import_pelamar = true  -> pelamar ikut diimpor (pilih ini bila
--      data lamaran lama akan dimigrasi / akun lama ingin tetap dipakai).
--      false -> pelamar dilewati, mendaftar ulang mandiri lewat halaman
--      Daftar (pilih ini bila periode baru memang mulai dari nol).
--   3. CSV tidak memuat superadmin: pastikan 06-users-awal.sql sudah
--      dijalankan (cukup 1 baris superadmin di DATA AKUN-nya).
-- ============================================================

do $$
declare
  -- >>> GANTI SANDI AWAL INI SEBELUM DIJALANKAN <<<
  v_sandi text := 'Ganti@Sandi2026';
  -- true = pelamar diimpor; false = pelamar dilewati (daftar ulang mandiri)
  v_import_pelamar boolean := true;

  au uuid;
  acct record;
  v_idata        jsonb;
  v_ins_provider boolean;
  v_ins_email    boolean;
  n_staff  int := 0;
  n_pel    int := 0;
  n_skip   int := 0;
begin
  -- Deteksi schema auth.identities (kolom generated tidak diisi) —
  -- pola sama dengan 06-users-awal.sql
  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'provider' and is_generated <> 'ALWAYS')
    into v_ins_provider;
  select exists (select 1 from information_schema.columns
                 where table_schema = 'auth' and table_name = 'identities'
                   and column_name = 'email' and is_generated <> 'ALWAYS')
    into v_ins_email;

  -- ============ DATA DARI CSV (dihasilkan otomatis, jangan sunting) ============
  for acct in
    select * from (values
      ('u-kd','Ismi Mufiddah, S.K.M., M.P.H.','kadis@sirek.go.id','kapdus','["kapdus"]','[]',true,'2026-11-22 14:42:52.553+00','NULL',0),
      ('u-mwxx5jz2al7gz','Jumrianto','jumrianto023@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-26 19:01:55.166+00','NULL',0),
      ('u-mwxxdh66ei4fl','Nichols Al''Huda','nicholaalhuda18@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-26 19:08:04.782+00',''2026-12-09 08:18:20.879+00'',8),
      ('u-mwycjkzbb06e4','Muhammad Raihan Najib','raihannajib810@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-27 02:12:43.895+00','NULL',1),
      ('u-mwypbjazfqx4o','I Made Windhu Suputra','imadewindhusuputra@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-27 08:10:23.483+00',''2026-12-13 10:36:33.961+00'',12),
      ('u-mwyub95cjfm1b','AKUN UJI COBA','aidahuwaia0@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-27 10:30:08.4+00',''2026-12-11 07:01:48.019+00'',39),
      ('u-mx0zizgirxgk7','Dafit Puri Prasetyo','dafitpuriprasetyo@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-28 22:31:39.522+00','NULL',0),
      ('u-mx10o7ygxumdb','Sofia Yasmin Suratinoyo','sofiaaysmn310@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-28 23:03:43.432+00','NULL',0),
      ('u-mx11p96mlxv2p','Ulfiyah Khairani','ulfiyahkhairani@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-28 23:32:31.294+00','NULL',0),
      ('u-mx16uii4uo35q','Olipya Pangala','olipyap03@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 01:56:34.732+00',''2026-12-09 07:19:00.378+00'',7),
      ('u-mx16yf4ecyssl','Rizqi Indah Wati Inayatur Rohmah','indahrizqi04@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 01:59:36.974+00',''2026-12-09 10:41:46.221+00'',3),
      ('u-mx175z2aontxx','Syatrah rani','ranisyatrah978@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:05:29.41+00',''2026-12-09 14:32:33.416+00'',2),
      ('u-mx17dj15fnhjj','Rabiatul Adawiyah','rabiatul2501.ra@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:11:21.881+00',''2026-12-09 07:05:42.886+00'',8),
      ('u-mx17fl1axwsg0','Nur Asiah','asiaahmad03@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:12:57.79+00',''2026-12-09 07:45:21.288+00'',19),
      ('u-mx17fmompt4rd','Mahy Ragib Alusy Rahman','mahyrahman11@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:12:59.926+00',''2026-12-08 11:09:35.226+00'',0),
      ('u-mx17gqhuwfoud','Ivadra Friesta Sondakh','iva.friesta@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:13:51.522+00',''2026-12-12 12:18:05.908+00'',3),
      ('u-mx17gsa2rstap','Ubaidillah','ubaidillah162003@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:13:53.834+00',''2026-12-09 06:34:24.722+00'',6),
      ('u-mx17lvvcpq6uc','Razkya Permata sari','razkyapermatasari@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:17:51.769+00',''2026-12-08 09:05:56.185+00'',0),
      ('u-mx17n3dbripo5','cici mahdalena','shisi0595@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:18:48.143+00',''2026-12-08 08:59:15.689+00'',2),
      ('u-mx17oaduy2yyj','El Ghoiena Nadhifa Futri','elghoienadhfaftri@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:19:43.891+00',''2026-12-09 06:12:27.453+00'',0),
      ('u-mx17r5nog5phc','Desna Nurmadhani','dnurmadhani@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:21:57.732+00',''2026-12-09 10:47:26.882+00'',0),
      ('u-mx17v3xaf3pmm','Siti Nuraini Choiriyah','nurainicho16@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:25:02.11+00',''2026-12-09 05:36:40.977+00'',7),
      ('u-mx181cruds1mo','Arpiah','arpiahpiah291@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:29:53.514+00',''2026-12-11 01:36:20.759+00'',3),
      ('u-mx1830yn6tvrz','Dedy Arisyandi HS.','dedyarisyandi@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:31:11.519+00',''2026-12-11 22:38:23.76+00'',6),
      ('u-mx184t8t9sy8o','Lusy Rahmawati','lusyrahmawati2002@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:32:34.829+00',''2026-12-08 16:52:19.14+00'',6),
      ('u-mx18c3dn4lfph','Mitra Amalia','mitraamalia812@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:38:14.555+00',''2026-12-09 06:46:37.302+00'',14),
      ('u-mx18cp3pyvzok','AQILLA PUTRI MILLENI UDINSIAH','aqillaputrimu1@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:38:42.709+00',''2026-12-08 12:39:00.836+00'',4),
      ('u-mx18mr9dr1dy6','umi kalsum','umi15insan@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 02:46:32.065+00',''2026-12-08 06:41:19.491+00'',1),
      ('u-mx197ov2eyn2y','Firda Damayanti','firdadamyanti91@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 03:02:48.734+00','NULL',0),
      ('u-mx19l58x8zi1e','PAMEILYANI SIMANJUNTAK','pameilyanis@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 03:13:16.497+00',''2026-12-09 07:55:05.358+00'',7),
      ('u-mx19s6k748irp','Dewi Jumantan Hamzah','dewidjumantan@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 03:18:44.792+00',''2026-12-08 08:37:28.855+00'',2),
      ('u-mx19yitrofrm6','RISKA FEBRIANTI','rfebrianti0227@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 03:23:40.623+00',''2026-12-09 06:43:23.24+00'',0),
      ('u-mx1cl68m8xmy2','M MAULID AL FARIDDZY S','maulidalfariddzy905@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 04:37:16.63+00',''2026-12-09 00:16:37.339+00'',0),
      ('u-mx1d8h9bxeu12','Pajeriah','pajeriah.ajhe@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 04:55:23.999+00',''2026-12-08 08:15:33.515+00'',4),
      ('u-mx1dw2bt9qm66','Raudah','hsraudah@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 05:13:44.393+00',''2026-12-08 10:13:43.788+00'',4),
      ('u-mx1e0jqbibdrs','Andi Heppi Wahyuni','andiheppiwahyuni@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 05:17:13.571+00',''2026-12-10 00:06:47.895+00'',4),
      ('u-mx1eappz1hbzg','Rengganis Renaldin','rengganisrenaldin@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 05:25:07.895+00',''2026-12-09 14:40:32.101+00'',2),
      ('u-mx1eaqsa28yr5','Anggun Permata Sari','anggunpermatas90@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 05:25:09.274+00',''2026-12-08 06:14:22.879+00'',2),
      ('u-mx1elkr6ot1pn','Asma Veni Alviana','asmaveni.alviana2003@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 05:33:34.674+00',''2026-12-09 11:10:13.873+00'',2),
      ('u-mx1eqdk9hwjbz','HASNAHWATIE','hasnawtie27@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 05:37:18.633+00',''2026-12-08 14:03:52.012+00'',2),
      ('u-mx1f7zpb90d3z','ATIKAH KHARISMA RAYYAN MAULIDA','atikah.krm13@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 05:51:00.48+00',''2026-12-08 08:09:48.075+00'',2),
      ('u-mx1ft0ao1ft7x','Andi Renny Amita','aandirenny@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 06:07:21.025+00','NULL',1),
      ('u-mx1fty6i80qly','Rossa Yosefa Simanjuntak','rossasimanjuntak47100@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 06:08:04.939+00',''2026-12-08 11:05:07.681+00'',2),
      ('u-mx1gwk5bjqh2y','Fiolita Natasya Tijow','fiolitanatasyatijow.ofc@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 06:38:06.335+00',''2026-12-09 14:20:03.938+00'',9),
      ('u-mx1h13jc89v28','Dwi Fara Ukvi Atika','dwifara260402@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 06:41:38.088+00',''2026-12-09 04:29:46.102+00'',5),
      ('u-mx1h3788lthp0','Dina Octaviani','dinaaocta05@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 06:43:16.184+00',''2026-12-09 06:42:20.156+00'',5),
      ('u-mx1har5fanx8c','Arinda Bella Pratiwi Kinasih','arindabellapratiwikinasih@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 06:49:08.595+00',''2026-12-09 06:37:28.513+00'',10),
      ('u-mx1htesaagwwa','Anggie Kharimatul Khazanah','anggiekim99@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 07:03:39.035+00',''2026-12-11 07:40:45.719+00'',6),
      ('u-mx1i5qafgfkao','Hananti Ahhadiyah','ahhadiyahhananti@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 07:13:13.815+00',''2026-12-09 11:06:56.828+00'',3),
      ('u-mx1i6ry22kvok','Monicha Aprianti Imanuela','monichaai1804@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 07:14:02.619+00',''2026-12-08 12:03:27.666+00'',4),
      ('u-mx1i6xaoxl1hu','Nur Hazisah','nurhazisah23@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 07:14:09.552+00',''2026-12-08 08:01:53.808+00'',0),
      ('u-mx1ihns34cqcz','Rizky nurul hidayah','rizky.nurul.hidayah75@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 07:22:30.435+00',''2026-12-08 08:13:44.241+00'',1),
      ('u-mx1ix69ircov5','Firda Damayanti','firdadamayanti91@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 07:34:34.23+00',''2026-12-09 13:11:07.462+00'',6),
      ('u-mx1jjbnyfazge','Muliati','muliati2020999@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 07:51:47.662+00',''2026-12-09 16:15:05.583+00'',5),
      ('u-mx1l0pri7dja4','Ergy Yunardi','ergyyunardi@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 08:33:18.702+00',''2026-12-09 00:13:00.567+00'',1),
      ('u-mx1l8aixleuw3','Aneta Noviarini','aneta.noviarini02@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 08:39:12.201+00',''2026-12-09 08:15:33.446+00'',0),
      ('u-mx1uuc38itoav','Dina Masriani Karnia','dinamasriani71@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 13:08:17.204+00',''2026-12-09 06:37:44.465+00'',4),
      ('u-mx1uy78lrccm2','Suhardania','danniiaa.8@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 13:11:17.541+00',''2026-12-10 22:51:47.845+00'',4),
      ('u-mx1vhjl6e9xav','Meri Andani','meriandani857@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 13:26:20.011+00',''2026-12-08 13:24:04.843+00'',5),
      ('u-mx1vnnx81ubgv','sri dayanti islamiyah','yantinurhidayah2@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 13:31:05.564+00','NULL',0),
      ('u-mx1wdamzaylc3','Angelica Patricia Solo','angelpatricia895@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 13:51:01.404+00',''2026-12-08 12:07:00.359+00'',3),
      ('u-mx1wdl4t3u5lo','Eva Setiani','evasetiani2903@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 13:51:15.005+00',''2026-12-08 08:02:04.682+00'',0),
      ('u-mx1wsnhgn13l2','Yopitha Sary','yopithasary25@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 14:02:57.892+00',''2026-12-09 05:32:17.765+00'',1),
      ('u-mx1xyasyjblax','Wilda Afriliyana','wildaafril@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 14:35:21.01+00',''2026-12-09 14:09:28.051+00'',3),
      ('u-mx1yqzi4ymwmj','Mike Sappe Datu','mikesappedatu1c@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 14:57:39.388+00',''2026-12-09 01:02:52.936+00'',2),
      ('u-mx1ysq5erjcbb','Ayu Eka Kristy Wulandari','ayuekaap3@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 14:59:00.578+00',''2026-12-09 14:28:52.891+00'',1),
      ('u-mx2htha0cv2iy','Fauziah Ulfa','fauziahulfa280799@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-29 23:51:28.44+00',''2026-12-10 06:34:24.296+00'',13),
      ('u-mx2k47qiu7jxu','IRENE OKTA ANGGRAINI','ayrnoktagrn@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 00:55:48.522+00','NULL',0),
      ('u-mx2lmb67xr7cs','ANDI NURUL ADHA','andinuruladha1999@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 01:37:52.399+00',''2026-12-09 16:53:15.014+00'',5),
      ('u-mx2lrldwuit5z','Septania Indri Ariyani','sptaniaidri02@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 01:41:58.916+00',''2026-12-09 01:09:48.209+00'',1),
      ('u-mx2ltculs5kgi','Rizka','rrizkarizka28@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 01:43:21.165+00',''2026-12-09 00:39:26.718+00'',2),
      ('u-mx2ltqu33i371','Tamba Solafide','solafidetamba@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 01:43:39.291+00','NULL',1),
      ('u-mx2m2pmkzl82s','Nurhalisa','nrhalisaa19@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 01:50:37.628+00',''2026-12-09 06:41:57.201+00'',3),
      ('u-mx2mgxcksconc','Shafirna Zurianti','shafirnazurianti1704@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 02:01:40.82+00',''2026-12-08 07:45:30.192+00'',2),
      ('u-mx2mje5ypusw7','Wendha Wardhana Putri','wendha99@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 02:03:35.926+00',''2026-12-13 06:55:48.112+00'',22),
      ('u-mx2mmew2hy0wd','Melani Putri Hapsari, S.K.M','melatiputih0903@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 02:05:56.834+00',''2026-12-10 00:41:29.032+00'',6),
      ('u-mx2mpgx1xt3dw','Ema Riskayani','erris1717@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 02:08:19.429+00','NULL',0),
      ('u-mx2mpqhl7khal','FORESTIANI PARINTAK TODING BUA','forestianiparintak123@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 02:08:31.833+00',''2026-12-09 10:50:49.212+00'',1),
      ('u-mx2n39lqat0fk','Zahra Ramadhani','zahraramadhani1102@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 02:19:03.134+00',''2026-12-09 02:15:18.609+00'',5),
      ('u-mx2o3gkrzqdp3','AN''NISA PUTRI','annisaputri190600@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 02:47:11.787+00',''2026-12-09 01:40:51.55+00'',0),
      ('u-mx2owmeuzaxny','Asmaul Fadila','asmaulfadilatiting@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 03:09:52.374+00',''2026-12-09 04:42:05.815+00'',2),
      ('u-mx2q5cdbucae3','Isnaini Qurotul Khasanah','isnaini.element@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 03:44:38.879+00',''2026-12-09 05:30:15.168+00'',5),
      ('u-mx2qlqtvcns4n','Octaviani','octaviani041099@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 03:57:24.115+00',''2026-12-08 07:11:58.838+00'',1),
      ('u-mx2rd1n5fy5vd','Novhen','novhenyas@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 04:18:37.841+00',''2026-12-13 04:46:31.41+00'',22),
      ('u-mx2rifo77jycx','Endah Nuraini','endahnrn22@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 04:22:49.303+00',''2026-12-12 18:28:38.91+00'',32),
      ('u-mx2s8a6g2xupz','Mardati Nurfadhilah','mardatinurfadhilah@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 04:42:55.24+00',''2026-12-09 13:30:55.938+00'',12),
      ('u-mx2sdnk9aivrk','Dekry Andani','dekry230505@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 04:47:05.865+00',''2026-12-09 02:34:39.904+00'',0),
      ('u-mx2sjr2u2ctz7','Brigitta Julia','gittajulia1@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 04:51:50.358+00',''2026-12-09 00:22:08.25+00'',2),
      ('u-mx2szpybnp62a','AQILLA FADIA S','aqillasyak1007@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 05:04:15.395+00','NULL',2),
      ('u-mx2u398rfcdc8','Alya Qurina Cintatya','alyaqurinacintatya@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 05:34:59.979+00',''2026-12-09 12:57:19.657+00'',6),
      ('u-mx2ud5m3qk2i7','Frizka Berliana','frizkaberliana07@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 05:42:41.835+00',''2026-12-09 07:13:41.063+00'',1),
      ('u-mx2ue5yl0gc3o','Azizah Aryanti Gunaryo','zah.azizah.zah118@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 05:43:28.941+00',''2026-12-12 10:53:24.31+00'',5),
      ('u-mx2vl01fgwboj','Salsabila Meisyatul Ahda','salsabilahda35@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 06:16:47.475+00','NULL',0),
      ('u-mx2wapfrkj5jr','Zharfa Shabrina Dinnisa','zharfasdrinaa21@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 06:36:46.791+00',''2026-12-09 06:06:41.31+00'',3),
      ('u-mx2y8wlmkd8yb','IRMA WAHYUNI','irmawp@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 07:31:21.994+00',''2026-12-08 08:25:44.783+00'',5),
      ('u-mx2yt9ql5pr7y','rahma rama dani','rahmaramadani97@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 07:47:12.141+00',''2026-12-08 11:44:37.546+00'',2),
      ('u-mx33h1zwut55v','Maryanti','maryanti2222@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 09:57:40.316+00',''2026-12-11 14:16:08.918+00'',1),
      ('u-mx347lm4lo5oi','NUR AJENG PITALOKA','nurajeng94@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 10:18:18.796+00',''2026-12-08 12:01:11.151+00'',0),
      ('u-mx35r3c3t9qbd','Nur Nabilah Sarafina','nurnabilahsarafina@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 11:01:27.844+00','NULL',0),
      ('u-mx3cr92f6uvm9','Lisa Pitaloka','lisapitalokaaaa@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 14:17:32.583+00',''2026-12-08 08:36:08.096+00'',5),
      ('u-mx3crp9jx403y','Wahyu Fadillah. S','wahyugatok@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 14:17:53.575+00',''2026-12-09 14:37:30.493+00'',16),
      ('u-mx3d8nhhz99n7','Jurna','unajurna@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 14:31:04.421+00','NULL',2),
      ('u-mx3e0vokecjpv','Andi Maulana','andymaulana2802@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 14:53:01.412+00',''2026-12-09 00:22:50.713+00'',15),
      ('u-mx3e4a0e08gg3','Risqi eka sukmawati','risqiekasukmawatiw@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 14:55:39.95+00','NULL',0),
      ('u-mx3ebxg7ptyvj','Putri Anggraini','putrianggraini298@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 15:01:36.919+00',''2026-12-13 15:15:36.629+00'',2),
      ('u-mx3exky2dech4','Aqilla Fadia S','aqillafadiasyarkawie@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 15:18:27.146+00','NULL',0),
      ('u-mx3fus124702q','andi firdha sari','afirdhasarii96@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 15:44:15.974+00',''2026-12-08 07:34:40.78+00'',2),
      ('u-mx3geqn0h25t3','Vira saphira Likrah','vira35110@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 15:59:47.293+00',''2026-12-09 06:34:34.415+00'',2),
      ('u-mx3i44sca3zue','Muh. Al Kautsar Tallamma','hajerahaerullah@gmail.com','pelamar','["pelamar"]','[]',true,'2026-11-30 16:47:31.644+00',''2026-12-08 07:33:03.252+00'',1),
      ('u-mx3y3gzs6bg7p','LUKMANUL HAKIM','lukmanhkm38@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 00:14:54.664+00',''2026-12-11 07:33:16.07+00'',5),
      ('u-mx3yyfv13jwud','Ahmad Nizar','nknizar86@gmail.com','operator','["operator","penguji","wawancara"]','["PSC 119 Kutai Kartanegara"]',true,'2026-12-01 00:38:59.533+00',''2026-12-13 10:26:31.151+00'',26),
      ('u-mx3zc7f0p7j1a','Muhammad Kefie Reza Ananta','kefierezaa@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 00:49:41.772+00',''2026-12-11 14:50:10.078+00'',12),
      ('u-mx3zfqjfuavqd','Sindi Febrianti','sindifebrianti1998@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 00:52:26.523+00','NULL',0),
      ('u-mx4001eichxn9','Umar Aiman','umraimn@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 01:08:13.722+00',''2026-12-08 11:48:01.16+00'',3),
      ('u-mx40murxvvogj','Siti Aysah','sitiaysah681998@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 01:25:58.221+00',''2026-12-09 07:31:00.314+00'',1),
      ('u-mx4197p1n6k1p','Sherina Ruli Ananda','sherinarulii19@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 01:43:21.397+00','NULL',0),
      ('u-mx419jtk0akf4','Adha Nursanti','santiadha98@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 01:43:37.112+00','NULL',0),
      ('u-mx41abnuwm76l','Alvin Rachmatullah','alvinrachmatullh11@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 01:44:13.194+00','NULL',0),
      ('u-mx41bbubtvtpl','FERI MIKA SAPUTRI','ferisaputri644@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 01:45:00.083+00','NULL',0),
      ('u-mx41bnnbk84m4','Rinda Agustina','bidan.rinda@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 01:45:15.383+00',''2026-12-06 05:13:07.246+00'',14),
      ('u-mx41cdiwfg90q','Adesta Delia Puspitadewi','adestadeliap@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 01:45:48.92+00',''2026-12-13 02:40:42.162+00'',0),
      ('u-mx41oeks2n989','Veronica Barre Allo','life45124@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 01:55:10.156+00',''2026-12-11 09:25:44.656+00'',15),
      ('u-mx41qxbok2iz6','Nadiya Az Zahra','nadiyaazzhra@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 01:57:07.764+00','NULL',0),
      ('u-mx420mo1lvzhx','Rani Maulida','ranimaulida12@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:04:40.513+00','NULL',0),
      ('u-mx42mw9b81ubp','Nur Nabilla Sarj','nurnabillasari@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:21:59.375+00',''2026-12-08 12:21:06.002+00'',3),
      ('u-mx42pa7xl9tox','Badria Badawi','badriadee@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:23:50.781+00',''2026-12-13 07:14:32.881+00'',2),
      ('u-mx42qvls33mju','Grace Ofellia Sundah','gracefellias@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:25:05.152+00',''2026-12-07 06:55:34.373+00'',0),
      ('u-mx42tmx7dg8sc','apt. Riesky Maulida, S. Farm','maulidariesky@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:27:13.867+00','NULL',0),
      ('u-mx42u2o783991','Desita Rosalinda','destira01@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:27:34.279+00','NULL',0),
      ('u-mx42x5y8tnrzi','Aniza','anizahrali566@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:29:58.496+00','NULL',0),
      ('u-mx42yln8h9xry','Zahwa Maulidha Anandilla','dillawijayaa06@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:31:05.492+00',''2026-12-11 11:16:31.702+00'',3),
      ('u-mx42z8pjz640x','Ns. Muhammad Novan Ahadinata','novanahadinata@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:31:35.383+00',''2026-12-12 22:56:10.178+00'',1),
      ('u-mx4345urmx9z5','Nadya Indah Sari','nanadyaa22@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:35:24.963+00','NULL',0),
      ('u-mx436j8w5szzy','Isabella Suci Wardhani','isabellawardha@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:37:15.632+00','NULL',0),
      ('u-mx438ajfaxnrv','Ni Wayan Puspita Sari','niwayan_puspitasari@yahoo.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:38:37.659+00',''2026-12-12 01:54:31.526+00'',6),
      ('u-mx438b35dd044','Ninin Agustina','nininagustina06@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:38:38.369+00',''2026-12-10 06:33:45.41+00'',2),
      ('u-mx43ak64ijzfv','Nindy Febianti','nindyfebianti45@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:40:23.452+00','NULL',0),
      ('u-mx43aqzdjefyx','NIA TRI AGUSTINA','niaagutin2@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:40:32.281+00',''2026-12-10 01:13:57.048+00'',19),
      ('u-mx43fb0vc43xq','Febby Diah Syahputri','syahputrifebbyd@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:44:04.879+00',''2026-12-11 12:40:38.463+00'',1),
      ('u-mx43g1ivrmw7j','Novita Sari','sarin460@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:44:39.223+00','NULL',1),
      ('u-mx43iboyc620n','Muhammad Andreww Raditiyas','raditiyas@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:46:25.714+00','NULL',0),
      ('u-mx43imkrh5j3a','Tri Choirun Nissa','tecenissa@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:46:39.819+00','NULL',0),
      ('u-mx43j9ah5jrl2','Fadila Ulfa','ulfadila18@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:47:09.257+00','NULL',0),
      ('u-mx43jkfwgfyfn','Arie Andini','arrieandini66@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:47:23.708+00','NULL',0),
      ('u-mx43jn6jxp3zd','Puji Astuti','astutipujian0@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:47:27.259+00','NULL',0),
      ('u-mx43l47x9omjr','I Anatul Mustaqfiroh','ianatulmustaq@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:48:35.997+00','NULL',0),
      ('u-mx43mmeuepnr2','MUH. ANSHAR RASYID','muh.anshar2000@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:49:46.23+00','NULL',0),
      ('u-mx43ow31uzmz6','Maharani Adelia Zeline','maharaniadeliazeline@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:51:32.078+00','NULL',0),
      ('u-mx43ptqyh5not','Putri Nur Eliza, S. Farm','elizanurputri@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:52:15.706+00',''2026-12-12 13:49:28.891+00'',9),
      ('u-mx43qc7vo0705','Ainun Eka Damarasti','ainundamaras@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:52:39.643+00','NULL',0),
      ('u-mx43sda3cs20e','Riko Ardi saputra','rilamobile69@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:54:14.331+00',''2026-12-06 04:28:33.525+00'',0),
      ('u-mx43xiazr89ye','Lia Fitrotun Ningsih','liafitrotun6@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:58:14.123+00','NULL',0),
      ('u-mx43xiuou098y','Dwi Sri Handayani','dwihandayani.dh83@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 02:58:14.832+00','NULL',0),
      ('u-mx4426kngqgz8','Fifit Wulandari','fifitwulandari2108@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:01:52.199+00',''2026-12-13 10:06:28.387+00'',16),
      ('u-mx4474d4pbto0','Fitria Febriyanti','dirafebriyanti13@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:05:42.616+00',''2026-12-13 11:17:17.542+00'',3),
      ('u-mx449exhgp8ha','Winda Maynica','windamaynica24@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:07:29.621+00',''2026-12-08 08:12:27.11+00'',0),
      ('u-mx44c987elmoq','Pratiwi Anjarwati','pratiwi.anjarwati91@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:09:42.199+00','NULL',0),
      ('u-mx44cqa9ttk4p','Doni Wijaya','donigokil38@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:10:04.305+00',''2026-12-07 14:26:11.013+00'',0),
      ('u-mx44czwz3zh7l','ANGGIETA RAMADHANIA TANJUNG.P','anggietaramadhaniatanjungputri@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:10:16.787+00','NULL',0),
      ('u-mx44f2pndg4p3','Satriyo Atmojo Sri Pamungkas','mojosp1997@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:11:53.723+00',''2026-12-12 07:33:41.936+00'',1),
      ('u-mx44f7xmd9lt9','Abdiah Rahma Utami','abdiahrahmau@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:12:00.49+00','NULL',0),
      ('u-mx44ngjx834kb','Selviani Tolanda','selviani.tolanda@icloud.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:18:24.909+00','NULL',0),
      ('u-mx44qhtykxac5','Annisa','annisasatriya1904@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:20:46.534+00','NULL',0),
      ('u-mx44rf6d4gymq','Fitriana','fitriana.03041991@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:21:29.749+00','NULL',0),
      ('u-mx44rpsf8gcoz','ROMDHONAH','romdhonah28@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:21:43.503+00','NULL',0),
      ('u-mx44t32goi78k','SULISTIANA','sulistian150204@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:22:47.368+00',''2026-12-06 00:42:43.564+00'',1),
      ('u-mx44tuj4jakh6','Ulfi Nurazizah Juwairyyah','ulfinurazizah100821@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:23:22.96+00','NULL',0),
      ('u-mx44uso4k7t6c','RIZKA NUR ROCHANA,S.Farm.Apt.','rizkarochana@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:24:07.204+00','NULL',0),
      ('u-mx44vepos8vf6','Estu Sinta Yurika','estusintayurika@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:24:35.772+00',''2026-12-13 12:30:58.733+00'',3),
      ('u-mx44vhz6huee6','Indhira Nurayuning Tyas','nurayuningtyas@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:24:40.002+00','NULL',0),
      ('u-mx44wlgfi23ci','Ahmad Reza','rezadhita375@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:25:31.167+00','NULL',0),
      ('u-mx44xmlynnh6c','6408044807000008','estinurrahayu00@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:26:19.318+00','NULL',0),
      ('u-mx4509hdrvcsy','Karlina Handayani','karlinahandayani14@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:28:22.273+00',''2026-12-09 01:32:33.47+00'',4),
      ('u-mx452pdcebtdw','Annabila Aulia Maharani','annabilaam9@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:30:16.176+00',''2026-12-13 05:14:19.956+00'',0),
      ('u-mx452x1zik0b0','Ema Rachmi Mitha Astari','ema.rachmiii@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:30:26.135+00','NULL',0),
      ('u-mx4550hnpv6w0','Armi Ningsih','arminingsih07@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:32:03.899+00',''2026-12-06 11:45:02.286+00'',0),
      ('u-mx456qesqtqwj','Wiranata Devri Yunardi','wiranatadevriyunardi@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:33:24.148+00','NULL',0),
      ('u-mx457b23l1ac5','Christine Kumbang Tobing','christinetobing15@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:33:50.907+00','NULL',0),
      ('u-mx458p235j10d','Sobiyah anis alfiany','alfianyanis73@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:34:55.707+00','NULL',0),
      ('u-mx459fp8q15t1','Baiq Luthfiyah Salsabila','baiqluthfi@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:35:30.236+00','NULL',0),
      ('u-mx45bh6a9gaua','Pompy Oktavianus Lamuanta','pompyoktavianus@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:37:05.458+00','NULL',0),
      ('u-mx45efuvtkrsn','Adzimahtinur Pradawahyuningtyas','elitearga@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:39:23.719+00',''2026-12-13 03:43:59.563+00'',6),
      ('u-mx45ezxdbe6jh','Renaldi Adi Saputra','renaldias41@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:39:49.729+00','NULL',0),
      ('u-mx45na8hkyi0z','Dicky Wahyu Ramadhan','ramadhandicky933@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:46:16.337+00','NULL',0),
      ('u-mx45oqgsq6uuq','AULIA RENGGANIS','auliarengganisrengganis@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:47:24.028+00',''2026-12-09 11:45:56.134+00'',4),
      ('u-mx45rq63d64h6','Denok Anjani Widia Astuti','denokanjani1@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:49:43.611+00','NULL',0),
      ('u-mx45vp086elgt','Mellyana','mellyanaakhy@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:52:48.728+00','NULL',0),
      ('u-mx45x3754a5s8','Ibnu Maulana','ibnu.maulana3956@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:53:53.778+00','NULL',0),
      ('u-mx460ighng12e','Risca Ainun Jariah','ainunjariah0611@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:56:33.521+00','NULL',0),
      ('u-mx460m6vn1ily','Milanti Rahayu','milanti9955@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:56:38.359+00','NULL',0),
      ('u-mx461hagslbb6','MOH.REZA HIDAYAT','ecaagaming99@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:57:18.664+00','NULL',0),
      ('u-mx4630uwhpucv','Hastuti','hastutiuty17@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 03:58:30.68+00','NULL',0),
      ('u-mx466ro36aaql','Nur Hikmah Sari','nurhikmah.sari88@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 04:01:25.395+00','NULL',0),
      ('u-mx46c8blwgpff','Tetty petresia','petresiatetty@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 04:05:40.257+00','NULL',0),
      ('u-mx46e3aql92ff','Dinny Fitriani','halooodin@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 04:07:07.058+00','NULL',0),
      ('u-mx46g3piql19n','Tsyakina Breliana Vaqih','tsyakinabreliana03@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 04:08:40.902+00','NULL',0),
      ('u-mx46hc6c07cgh','MULYATI BUDI PRATIWI','mulyatibpratiwi@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 04:09:38.532+00','NULL',0),
      ('u-mx46lbpnnd60a','Melda Resti Alivia','meldarestialivia@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 04:12:44.555+00','NULL',0),
      ('u-mx46lgw31jn45','Rahma Ghina Andilla','rahmaghnaa@gmail.com','pelamar','["pelamar"]','[]',true,'2026-12-01 04:12:51.267+00','NULL',0),
      ('u-mx47658lv53ry','Suratno','ratnosebatik71@gmail.com','penguji','["penguji","wawancara"]','["UPTD Puskesmas Teluk Dalam"]',true,'2026-12-01 04:28:55.941+00',''2026-12-11 03:57:11.989+00'',1)
    ) as t(id, nama, email, role, jroles, junits, aktif, dibuat, login_terakhir, sver)
  loop
    -- 1) Lewati bila akun aplikasi sudah ada / bukan target
    if exists (select 1 from users where lower(email) = lower(acct.email)) then
      n_skip := n_skip + 1; continue;
    end if;
    if exists (select 1 from users where id = acct.id) then
      n_skip := n_skip + 1; continue;
    end if;
    if acct.role = 'pelamar' and not v_import_pelamar then
      n_skip := n_skip + 1; continue;
    end if;

    -- 2) Supabase Auth: pakai user yang sudah ada, atau buat baru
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
    end if;

    -- 3) Baris akun aplikasi (users) — pass/foto/totp/reset dibiarkan NULL
    insert into users (id, auth_uid, name, email, role, active, roles, units,
                       sess_ver, created_at, last_login_at)
    values (acct.id, au, acct.nama, lower(acct.email), acct.role, acct.aktif,
            acct.jroles::jsonb, acct.junit::jsonb, acct.sver,
            acct.dibuat::timestamptz, acct.login_terakhir::timestamptz)
    on conflict (id) do nothing;
    if acct.role = 'pelamar' then
      insert into profiles (user_id, pendidikan, pengalaman, org)
      values (acct.id, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb)
      on conflict (user_id) do nothing;
      n_pel := n_pel + 1;
    else
      n_staff := n_staff + 1;
    end if;
  end loop;

  perform sirek_log_event('IMPORT_USERS', 'csv-neon-200',
    format('Impor CSV users lama: %s staf, %s pelamar, %s dilewati', n_staff, n_pel, n_skip));
  if not exists (select 1 from users where role = 'superadmin') then
    raise warning 'BELUM ADA SUPERADMIN — jalankan 06-users-awal.sql (1 baris superadmin)';
  end if;
  raise notice 'RINGKASAN: % staf, % pelamar diimpor, % dilewati', n_staff, n_pel, n_skip;
end $$;

-- ============================================================
-- VERIFIKASI
-- ============================================================
select role, count(*) as jumlah from users group by role order by jumlah desc;

select id, name, email, role, active, created_at
from users
where role <> 'pelamar'
order by case role
  when 'superadmin' then 1 when 'operator' then 2 when 'penguji' then 3
  when 'wawancara' then 4 when 'kapdus' then 5
end, email;
