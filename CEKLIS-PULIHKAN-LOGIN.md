# CEKLIS — Login Superadmin SIREK (status: sandi PULIH, tinggal deploy sw.js v62)

> **Update pemeriksaan (terverifikasi dengan browser sungguhan):**
> 1. Sandi `Aida2007###` **SUDAH DITERIMA** oleh Supabase GoTrue — `POST /auth/v1/token` → **HTTP 200**, token diterbitkan. Skrip pemulihan Anda **sudah berhasil**. Tidak perlu diulang.
> 2. Profil superadmin di tabel `users`/`users_view` **ada dan bisa dibaca** (role `superadmin`, `active=true`).
> 3. Penyebab "Email tidak terdaftar." yang tersisa = **bug Service Worker v61**: permintaan GET ke Supabase di-*intercept* dan diulang **tanpa header `apikey`/`Authorization`** → 401 `No API key found in request` → aplikasi salah menyimpulkan "profil tidak ada" → sign-out → toast "Email tidak terdaftar." Padahal email DAN sandi benar.
>
> Satu-satnya tindakan yang masih perlu: **deploy `sw.js` versi 62** (Langkah 1 di bawah), lalu muat ulang halaman 2×.

---

## Langkah 1 — Deploy `sw.js` v62 (perbaikan kritis)

1. Ambil `sw.js` baru dari paket `SIREK-perbaikan-login-v62.zip`.
2. Salin/menimpa `sw.js` di **root repository GitHub** situs (sejajar `index.html`).
3. Commit → push → tunggu GitHub Pages selesai build (± 1 menit; lihat tab *Actions*).

Isi perubahan (v61 → v62):

```js
/* v1.8.2 FIX KRITIS: ... */
var __u = new URL(req.url);
if (__u.origin !== self.location.origin) return;   // Supabase lewat tanpa dibajak
```

Sebelumnya: `fetch` handler ikut mencegat **semua** GET — termasuk lintas-origin ke
`*.supabase.co` — lalu mengulangnya via `fetch(url)` polos sehingga header `apikey`
dan `Authorization` **hilang**. Itulah sumber 401 `users_view` dan pesan
"Email tidak terdaftar." setelah sandi benar.

## Langkah 2 — Verifikasi SW baru sudah tayang

Buka `https://sirekv1.sdmkdinkeskukar.org/sw.js` di browser (atau curl). Baris
`var CACHE = '...'` harus berbunyi:

```
var CACHE = 'sirek-v62-supabase';
```

Bila masih `v61` → build Pages belum selesai / file belum ter-push.

## Langkah 3 — Muat ulang halaman 2×, lalu login

1. Buka `https://sirekv1.sdmkdinkeskukar.org/#/login` → **Ctrl+Shift+R** (hard reload).
2. Reload **sekali lagi** (reload kedua mengaktifkan Service Worker baru — perilaku standar PWA).
3. Login: `superadmin@sirek.go.id` + sandi yang Anda set di `v_sandi`
   (saat ini di server terverifikasi: **`Aida2007###`**).

**Hasil uji yang sama pada versi v62 (lokal, browser sungguhan):**
`token 200 → users_view 200 → masuk dashboard #/app` — sinkronisasi data berjalan
(DELETE audit 204, pull users 200).

## Langkah 4 — Rapikan keamanan setelah masuk

1. Menu **Profil → Ubah Kata Sandi** → ganti ke sandi final yang tidak pernah dibagikan
   (sandi lama pernah dibagikan di chat → dianggap terekspos).
2. Aktifkan kembali **2FA** untuk akun superadmin.
3. Dashboard Supabase → Authentication → Users → pastikan hanya akun staf yang dikenal.

---

## Bila setelah deploy v62 login masih gagal

| Gejala | Kemungkinan | Cek |
|---|---|---|
| `sw.js` masih memuat `v61` | Build Pages belum selesai / push belum sampai | Tunggu ±1 menit, tab Actions; ulang Langkah 2 |
| 401 `users_view` masih muncul setelah reload 2× | Perangkat masih memakai SW lama dari cache | Hapus data situs (DevTools → Application → Clear storage) lalu muat ulang |
| `invalid_credentials` (400) | Sandi yang diketik ≠ isi `v_sandi` saat skrip dijalankan | Login dengan nilai `v_sandi` yang Anda pakai (terverifikasi saat ini: `Aida2007###`) |
| **401 / `permission denied for table ...` (42501)** | Tabel tanpa GRANT standar Supabase | Jalankan `11-grants-supabase.sql` di SQL Editor |
| 400 pada `sirek_daftar_pelamar` | Browser masih menjalankan JS lama | Reload 2× / hapus data situs |
| Console 400/401 tetapi aplikasi masuk | Sisa log percobaan lama | Abaikan — sesi sudah aktif |

---

## Bukti pemeriksaan (ringkas)

| Uji | Hasil |
|---|---|
| `POST /auth/v1/token` sandi `Aida2007###` (curl + browser) | **200** — sandi valid |
| `GET /rest/v1/users_view?auth_uid=eq.ab9df60b…` (curl, token valid) | **200** — profil ada, RLS & GRANT sehat |
| Login di situs live (browser baru, SW v61 aktif) | token **200** → `users_view` **401** `No API key found in request` → sign-out → toast "Email tidak terdaftar." |
| Reload situs live (SW v61 aktif) | GET `lowongan`/`settings`/`counters` ikut **401** — SW membuang header semua GET lintas-origin |
| Login dengan `sw.js` v62 (browser sungguhan, backend asli) | `users_view` **200** → **masuk dashboard `#/app`** |
