# Panduan Konfigurasi Supabase — SIREK v2

Panduan langkah-demi-langkah menyiapkan backend Supabase untuk SIREK. Seluruh langkah dilakukan di **antarmuka web Supabase** (tanpa CMD).

---

## 1. Buat Project

1. Masuk ke [supabase.com](https://supabase.com) → **New project**.
2. Nama: `sirek-kukar` (bebas). Region yang disarankan: **Singapore (ap-southeast-1)** — latensi terendah dari Indonesia.
3. Simpan **Database Password** dengan aman (untuk koneksi tool migrasi, bukan frontend).
4. Tunggu project terprovisi (± 2 menit).

## 2. Jalankan Skema (SQL Editor)

Buka **SQL Editor** → **New query**, tempel isi file, klik **Run**. **Urutan wajib** (setiap file idempotent — aman dijalankan ulang):

| Urutan | File | Isi |
|---|---|---|
| 1 | `supabase/01-schema.sql` | 16 tabel + relasi + index + trigger periode lamaran |
| 2 | `supabase/02-functions.sql` | Helper RBAC + seluruh trigger validasi server-side |
| 3 | `supabase/02b-rpc-auth.sql` | RPC auth — registrasi mandiri pelamar ATOMIK (langsung aktif), buat akun staf, reset sandi, audit berantai hash |
| 4 | `supabase/02c-rpc-cbt.sql` | RPC bank soal, CBT start/submit, 2FA TOTP, health, sidik jari sync |
| 5 | `supabase/03-rls-policies.sql` | RLS, views per-role, keanggotaan kolom sensitif |
| 6 | `supabase/04-storage.sql` | 3 bucket privat + kebijakan Storage |
| 7 | `supabase/05-seed.sql` | Master formasi (19 kode profesi), settings, periode 2026, counter |
| 8 | `supabase/06-users-awal.sql` | Akun awal staf: superadmin, operator, penguji, wawancara, kapdus (bukan pelamar) |
| 9* | `supabase/08-sync-sequence.sql` | *Setelah migrasi data*: sinkron semua sequence ke max(id) — anti benturan PK (butir B.5) |
| 10* | `supabase/09-verifikasi-checksum.sql` | *Setelah migrasi data*: dijalankan di Neon **dan** Supabase, hasil dibandingkan (butir B.6) |

(*) Baris 9–10 hanya dijalankan setelah alat migrasi data (`tools/migrasi-neon-ke-supabase.mjs`) berjalan; urutan wajib konfigurasi tetap 1–8.

Tanda keberhasilan: pesan `Success. No rows returned` pada setiap eksekusi. Untuk memeriksa cepat, jalankan di SQL Editor:

```sql
select count(*) from users;         -- 0 (belum ada akun)
select count(*) from formasi_master; -- 19
select * from settings;              -- 1 baris default
```

## 2b. Buat Akun Awal Staf (bukan pelamar)

`supabase/06-users-awal.sql` membuat 5 akun staf sekaligus: **superadmin, operator, penguji, wawancara, kapdus**. Pelamar sengaja **tidak** dibuat lewat SQL — mereka mendaftar sendiri lewat halaman **Daftar**, lalu baris `users` + `profiles` dibuat otomatis oleh RPC `sirek_register_profile`.

Langkah:

1. Buka file `supabase/06-users-awal.sql`, sunting dua hal:
   - **Blok "DATA AKUN"** — ganti nama & email tiap baris sesuai staf instansi Anda (satu baris = satu akun; salin baris untuk menambah staf).
   - **Variabel `v_sandi`** — ganti sandi default sebelum dijalankan.
2. Tempel & Run di SQL Editor (setelah `05-seed.sql`). Idempotent — akun yang sudah ada dilewati, aman dijalankan ulang.
3. Di akhir output muncul tabel verifikasi berisi seluruh akun staf (`role <> 'pelamar'`).
4. Bagikan email + sandi awal ke staf, lalu minta mereka segera mengganti sandi setelah login pertama. Superadmin juga dapat mengganti sandi siapa pun lewat menu **Superadmin → Pengguna → Reset Kata Sandi**.

> Bila email staf sudah ada di Authentication → Users (mis. dibuat manual dari dashboard), script tidak membuat ulang — cukup menautkannya ke baris `users` tanpa mengubah sandi yang sudah ada.

## 3. Ambil Kredensial Frontend

**Project Settings → API**:

- **Project URL** → `https://xxxxxxxx.supabase.co`
- **anon public / Publishable key** → kunci panjang `eyJ…`

Kedua nilai ini **aman untuk browser** — keamanan data ditegakkan oleh RLS, bukan oleh kerahasiaan kunci anon.
> ⚠️ **`service_role` TIDAK BOLEH** ditempatkan di frontend. Kunci itu hanya dipakai alat migrasi (`tools/*.mjs`) di komputer/server Anda.

Buka `index.html`, isi blok konfigurasi:

```js
window.SIREK_CONFIG = {
  supabaseUrl:  'https://xxxxxxxx.supabase.co',
  supabaseAnonKey: 'eyJhbGciOi…'
};
```

## 4. Atur Auth (Authentication → Settings)

| Pengaturan | Nilai | Alasan |
|---|---|---|
| **Disable sign-ups** | **OFF** (biarkan terbuka) | Registrasi mandiri pelamar adalah fitur SIREK. Pembatasan role tetap dijaga RLS + trigger (setiap pendaftar mandiri selalu ber-role `pelamar`). |
| **Confirm email** / Enable email confirmation | **OFF** (disarankan) | Registrasi pelamar kini berjalan lewat RPC `sirek_daftar_pelamar` yang **langsung menandai akun terkonfirmasi** (`email_confirmed_at = now()`) dan membuka sesi via login biasa — alur tetap berfungsi apa pun posisi saklar ini. Tetap OFF agar sesuai ketentuan (tanpa verifikasi email) dan tidak membingungkan. |
| **Password min length** | 8 | Paritas kebijakan versi asli. |
| Site URL | URL **HTTPS produksi** — GitHub Pages (`https://USERNAME.github.io/sirek/`) **atau domain sendiri** (mis. via Vercel: `https://sirekv1.sdmdkdinkeskukar.org`) | Dasar tautan auth. |
| Redirect URLs | tambahkan URL produksi di atas (dengan & tanpa trailing slash) | Anti open-redirect. |

**Mekanisme registrasi pelamar (pembaruan):** setelah formulir Daftar dikirim, frontend memanggil RPC `sirek_daftar_pelamar` yang dalam **satu transaksi** membuat `auth.users` (terkonfirmasi, bcrypt server-side) + `auth.identities` + `users` (role dipaksa `pelamar`) + `profiles` + audit — gagal di langkah mana pun menggugurkan semuanya, sehingga mustahil ada akun Auth aktif tanpa profil. Email divalidasi formatnya dan ditolak bila sudah dipakai (tabel `users` maupun `auth.users`). Tidak ada verifikasi email dan tidak ada persetujuan superadmin; pembuatan akun staf tetap eksklusif Superadmin (tidak berubah).

> **Catatan pembaruan berkas:** versi terbaru `02b-rpc-auth.sql`, `02-functions.sql`, `02c-rpc-cbt.sql`, dan `04-storage.sql` memakai `search_path = public, extensions` pada seluruh fungsi (mencegah error 42883 `gen_random_bytes does not exist`) dan fungsi registrasi lama `sirek_register_profile` digantikan `sirek_daftar_pelamar`. **Jalankan ulang keempat file tersebut** di SQL Editor — semuanya `create or replace`, aman menimpa definisi lama; ALTER FUNCTION manual yang sempat Anda lakukan menjadi tidak diperlukan lagi (bila masih sisa, tidak mengganggu).

### 4a. Wajib HTTPS — menangani error "not a secure context" di Console

Aplikasi HANYA berfungsi bila diakses lewat **HTTPS**. Bila alamat di browser berbunyi **`Not secure`** (HTTP), Chrome memblokir seluruh fetch ke Supabase dengan pesan khas:

> Access to fetch at 'https://<ref>.supabase.co/rest/v1/…' from origin '…' has been blocked by CORS policy: The request client is not a secure context and the resource is in more-private address space 'local'.

Gejala: halaman tampil normal (landing, login tergambar), tetapi login gagal dan Console penuh `net::ERR_FAILED` pada `users_view`, `rpc/sirek_health`, dst. Penanganan berurutan:

1. **Paksa HTTPS di hosting.** Vercel menerbitkan sertifikat otomatis untuk domain kustom — buka *Project → Settings → Domains*: pastikan status `Valid Configuration` dan aktifkan redirect HTTP → HTTPS. Bila masih `Invalid Configuration`, perbaiki DNS domain (CNAME ke `cname.vercel-dns.com`) sampai sertifikat terbit, lalu selalu akses `https://…`.
2. **Cek DNS jaringan kantor.** Frasa *address space 'local'* berarti `*.supabase.co` di-resolve ke **IP privat/lokal** di jaringan tersebut (DNS firewall/intersepsi). Uji di komputer yang sama: `nslookup <ref>.supabase.co` — bila jawabannya `127.0.0.1`, `0.0.0.0`, atau IP `10.x`/`192.168.x`, minta admin jaringan mengizinkan domain `supabase.co`, atau sementara gunakan DNS publik (`1.1.1.1` / `8.8.8.8`). Uji banding cepat: buka aplikasi via hotspot HP — bila lancar, masalahnya di jaringan/DNS kantor, bukan di aplikasi.
3. **Cocokkan Site URL & Redirect URLs** di Supabase (Authentication → URL Configuration) dengan domain HTTPS final, jangan versi HTTP.

Aplikasi kini ikut membantu: bila dibuka via HTTP (bukan localhost), SIREK menampilkan peringatan jelas di layar — "Halaman ini harus dibuka via HTTPS…" — alih-alih hanya error console yang samar.

## 5. Storage (sudah dibuat oleh 04-storage.sql)

Bucket privat yang dibuat (Dashboard → Storage untuk melihat):

- `dokumen-pelamar` — dokumen pelamar (`pelamar/<id-akun>/umum/<jenis>-<waktu>.<ext>`)
- `template-dokumen` — template resmi panitia (`templates/…`)
- `arsip-sirek` — foto profil (`avatar/…`) + recycle-bin (`recycle/…`)

Jangan ubah bucket menjadi **public** — seluruh akses isi berkas berjalan lewat **signed URL** berumur terbatas yang diberikan sesuai kewenangan (RLS Storage). Bila Anda ingin menambah bucket lain (mis. `dokumen-seleksi`, `dokumen-kegiatan`, `berita-acara`, `dokumentasi`) untuk kebutuhan baru, tambahkan juga kebijakan Storage serupa di `04-storage.sql` — modul SIREK saat ini memakai tiga bucket di atas sesuai kebutuhan aktual sistem.

## 6. Peran Pengguna & Hak Akses

Role TIDAK diatur di Supabase Auth — melainkan di tabel `users` (kolom `role`/`roles`/`units`) seperti versi asli:

1. Buat akun pertama: daftar mandiri di aplikasi (jadi **pelamar**), lalu promosikan di SQL Editor:
   ```sql
   update users set role='superadmin', roles='["superadmin"]'::jsonb where email='email-anda';
   ```
2. Selanjutnya kelola akun & role sepenuhnya lewat aplikasi (Superadmin → **Pengguna & Role**) — termasuk membuat akun staf, menetapkan unit, dan menonaktifkan akun.

## 7. 2FA (TOTP) — tetap berfungsi

Fitur verifikasi dua langkah dipertahankan penuh (wajib untuk Superadmin & Operator): Profil → **Aktivasi/Pasang 2FA**. Secret tersimpan pada kolom yang **tidak dapat dibaca klien**; verifikasi dilakukan fungsi SQL (`sirek_2fa_*`, HMAC-SHA1 RFC 6238, jendela ±1, proteksi replay, recovery codes).

## 8. Uji Konektivitas

1. Buka aplikasi (lokal atau GitHub Pages) → landing/login tampil tanpa error konsol.
2. Login Superadmin → **Pengaturan → Status Sistem** → kartu menampilkan **"Terhubung & berfungsi"** (ini memanggil RPC `sirek_health`).
3. Buat lowongan pertama → cek tabel `lowongan` di SQL Editor berisi baris tersebut.

---

Lanjut: [PANDUAN-DEPLOY-GITHUB-PAGES.md](PANDUAN-DEPLOY-GITHUB-PAGES.md) · [LAPORAN-MIGRASI.md](LAPORAN-MIGRASI.md) (migrasi data Neon).
