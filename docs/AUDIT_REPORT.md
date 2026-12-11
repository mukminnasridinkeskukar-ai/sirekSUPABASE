# TAHAP 1 — LAPORAN AUDIT & RENCANA PENGEMBANGAN SIREK

Tanggal audit: 2026-12-11
Auditor: Tim pengembangan SIREK (architect, full-stack, DB, security, QA)

## A. Hasil Audit Proyek Eksisting

### A.1 Kondisi repositori

| Aspek | Temuan |
|---|---|
| Source code aplikasi | **Tidak ada** — repositori baru berisi satu commit "Initial commit" |
| Database / migrasi SQL | **Tidak ada** |
| Konfigurasi infrastruktur (Supabase / R2 / Workers / Pages) | **Tidak ada** |
| `.env` | Berisi `DATABASE_URL=file:.../db/custom.db` — placeholder SQLite lokal, **bukan** database produksi dan tidak dipakai |
| Data produksi | **Tidak ada** — tidak ada data nyata yang berisiko hilang |
| Fitur lama | **Tidak ada** — aturan "jangan hapus fitur lama" terpenuhi otomatis; seluruh sistem dibangun dari nol sesuai spesifikasi |

### A.2 Kesimpulan audit

1. Tidak ada aset eksisting yang perlu dipertahankan atau dimigrasikan; seluruh tahap implementasi berjalan dari fondasi kosong tanpa risiko regresi terhadap fitur lama.
2. Tidak ada migration destruktif yang diperlukan karena belum ada skema lama.
3. Lingkungan sandbox pengembangan memiliki Node.js 24, npm 11, Python 3.12; **tidak memiliki** kredensial Supabase / Cloudflare / GitHub (dicek melalui daftar nama variabel lingkungan, nilai tidak dibaca).

### A.3 Konsekuensi strategi pengembangan

Karena penyediaan layanan eksternal (membuat project Supabase, bucket R2, repo GitHub, deploy Pages/Workers) membutuhkan akun dan kredensial milik instansi yang tidak tersedia di lingkungan kerja ini, tim menerapkan strategi:

1. **Seluruh kode produksi dibangun lengkap dan nyata** — bukan mockup: frontend SPA statis (siap deploy ke Cloudflare Pages tanpa build step), migrasi SQL Supabase (skema penuh + RLS + fungsi bisnis), Cloudflare Worker R2 (proxy dokumen), konfigurasi deployment.
2. **Pengujian dijalankan sungguhan di lingkungan kerja** pada bagian yang dapat diuji tanpa kredensial:
   - Database: migrasi dijalankan dan diuji terhadap **Postgres sungguhan tertanam (PGlite)** — constraint, trigger audit, RLS lintas peran, alur CBT, rekapitulasi nilai.
   - Frontend: diuji dengan **browser headless** (alur tiga peran, CBT, ekspor laporan, responsif 375px).
   - Worker: unit test logika validasi dan penandatanganan.
   - Bukti pengujian tersimpan di `tests/` dan dirangkum di `docs/TEST_REPORT.md`.
3. **Langkah aktivasi layanan eksternal** didokumentasikan lengkap di `docs/DEPLOYMENT.md` — operator hanya perlu menyediakan kredensial akun, tanpa perlu menulis kode.

## B. Rencana Pengembangan (pemetaan TAHAP 1–9 spesifikasi)

| Tahap | Lingkup | Status |
|---|---|---|
| 1 — Audit & perancangan | Laporan ini + arsitektur + ERD (`docs/ARCHITECTURE.md`, `docs/DATABASE.md`) | Selesai |
| 2 — Infrastruktur | Migrasi Supabase penuh, RLS, seed; kode Worker R2 + wrangler.toml; template env | Kode selesai; aktivasi akun menunggu operator |
| 3 — Sistem multiuser | Auth, 3 peran, RLS, dashboard per peran | Diimplementasikan + diuji |
| 4 — Pendaftaran | Periode, unit, profesi, formasi, lowongan, persyaratan, pengajuan, dokumen | Diimplementasikan + diuji |
| 5 — Seleksi | Verifikasi MS/TMS, CBT (bank soal, sesi, autosave, penilaian), tes skill, wawancara, tes kesehatan | Diimplementasikan + diuji |
| 6 — Hasil akhir | Bobot, rekapitulasi, pemeringkatan, finalisasi, pengumuman | Diimplementasikan + diuji |
| 7 — Audit & pengujian | Uji integritas, keamanan (RLS), performa dasar, multiuser | Dijalankan; laporan `docs/TEST_REPORT.md` |
| 8 — Deployment | Panduan langkah demi langkah GitHub → Pages → Supabase → R2 → Workers | Didokumentasikan; eksekusi menunggu kredensial |
| 9 — Dokumentasi | Manual pengguna (pelamar/rekrutmen/superadmin), operator, teknis, runbook | Selesai |

## C. Identifikasi Risiko & Mitigasi

1. **Risiko**: kredensial salah konfigurasi saat deployment. **Mitigasi**: `public/js/config.js` berbasis placeholder + skrip `scripts/build-config.sh` yang menolak deploy bila placeholder belum diganti.
2. **Risiko**: kebocoran kunci jawaban CBT. **Mitigasi**: RPC `start_cbt_attempt` hanya mengembalikan teks soal tanpa `is_correct`; RLS memblokir akses langsung tabel soal bagi pelamar.
3. **Risiko**: jawaban CBT hilang saat koneksi putus. **Mitigasi**: autosave per jawaban via RPC upsert idempoten; recovery sesi dari database saat reload.
4. **Risiko**: perubahan nilai tanpa jejak. **Mitigasi**: trigger audit pada seluruh tabel nilai/keputusan + aturan finalisasi terkunci.
5. **Risiko**: data kesehatan tersebar. **Mitigasi**: `medical_results` hanya dapat dibaca pemeriksa bersangkutan, peserta sendiri, dan superadmin; tim rekrutmen umum hanya menerima status kelayakan melalui `selection_participants`.
