# CEKLIS — Login SIREK (status: superadmin PULIH; sisanya = penautan 1.121 akun + deploy sw.js v64)

> **Update 14 Desember 2026 (pemeriksaan penuh terhadap file lengkap + server produksi):**
> 1. Login **superadmin** — sudah pulih dan terverifikasi: `POST /auth/v1/token` sandi `Aida2007###` → **HTTP 200**; bug Service Worker (pemotongan header) sudah diperbaiki sejak v62.
> 2. Login **selain superadmin** — akar masalah ditemukan: **1.121 dari 1.326 akun belum tertaut dengan Supabase Auth** (`users.auth_uid` NULL / akun Auth tidak ada). Hampir semua akun staf riil ikut: 9 dari 11 operator, 3 dari 5 penguji, 1 kapdus (`ismimufidahim@gmail.com`), 1.107 pelamar. Contoh nyata di audit: `LOGIN_GAGAL — amel87.sdmk@gmail.com`.
> 3. Bukan bug aplikasi, bukan salah sandi — data penggunanya ada; yang belum ada adalah **akun Auth + penghubung `auth_uid`**. Akun-akun yang sudah tertaut (205) login normal.
> 4. Batas "1000 pengguna" — sudah selesai di v2.0.4 (pull berpaginasi); server kini melaporkan **1.326** pengguna dan seluruhnya termuat.
>
> **Dua tindakan yang tersisa:** (A) jalankan skrip penautan di SQL Editor, (B) deploy 3 berkas kode (v2.0.5).

---

## Langkah A — Jalankan `supabase/13-tautkan-akun-auth.sql` (perbaikan inti)

1. Supabase Dashboard → **SQL Editor** → New query.
2. Tempel **seluruh isi** `supabase/13-tautkan-akun-auth.sql`.
3. (Opsional) sunting sandi awal `v_sandi` di bagian atas blok (bawaan `Ganti@Sandi2026`).
4. **Run** → tunggu 1–3 menit sampai `RINGKASAN` muncul (±1.120 akun × bcrypt).
5. Verifikasi bawaan skrip: `tanpa_auth = 0` untuk semua role (superadmin legacy sengaja dilewati — demi keamanan; superadmin resmi `superadmin@sirek.go.id` sudah aktif).
6. Uji langsung: login akun yang tadinya gagal (mis. `amel87.sdmk@gmail.com`, `ismimufidahim@gmail.com`) dengan sandi awal → masuk dashboard.
7. Minta setiap pengguna **ganti sandi setelah login pertama** (atau reset satuan via Superadmin → Pengguna).

Detail lengkap: [docs/PANDUAN-TAUTKAN-AKUN-AUTH.md](docs/PANDUAN-TAUTKAN-AKUN-AUTH.md).

## Langkah B — Deploy kode v2.0.5 (pesan kegagalan yang akurat)

1. Salin ke repo GitHub (posisi sama): `js/sync.js`, `js/views-public.js`, `sw.js`, `supabase/13-tautkan-akun-auth.sql`, `docs/PANDUAN-TAUTKAN-AKUN-AUTH.md`.
2. Commit → push → tunggu Pages build ±1 menit.
3. Verifikasi `https://sirekv1.sdmkdinkeskukar.org/sw.js` memuat `sirek-v64-supabase`.
4. Muat ulang halaman **2×** (reload kedua mengaktifkan SW baru).

> Skrip SQL (Langkah A) adalah yang memulihkan login. Langkah B hanya menyempurnakan
> isi pesan bila kelak ada kasus serupa — urutan yang disarankan: **A dulu, lalu B**.

## Langkah C — Rapikan keamanan setelah masuk

1. **Profil → Ubah Kata Sandi** — ganti sandi superadmin ke yang final (sandi lama pernah terekspos di chat).
2. Aktifkan **2FA** untuk superadmin & operator.
3. Dashboard Supabase → Authentication → Users → jumlah harus ±1.531 (1.326 pengguna aplikasi ± pendaftar baru); hanya akun yang dikenal.

---

## Pohon diagnosis terkini (v2.0.5)

| Gejala | Kemungkinan | Cek |
|---|---|---|
| `sw.js` masih `v63` | Build Pages belum selesai / belum push | Tunggu ±1 menit; ulang verifikasi |
| Login staf: `invalid_credentials` (400) | Skrip penautan belum dijalankan, atau sandi ≠ `v_sandi` | Jalankan Langkah A; login dengan sandi awal |
| Login staf: "belum tertaut (auth_uid kosong)" | Baris users ada, akun Auth ada, penautan belum jalan | Jalankan Langkah A (idempotent) |
| 401 `permission denied ...` (42501) | Tabel tanpa GRANT | Jalankan `11-grants-supabase.sql` |
| Daftar Pengguna berhenti di 1000 | SW/JS masih versi lama | Deploy v2.0.4+ (sync.js berpaginasi), reload 2× |
| Console 400/401 tetapi aplikasi masuk | Sisa log percobaan lama | Abaikan — sesi sudah aktif |

---

## Bukti pemeriksaan (ringkas — 14 Desember 2026)

| Uji | Hasil |
|---|---|
| `POST /auth/v1/token` sandi `Aida2007###` | **200** — login superadmin pulih |
| `sirek_health` | `users: 1326`, reachable — Status Sistem menampilkan angka utuh |
| `users_view` (sesi superadmin) | 1.326 baris; **205 tertaut, 1.121 `auth_uid` NULL**; tanpa duplikat email/auth_uid |
| Distribusi yang tidak tertaut | 1.107 pelamar, 9 operator, 3 penguji, 1 kapdus, 1 superadmin legacy |
| GoTrue langsung pada 4 email tanpa tautan | `400 Invalid login credentials` — akun Auth memang belum ada |
| Audit 14 Des 06:26 | Pelamar tertaut login normal (`LOGIN_OK imadewindhusuputra`) |
| Audit 14 Des 06:34 | `LOGIN_GAGAL amel87.sdmk@gmail.com` — operator tidak tertaut (bukti gejala) |
| RPC `sirek_bank_soal` dgn paginasi | Berjalan tanpa galat (patch 12 aktif) |
| Login akun tertaut di browser sungguhan (v62+) | token 200 → users_view 200 → dashboard `#/app` |
