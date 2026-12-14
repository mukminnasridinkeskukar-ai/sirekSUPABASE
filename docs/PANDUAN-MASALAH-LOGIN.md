# PANDUAN — Mengapa Kata Sandi Terus Gagal di SIREK (dan Cara Memperbaikinya)

Tanggal pemeriksaan: 14 Desember 2026
Objek: SIREK v2.0 (Supabase Auth) — alur login `views-public.js` → `sync.js` → Supabase GoTrue

---

## 1. Ringkasan Temuan

Alur login SIREK: halaman Masuk → `serverLogin()` → `supabase.auth.signInWithPassword()`.
Bila server tidak dapat dihubungi, aplikasi **secara otomatis jatuh ke mode offline** dan
memverifikasi sandi terhadap **cache lokal peramban** — inilah sumber hampir semua laporan
"sandi gagal terus": cache lokal pada perangkat baru **kosong**, sehingga **apa pun** yang
diketik pasti gagal dengan pesan *"Email atau kata sandi salah."*

Ditemukan pula **2 bug nyata pada pesan kegagalan** (sudah diperbaiki dalam paket ini):

1. **Mapping salah di `js/sync.js`** — Supabase (GoTrue) mengembalikan satu pesan yang sama,
   *"Invalid login credentials"*, baik untuk **email tak dikenal** maupun **sandi salah**.
   Kode lama memetakannya menjadi *"Email tidak terdaftar."* + kode `EMAIL_NOT_FOUND`, yang
   memicu jalur daftar-ulang pelamar → ditolak server 409 → pengguna muncul di loop
   *"Email sudah terdaftar — silakan masuk dengan akun tersebut."* tanpa henti.
2. **Fallback offline yang menyembunyikan penyebab di `js/views-public.js`** — saat
   `SIREK_CONFIG` kosong atau Supabase tidak terjangkau, pesan penyebab aslinya tidak
   ditampilkan (tidak ada toast), pengguna hanya melihat *"Email atau kata sandi salah."*
   dari cache lokal — padahal sandinya benar.

---

## 1b. HASIL UJI LIVE 14 Desember 2026 — superadmin@sirek.go.id

Uji coba langsung di `https://sirekv1.sdmkdinkeskukar.org/#/login` (browser otomatis):

| Pemeriksaan | Hasil |
|---|---|
| Konfigurasi `SIREK_CONFIG` di situs live | **Sudah diisi** (`https://xqaawnsyutlypkigrdlt.supabase.co`) — deploy v61 berjalan |
| RPC `sirek_health` dari halaman | **200 OK** — koneksi Supabase & database NORMAL (isu CORS/PNA sebelumnya tidak mengganggu login) |
| Login `superadmin@sirek.go.id` + sandi yang diberikan | **HTTP 400** `invalid_credentials` — "Invalid login credentials" |
| Login dengan sandi default paket (`Ganti@Sandi2026`) | **HTTP 400** `invalid_credentials` — juga ditolak |

**Interpretasi:** koneksi dan aplikasi sudah sehat; yang gagal hanyalah kredensial di Supabase
Auth. Karena GoTrue tidak membedakan "email tidak ada" vs "sandi salah", ada dua kemungkinan:
(1) `supabase/06-users-awal.sql` **belum dijalankan / gagal / dijalankan di project lain**
(akun belum eksis), atau (2) akun dibuat dengan **sandi lain** dari yang dipakai sekarang.

**Solusi pasti (kedua kasus sekaligus):** jalankan `supabase/10-pemulihan-superadmin.sql`
di SQL Editor Supabase (ganti `v_sandi` terlebih dahulu). Skrip idempoten: membuat akun bila
belum ada, mereset sandi + membuang sesi lama bila sudah ada, menautkan baris `users`,
menghapus 2FA lama, lalu login dengan sandi baru dan **segera ganti sandi di aplikasi**.

> Keamanan: sandi yang pernah dikirim lewat chat dianggap terekspos — setelah pemulihan,
> ganti ke sandi baru yang tidak pernah dibagikan, dan aktifkan kembali 2FA.

---

## 1c. ERROR SQL 42883 "character varying = uuid" saat menjalankan skrip pemulihan

**Gejala** (SQL Editor Supabase):

```
ERROR:  42883: operator does not exist: character varying = uuid
QUERY:  delete from auth.refresh_tokens where user_id = au
CONTEXT:  PL/pgSQL function inline_code_block line 59 at SQL statement
```

**Akar masalah — terbukti lewat reproduksi di PostgreSQL lokal (14 Des 2026):** kolom
`auth.refresh_tokens.user_id` pada project Supabase Anda bertipe **`character varying`**,
bukan `uuid` seperti skema standar Supabase. Pernyataan
`delete from auth.refresh_tokens where user_id = au` (variabel `au` bertipe uuid) karenanya
membandingkan varchar dengan uuid — PostgreSQL menolak dengan 42883. Angka `line 59`
adalah posisi pernyataan `delete` di dalam DO block (baris 83 pada berkas) — penomoran
baris plpgsql dikalibrasi langsung di PostgreSQL: reproduksi menghasilkan error yang
persis identik karakter-demi-karakter.

| Uji lokal | Hasil |
|---|---|
| Berkas pemulihan lama di skema standar (`uuid`) | SUKSES — berkas benar untuk Supabase standar |
| Berkas pemulihan lama dengan kolom `character varying` | **ERROR 42883 identik dengan laporan** |
| Berkas perbaikan (deteksi tipe) dengan kolom `character varying` | SUKSES |
| Berkas perbaikan (deteksi tipe) dengan kolom `uuid` | SUKSES (jalur cepat tetap terpakai) |

**Konsekuensi untuk Anda:** DO block berjalan dalam SATU transaksi — saat gagal, SEMUA
perubahan di-rollback. Database **tidak berubah sama sekali**; berkas aman dijalankan ulang.

**Perbaikan yang sudah diterapkan:** `supabase/10-pemulihan-superadmin.sql` kini mendeteksi
tipe kolom dulu — bila `uuid`, perbandingan langsung (tetap memakai indeks); tipe lain
memakai cast dinamis. Saat dijalankan, skrip mencetak NOTICE
`auth.refresh_tokens.user_id bertipe: ...` sebagai diagnostik.

**Wajib dijalankan ulang juga:** `supabase/02b-rpc-auth.sql` — fungsi RPC
`sirek_revoke_sessions` (dipakai reset sandi Superadmin & pemulihan token) mengandung pola
yang sama dan **akan gagal 42883 yang sama** setiap kali reset sandi dilakukan dari aplikasi.
Berkas baru sudah adaptif; seluruh berkas idempoten — jalankan ulang di SQL Editor.

---

## 1d. HTTP 401 "permission denied" (42501) pada lowongan / settings / counters

**Gejala** (console browser — dapat muncul terutama setelah login berhasil):

```
Failed to load resource: the server responded with a status of 401
GET /rest/v1/lowongan → {"code":"42501","message":"permission denied for table lowongan",
"hint":"Grant the required privileges to the current role with: GRANT SELECT ON public.lowongan TO anon;"}
```

**Penyebab:** tabel dibuat tanpa hak akses bawaan Supabase — role `anon`,
`authenticated`, dan `service_role` tidak memiliki GRANT apa pun pada skema `public`.
RPC tetap bekerja (fungsi ber-SECURITY DEFINER; EXECUTE otomatis untuk PUBLIC), tetapi
seluruh baca/tulis tabel langsung lewat supabase-js ditolak — sehingga login dapat
berhasil (GoTrue 200 + token) **namun data aplikasi tetap gagal dimuat**.

**Perbaikan:** jalankan `supabase/11-grants-supabase.sql` — GRANT standar Supabase
pada seluruh tabel/view/sequence/fungsi yang ada + `alter default privileges` agar
objek yang dibuat kelak otomatis ber-hak + jaring pengaman RLS. Aman: seluruh 18 tabel
sudah mengaktifkan RLS + policies (03-rls-policies.sql), sehingga GRANT tidak membuka
akses di luar policies. Verifikasi bawaan berkas: tabel `has_table_privilege` harus
menampilkan `true` di semua kolom.

**Status 14 Des 2026 (uji langsung):** setelah skrip pemulihan dijalankan,
`grant_type=password` untuk `superadmin@sirek.go.id` mengembalikan **HTTP 200 +
access_token** — kredensial sudah benar; masalah tersisa hanyalah GRANT di atas.
Baris console `400` pada `sirek_daftar_pelamar` berasal dari JS lama yang masih
ter-cache (bug auto-daftar yang telah diperbaiki v61) — hilang setelah muat ulang
2× atau hapus data situs.

---

## 1e. Login selain superadmin gagal — 1.121 akun belum tertaut dengan Supabase Auth (14 Des 2026)

**Gejala:** akun staf riil / pelamar lama gagal login ("Email atau kata sandi salah."
atau "Email tidak terdaftar."), padahal superadmin normal dan data penggunanya jelas
ada. Contoh nyata di audit: `LOGIN_GAGAL — amel87.sdmk@gmail.com (operator)`.

**Akar masalah (angka dari server):** dari **1.326** baris `users`, hanya **205**
yang tertaut (`auth_uid` terisi — hasil impor CSV 200 akun + akun awal staf).
**1.121 baris** (1.107 pelamar, 9 operator, 3 penguji, 1 kapdus, 1 superadmin legacy)
diimpor dari sistem lama **tanpa akun `auth.users` dan/atau tanpa `auth_uid`** —
penghubung antara sesi autentikasi dan data aplikasi tidak ada, sehingga:
GoTrue menolak (tanpa akun Auth) atau sesi dibuang (baris tak ditemukan).

**Perbaikan:** jalankan `supabase/13-tautkan-akun-auth.sql` di SQL Editor —
idempotent, menautkan akun yang sudah ada di `auth.users` dan membuatkan akun Auth
(sandi awal `Ganti@Sandi2026`, dapat disunting) untuk yang belum, **kecuali** baris
superadmin legacy yang sengaja dilewati demi keamanan. Panduan lengkap + checklist:
[docs/PANDUAN-TAUTKAN-AKUN-AUTH.md](PANDUAN-TAUTKAN-AKUN-AUTH.md).

**Pendamping (v2.0.5):** pesan kegagalan kini jujur — "belum tertaut (auth_uid
kosong)" tidak lagi tampil sebagai "Email tidak terdaftar." (`js/sync.js`,
`js/views-public.js`, cache SW `sirek-v64-supabase`).

---

## 2. Pohon Diagnosis — Cocokkan Pesan yang Anda Lihat

### A. Pesan: "Email atau kata sandi salah." — terus-menerus, walau sandi yakin benar

**Penyebab #1 (paling sering): `window.SIREK_CONFIG` di `index.html` masih KOSONG.**
Saat pemeriksaan, nilai ini **masih kosong** baik di zip maupun di situs yang live.
Aplikasi tanpa konfigurasi = selalu mode offline = selalu gagal.

Perbaikan:
1. Buka `index.html`, isi:
   ```js
   window.SIREK_CONFIG = {
     supabaseUrl: 'https://xxxxxxxxxxxxxxxx.supabase.co',  // Project Settings → API
     supabaseAnonKey: '<Anon / Publishable Key>'
   };
   ```
2. Deploy ulang (push ke GitHub), muat ulang halaman dengan Ctrl+F5.
3. Verifikasi cepat tanpa deploy: buka
   `https://sirekv1.sdmkdinkeskukar.org/?sburl=<URL-Supabase>&sbkey=<AnonKey>`
   (dukungan bawaan `js/supabase.js` — hanya untuk uji cepat, jangan dijadikan permanen).

**Penyebab #2: Supabase tidak terjangkau.**
- Project Supabase **pause** — paket free tier otomatis pause setelah ±1 minggu tidak aktif.
  Buka Dashboard Supabase → jika tampak "Project paused" → **Restore project**.
- Jaringan kantor/proxy **memblokir `*.supabase.co`**. Uji dari PC kantor:
  buka `https://<project-ref>.supabase.co/rest/v1/` di browser — bila gagal total,
  minta TI kantor membuka domain tersebut (ini jaringan yang sama yang sebelumnya
  menimbulkan isu address space `local` pada domain sirekv1 — cek
  `docs/PANDUAN-PERBAIKAN-CORS-PNA.md`).

Setelah perbaikan ini, login yang benar akan menghasilkan pesan **"Selamat datang, ..."**.

### B. Pesan: "Email tidak terdaftar." (pada versi lama) / "Email atau kata sandi salah." (versi baru)

Berarti permintaan **benar-benar sampai ke Supabase** namun kredensial ditolak. Karena GoTrue
tidak membedakan email vs sandi, periksa berurutan:

1. **Salah ketik** — caps lock, spasi di awal/akhir, email salah domain.
   Catatan: email disimpan huruf kecil; ketikan email besar/kecil tetap diterima.
2. **Akun belum pernah dibuat di Supabase** — jalankan `supabase/06-users-awal.sql`
   (akun staf) di SQL Editor. Sandi awal = nilai variabel `v_sandi` yang dipakai saat
   menjalankan skrip tersebut (default pada paket: `Ganti@Sandi2026` — WAJIB diganti
   sebelum produksi; bila sudah diganti saat itu, gunakan nilai yang waktu itu dipakai).
3. **Akun lama migrasi Neon** — hash PBKDF2 sistem lama **tidak dapat dipindahkan** ke
   Supabase Auth, jadi sandi lama **memang tidak bisa dipakai**. Solusi resmi:
   - gunakan sandi awal dari berkas `sandi-awal-akun-RAHASIA.json` yang dihasilkan
     `tools/migrasi-neon-ke-supabase.mjs`, **atau**
   - minta Superadmin mereset: menu **Pengguna → tombol Reset Kata Sandi**
     (RPC `sirek_admin_reset_pass` — bcrypt baru + seluruh sesi lama ditutup), **atau**
   - Superadmin menerbitkan token pemulihan (Superadmin → ikon 🔒 → bagikan tautan
     `#/reset?token=…` — berlaku terbatas).

### C. Loop: "Email sudah terdaftar — silakan masuk dengan akun tersebut." berulang

Ini **bug versi lama** (sudah diperbaiki di paket ini): email memang sudah ada di server
tetapi sandi yang diketik tidak cocok, lalu aplikasi mencoba mendaftarkan ulang dan ditolak 409.
Perbaikan versi baru menampilkan pesan yang benar:
*"Email sudah terdaftar di server, tetapi tidak cocok dengan kata sandi ini. Minta Superadmin
mereset kata sandi Anda."*
Langkah Anda: **Superadmin → Pengguna → Reset Kata Sandi** untuk email tersebut, lalu login
dengan sandi baru dan segera ganti sandi di Profil.

### D. Kolom OTP muncul / "Kode OTP salah"

Akun superadmin/operator dengan 2FA/TOTP aktif menuntut kode dari aplikasi authenticator.
Sandi bisa benar namun login tetap gagal bila OTP salah/kedaluwarsa (kode berganti tiap 30 detik).
Bila authenticator hilang, minta Superadmin menonaktifkan 2FA akun tersebut lewat menu Pengguna,
atau reset sandi (reset juga menutup konfigurasi lama yang bermasalah).

### E. "Konfigurasi Supabase belum terisi — hubungi administrator." / "Layanan tidak dapat diakses saat ini."

Pesan ini **versi baru muncul jujur** (sebelumnya disembunyikan). Artinya: konfigurasi kosong
atau Supabase tidak terjangkau — ikuti bagian A di atas. Tidak ada yang salah dengan sandi Anda.

### F. Sandi benar tetapi tetap "Email tidak terdaftar." — Service Worker membuang header apikey (v1.8.2, SUDAH DIPERBAIKI)

Gejala khas: **kata sandi sudah benar** (dipulihkan lewat skrip / diverifikasi di dashboard
Supabase), login tetap ditolak dengan pesan "Email tidak terdaftar." — dan di console muncul
`GET /rest/v1/users_view ... 401` **tepat setelah** `POST /auth/v1/token ... 200`.

**Penyebab (terbukti dengan pengujian browser sungguhan):** handler `fetch` pada Service
Worker versi lama ikut mencegat **seluruh GET — termasuk permintaan lintas-origin ke
`*.supabase.co`** — dan pada cache-miss mengulang permintaan memakai `fetch(url)` polos.
Bentuk itu **membuang seluruh header**, termasuk `apikey` dan `Authorization`. Gateway
Supabase membalas:

```json
HTTP 401 {"message":"No API key found in request",
          "hint":"No `apikey` request header or url param was found."}
```

Alur kegagalan lengkap: login GoTrue **berhasil** (200) → aplikasi membaca profil dari
`users_view` (GET) → dibajak SW → header hilang → 401 → aplikasi menanggapinya sebagai
"profil tidak ada" → sign-out otomatis → toast `EMAIL_NOT_FOUND` → **"Email tidak terdaftar."
(BUKAN karena email tidak terdaftar dan BUKAN karena sandi salah.)** Setelah halaman dimuat
ulang (SW sudah aktif), GET publik pun ikut 401 (`lowongan`, `settings`, `counters`) sehingga
data aplikasi terlihat kosong.

**Perbaikan (sw.js v1.8.2, cache `sirek-v62-supabase`):** permintaan lintas-origin kini
**tidak disentuh sama sekali** — kembali ke peramban apa adanya dengan seluruh header utuh:

```js
var __u = new URL(req.url);
if (__u.origin !== self.location.origin) return;   // Supabase dsb. lewat tanpa dibajak
```

Caching shell tetap berjalan untuk aset origin sendiri (GitHub Pages). Deploy `sw.js` baru,
lalu muat ulang halaman **2×** (reload kedua mengaktifkan SW baru). Verifikasi: view-source
`https://sirekv1.sdmkdinkeskukar.org/sw.js` harus memuat `sirek-v62-supabase`.

---

## 3. Ringkasan Perbaikan Kode dalam Paket Ini

| Berkas | Perubahan |
|---|---|
| `js/sync.js` | `serverLogin()`: "Invalid login credentials" kini dipetakan jujur ke **WRONG_PASS** ("Email atau kata sandi salah."), bukan lagi "Email tidak terdaftar." (EMAIL_NOT_FOUND) yang memicu loop daftar-ulang 409 |
| `js/views-public.js` | `doLogin()`: saat server tak terjangkau/konfigurasi kosong dan email tidak ada di cache lokal, **penyebab aslinya kini ditampilkan** (bukan pesan misleading dari fallback offline); pesan 409 diubah menjadi arahan yang memutus loop |
| `index.html` | Komentar blok konfigurasi diberi peringatan tegas: config kosong = semua login pasti gagal |
| `sw.js` | Cache service worker dinaikkan `sirek-v60-supabase` → `sirek-v61-supabase` agar perangkat yang memasang SW lama menarik versi baru |
| `sw.js` (v1.8.2) | **Perbaikan kritis:** handler fetch tidak lagi mencegat GET lintas-origin (Supabase). Sebelumnya header `apikey`/`Authorization` dibuang pada refetch → 401 "No API key found in request" → login gagal "Email tidak terdaftar" walau sandi benar. Cache kini `sirek-v62-supabase` |
| `README.md` | Troubleshooting ditambah 2 gejala di atas |
| `supabase/13-tautkan-akun-auth.sql` (v2.0.5) | **Perbaikan inti login non-superadmin:** menautkan 1.121 akun aplikasi ↔ Supabase Auth (taut bila akun Auth sudah ada, buat bila belum — sandi awal dapat disunting; superadmin legacy dilewati demi keamanan). Idempotent + 3 kueri verifikasi + jejak audit `TAUT_AKUN_AUTH` |
| `js/sync.js` (v2.0.5) | Kasus "sesi terbuka tetapi akun belum tertaut" (auth_uid kosong) kini menampilkan penyebab & solusi yang benar — bukan lagi "Akun tidak terdaftar." |
| `js/views-public.js` (v2.0.5) | Jalur `EMAIL_NOT_FOUND` tanpa baris lokal menampilkan pesan server yang akurat (bukan "Email tidak terdaftar.") |
| `sw.js` (v2.0.5) | Cache `sirek-v63-supabase` → `sirek-v64-supabase` |

Tidak ada perubahan skema database, RPC, atau alur bisnis — murni lapisan pesan & fallback.

---

## 4. Checklist Uji Setelah Deploy

- [ ] Isi `SIREK_CONFIG` di `index.html` → deploy → buka dengan Ctrl+F5.
- [ ] Login staf dengan akun dari `06-users-awal.sql` → berhasil masuk dashboard.
- [ ] Login dengan sandi salah sengaja → pesan kini "Email atau kata sandi salah." (bukan "Email tidak terdaftar").
- [ ] Login superadmin dengan sandi yang benar pada **perangkat yang SW-nya sudah aktif** (halaman pernah dimuat ulang) → masuk dashboard; tidak ada 401 `users_view` di console.
- [ ] Dengan config sengaja dikosongkan (uji di tab lain) → pesan kini "Konfigurasi Supabase belum terisi…" (jujur, bukan misleading).
- [ ] Superadmin reset sandi satu akun → login dengan sandi baru berhasil; sesi lama perangkat lain terputus.
- [ ] Cek log audit: percobaan gagal tercatat `LOGIN_GAGAL` dengan penyebab yang benar.

---

## 5. Catatan Keamanan

- Peralihan ke Supabase Auth membuat sandi diverifikasi server (bcrypt di `auth.users`);
  klien tidak pernah menyimpan/menghitung hash untuk keputusan login.
- Pesan kegagalan disatukan ("Email atau kata sandi salah.") **sesuai praktik anti-enumerasi**
  — sama seperti perilaku GoTrue sendiri — agar penyerang tidak dapat membedakan email
  terdaftar vs tidak. Pesan lebih spesifik hanya untuk kondisi non-kredensial
  (konfigurasi, konfirmasi email, 2FA, rate limit).
- Sesi pelamar yang baru mendaftar langsung aktif tanpa verifikasi email (desain brief);
  pertimbangkan mengaktifkan verifikasi email Supabase bila kebijakan instansi menuntut.
