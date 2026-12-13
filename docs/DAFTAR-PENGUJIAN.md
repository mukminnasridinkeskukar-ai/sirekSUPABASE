# Daftar Pengujian SIREK v2 — Hasil & Checklist

Dibagi dua bagian: **(A) sudah dijalankan** di sandbox ini dengan hasil nyata; **(B) checklist wajib** setelah Supabase & GitHub Pages hidup (tidak boleh dianggap lulus sebelum dikerjakan — sesuai ketentuan "jangan gunakan data dummy untuk menyatakan pengujian berhasil").

---

## A. Pengujian yang Sudah Dijalankan (hasil nyata, lingkungan sandbox)

| # | Pengujian | Metode | Hasil |
|---|---|---|---|
| A1 | Sintaks 11 file JavaScript | `node --check` per file | ✅ LULUS (0 gagal) |
| A2 | Pemecahan `css/styles.css` → 3 file | Normalisasi (hapus komentar/whitespace) gabungan 3 file dibanding asli | ✅ LULUS — seluruh aturan utuh; blok `@media` dipindah ke `responsive.css` (kaskade setara) |
| A3 | Penyajian statis (simulasi GitHub Pages) | `python3 -m http.server 8088` + HTTP GET ke `index.html`, `css/style.css`, `css/dashboard.css`, `css/responsive.css`, `js/sync.js`, `js/utils.js`, `assets/icons/icon-192.png`, `manifest.webmanifest`, `sw.js` | ✅ LULUS — 9/9 HTTP 200 |
| A4 | Boot: splash 3 dtk → routing hash | Headless Chrome (agent-browser), URL `#/` | ✅ LULUS — splash logo tampil → halaman masuk tampil (perilaku identik versi asli) |
| A5 | Render halaman publik: landing, lowongan publik, register, login | Snapshot DOM headless | ✅ LULUS — seluruh elemen (heading, form, checkbox persetujuan, tautan) dirender lengkap |
| A6 | Refresh halaman di `#/register` | Reload headless | ✅ LULUS — form kembali tampil (tidak 404) |
| A7 | Responsif 375 px (smartphone) / 768 (tablet) / 1440 (desktop) | `document.documentElement.scrollWidth ≤ clientWidth` + screenshot | ✅ LULUS — tanpa scroll horizontal di ketiga ukuran |
| A8 | Visual: splash, login (desktop) | Screenshot headless | ✅ LULUS — desain identik (gradient teal, panel auth dua kolom) |
| A9 | Jalur konfigurasi belum terisi | `fetch('api/health')` tanpa konfigurasi | ✅ LULUS — respons JSON rapi `NO_CONFIG` dengan pesan panduan; aplikasi tetap hidup |
| A10 | Jalur konfigurasi terisi (URL Supabase) + login kredensial salah | Konfigurasi URL Supabase → submit login di headless | ✅ LULUS — permintaan sampai ke Supabase Auth, pesan ramah "Email atau kata sandi salah.", **nol error konsol**, aplikasi tidak crash |
| A11 | Generator .xlsx (ekspor Excel) | Unit test Node: build → validasi ZIP dengan python `zipfile` | ✅ LULUS — ZIP valid, 6 entri OOXML |
| A12 | Permukaan API adapter | Inspeksi runtime: `window.SirekSync` (31 metode publik: serverLogin/serverRegister/serverPass/serverLogout/serverCreateUser/forgotRequest/queuePush/pullNow/init/reconnect/flush/fileData/hydrateDocThumbs/testConnection/dst.), shim `fetch('api/…')` aktif | ✅ LULUS — API internal identik versi asli; file view tidak berubah |
| A13 | Halaman & error konsol (keseluruhan sesi uji) | `agent-browser errors` + `console` di setiap langkah | ✅ LULUS — 0 page error, 0 console error pada semua skenario |
| A14 | Sintaks SQL Supabase (7 file) | Parser PostgreSQL (`sqlglot`, mode postgres — DO block/dollar-quote/policy dibaca sebagai command) | ✅ LULUS — seluruh file ter-parse tanpa error |
| A15 | **Eksekusi nyata seluruh SQL di PostgreSQL 16** (stub auth/storage Supabase) | Embedded PostgreSQL lokal: 7 file SQL dibuat sukses, lalu 46 skenario fungsional — health/sidik jari anon, vektor resmi RFC 6238 TOTP (`287082`), registrasi, guard biodata (NIK/IPK), lowongan duplikat, bank soal eksklusif superadmin, pengesahan pengajuan (`submitted_at`+snapshot), satu-lamaran-per-periode, CBT end-to-end (alokasi 20+100 → nilai 100, anti-bocor kunci jawaban), 2FA lengkap (setup/OTP/replay/disable), buat akun staf (bcrypt), reset sandi token sekali pakai, audit berantai hash, recycle dokumen | ✅ **48/48 LULUS** — bug yang ditemukan saat pengujian telah diperbaiki: `q row` → `questions%rowtype`; `sirek_sync_fp` multi-kolom INTO; helper role fail-open pada sesi NULL (kini `coalesce(..., false)` + filter elemen NULL); off-by-one dynamic truncation TOTP; regex tautan notifikasi gaya JS; gate superadmin `sirek_bank_soal`; revoke/grant EXECUTE fungsi (anti akses anon); guard users/profiles bypass konteks SQL Editor & migrasi; `user_admin_upsert` mendukung pembaruan parsial; skor CBT dinormalisasi |
| A16 | Idempotensi skema | Seluruh file dijalankan ulang pada database yang sama berkali-kali selama iterasi pengujian | ✅ LULUS — aman di-run berulang |

---

## B. Checklist Pengujian Wajib (setelah Supabase + GitHub Pages hidup)

### B1. Pelamar
- [ ] Registrasi akun baru (nama, email, No. WA, sandi ≥ 8) → **akun langsung aktif & masuk dashboard pelamar** — tanpa verifikasi email dan tanpa persetujuan superadmin (ketentuan brief registrasi).
- [ ] Registrasi email duplikat (sudah pernah daftar, maupun email legacy hasil impor) → ditolak 409 "Email sudah terdaftar…" **dan tidak meninggalkan akun yatim** (cek Authentication → Users: jumlah tidak bertambah saat registrasi gagal; cek tabel `users`/`profiles`: tidak ada baris setengah jadi).
- [ ] Registrasi sukses → baris `users` ber-role `pelamar`, `profiles` terisi (No. WA), audit `REGISTER` tercatat; mencoba memanipulasi parameter role di klien → tetap `pelamar`.
- [ ] Login & logout (sesi revocation: logout di perangkat A mematikan sesi di perangkat B).
- [ ] Pengelolaan profil: ganti foto profil (tersimpan di Storage `avatar/…`, tampil di header & profil), hapus foto, ganti kata sandi (verifikasi sandi lama).
- [ ] Biodata: simpan lengkap → toast "tersimpan di database"; validasi NIK 16 digit, IPK ≥ 3,00 per baris; autosave tampil (Menyimpan…/Tersimpan).
- [ ] Dokumen: unggah PDF 100–250 KB (diterima), PDF < 100 KB / > 250 KB / JPG (ditolak dengan pesan resmi), foto 300–500 KB JPG/PNG; **pratinjau** PDF & gambar; unduh; hapus.
- [ ] Unduh template dokumen (byte-identik, nama + ekstensi asli).
- [ ] Pengajuan lamaran: tombol terkunci di luar jadwal; satu lamaran per periode (percobaan kedua ditolak `LAMARAN_LIMIT`); nomor lamaran L-xxxx terbit; notifikasi masuk.
- [ ] Pengesahan pengajuan: kolom `submitted_at` + `snapshot` terisi di tabel `lamaran`.
- [ ] Status verifikasi & sanggah (3 hari, kedaluwarsa otomatis).
- [ ] CBT: masuk ujian saat jadwal terbuka; bank soal kurang → pesan BANK_SOAL_KURANG; jawaban tersimpan otomatis; refresh → alokasi sama; auto-submit saat habis; nilai muncul.
- [ ] Hasil akhir setelah publikasi (LULUS/TIDAK LULUS + peringkat).

### B2. Operator Berkas
- [ ] Login; hanya melihat lamaran **unit kewenangan** (akun tanpa unit tidak melihat apa pun — coba URL langsung `#/operator/verifikasi`).
- [ ] Melihat data pelamar (tanpa NIK), melihat dokumen (pratinjau on-demand).
- [ ] Verifikasi per-dokumen (valid/perlu_perbaikan + catatan) & keputusan (diterima/ditolak) → notifikasi pelamar.
- [ ] Mengelola sanggah (terima/tolak + respons ≤ 24 jam).

### B3. Superadmin
- [ ] Mengelola akun: buat akun staf (role maks 3, urutan centang), ubah role, nonaktifkan, reset kata sandi (token sekali pakai TTL 15 mnt → halaman `#/reset`).
- [ ] Menetapkan **unit** per petugas (Distribusi Berkas + Pengguna & Role) — pencabutan berlaku pada permintaan berikutnya.
- [ ] Kelola lowongan & formasi master (kode unik; prof_kode dari master); jadwal buka/tutup WITA + hitung mundur.
- [ ] Kelola periode (satu aktif).
- [ ] Bank soal & CBT: CRUD soal (kunci jawaban hanya di sini), impor CSV (laporan error per baris; snapshot pra-impor), ekspor JSON/CSV, restore JSON, soft-delete (nonaktif), pengaturan CBT.
- [ ] Monitor Dokumen: pemindaian 7 status; recheck/fix-size/dedupe/restore/verify.
- [ ] Publikasi hasil & tarik pengumuman; broadcast notifikasi; audit log (filter + ekspor CSV); Profil Pelamar + ekspor Excel 2 sheet; Kelola Data Pelamar + ekspor Excel.
- [ ] Status Sistem "Terhubung & berfungsi"; kartu Keamanan Data (shield mass-delete).

### B4. Observer (Kepala Dinas)
- [ ] Login; melihat rekap hasil & audit log.
- [ ] **Tidak dapat mengubah data apa pun** — coba ubah dari UI tidak tersedia; panggilan API langsung ditolak RLS (verifikasi via konsol/PostgREST).

### B5. Dokumen & Storage
- [ ] Upload → cek objek fisik ada di bucket (Supabase Storage UI) dan metadata `storage_path` + checksum terisi.
- [ ] Preview PDF & gambar; unduh; **signed URL berumur terbatas** digunakan (cek network panel — bukan URL publik permanen).
- [ ] Penghapusan → objek fisik pindah ke `arsip-sirek/recycle/…` + baris `files_recycle` → restore dari Monitor Dokumen berhasil.
- [ ] Dokumen tetap dapat dibuka setelah logout/login ulang dan di perangkat lain.

### B6. Keamanan / RLS
- [ ] Pelamar A mencoba mengakses dokumen/lamaran Pelamar B via API → ditolak.
- [ ] Pelamar mencoba `select answer from questions` (PostgREST) → kolom tidak tersedia.
- [ ] Staf mencoba membaca NIK pelamar lain → `null`.
- [ ] Pelamar mencoba mengubah `roles`/`units` → ditolak (ROLES_FORBIDDEN/UNITS_FORBIDDEN).
- [ ] Percobaan hapus massal > 5 baris dari satu perangkat → ditahan shield, minta konfirmasi.
- [ ] Tidak ada kredensial selain Anon Key di frontend (grep repo); Service Role hanya di alat migrasi.

### B7. Infrastruktur
- [ ] Refresh halaman di berbagai route → tidak 404.
- [ ] Desktop / tablet / smartphone (375 px) — layout & bottom-nav benar.
- [ ] Mode gelap/terang persisten.
- [ ] Kegagalan Supabase (matikan internet): aplikasi tetap render dari state; autosave → "Menunggu koneksi…"; pulih saat online.
- [ ] CBT tidak terganggu polling (tidak ada render ulang di halaman ujian).
- [ ] Service worker: pita "Versi baru tersedia" setelah deploy ulang.

### B8. Migrasi Data (sekali jalan)
- [ ] `node tools/migrasi-neon-ke-supabase.mjs` → laporan JSON; Storage `uploaded` > 0 sesuai jumlah dokumen.
- [ ] `node tools/verifikasi-migrasi.mjs` → **exit 0**: jumlah baris sama, relasi tanpa orphan, seluruh `files.storage_path` fisik ada, template fisik ada, role valid.
- [ ] Login akun lama (via sandi awal / token reset) → biodata, dokumen, lamaran, nilai tampil; NIK & riwayat utuh.
- [ ] Neon dibiarkan hidup sebagai cadangan; baru dinonaktifkan setelah masa paralel dinyatakan selesai.
