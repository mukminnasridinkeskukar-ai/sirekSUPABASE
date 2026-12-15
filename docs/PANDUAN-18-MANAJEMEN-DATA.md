# PANDUAN 18 — Fitur Manajemen Data Superadmin (v2.2.0, 14 Des 2026)

> Pengembangan bertahap tanpa rebuild: seluruh menu kelolaan Superadmin kini
> memiliki **dashboard statistik data aktual**, **Upload Massal CSV** (wizard
> 7 langkah), **unduh Template CSV**, **ekspor Excel/CSV/PDF** mengikuti
> filter aktif, dan **Tambah Data** — tanpa mengubah arsitektur, RLS, akun,
> maupun satu pun alur lama. **Tidak ada migrasi database** pada rilis ini.

## Yang berubah di source

| Berkas | Perubahan |
|---|---|
| `js/data-tools.js` (BARU) | CSV parser/writer, ZIP writer (STORE+CRC32), generator XLSX, generator PDF A4 (kop, identitas, tanggal cetak, nomor halaman), grafik batang/donat/garis CSS-SVG, toolbar standar |
| `js/data-tools-ui.js` (BARU) | Wizard impor massal (pratinjau → peta kolom → validasi per baris → deteksi duplikat + strategi lewati/perbarui/batalkan → konfirmasi → laporan hasil), registry 14 menu |
| `js/views-superadmin.js` | Stats+toolbar di Pengguna, Pelamar, Profil, Lowongan (+Formasi), Audit, Hasil, Distribusi, Monitor Dokumen; ekspor pelamar/profil dipindah ke sisi klien; modal Tambah Pelamar (RPC resmi); FIX bug pencarian formasi |
| `js/views-penguji.js` | Bank soal: stats + ekspor Excel/PDF + **impor CSV diimplementasikan ulang sisi klien** (endpoint `api/soal-import` mati); jadwal/nilai/kesehatan: stats + ekspor |
| `js/views-operator.js` | Verifikasi berkas: tombol ekspor (mengikuti tab+filter) |
| `js/views-wawancara-kapdus.js` | Penilaian wawancara: tombol ekspor |
| `js/boot.js` | Aksi `dt-export` / `dt-import` / `dt-tpl` / `sa-pelamar-add` |
| `index.html`, `sw.js` | v2.2.0, cache v69, dua modul baru di precache |

## Tiga fitur lama yang DIPERBAIKI (sebelumnya mati di produksi)

1. **Ekspor Excel Kelola Data Pelamar** — memanggil `api/pelamar?export=xlsx`
   (backend lama sudah tidak ada) → kini dibangun sisi klien dari baris
   terfilter yang sama dengan tabel.
2. **Ekspor Excel Profil Pelamar** — kasus sama (`api/profil-pelamar`).
3. **Upload CSV Bank Soal** — POST `api/soal-import` mati → kini wizard
   lengkap sisi klien; penyimpanan tetap lewat RPC resmi `sirek_soal_upsert`
   (satu baris = satu laporan hasil).

## Keamanan (tidak ada pengecualian)

- Ekspor **tidak pernah** memuat kolom kredensial: `pass`, `auth_uid`,
  `reset_token`, `totp_*`, `sess_ver`.
- Impor akun **tidak pernah mengubah** role/hak akses akun lama — email yang
  sudah terdaftar hanya bisa dilewati atau impor dibatalkan.
- Impor pelamar melalui RPC server `sirek_daftar_pelamar` (validasi + bcrypt
  di server; sandi sementara, wajib diganti pengguna).
- Impor akun petugas membuat baris tanpa sandi → Superadmin menerbitkan
  **Reset Kata Sandi** (token sekali pakai) agar pemilik menetapkan sandinya.
- Semua tulis tetap melewati RLS + guard server yang sama; aktivitas impor
  tercatat di audit log (`IMPORT_CSV`, `IMPORT_SOAL_CSV`,
  `REGISTER_PELAMAR_SA`).
- Dokumen: ekspor hanya metadata + object path; isi berkas tetap di
  Supabase Storage (tidak ada Base64 di URL/path).

## Template CSV

Tombol **Template CSV** pada tiap menu menghasilkan header + baris contoh +
baris `[KETENTUAN]` (aturan tiap kolom). Delimiter `;`, UTF-8 (BOM), aman
dibuka Microsoft Excel.

## Menu monitoring/audit (tanpa CRUD — sesuai ketentuan)

Audit Log, Monitor Dokumen, dan Publikasi Hasil sengaja **tidak** diberi
impor/tambah; hanya statistik + ekspor.

## Verifikasi cepat pasca-deploy

1. Muat halaman 2× hingga SW `sirek-v70-supabase` aktif (v2.2.1 ke atas; di
   v2.2.0 nama cache masih `sirek-v69-supabase`).
2. Login Superadmin → tiap menu: kartu statistik & grafik tampil dari data
   nyata; tombol Excel/CSV/PDF mengunduh berkas yang terbuka mulus.
3. Template CSV → isi 2–3 baris → Upload Massal CSV → periksa pratinjau,
   alasan per baris, strategi duplikat → konfirmasi → laporan hasil.
4. Periksa audit log: entri `IMPORT_CSV` muncul.
