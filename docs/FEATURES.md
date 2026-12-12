# SIREK v2 — Daftar Fitur: Selesai & Belum Selesai
Per 2026-12-12. Status "Selesai" berarti kode lengkap + teruji pada pengujian yang tersedia
(lihat TEST_REPORT.md); status "Menunggu" berarti membutuhkan kredensial/akun instansi.

## SELESAI (kode + teruji)

**Infrastruktur & arsitektur**
1. Satu `index.html`, CSS terpisah (3 file), JS modular terpisah (20 file), routing hash internal.
2. Supabase sebagai satu-satunya database; Auth + RLS penuh; tanpa localStorage sebagai penyimpanan data.
3. Cloudflare Worker R2: upload/preview/download/delete, verifikasi JWT tiap operasi, signed URL 300 detik.
4. Struktur siap GitHub + Cloudflare Pages (build script menolak placeholder).

**Database**
5. 47 tabel (melebihi 37 minimal) dengan FK/unique/check/index/timestamp/soft delete.
6. Fungsi bisnis: guard transisi, RPC CBT (token, sampling, autosave idempoten, timeout, grading),
   rekapitulasi berbobot + tie-break, finalisasi, penetapan, publikasi, notifikasi otomatis, audit trigger.
7. Seed data referensi (tanpa data pelamar fiktif).

**Pelamar**
8. Registrasi, login, logout, reset password, verifikasi email (via Supabase Auth SMTP).
9. Profil: identitas (validasi NIK), pendidikan, pengalaman, STR/sertifikasi.
10. Upload/unggah ulang/pratinjau/hapus dokumen dengan validasi mime+ukuran per jenis.
11. Pengajuan lamaran multi-formasi (anti duplikat), kirim/batal, catatan panitia.
12. Riwayat & status lamaran, jadwal seleksi, notifikasi, hasil yang diumumkan, sanggahan.
13. CBT peserta: token, timer, navigasi, penanda, autosave ke database, pemulihan sesi, submit, hasil.

**Tim rekrutmen / operator**
14. Dashboard sesuai penugasan; daftar pelamar dengan filter/pencarian/paginasi.
15. Verifikasi administrasi: checklist dokumen, pratinjau, catatan, MS/TMS, riwayat, verifikasi ulang terekam audit.
16. Penjadwalan seleksi + penerbitan (peserta dinotifikasi) + undang peserta.
17. Penilaian uji praktik (instrumen + indikator + skor + finalisasi), wawancara (panel, nilai terpisah
    per pewawancara, rekomendasi, catatan internal terlindungi), pemeriksaan kesehatan (status kelayakan).
18. Rekap unit + ekspor CSV/Excel/PDF.

**Superadmin**
19. Master data: periode (7 status), unit, profesi, formasi/lowongan + persyaratan, jenis dokumen.
20. Pengguna & peran (aktif/nonaktif), penugasan rekrutmen per unit/periode/tahap.
21. Bank soal (kategori, tingkat, bobot, pembahasan internal) + import CSV; sesi CBT (token, durasi,
    jumlah soal, pengacakan, passing grade, penerbitan); hasil & terbitkan nilai.
22. Bobot penilaian dinamis (total wajib 100%), ambang kelulusan, aturan nilai seri, gerbang administrasi/kesehatan.
23. Rekapitulasi & ranking per formasi (RPC server-side), finalisasi (kunci), penetapan hasil dengan alasan,
    publikasi pengumuman, sanggahan.
24. Berita acara (template cetak PDF + metadata), kelola pengumuman publik.
25. Monitoring dokumen R2 (metadata vs objek), audit log (nilai lama/baru) + log aktivitas, pengaturan sistem.
26. Laporan 12 jenis dengan filter periode/unit, ekspor CSV/Excel/cetak PDF.

**Keamanan**
27. RBAC + 102 policy RLS; validasi server-side (trigger/RPC); escape XSS menyeluruh; anti SQL-injection
    (PostgREST parameterized); audit append-only; secret hanya di Worker; layar penyiapan tanpa data dummy.

**Pengujian**
28. Database 73/73 PASSED (Postgres nyata tertanam) — skema, RLS lintas peran, CBT, rekapitulasi, audit.
29. Worker 16/16 PASSED — JWT, otorisasi, signed URL, validasi, delete.
30. UI E2E 16 langkah LULUS (3 peran) + walkthrough 30+ halaman + responsif 375px + layar penyiapan produksi.

## MENUNGGU KREDENSIAL INSTANSI (kode siap, eksekusi eksternal)
31. Pembuatan project Supabase & eksekusi migrasi di server resmi.
32. Pembuatan bucket R2 + deploy Worker + deploy Pages + domain `sirek.sdmkdinkeskukar.org`.
33. Verifikasi SMTP resmi (email verifikasi/reset nyata terkirim).
34. Uji beban ratusan peserta CBT paralel di produksi (desain: RPC atomik, index, pagination — teruji pada
    level logika).
35. Backup terjadwal di infrastruktur instansi (runbook tersedia).

## CATATAN JUJUR
- Harness uji `?e2e=1` mensimulasikan sebagian perilaku server (trigger verifikasi, guard lamaran)
  agar UI dapat diuji tanpa kredensial; perilaku produksi yang sesungguhnya divalidasi langsung di
  database oleh suite tests/pg (73 asersi). Harness tidak pernah aktif tanpa parameter eksplisit.
- Tidak ada data produksi yang disentuh selama rebuild; proyek v1 dipertahankan utuh sebagai pemulihan.
