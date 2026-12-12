# TAHAP 1 — LAPORAN AUDIT REBUILD SIREK v2

Tanggal: 2026-12-12 · Auditor: tim rebuild (architect, full-stack, DB, security, QA)

## A. Objek audit

Proyek sebelumnya: `sirek/` (v1, dibangun & diuji pada sesi sebelumnya) — **tidak dihapus, tidak diubah**;
menjadi baseline pemulihan. Rebuild v2 dibangun paralel di `sirek-v2/`.

## B. Kondisi v1 (terverifikasi ulang saat audit)

| Aspek | Status |
|---|---|
| Database (11 migrasi, 47 tabel, 102 policy RLS, fungsi bisnis) | Sehat — suite PGlite **73/73 PASSED** dijalankan ulang saat audit |
| Cloudflare Worker R2 (JWT, upload, signed URL, otorisasi) | Sehat — unit test **16/16 PASSED** |
| Frontend SPA (index di `public/`, CSS tunggal `app.css`, JS `store/ui/auth/router/app + views/5 modul`) | Berfungsi — E2E headless lulus pada sesi sebelumnya |
| Data produksi | Tidak ada (belum pernah terhubung Supabase nyata — kredensial instansi belum tersedia) |

## C. Temuan — gap terhadap struktur & ketentuan REBUILD (instruksi terbaru)

1. **Struktur file tidak sesuai peta wajib**: `index.html` berada di `public/` (bukan root); CSS satu file
   (`app.css`) alih-alih `style.css + components.css + responsive.css`; nama modul JS (`store.js`, `ui.js`,
   `views/public|applicant|cbt|recruiter|admin.js`) tidak mengikuti peta (`config, supabase, auth, app,
   dashboard, applicant, recruitment, verification, cbt, skill-test, interview, medical, results, documents,
   reports, notifications, utils`).
2. **SQL 11 file migrasi** — diminta `database/schema.sql + policies.sql + seed.sql`.
3. **Mode demo berbasis data dummy** di frontend — bentrok Ketentuan Mutlak §18.3 ("jangan gunakan data
   dummy sebagai pengganti database produksi"). v2 menghapus mode demo dari aplikasi: tanpa konfigurasi
   → layar penyiapan yang jelas; fixture data uji **hanya** hidup di harness pengujian (`?e2e=1`),
   inert di produksi.
4. **Ikon** masih emoji pada sebagian tempat — v2 memakai SVG konsisten via helper `icon()`.
5. **Identitas**: judul & organisasi harus memakai nama lengkap baru + domain produksi
   `https://sirek.sdmkdinkeskukar.org`.
6. **Bug minor warisan demo** (sudah diperbaiki di v1, catatan untuk jejak): sinkronisasi status lamaran
   pada verifikasi pertama, `submitted_at` demo, alias `CFG` pada 3 modul, cache-busting aset.

## D. Aset v1 yang dipertahankan (dibawa ke v2 setelah konsolidasi)

- Seluruh logika SQL (tabel, RLS, fungsi, trigger, seed referensi) — **teruji**; dikonsolidasi ke 3 file.
- Cloudflare Worker `src/index.js` + `wrangler.toml` + unit test — **teruji 16/16**.
- Harness pengujian database (PGlite) — diadaptasi ke 3 file SQL baru.
- Logika facade data & seluruh alur UI — diporting ke modul sesuai peta wajib, tanpa demo.
- Dokumen operasional (deployment/keamanan/operasi/manual) — dipersiapkan ulang untuk struktur v2.

## E. Keputusan arsitektur v2 (disetujui karena ada alasan teknis)

1. **Satu `index.html`** di root; semua halaman via routing hash internal (guard peran).
2. **Script klasik berurutan (defer), bukan bundler/ES-module graph**: deploy Pages tanpa build step,
   kompatibel pratinjau lokal, dan memungkinkan hook harness uji (`e2e-mock.js`) yang inert di produksi.
3. **Tiga modul tambahan di luar 17 file peta** (peta bersifat contoh, dijelaskan di README):
   `ui.js` (kit UI: tabel/modal/toast/grafik SVG), `public.js` (11 halaman publik),
   `e2e-mock.js` (fixture pengujian, hanya aktif dengan `?e2e=1`).
4. **Facade data tunggal** di `supabase.js` (`DB.*`): hanya SupabaseBackend — tanpa jalur data dummy.
5. Proyek lama `sirek/` dipertahankan penuh sebagai mekanisme pemulihan sampai v2 dinyatakan aman.

## F. Risiko & mitigasi rebuild

| Risiko | Mitigasi |
|---|---|
| Regresi saat pemindahan modul | Porting per modul + syntax check per file + E2E headless penuh |
| SQL konsolidasi merusak urutan dependensi | Urutan concatenation mengikuti urutan migrasi teruji; suite 73 asersi dijalankan ulang |
| Harness uji dianggap data dummy | `e2e-mock.js` tidak pernah aktif tanpa `?e2e=1`; tidak menyentuh jalur produksi; diuji bahwa produksi menampilkan layar penyiapan |
| Hilangnya jejak audit | v1 utuh + git commit terpisah per versi + laporan audit ini |
