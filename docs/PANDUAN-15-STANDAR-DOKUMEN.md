# PANDUAN — Patch 15: Standar Dokumen Resmi 5 Kategori (v2.1.0, 14 Des 2026)

> Restrukturisasi total persyaratan dokumen pelamar. Patch database WAJIB
> dijalankan SEBELUM deploy kode v2.1.0 (sw v66). Idempotent, tanpa DROP/
> TRUNCATE, tanpa penghapusan data — data historis dipertahankan sebagai arsip.

## Standar baru (satu-satunya standar unggahan)

| No | document_type | Isi | Format | Ukuran |
|---|---|---|---|---|
| 1 | `surat_lamaran` | Satu file satu surat lamaran | PDF | Maks. 100 KB |
| 2 | `identitas_ktp_npwp_kk` | KTP, NPWP, Kartu Keluarga (urutan itu) | PDF | Maks. 100 KB |
| 3 | `pendidikan_ijazah_transkrip_str` | Ijazah, transkrip, STR (urutan itu) | PDF | Maks. 100 KB |
| 4 | `cv_sertifikat_pengalaman` | CV, sertifikat, pengalaman kerja | PDF | Maks. 100 KB |
| 5 | `pasfoto` | Latar biru, 4x6 cm, wajah jelas | JPG/JPEG/PNG | 50–200 KB |

Dokumen gabungan harus sudah disatukan menjadi satu PDF sebelum diunggah —
tidak ada slot terpisah untuk KTP/NPWP/KK/ijazah/transkrip/STR/CV/sertifikat/
pengalaman kerja.

## Langkah A — Jalankan `supabase/15-standar-dokumen.sql`

1. Supabase Dashboard → project `xqaawnsyutlypkigrdlt` → **SQL Editor** → New query.
2. Tempel **seluruh isi** `supabase/15-standar-dokumen.sql` → **Run** (±5 detik).
3. Pastikan Output mencetak `CEK 1 OK` s.d. `CEK 4 OK`:
   - CEK 1: kolom `files.updated_at` tersedia.
   - CEK 2: trigger `sirek_guard_files_write` terpasang (whitelist 5 jenis +
     MIME per jenis + batas ukuran inklusif + wajib folder pemilik).
   - CEK 3: trigger aktif pada INSERT/UPDATE files.
   - CEK 4: bucket `dokumen-pelamar` (limit 200 KB, MIME PDF/JPEG/PNG).

Isi patch: kolom `updated_at`; validasi server-side (baris baru hanya boleh
5 document_type; jenis lama hanya boleh pada baris historis; MIME tidak
dipercaya dari ekstensi; ukuran diperiksa ulang; `storage_path` wajib di bawah
`pelamar/<user_id>/`); penguatan bucket Storage.

## Langkah B — Deploy kode v2.1.0 ke GitHub (Pages)

Commit & push (posisi tetap): `js/app.js`, `js/views-pelamar.js`,
`js/views-operator.js`, `js/views-superadmin.js`, `js/boot.js`, `js/sync.js`,
`sw.js` (cache **v66**), `index.html` (versi 2.1.0), `supabase/01-schema.sql`,
`supabase/04-storage.sql`, `supabase/15-standar-dokumen.sql`, `README.md`,
`docs/PANDUAN-15-STANDAR-DOKUMEN.md`. Tunggu build Pages ±1 menit, muat ulang
halaman **2×** hingga `sw.js` memuat `sirek-v66-supabase`.

## Yang berubah pada alur aplikasi

- **Pelamar (menu Dokumen):** 5 kartu unggahan wajib (nama, isi, format,
  batas ukuran, indikator validasi, status, pratinjau, ganti, hapus) +
  petunjuk DOKUMEN STANDAR + peringatan penggabungan PDF + bagian
  **"Arsip Dokumen Jenis Lama"** read-only untuk berkas historis.
- **Validasi (browser):** kelengkapan → ekstensi → MIME sebenarnya → nama
  berkas (≤120 karakter, tanpa pemisah path) → ukuran byte inklusif →
  magic bytes dari isi (`%PDF-`, JPEG `FF D8 FF`, PNG signature). Berkas
  ditolak dengan alasan jelas sebelum dikirim ke Supabase.
- **Operator (Review Berkas):** slot verifikasi hanya 5 kategori; jenis lama
  pada lamaran historis tampil read-only dengan status/catatan lamanya.
- **Superadmin:** detail pelamar & Monitor Dokumen menampilkan 5 kategori +
  arsip; kartu/template panitia dihapus dari alur (baris templates historis
  tetap di database dan dipantau sebagai arsip).
- **Storage:** nama berkas standar `pelamar/<user_id>/umum/surat-lamaran-…pdf`,
  `identitas-ktp-npwp-kk-…pdf`, `pendidikan-ijazah-transkrip-str-…pdf`,
  `cv-sertifikat-pengalaman-…pdf`, `pasfoto-…jpg|png` — folder per user_id
  (bukan NIK), stempel waktu anti-benturan, tetap privat + RLS/policy lama.
- **Data historis:** tidak ada baris files/templates/lamaran yang dihapus.

## Verifikasi manual pasca-deploy (akun berhak)

1. Pelamar: unggah PDF 100 KB → diterima; PDF 101 KB → ditolak dengan pesan
   "Ukuran maksimal dokumen adalah 100 KB."; pasfoto 40 KB → "Ukuran pasfoto
   minimal 50 KB."; pasfoto 250 KB → "Ukuran pasfoto maksimal 200 KB.".
2. Pelamar: refresh + logout/login → 5 dokumen tetap ada; preview berfungsi.
3. Operator: review pelamar → 5 slot verifikasi + arsip read-only; simpan
   status → tersimpan di Supabase dan terlihat superadmin.
4. Keamanan: pelamar A tidak dapat melihat/mengakses dokumen pelamar B
   (RLS + storage policy tetap menegakkan).
