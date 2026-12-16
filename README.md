# SIREK — Sistem Informasi Rekrutmen dan Seleksi Penugasan Khusus (Kab. Kutai Kartanegara)

**Versi 2.4.0 — Rebuild BACKEND dokumen: Google Drive sebagai satu-satunya penyimpanan dokumen (via Supabase Edge Functions), metadata tetap di Supabase. Frontend, mekanisme, proses bisnis, alur kegiatan, tahapan seleksi, dan seluruh fungsi SIREK tetap persis seperti sebelumnya.**

| | Sebelumnya (v2.3.1) | Sekarang (v2.4.0) |
|---|---|---|
| Frontend | GitHub Pages (statis murni) | GitHub Pages (statis murni) — **tidak berubah** |
| Database | Supabase PostgreSQL (Supabase JS Client + RLS) | sama — **tidak berubah** |
| Autentikasi | Supabase Auth (email + kata sandi) | sama — **tidak berubah** |
| Dokumen — fisik | Supabase Storage (bucket privat + signed URL) | **Google Drive** (service account + Edge Functions; mode lama masih tersedia via `docsBackend: 'storage'`) |
| Dokumen — metadata | `files`/`templates` di Supabase | sama + identitas Drive (`drive_files`, `drive_folders` — service-role only) |
| Keamanan | RLS + kebijakan Storage + RPC SECURITY DEFINER | RLS (tetap) + validasi server-side di Edge Functions + log akses dokumen |
| Penyimpanan binary di DB | kolom legacy `data`/`data_b` era Neon masih berisi | migrasi → Drive; `--clear-legacy` mengosongkan setelah verifikasi |

---

## 1. Isi Paket

```
SIREK/
├── index.html              ← SATU file HTML utama (konfigurasi Supabase di dalamnya)
├── css/                    ← styling terpisah dari HTML
│   ├── style.css           ← design system (token, base, shell, form, tabel, modal)
│   ├── dashboard.css       ← komponen dashboard, panduan, landing, dokumen, CBT
│   └── responsive.css      ← seluruh media query (desktop/tablet/smartphone)
├── js/                     ← logika aplikasi terpisah per modul (urutan load di index.html)
│   ├── supabase.js         ← konfigurasi + inisialisasi Supabase JS Client
│   ├── app.js              ← ikon, logo, util, DB, router RBAC, shell, tema   (= 01-app-core)
│   ├── views-public.js     ← splash, landing, login, register, reset      (= 02)
│   ├── views-pelamar.js    ← dashboard/biodata/dokumen/lowongan/lamaran/CBT/hasil (+shared) (= 03)
│   ├── views-operator.js   ← verifikasi berkas + sanggah                  (= 04)
│   ├── views-penguji.js    ← jadwal & peserta CBT, nilai, test kesehatan  (= 05)
│   ├── views-wawancara-kapdus.js ← jadwal & penilaian wawancara, rekap Kepala Dinas (= 06)
│   ├── views-superadmin.js ← pengguna, lowongan, formasi, distribusi, monitor dokumen, profil pelamar, pengaturan, hasil (= 07)
│   ├── sync.js             ← LAPISAN DATA: adapter Supabase (pengganti 09-db-sync + /api/*)
│   ├── utils.js            ← QR code 2FA + autosave biodata + generator Excel (= 10+11+_xlsx)
│   └── boot.js             ← event delegation global, splash, ticker, SW      (= 08)
├── assets/
│   ├── images/  ├── icons/ (PWA)  └── logos/ (SVG SIREK)
├── supabase/               ← seluruh SQL, urut eksekusi di Supabase SQL Editor
│   ├── 20-drive-metadata.sql ← (v2.4.0) tabel metadata Drive (drive_files/drive_folders/…, service-role only) + guard maks 4 unit
│   ├── functions/          ← (v2.4.0) Edge Functions Google Drive: drive-upload, drive-preview, drive-recycle, drive-reparent, drive-audit, drive-bind (+ _shared/*)
│   ├── 01-schema.sql       ← 16 tabel + relasi + index + trigger (parity Neon)
│   ├── 02-functions.sql    ← helper RBAC + trigger validasi server-side
│   ├── 02b-rpc-auth.sql    ← RPC auth: buat akun, reset sandi, audit berantai
│   ├── 02c-rpc-cbt.sql     ← RPC bank soal, CBT start/submit, 2FA TOTP, health, sync fp
│   ├── 03-rls-policies.sql ← RLS, views per-role, keanggotaan kolom sensitif
│   ├── 04-storage.sql      ← bucket privat + kebijakan Storage
│   └── 05-seed.sql         ← master formasi + settings + periode (+demo opsional)
│   └── 06-users-awal.sql   ← akun awal staf: superadmin, operator, penguji, wawancara, kapdus (tanpa pelamar)
│   └── 07-import-users-neon.sql ← (opsional) impor users dari CSV sistem lama Neon — auth.users + users + profiles
│   ├── 08-sync-sequence.sql ← SETELAH migrasi: sinkron semua sequence ke max(id) (anti benturan PK)
│   ├── 09-verifikasi-checksum.sql ← jalankan di Neon & Supabase, bandingkan (baris/checksum/NULL/timestamp)
│   └── 10-pemulihan-superadmin.sql ← (darurat) pulihkan login superadmin: buat akun bila belum ada / reset sandi bila lupa
│   └── 12-paginasi-bank-soal.sql ← (opsional) RPC bank soal berpaginasi p_limit/p_off — bank soal > 1000 soal
│   └── 13-tautkan-akun-auth.sql ← (perbaikan login) tautkan akun aplikasi ↔ Supabase Auth (auth_uid NULL → login gagal)
├── tools/
│   ├── migrasi-neon-ke-supabase.mjs   ← migrasi data + dokumen fisik → Storage (era Neon)
│   ├── verifikasi-migrasi.mjs         ← cocokkan jumlah baris + uji fisik dokumen (era Neon)
│   ├── drive-lib.mjs                  ← (v2.4.0) pustaka Google Drive + Supabase utk alat migrasi
│   ├── migrasi-storage-ke-drive.mjs   ← (v2.4.0) migrasi Storage+legacy → Google Drive (resumable, dry-run)
│   └── verifikasi-migrasi-drive.mjs   ← (v2.4.0) gerbang verifikasi migrasi Drive (lulus = boleh cutover)
├── deploy/
│   ├── htaccess-internal-server.example   ← konfigurasi Apache utk server internal LAN (CORS/PNA)
│   └── nginx-internal-server.conf.example ← padanan Nginx (CORS/PNA + MIME manifest)
├── docs/
│   ├── PANDUAN-KONFIGURASI-SUPABASE.md
│   ├── PANDUAN-DEPLOY-GITHUB-PAGES.md     (tanpa CMD — lewat antarmuka web GitHub)
│   ├── PANDUAN-MASALAH-LOGIN.md           (diagnosis "sandi gagal terus" + pohon diagnosis pesan)
│   ├── PANDUAN-TAUTKAN-AKUN-AUTH.md       (perbaikan "login selain superadmin gagal": penautan akun ↔ Auth)
│   ├── DAFTAR-PENGUJIAN.md                (checklist per role + hasil uji)
│   ├── LAPORAN-MIGRASI.md                 (audit, pemetaan, kendala & solusi)
│   ├── PANDUAN-CUTOVER.md                 (15 langkah peralihan + larangan dual-write)
│   ├── LAPORAN-INVENTARISASI-NEON.md      (template format wajib + audit otomatis)
│   ├── PANDUAN-PEMELIHARAAN-BACKUP.md     (jadwal backup DB & Storage + restore drill)
│   ├── PANDUAN-KONFIGURASI-GDRIVE.md      (v2.4.0: service account, folder akar, secrets, deploy Edge Functions)
│   ├── PANDUAN-MIGRASI-DRIVE.md           (v2.4.0: runbook migrasi dokumen ke Drive + verifikasi + rollback)
│   ├── LAPORAN-REBUILD-BACKEND.md         (v2.4.0: laporan teknis rebuild backend — audit, struktur, RLS, uji)
│   └── MATRIKS-KEPATUHAN-BRIEF.md         (status per butir brief A–K, jujur)
├── manifest.webmanifest · sw.js · robots.txt · .nojekyll
└── README.md
```

## 2. Prinsip Migrasi

- **SIREK tetap SIREK.** Seluruh file tampilan (`app.js`, `views-*.js`, `boot.js`) dipindah **verbatim** — tidak ada fitur, tampilan, atau alur kerja yang diubah.
- Yang ditulis ulang **hanya lapisan infrastruktur**: `js/sync.js` (pengganti `09-db-sync.js` + seluruh `/api/*`) dan SQL Supabase (pengganti `api/_db/*.sql` + logika `api/*.js`).
- API internal `window.SirekSync` dipertahankan 1:1 dan panggilan `fetch('api/…')` versi lama diarahkan otomatis (shim) ke Supabase — sehingga view tidak menyadari perpindahan backend.
- localStorage tetap **bukan** penyimpanan data: hanya sesi auth & preferensi tema. Seluruh data operasional ada di Supabase.

## 3. Ringkasan Pemasangan

1. **Supabase** — buat project → SQL Editor → jalankan `supabase/01…05` berurutan (panduan: [docs/PANDUAN-KONFIGURASI-SUPABASE.md](docs/PANDUAN-KONFIGURASI-SUPABASE.md)).
2. **Konfigurasi frontend** — isi `window.SIREK_CONFIG` di `index.html` (Project URL + Anon/Publishable Key). Service Role **tidak boleh** di frontend.
3. **Migrasi data** (jika database Neon masih berisi data) — jalankan `tools/migrasi-neon-ke-supabase.mjs` lalu `tools/verifikasi-migrasi.mjs` (panduan di [docs/LAPORAN-MIGRASI.md](docs/LAPORAN-MIGRASI.md)). Jangan nonaktifkan Neon sebelum verifikasi lulus.
4. **(v2.4.0) Google Drive sebagai penyimpanan dokumen** — konfigurasi service account + deploy Edge Functions: [docs/PANDUAN-KONFIGURASI-GDRIVE.md](docs/PANDUAN-KONFIGURASI-GDRIVE.md); migrasi dokumen lama → Drive + verifikasi: [docs/PANDUAN-MIGRASI-DRIVE.md](docs/PANDUAN-MIGRASI-DRIVE.md); laporan teknis rebuild: [docs/LAPORAN-REBUILD-BACKEND.md](docs/LAPORAN-REBUILD-BACKEND.md). Selama konfigurasi belum selesai, `docsBackend: 'storage'` menjaga sistem bekerja persis seperti v2.3.1.
5. **Deploy** — push ke GitHub → aktifkan Pages (panduan tanpa CMD: [docs/PANDUAN-DEPLOY-GITHUB-PAGES.md](docs/PANDUAN-DEPLOY-GITHUB-PAGES.md)).
6. **Uji** — checklist lengkap di [docs/DAFTAR-PENGUJIAN.md](docs/DAFTAR-PENGUJIAN.md).

## 4. Keamanan (ditegakkan di server, bukan hanya frontend)

- **RLS aktif di seluruh 18 tabel.** Pelamar hanya melihat/mengubah barisnya sendiri; Operator/Penguji/Wawancara terikat kewenangan **unit** (`users.units` × `lowongan.unit`); Kepala Dinas (observer) hanya membaca; Superadmin penuh.
- **Kolom sensitif tidak pernah turun ke browser**: hash/pass, `totp_secret_enc`, `totp_rc_hash`, `reset_token`, `reset_expires` (column-level revoke). `questions.answer` (kunci jawaban CBT) tidak pernah dikirim ke pelamar — penilaian oleh RPC server.
- **NIK & email pelamar lain** tidak turun ke browser yang tidak berhak (`users_view`/`profiles_view` — persis perilaku `rewriteUsersPull` versi asli).
- **Dokumen privat** disajikan lewat signed URL berumur terbatas; URL publik bukan mekanisme utama.
- **Validasi bisnis di server** (trigger & RPC `SECURITY DEFINER`): satu lamaran per periode, jendela buka/tutup WITA, IPK ≥ 3,00, anti-hapus biodata, pengesahan pengajuan (`submitted_at` + snapshot), guard notifikasi/audit/counter, kode lowongan & profesi unik.
- **Audit log append-only** + rantai hash `row_hash` untuk jejak server; penghapusan massal dari satu perangkat tetap ditahan **shield** sebelum dikonfirmasi Superadmin.

## 5. Role (tetap 6, persis versi asli)

| Role | Hak |
|---|---|
| Pelamar | Data miliknya saja: profil, dokumen, pengajuan, status, CBT, hasil |
| Operator Berkas | Verifikasi berkas + sanggah, terbatas unit kewenangan |
| Tim Penguji | Jadwal & peserta CBT, nilai, test kesehatan — terbatas unit |
| Tim Wawancara | Jadwal & penilaian wawancara — terbatas unit |
| Kepala Dinas (observer) | Hanya melihat hasil & audit — tidak dapat mengubah data |
| Superadmin | Akses administratif menyeluruh (bank soal eksklusif Superadmin) |

Multi-role (maks 3 per pengguna, ditetapkan Superadmin) dan guest (landing publik) dipertahankan.

## 6. Troubleshooting Cepat

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| Kartu "Sistem belum terhubung" di Pengaturan | `window.SIREK_CONFIG` kosong / salah | Isi URL + Anon Key di `index.html`, muat ulang |
| Login "Email tidak terdaftar" | Akun ada di Neon tapi belum dimigrasi | Jalankan alat migrasi; atau buat akun lewat Superadmin |
| Semua akun lama tidak bisa login | Hash sandi PBKDF2 tidak dapat dipindah ke Supabase Auth | Gunakan `sandi-awal-akun-RAHASIA.json` dari alat migrasi, atau terbitkan token reset (Superadmin → 🔒) |
| "Berkas belum terunggah di penyimpanan" | Baris legacy tanpa fisik / migrasi dokumen belum dijalankan | Jalankan ulang alat migrasi + verifikasi |
| Halaman 404 saat refresh | Pages memakai routing hash | Pastikan `index.html` di root dan `.nojekyll` ada (sudah disertakan) |
| Error CORS "more-private address space `local`" — CSS/manifest diblokir Chrome | Halaman dibuka lewat **http://** dari jaringan lokal (fitur Chrome *Private Network Access*) | Akses via **https://** + aktifkan *Enforce HTTPS* di GitHub Pages — panduan: [docs/PANDUAN-PERBAIKAN-CORS-PNA.md](docs/PANDUAN-PERBAIKAN-CORS-PNA.md) |
| "Email atau kata sandi salah." terus-menerus walau sandi yakin benar | `window.SIREK_CONFIG` di index.html masih kosong (aplikasi jatuh ke cache lokal) atau Supabase tidak terjangkau (project pause / jaringan kantor memblokir `*.supabase.co`) | Isi URL + Anon Key di `index.html`; pastikan project Supabase aktif — panduan: [docs/PANDUAN-MASALAH-LOGIN.md](docs/PANDUAN-MASALAH-LOGIN.md) |
| Pesan berputar "Email sudah terdaftar — silakan masuk" saat login | Akun memang ada di server tetapi sandi tidak cocok (akun migrasi Neon / sandi berbeda) | Minta Superadmin mereset sandi (menu Pengguna → Reset Kata Sandi) atau pakai sandi awal dari `sandi-awal-akun-RAHASIA.json` hasil alat migrasi |
| Data berhenti di 1000 baris (pengguna/pelamar/soal tidak tampil semua) | **v2.0.3 ke bawah:** PostgREST memotong tiap response pada 1000 baris; pull belum berpaginasi | Perbarui `js/sync.js` + `sw.js` ke v2.0.4 (pull berpaginasi otomatis); untuk Bank Soal >1000 jalankan `supabase/12-paginasi-bank-soal.sql` — panduan: [docs/PANDUAN-DATA-LENGKAP.md](docs/PANDUAN-DATA-LENGKAP.md) |
| Login staf/pelamar lama gagal padahal superadmin normal | **Akun belum tertaut dengan Supabase Auth** (`users.auth_uid` NULL — hasil impor data lama; terverifikasi 14 Des 2026: 1.121 dari 1.326 akun) | Jalankan `supabase/13-tautkan-akun-auth.sql` di SQL Editor (idempotent) — panduan: [docs/PANDUAN-TAUTKAN-AKUN-AUTH.md](docs/PANDUAN-TAUTKAN-AKUN-AUTH.md) |
| Tiga fitur mati (ekspor pelamar/profil, impor soal) | Endpoint `api/*` peninggalan backend lama tidak ada di arsitektur GitHub Pages+Supabase | v2.2.0: ekspor XLSX/CSV/PDF + impor soal sepenuhnya sisi klien (`js/data-tools.js`, `js/data-tools-ui.js`) — lihat `docs/PANDUAN-18-MANAJEMEN-DATA.md` |
| Modul Pengumuman (baru, v2.3.0–v2.3.1) | Kebutuhan pengumuman resmi terpusat untuk seluruh akun dengan lampiran PDF privat | Jalankan `supabase/18-modul-pengumuman.sql` lalu `supabase/19-pengumuman-publik.sql` (idempotent) dan deploy kode v2.3.1 (sw v72) — menu Pengumuman semua akun + Kelola Pengumuman Superadmin + pengumuman publik di landing sebelum login — panduan: [docs/PANDUAN-19-MODUL-PENGUMUMAN.md](docs/PANDUAN-19-MODUL-PENGUMUMAN.md) |
| **Login gagal + console penuh `ERR_CERT_COMMON_NAME_INVALID` dan `net::ERR_FAILED`** pada `js/*` (`Failed to convert value to 'Response'` di sw.js), halaman tampak normal karena dilayani cache | **Sertifikat TLS domain kustom belum terbit di GitHub Pages (domain belum disimpan di Settings → Pages, DNS belum benar) dan/atau build lama (berkas bernomor `08-`/`10-`/`11-`) masih terdeploy** | Simpan domain di **Settings → Pages**, tunggu sertifikat terbit (±30 menit), aktifkan *Enforce HTTPS*; ganti SELURUH isi repo dengan paket v2.2.1 (sw v70 — fallback cache-miss kini mengembalikan Response 504, bukan crash) — langkah: §7 [docs/PANDUAN-DEPLOY-GITHUB-PAGES.md](docs/PANDUAN-DEPLOY-GITHUB-PAGES.md) |
| Riwayat verifikasi hanya di log klien | Transisi tahap/keputusan berkas staf belum masuk `application_status_history` (server-side) | Jalankan `supabase/17-riwayat-status.sql` (idempotent, additive) — trigger AFTER UPDATE mencatat pelaku/tahap/catatan permanen; baca via superadmin |
| **Login gagal 403** (toast “akun belum tertaut/auth_uid kosong”, console: Failed to load resource 403) — terjadi pada SEMUA akun setelah kata sandi benar | **Patch 14 mencabut grant VIEW** (`revoke all on all tables` ikut mencabut users_view/profiles_view); query pengguna setelah sign-in ditolak 42501/403 (terverifikasi live 15 Des 2026) | Jalankan `supabase/16-perbaikan-login.sql` (idempotent, ±5 detik) — memulihkan grant + menambah penautan mandiri akun impor saat login; deploy kode v2.1.1 (sw v67). Panduan: [docs/PANDUAN-16-PERBAIKAN-LOGIN.md](docs/PANDUAN-16-PERBAIKAN-LOGIN.md) |
| Dokumen tidak muncul di Drive / unggahan gagal "layanan dokumen tidak dapat dijangkau" | Edge Functions belum dideploy, secrets Drive belum diisi, atau `docsBackend: 'drive'` diaktifkan sebelum konfigurasi | Deploy functions + isi secrets — langkah: [docs/PANDUAN-KONFIGURASI-GDRIVE.md](docs/PANDUAN-KONFIGURASI-GDRIVE.md); sementara itu kembalikan `docsBackend: 'storage'` |
| "Isi berkas tidak tersedia" pada dokumen lama setelah cutover | Migrasi Drive belum mencakup berkas tsb. (atau verifikasi belum lulus) | Jalankan ulang `tools/migrasi-storage-ke-drive.mjs` (resumable) + `tools/verifikasi-migrasi-drive.mjs` — panduan: [docs/PANDUAN-MIGRASI-DRIVE.md](docs/PANDUAN-MIGRASI-DRIVE.md) |
| Superadmin gagal menetapkan >4 unit pada satu akun staf | **v2.4.0:** guard database menegakkan maksimal 4 unit penugasan per akun staf (brief §7) | Kurangi daftar unit terlebih dahulu (perilaku diminta brief — bukan galat) |
| Persyaratan dokumen berubah: kini hanya 5 unggahan wajib (4 PDF maks. 100 KB + pasfoto 50–200 KB); slot dokumen lama hilang | **Restrukturisasi v2.1.0** — standar baru + validasi ketat browser & server; data dokumen lama tetap tersimpan sebagai arsip read-only | Jalankan `supabase/15-standar-dokumen.sql` (idempotent) + deploy kode v2.1.0 (`sw.js` v66) — panduan: [docs/PANDUAN-15-STANDAR-DOKUMEN.md](docs/PANDUAN-15-STANDAR-DOKUMEN.md) |
| Jawaban CBT/biodata gagal tersimpan setelah deadline; hapus pengguna tidak bekerja; "permission denied" pada push/pull; nomor lamaran/counter dapat dimanipulasi | **v2.0.5 ke bawah:** guard lamaran memvalidasi ulang baris lama; DELETE users di-revoke & akun Auth tidak ikut dihapus; skrip 03 lama mencabut privilege tanpa GRANT ulang; counter dapat diatur ulang; avatar semua akun terbuka | Jalankan `supabase/14-perbaikan-integritas.sql` (idempotent) + deploy kode v2.0.6 (`sw.js` v65) — panduan: [docs/PANDUAN-14-PERBAIKAN-INTEGRITAS.md](docs/PANDUAN-14-PERBAIKAN-INTEGRITAS.md) |

---

Lisensi: Internal — Dinas Kesehatan Kabupaten Kutai Kartanegara.
