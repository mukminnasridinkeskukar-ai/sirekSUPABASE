# PANDUAN — Penautan Akun Aplikasi ↔ Supabase Auth
## Perbaikan "Login Selain Superadmin Gagal" (SIREK v2.0.5)

**Status: 14 Desember 2026 — diagnosa lengkap pada data produksi. Satu akar masalah, satu skrip perbaikan.**

---

## 1. Gejala

| Yang dilihat pengguna | Yang sebenarnya terjadi |
|---|---|
| Login akun **staf riil** (mis. `amel87.sdmk@gmail.com` — operator RSUD Dayaku Raja) → gagal | Bukan bug aplikasi. Akun itu (dan 1.120 lainnya) **belum tertaut dengan Supabase Auth** |
| Login `superadmin@sirek.go.id` → berhasil | Akun superadmin memang sudah tertaut (dipulihkan lewat `10-pemulihan-superadmin.sql`) |
| Pesan "Email tidak terdaftar." / "Email atau kata sandi salah." | Menyesatkan — data penggunanya **ada** di tabel `users`; yang hilang adalah penghubung ke `auth.users` |

Bukti di tabel audit produksi (14 Des 2026 06:34): `LOGIN_GAGAL — amel87.sdmk@gmail.com — Percobaan login gagal`, sementara akun yang sudah tertaut (mis. pelamar `imadewindhusuputra@gmail.com`) login normal pada 06:26.

---

## 2. Akar Masalah — Angka dari Server (14 Des 2026)

Pemeriksaan langsung ke `users_view` (dengan sesi superadmin):

| Kondisi akun | Jumlah | Keterangan |
|---|---:|---|
| Total baris pengguna | **1.326** | `sirek_health` juga melaporkan 1.326 — cocok |
| **Sudah tertaut** (`auth_uid` terisi) | 205 | Impor CSV 200 akun (`07-import-users-neon.sql`) + akun awal staf (`06-users-awal.sql`) + beberapa pendaftaran mandiri |
| **Tidak tertaut** (`auth_uid` NULL) | **1.121** | Data lama Neon yang diimpor hanya ke tabel `users`, **tanpa** akun `auth.users` |

Rincian 1.121 akun yang tidak tertaut: **1.107 pelamar, 9 operator, 3 penguji, 1 kapdus (`ismimufidahim@gmail.com` — akun dengan seluruh 20 unit), 1 superadmin legacy (`mukmin.parikesit@gmail.com`)**.

Hampir semua akun staf riil ikut bermasalah:

| Role | Total | Tertaut | Tidak tertaut |
|---|---:|---:|---:|
| operator | 11 | 2 | **9** |
| penguji | 5 | 2 | **3** |
| kapdus | 3 | 2 | **1** |
| superadmin | 2 | 1 | 1 (legacy, dilewati — lihat §5) |

Verifikasi tambahan: uji GoTrue langsung pada 4 email yang tidak tertaut → semuanya `400 Invalid login credentials` (akun Auth tidak ada). Data bersih: **tanpa duplikat email, tanpa duplikat auth_uid, tanpa email kosong** — pencocokan berdasarkan email aman dilakukan.

---

## 3. Cara Kerja Login SIREK (mengapa penghubung ini wajib)

```
Form login → Supabase Auth (auth.users, bcrypt)   ←  AKUN AUTH
                    │ sesi terbuka (auth_uid = UUID sesi)
                    ▼
fetchAppUser(): users_view where auth_uid = <UUID sesi>  ←  DATA APLIKASI (tabel users)
                    │
        └─ baris TIDAK ditemukan → sign-out otomatis → login gagal
```

Dua dunia ini dihubungkan oleh kolom `users.auth_uid`. Ketika kolom itu NULL:
- Jika akun Auth tidak ada → GoTrue menolak ("Invalid login credentials") → toast **"Email atau kata sandi salah."**
- Jika akun Auth ada tetapi kolom NULL → sesi terbuka lalu dibuang → toast **"Akun tidak terdaftar..."** / **"Email tidak terdaftar."**

Keduanya bukan salah kata sandi — melainkan **penautan yang belum dijalankan**.

---

## 4. Perbaikan — Jalankan `supabase/13-tautkan-akun-auth.sql`

### Langkah 1 — Buka SQL Editor
Supabase Dashboard → project `xqaawnsyutlypkigrdlt` → **SQL Editor** → **New query**.

### Langkah 2 — Tempel seluruh isi `supabase/13-tautkan-akun-auth.sql`
Sunting dua variabel di bagian atas blok bila perlu:

| Variabel | Bawaan | Arti |
|---|---|---|
| `v_sandi` | `Ganti@Sandi2026` | Sandi awal untuk akun yang **belum** punya akun Auth. Ganti bila ingin sandi awal lain — **sunting sebelum Run** |
| `v_buat_superadmin` | `false` | Biarkan `false` (lihat §5) |

### Langkah 3 — Run
Tunggu **1–3 menit** (±1.120 akun × bcrypt; jangan tutup tab sebelum `RINGKASAN` muncul). Laporan berjalan menampilkan:

```
TAUT    : <email> (<id> — akun Auth sudah ada, sandi lama tetap sah)
BUAT    : <email> (<id> — akun Auth baru, sandi awal v_sandi)
LEWATI  : <email> (<id> — role superadmin; ...)
RINGKASAN: N ditautkan, N akun Auth baru dibuat, N dilewati
```

Skrip **idempotent** — aman dijalankan ulang; baris yang sudah tertaut tidak disentuh.

### Langkah 4 — Verifikasi (3 kueri verifikasi ikut berjalan di akhir skrip)

1. Kueri pertama: kolom `tanpa_auth` = **0 untuk semua role** (kecuali superadmin legacy yang memang dilewati).
2. Kueri kedua: seluruh akun staf `tertaut = true`.
3. **Uji nyata**: buka aplikasi (muat ulang 2× agar SW baru `sirek-v64-supabase` aktif) → login akun yang tadinya gagal (contoh: `amel87.sdmk@gmail.com`) dengan sandi awal → **masuk dashboard operator**.

### Langkah 5 — Bagikan sandi & paksa pergantian
- Semua akun hasil `BUAT` memakai sandi awal `v_sandi` yang sama.
- Minta setiap pengguna segera ganti sandi (Profil → Kata Sandi), atau reset sandi satuan lewat **Superadmin → Pengguna → Reset Kata Sandi** (membuat sesi lama otomatis terputus).
- Jejak penautan tercatat di audit: `TAUT_AKUN_AUTH — Penautan akun aplikasi ↔ Supabase Auth: N ditautkan, ...`.

---

## 5. Mengapa Superadmin Legacy Dilewati (`v_buat_superadmin=false`)

Baris `mukmin.parikesit@gmail.com` (id `u-sa`, role `superadmin`, auth_uid NULL) adalah **duplikat legacy** dari orang yang sama dengan `superadmin@sirek.go.id` (id `u-sa-awal`, tertaut, aktif, terpulihkan).

Mengaktifkannya otomatis dengan sandi awal massal = memberi **akses superadmin** kepada siapa pun yang tahu sandi awal itu. Superadmin resmi sudah bisa login — jadi baris legacy tidak perlu diaktifkan. Bila suatu saat benar-benar dibutuhkan: ubah `v_buat_superadmin := true`, jalankan skrip, lalu **segera** reset sandinya menjadi sandi kuat yang hanya diketahui pemiliknya.

---

## 6. Perbaikan Pendamping di Kode (v2.0.5)

| Berkas | Perubahan |
|---|---|
| `js/sync.js` | Kasus "sesi terbuka tetapi akun belum tertaut" kini menampilkan pesan yang **benar**: penyebab (auth_uid kosong, akun impor data lama) + solusi (jalankan skrip penautan) — bukan lagi "Akun tidak terdaftar." |
| `js/views-public.js` | Jalur `EMAIL_NOT_FOUND` tanpa baris lokal kini menampilkan pesan server yang akurat — bukan lagi "Email tidak terdaftar." |
| `sw.js` | Cache `sirek-v63-supabase` → **`sirek-v64-supabase`** agar perangkat menarik versi pesan baru |

Tidak ada perubahan skema, RPC, RLS, atau alur bisnis. Arsitektur yang sudah terbangun tetap utuh.

### Deploy perubahan kode

1. Salin ke repo GitHub (posisi sama): `js/sync.js`, `js/views-public.js`, `sw.js`, `supabase/13-tautkan-akun-auth.sql`, `docs/PANDUAN-TAUTKAN-AKUN-AUTH.md`.
2. Commit → push → tunggu Pages build ±1 menit.
3. Muat ulang aplikasi **2×**; verifikasi `view-source:https://sirekv1.sdmkdinkeskukar.org/sw.js` memuat `sirek-v64-supabase`.

> Urutan yang disarankan: **jalankan skrip SQL lebih dulu** (Langkah 1–5 di atas) — setelah itu login staf/pelamar langsung pulih meskipun SW belum sempat diperbarui; pembaruan kode hanya menyempurnakan isi pesan bila ada kasus serupa di masa depan.

---

## 7. Pohon Pesan Login Setelah Perbaikan

| Pesan | Penyebab | Tindakan |
|---|---|---|
| Masuk dashboard | Login sukses | — |
| "Email atau kata sandi salah." | GoTrue menolak: email tidak ada di `auth.users` **atau** sandi salah | Cek email benar; gunakan sandi awal / minta reset Superadmin |
| "Sesi autentikasi terbuka, tetapi akun belum tertaut..." | `users.auth_uid` NULL (skrip penautan belum dijalankan) | Jalankan `13-tautkan-akun-auth.sql` |
| "Akun Anda dinonaktifkan." | `users.active = false` | Aktifkan via Superadmin → Pengguna |
| "Terlalu banyak percobaan..." | Rate limit GoTrue | Tunggu ±1 menit |
| "Email belum dikonfirmasi." | Akun Auth tanpa konfirmasi | Hubungi Superadmin |

---

## 8. Checklist Singkat

- [ ] SQL Editor → jalankan `13-tautkan-akun-auth.sql` → `RINGKASAN` muncul
- [ ] Verifikasi: `tanpa_auth = 0` untuk semua role (kecuali superadmin legacy yang dilewati)
- [ ] Login `amel87.sdmk@gmail.com` (atau operator lain) dengan sandi awal → masuk dashboard
- [ ] Login `ismimufidahim@gmail.com` (kapdus, seluruh unit) → masuk
- [ ] Deploy 3 berkas kode (sync.js, views-public.js, sw.js) → reload 2× → SW `sirek-v64-supabase` aktif
- [ ] Pengguna diminta ganti sandi setelah login pertama
- [ ] Audit memuat `TAUT_AKUN_AUTH` tanpa kejadian aneh
