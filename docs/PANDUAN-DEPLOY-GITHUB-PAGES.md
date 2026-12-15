# Panduan Deploy GitHub Pages — SIREK v2 (Tanpa CMD)

Seluruh langkah memakai **antarmuka web** (GitHub.com di browser). Tidak ada baris perintah yang diperlukan.

---

## 1. Unggah Project ke GitHub

1. Masuk ke [github.com](https://github.com) → tombol **＋** (kanan atas) → **New repository**.
2. Repository name: `sirek` (bebas). Pilih **Public** — WAJIB, karena GitHub Pages pada akun gratis hanya meng-host repo publik (repo Private memerlukan plan berbayar). **JANGAN** centang "Add a README" (biarkan kosong).
3. Klik **Create repository**.
4. Pada halaman repo, klik **uploading an existing file** (tautan "uploading…") ATAU **Add file → Upload files**.
5. Seret **seluruh isi folder `SIREK/`** (termasuk `index.html`, `css/`, `js/`, `assets/`, `supabase/`, `docs/`, `tools/`, `manifest.webmanifest`, `sw.js`, `robots.txt`, `.nojekyll`, `README.md`) ke area unggah.
   - Catatan: file `.nojekyll` berawalan titik; beberapa browser menyembunyikannya. Pastikan ikut terunggah — berfungsi mencegah GitHub Pages menjalankan Jekyll. Bila tidak terunggah lewat browser, buat lewat **Add file → Create new file**, ketik nama `.nojekyll`, isi kosong, **Commit**.
6. **Commit changes** (Commit message bebas, mis. `SIREK v2 — GitHub Pages + Supabase`).

> Alternatif pengguna Git: `git init → git add -A → commit → remote add origin → push` — hasil akhirnya sama.

## 2. Aktifkan GitHub Pages

1. Di repo, buka **Settings → Pages** (menu kiri).
2. **Build and deployment → Source**: pilih **Deploy from a branch**.
3. **Branch**: pilih `main` dan folder **`/ (root)`** → **Save**.
4. Tunggu 1–2 menit hingga muncul pesan **"Your site is live at …"**:
   `https://USERNAME.github.io/NAMA-REPO/`
5. Buka URL tersebut → splash logo 3 detik → halaman masuk/landing tampil.

### ⚠️ Troubleshooting: "Upgrade or make this repository public to enable Pages"

Jika halaman **Settings → Pages** menampilkan pesan tersebut, repo masih **Private** — Pages tidak akan pernah aktif sampai visibilitas diubah. Cara mengubahnya (tanpa biaya):

1. **Settings → General** → scroll paling bawah ke **Danger Zone** → **Change repository visibility** → **Change to public**.
2. GitHub meminta konfirmasi — ketik nama repo (mis. `sirekSUPABASE`) → **I understand, change repository visibility**.
3. Kembali ke **Settings → Pages** → pesan hilang; lanjutkan pengaturan Source/Branch di atas.
4. Yang ikut menjadi publik: kode frontend, file SQL RPC (`supabase/`), dan dokumen. Ini **aman** — tidak ada kunci rahasia di dalamnya; kunci `anon` Supabase memang dirancang publik (RLS yang melindungi data). Data aplikasi tetap di Supabase, bukan di repo.

> Repo tetap privat membutuhkan plan berbayar (tombol **Upgrade** / trial **Enterprise**), atau gunakan hosting gratis lain yang mendukung repo privat: **Netlify Drop** (drag-and-drop isi folder SIREK), **Cloudflare Pages**, atau **Vercel**.

## 3. Konfigurasi Supabase untuk Domain Pages

1. Salin URL situs (`https://USERNAME.github.io/sirek/`).
2. Buka **Supabase → Authentication → URL Configuration**:
   - **Site URL** = URL situs di atas.
   - **Redirect URLs** → tambahkan URL situs (dengan dan tanpa `/` di akhir).
3. Pastikan **Confirm email** nonaktif (lihat PANDUAN-KONFIGURASI-SUPABASE.md §4).

## 4. Kompatibilitas Hosting Statis (sudah dipenuhi)

| Ketentuan | Status |
|---|---|
| Tanpa server Node.js / Vercel Functions / API route | ✅ seluruh `/api/*` ditangani shim di `js/sync.js` → Supabase |
| Tanpa environment variable server-side | ✅ satu-satunya konfigurasi = blok `SIREK_CONFIG` di `index.html` |
| Path relatif seluruh aset | ✅ `css/…`, `js/…`, `assets/…` tanpa awalan `/` |
| Refresh halaman tidak 404 | ✅ routing berbasis **hash** (`#/login` dsb.) — refresh selalu memuat `index.html` |
| Tidak ada framework/build system | ✅ file statis murni; satu-satunya pustaka eksternal = Supabase JS v2 via CDN |
| PWA (manifest + service worker) | ✅ path ikon & shell sudah disesuaikan (`sw.js` v60) |

**Subpath**: GitHub Pages proyek dilayani di `/sirek/` — seluruh path di aplikasi memakai path relatif sehingga bekerja apa pun subpath-nya.

## 5. Pembaruan Aplikasi (tanpa CMD)

1. Edit file di repo (GitHub web editor: buka file → ✎) atau unggah ulang file yang berubah (**Add file → Upload files**).
2. **Commit changes** → Pages otomatis membangun ulang (± 1 menit).
3. Pengguna yang sedang membuka aplikasi menerima pita **"Versi baru SIREK tersedia — muat ulang"** (service worker) — tidak perlu komunikasi manual.

## 6. Checklist Pasca-Deploy

- [ ] `https://USERNAME.github.io/sirek/` membuka splash → landing/login.
- [ ] Konsol browser (F12) tanpa error merah.
- [ ] Login Superadmin → **Pengaturan → Status Sistem** = "Terhubung & berfungsi".
- [ ] Registrasi akun pelamar baru berhasil → biodata tersimpan.
- [ ] Buka situs dari smartphone (atau DevTools mode mobile 375px) — tata letak menyesuaikan, tidak ada scroll horizontal.
- [ ] Refresh halaman pada `#/register` — tetap tampil form (bukan 404).

## 7. Domain Kustom (opsional)

1. **Settings → Pages → Custom domain** → isi domain → **Save**.
2. Di penyedia domain, buat `CNAME` → `USERNAME.github.io` (nilai persis ditampilkan GitHub).
3. Tambahkan domain baru ke **Supabase → Authentication → Redirect URLs**.
4. Isi `window.SIREK_CONFIG` tetap sama (tidak ada konfigurasi hosting di kode).

### 7.1 Mengganti domain (mis. `sirekv1.` → `sirek.`)

Urutan aman agar pengguna tidak terlama tidak dilayani:

1. **Settings → Pages → Custom domain** → ganti ke domain baru (mis.
   `sirek.sdmkdinkeskukar.org`) → **Save**. GitHub menerbitkan sertifikat
   Let's Encrypt untuk nama itu (±5–30 menit; selama itu HTTPS akan gagal).
2. **Setelah** panel Pages menandai DNS check sukses, baru ubah record DNS di
   penyedia domain: CNAME `sirek` → `USERNAME.github.io`. Record lama
   `sirekv1` boleh dihapus setelah peralihan selesai.
3. Aktifkan **Enforce HTTPS** begitu tombolnya tersedia.
4. **Supabase → Authentication → URL Configuration**: Site URL dan Redirect
   URLs diganti ke `https://sirek.sdmkdinkeskukar.org` — tanpa ini tautan
   verifikasi email/reset sandi masih menunjuk domain lama dan ditolak.

### 7.2 Error `ERR_CERT_COMMON_NAME_INVALID` di console

Gejala: halaman masih tampil (dilayani cache Service Worker) tetapi console
penuh `net::ERR_CERT_COMMON_NAME_INVALID` pada `/api/health`/`js/*` dan
`net::ERR_FAILED` + `Failed to convert value to 'Response'` di `sw.js`.
Penyebab, berurutan:

1. **Sertifikat untuk nama baru belum terbit** — GitHub menyajikan sertifikat
   milik nama lain → semua koneksi jaringan baru ditolak peramban. Cek
   Settings → Pages: bila masih "HTTPS unavailable / certificate not yet
   issued", tunggu dan jangan aktifkan apa pun sebelum terbit.
2. **Domain belum disimpan di Settings → Pages** (atau masih domain lama) —
   GitHub tidak akan pernah menerbitkan sertifikat untuk nama yang tidak
   terdaftar. Simpan dulu, baru cek DNS.
3. **DNS ganda** — record `sirek` menunjuk dua tujuan (sisa A record / CNAME
   flattening ke host lama seperti Vercel). Pastikan TEPAT SATU record:
   CNAME `sirek` → `USERNAME.github.io`. Uji: `nslookup sirek.sdmkdinkeskukar.org`.
4. **Build lama masih terdeploy** — gejalanya file `js/08-boot.js`,
   `js/10-grcode.js`, `js/11-autosave.js` diminta (tidak ada di paket v2.2.x).
   Hapus seluruh isi repo, unggah penuh isi paket terbaru (termasuk `CNAME`
   dan `.nojekyll`), tunggu build ±1 menit, muat halaman 2× hingga SW
   `sirek-v70-supabase` aktif.
