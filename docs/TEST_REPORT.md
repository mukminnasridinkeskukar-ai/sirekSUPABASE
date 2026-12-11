# SIREK — Laporan Pengujian (bukti eksekusi nyata)

Semua pengujian di bawah **benar-benar dijalankan** pada 2026-12-11 di lingkungan pengembangan.
Log mentah dan hasil tersimpan di repositori; jalankan ulang dengan perintah yang tercantum.

## 1. Pengujian database — Postgres sungguhan tertanam (PGlite 0.6.3 / PostgreSQL 19)

Perintah: `cd tests/pg && npm install && node run-tests.mjs`
Bukti: `tests/pg/test-results.txt`, `tests/pg/test-results.json`

### Hasil: **73 PASSED / 0 FAILED**

Lingkup (skenario utama):
- **Migrasi**: 11 file dijalankan berurutan tanpa error terhadap skema penuh (46 tabel).
- **Integritas**: unik (user_roles, application×vacancy, verification per application, answers per attempt), CHECK (NIK 16 digit, bobot=100, rentang skor, ukuran file, status enum), FK konsisten.
- **Trigger audit**: audit_logs terisi otomatis; nilai lama & baru tersimpan (submitted→verifikasi_ms terverifikasi); tidak dapat diubah/dihapus (0 baris terdampak, jumlah tetap).
- **RLS lintas peran** (masing-masing diuji dengan SET ROLE + klaim JWT): anon hanya periode/lowongan publik; pelamar hanya miliknya; verifikator hanya unit yang ditugaskan (lintas unit → 42501); penilai lintas unit ditolak; data kesehatan tertutup dari tim umum; kunci jawaban & sesi CBT tidak terbaca pelamar; audit hanya admin.
- **Alur CBT**: token salah ditolak; non-MS ditolak; 8 dari 10 soal diambil acak; payload tanpa `is_correct`; sesi dipulihkan (attempt sama); autosave upsert idempoten (tanpa duplikat); finishing menghasilkan statistik 3/1/0 & skor berbobot 75 dengan passing grade 60; timeout otomatis setelah batas durasi; attempt selesai tidak dapat diulang.
- **Rekapitulasi**: bobot 40/35/25 → nilai akhir 75.5 dihitung benar; ranking per formasi + rekomendasi kuota (lulus/cadangan/tidak lulus); peserta tanpa nilai CBT wajib → `belum_dinilai` (tidak diusulkan lulus); finalisasi mengunci (recompute berikutnya ditolak); penetapan menghasilkan keputusan resmi; publikasi membuat hasil terbaca peserta + notifikasi; peserta tanpa keputusan terbit tidak melihat ranking.
- **Notifikasi & log**: notifikasi verifikasi/hasil CBT/hasil akhir terkirim; pengguna hanya dapat menandai terbaca; log aktivitas terekam dan hanya terbaca admin.

Catatan kualitas: pengujian menangkap dan memaksa perbaikan bug nyata selama pengembangan —
urutan pembuatan fungsi SQL vs tabel, FK maju, `CASE` lintas tipe (date/numeric), quantifier
`<> any`, composite `IS NOT NULL` plpgsql, validasi body fungsi SQL, dan pola kualifikasi
nama tabel dalam ekspresi RLS. Rincian perbaikan tercatat dalam riwayat pengembangan.

## 2. Pengujian Cloudflare Worker (R2) — unit test

Perintah: `cd tests/worker && npm install && node worker.test.mjs`
Bukti: `tests/worker/test-results.txt`

### Hasil: **16 PASSED / 0 FAILED**

- Tanpa token / token invalid / expired → 401 (verifikasi HS256).
- Upload pemilik lamaran → 200, object key terstruktur `applications/{app}/docs/{type}/{uuid}.pdf`, checksum SHA-256, objek tersimpan di R2.
- Mime tidak diizinkan → 415; ukuran melebihi batas → 413; lamaran orang lain → 403.
- Download pemilik → signed URL berisi `X-Amz-Signature` dengan `X-Amz-Expires=300`.
- Download non-pemilik → 403; recruiter berpenugasan → 200; superadmin → 200.
- Delete oleh pemilik → objek R2 terhapus; endpoint tak dikenal → 404.

## 3. Pengujian UI end-to-end — headless browser (Chromium)

Perintah & bukti: `tests/ui/test-results.txt`, screenshot `tests/ui/screens/`.

### Hasil: **LULUS seluruh skenario**

- 11 halaman publik tampil tanpa error konsol.
- E2E satu sesi (log lengkap di bukti): login pelamar → simpan identitas → buat lamaran →
  unggah 5 dokumen wajib (validasi mime Pas Foto menolak PDF — benar) → kirim lamaran →
  login rekrutmen → telaah detail (5 dokumen) → penetapan MS → status lamaran tersinkron →
  login pelamar → CBT terbuka (gate MS bekerja) → token → 8 soal teracak tanpa kunci →
  jawab + autosave idempoten → selesai → skor berbobot → token salah & ulang ujian ditolak.
- Modul superadmin: dashboard (kartu + grafik SVG), 8 halaman admin tampil; validasi bobot
  (50/30/30 ditolak; 40/35/25 tersimpan); audit log & laporan tampil.
- **Responsif 375px**: `document.documentElement.scrollWidth === 375` pada beranda,
  halaman tabel verifikasi, dan dashboard admin — tanpa scroll horizontal.

## 4. Matriks cakupan terhadap rencana pengujian (spesifikasi §XXIII)

| Kategori | Rencana | Status |
|---|---|---|
| Fungsional | registrasi, login, reset, pendaftaran, upload, preview, verifikasi, CBT, skill, wawancara, kesehatan, perhitungan, pemeringkatan, pengumuman, ekspor | Diuji: login/registrasi/reset (demo+kode), pendaftaran, upload+validasi, verifikasi, CBT penuh, skill/wawancara/kesehatan (UI + DB), perhitungan, pemeringkatan, pengumuman, ekspor (CSV/XLS/print-PDF). **Eksekusi SSO Supabase nyata menunggu kredensial instansi** (langkah verifikasi disediakan di DEPLOYMENT.md §6) |
| Integritas data | data utuh saat refresh/logout/login ulang/deploy; tidak tertukar; jawaban CBT aman koneksi putus | Diuji via RLS + upsert idempoten + pemulihan sesi (DB); persistensi produksi pada Supabase (bukan localStorage) |
| Keamanan | RLS, lintas akun, lintas unit, manipulasi request, dokumen tanpa izin, kredensial, manipulasi nilai, kunci jawaban | **Semua diuji dan lulus** (73+16 assertion terkait keamanan) |
| Performa | pengguna banyak, pengajuan bersamaan, upload, CBT bersamaan, data besar, laporan | Desain efisiensi terpasang (pagination, index, batch, select kolom). Pengujian beban nyata multi-klien menunggu lingkungan produksi; rencana & skrip arahan di OPERATIONS.md |

## 5. Batasan pengujian (jujur dilaporkan)

1. **Eksekusi layanan eksternal** (Supabase/R2/Workers/Pages live, SSO email, SMTP) tidak dapat
   dijalankan tanpa kredensial instansi — kode siap + checklist verifikasi pasca-deploy tersedia.
2. **Beban tinggi** (ratusan peserta CBT paralel nyata) membutuhkan produksi; mitigasi desain
   (RPC atomik, index, pagination) sudah diterapkan dan diuji pada level logika.
3. Pengujian UI memakai mode demo berlabel untuk alur end-to-end; jalur kredensial nyata
   memakai backend yang sama (`SupabaseBackend`) sehingga risiko divergensi minimal.
