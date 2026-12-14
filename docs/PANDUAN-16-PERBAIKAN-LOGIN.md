# PANDUAN — Patch 16: Perbaikan Login 403 + Penautan Mandiri Akun (v2.1.1, 15 Des 2026)

> Gejala: login gagal dengan toast **"akun belum tertaut (auth_uid kosong)"**
> dan console browser menampilkan `Failed to load resource: ... 403` —
> **padahal email dan kata sandi benar**. Terjadi pada SEMUA akun
> (superadmin, operator, pelamar).

## Penyebab (terverifikasi live 15 Des 2026)

- Setelah kata sandi benar, aplikasi membaca baris pengguna dari **`users_view`**
  (filter `auth_uid`). Query ini dijawab server dengan
  **42501 `permission denied for view users_view`** → PostgREST menerjemahkan
  menjadi **HTTP 403** → aplikasi menutup sesi dan menampilkan pesan lama yang
  salah arah ("belum tertaut").
- Akar: **patch 14** menjalankan `revoke all on all tables in schema public`
  — di PostgreSQL bentuk ini **juga mencabut privilege pada VIEW** — lalu hanya
  meng-grant ulang TABEL. Grant `SELECT` pada `users_view` dan `profiles_view`
  hilang. Bukti probe anon: `users_view` → 401 permission denied, sementara
  tabel `lowongan` → 200 normal.

## Langkah A — Jalankan `supabase/16-perbaikan-login.sql` (WAJIB, ±5 detik)

1. Supabase Dashboard → project `xqaawnsyutlypkigrdlt` → **SQL Editor** → New query.
2. Tempel **seluruh isi** `supabase/16-perbaikan-login.sql` → **Run**.
3. Output wajib mencetak `CEK 1 OK` s.d. `CEK 4 OK`:
   - CEK 1–2: grant `users_view` & `profiles_view` kembali untuk `authenticated`
     (pembatasan baris tetap oleh WHERE view + RLS users).
   - CEK 3–4: RPC **`sirek_tautkan_akun_saya()`** terpasang dan boleh
     dipanggil pengguna ber-sesi — penautan mandiri aman (cocok EMAIL tunggal,
     non-superadmin, auth_uid masih NULL, tanpa argumen klien, tercatat audit).

Patch ini idempotent (aman diulang) dan tanpa DROP/TRUNCATE/penghapusan data.
Patch 14 juga sudah dilengkapi grant ulang view — menjalankan ulang 14 kini aman.

## Langkah B — Deploy kode v2.1.1 (sw v67)

Commit & push: `js/sync.js`, `sw.js` (cache **v67**), `index.html` (2.1.1),
`supabase/14-perbaikan-integritas.sql`, `supabase/16-perbaikan-login.sql`,
`README.md`, `docs/PANDUAN-16-PERBAIKAN-LOGIN.md`. Muat ulang halaman **2×**
hingga `sw.js` memuat `sirek-v67-supabase`.

Perilaku baru pada login (kode v2.1.1):
- Query pengguna ditolak server → pesan **jujur** "server menolak akses data
  pengguna (403) ... jalankan 16-perbaikan-login.sql" (bukan lagi menuduh
  auth_uid kosong).
- Baris pengguna tidak ditemukan → sistem mencoba **penautan mandiri**
  (RPC patch 16): bila email sesi cocok dengan satu baris users yang belum
  tertaut (non-superadmin), login **langsung lanjut** — akun impor lama
  seperti `aidahuwaia0@gmail.com` bisa masuk tanpa perlu panitia.
- Penautan tidak memungkinkan (email tidak cocok/duplikat/superadmin legacy)
  → pesan jelas dengan dua opsi (penautan mandiri setelah patch 16, atau
  skrip massal 13) + pendaftaran pelamar.

## Verifikasi manual pasca-deploy

1. Login pelamar lama (akun impor) dengan kata sandinya → masuk dashboard;
   catatan audit server memuat `TAUT_AKUN_MANDIRI`.
2. Login operator/superadmin normal → tidak ada 403 di console.
3. Kata sandi salah → "Email atau kata sandi salah." (tanpa perubahan).
4. Akun tanpa kecocokan email → pesan jujur + arah perbaikan.

## Kehati-hatian keamanan

- RPC hanya MENAMBAH `auth_uid` pada baris dengan `auth_uid IS NULL` — tidak
  pernah memindah tautan antar akun.
- Baris role `superadmin` tidak pernah ditautkan otomatis (parity skrip 13);
  penautan superadmin legacy tetap manual via 10/13 oleh panitia.
- Tidak ada service_role di frontend; semua tetap di belakang RLS + WHERE view.
