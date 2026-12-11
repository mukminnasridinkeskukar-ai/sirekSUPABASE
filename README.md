# SIREK — Sistem Rekrutmen Kesehatan
Platform digital rekrutmen tenaga medis & tenaga kesehatan **Dinas Kesehatan Kabupaten Kutai Kartanegara**.

Alur lengkap: pengumuman lowongan → pendaftaran & unggah dokumen → verifikasi administrasi (MS/TMS) →
uji kompetensi CBT → tes skill → wawancara → tes kesehatan → rekapitulasi & pemeringkatan →
penetapan hasil → pengumuman — semuanya terekam audit.

## Arsitektur (Single Source of Truth)

| Kebutuhan | Layanan | Kode di repo |
|---|---|---|
| Database & Auth & RLS | Supabase PostgreSQL | `supabase/migrations/` |
| Penyimpanan dokumen (privat) | Cloudflare R2 | `worker/` |
| Proxy dokumen (upload/download/delete, signed URL) | Cloudflare Workers | `worker/src/index.js` |
| Hosting frontend | Cloudflare Pages | `public/` |
| Source code & version control | GitHub | seluruh repo |

Frontend adalah SPA statis **tanpa build step** (HTML/CSS/JS murni, routing hash) — deployable langsung
ke Cloudflare Pages. Tidak ada `localStorage` sebagai database; mode demo (jika kredensial belum diisi)
hanya pratinjau in-memory yang berlabel jelas.

## Struktur

```
sirek/
├── public/                 # frontend statis (deploy ke Pages)
│   ├── index.html
│   ├── css/app.css         # design system "Healthcare Government Premium"
│   ├── js/                 # config, utils, store (2 backend), ui kit, router, app shell
│   └── views/              # public, applicant, cbt, recruiter, admin
├── supabase/migrations/    # skema penuh: 46 tabel, RLS, fungsi bisnis, seed
├── worker/                 # Cloudflare Worker R2 + wrangler.toml
├── scripts/                # build-config.sh (env → config.js untuk Pages)
├── tests/                  # pengujian nyata: database (PGlite), worker, UI (bukti + hasil)
└── docs/                   # arsitektur, database+ERD, deployment, keamanan, operasi, manual
```

## Mulai cepat (pratinjau tanpa kredensial)

Buka `public/index.html` melalui server statis apa pun — aplikasi mendeteksi konfigurasi belum diisi
dan menawarkan **Mode Demo** (data contoh di memori, berlabel, tidak tersimpan).

```bash
cd public && python3 -m http.server 8080
# buka http://localhost:8080 → tombol "Masuk" → akun demo pelamar / tim rekrutmen / superadmin
```

## Mulai cepat (produksi)

Ikuti `docs/DEPLOYMENT.md` langkah demi langkah: Supabase (migrasi + Auth + RLS) → bucket R2 →
Worker (secret) → Pages (GitHub). Kredensial tidak pernah masuk kode sumber — semuanya via
environment variables (`scripts/build-config.sh` menolak deploy bila placeholder belum diganti).

## Pengujian (sudah dijalankan, bukti di `tests/`)

| Suite | Perintah | Hasil |
|---|---|---|
| Database (skema, RLS lintas peran, CBT, rekapitulasi, audit) | `cd tests/pg && npm i && node run-tests.mjs` | **73 PASSED / 0 FAILED** |
| Worker R2 (JWT, upload, otorisasi, signed URL, delete) | `cd tests/worker && npm i && node worker.test.mjs` | **16 PASSED / 0 FAILED** |
| UI end-to-end (3 peran, CBT, dokumen, responsif 375px) | `docs/TEST_REPORT.md` § UI | Lulus; 0 error konsol |

## Dokumentasi

- `docs/ARCHITECTURE.md` — arsitektur & keputusan desain
- `docs/DATABASE.md` — skema, ERD, kamus tabel
- `docs/SECURITY.md` — matriks RLS, model ancaman, hasil uji keamanan
- `docs/DEPLOYMENT.md` — langkah deploy lengkap (Supabase/R2/Workers/Pages)
- `docs/OPERATIONS.md` — backup, restore, pemeliharaan, troubleshooting, runbook
- `docs/USER_MANUAL.md` — manual pelamar, tim rekrutmen, superadmin
- `docs/TEST_REPORT.md` — bukti pengujian seluruh suite
- `docs/AUDIT_REPORT.md` — hasil audit awal & rencana pengembangan

## Aturan penting

- Kunci jawaban CBT tidak pernah dikirim ke frontend (RPC server-side).
- Dokumen hanya lewat Worker: bucket privat, signed URL 5 menit, validasi mime/ukuran.
- Semua perubahan nilai/keputusan terekam `audit_logs` (append-only).
- Service role key & secret hanya di lingkungan server (Worker) — tidak pernah di frontend.
