# SIREK v2 — Laporan Audit & Pengujian

## 1. Audit proyek lama (TAHAP 1)
Lengkap di `AUDIT_REPORT.md` (v1 sehat: DB 73/73, worker 16/16; gap = struktur, demo dummy, nama modul).
Proyek lama `sirek/` **tidak diubah** — berfungsi sebagai pemulihan.

## 2. Hasil pengujian rebuild (TAHAP 7)

### 2.1 Database — Postgres nyata tertanam (PGlite / PostgreSQL 19)
Perintah: `cd tests/pg && npm i && node run-tests.mjs` · Bukti: `tests/pg/test-results.txt|json`
**73 PASSED / 0 FAILED** — mencakup:
- Migrasi konsolidasi (schema → policies → seed) tanpa error.
- Constraint (NIK 16 digit, bobot=100, unik, ukuran file) & anti-duplikat.
- Trigger audit append-only (nilai lama/baru; tak bisa diubah/dihapus).
- RLS lintas peran: anon/pelamar/operator/superadmin — lintas unit ditolak 42501; kunci jawaban &
  token CBT tak terbaca pelamar; rincian medis tertutup untuk tim umum; catatan internal terlindungi.
- Alur CBT: token, sampling acak tanpa kunci, autosave idempoten, grading berbobot, timeout, anti-ulang.
- Rekapitulasi: 40/35/25 → nilai akhir & ranking benar; gagal gerbang → `belum_dinilai` (tidak diusulkan
  lulus); finalisasi mengunci; penetapan & publikasi + notifikasi.

### 2.2 Worker R2 — unit test
Perintah: `cd tests/worker && npm i && node worker.test.mjs` · Bukti: `tests/worker/test-results.txt`
**16 PASSED / 0 FAILED** — token hilang/expired/salah 401; upload pemilik; mime 415; ukuran; upload
orang lain 403; signed URL `X-Amz-Expires=300` + `X-Amz-Signature`; recruiter berpenugasan & superadmin
diizinkan; delete menghapus objek; endpoint tak dikenal 404.

### 2.3 UI end-to-end — headless browser
Perintah & bukti: `tests/ui/test-results.txt`, screenshot `tests/ui/screens/`
**16 langkah alur penuh LULUS** (pelamar → operator → CBT → hasil) + walkthrough 30+ halaman + 375px
tanpa overflow + layar penyiapan produksi tanpa data dummy.

### 2.4 Bug nyata yang ditemukan & diperbaiki pengujian (jejak kualitas)
1. Router v2 tanpa listener `hashchange` → navigasi mati (ditemukan walkthrough UI).
2. Parser select embed harness: infinite loop/OOM (spasi dalam kurung, kolom `*`) → halaman wedged
   pasca-login; parser ditulis ulang + diverifikasi standalone.
3. `Views.Documents.register` tidak ada; referensi `Notifications` salah namespace.
4. Fixture belum meniru `fn_application_guard` & `fn_verification_after` → disimulasikan setara.
5. (v1) sinkronisasi status verifikasi pertama, `submitted_at`, alias `CFG`, cache-busting aset.

## 3. Batasan pengujian (jujur)
- Eksekusi layanan eksternal (Supabase live, R2 live, SMTP, domain) menunggu kredensial instansi —
  checklist verifikasi pasca-deploy di README §6 & DEPLOYMENT.
- Uji beban produksi (ratusan CBT paralel) belum dijalankan; mitigasi desain terpasang.
- Harness `?e2e=1` mensimulasikan sebagian perilaku server untuk UI; validasi kebenaran server
  tetap bersumber dari tests/pg.
