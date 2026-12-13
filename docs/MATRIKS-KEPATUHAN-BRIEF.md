# Matriks Kepatuhan Brief Migrasi Total — SIREK v2

Status per butir brief. Legenda:

- ✅ **SELESAI** — artefak sudah ada di paket dan telah diperiksa (bukan klaim ingatan).
- 🟢 **SIAP DIJALANKAN** — alat/prosedur siap; eksekusi membutuhkan kredensial & lingkungan pemilik (sandbox tidak memiliki akses Neon/Supabase/GitHub).
- 🟡 **MENUNGGU** — membutuhkan keputusan/tindakan pemilik proyek.

## A. Instruksi Utama (infrastruktur, tanpa membangun ulang)

| Butir | Status | Bukti |
|---|---|---|
| A1 Frontend: GitHub repo + GitHub Pages (bukan Vercel) | ✅ | `index.html` satu berkas, `css/`, `js/` terpisah, path relatif, `.nojekyll`, `PANDUAN-DEPLOY-GITHUB-PAGES.md` (tanpa CMD) |
| A2 Backend: Neon → Supabase | ✅ (struktur) / 🟢 (data) | `supabase/01–05` parity 1:1; migrasi data = alat §B |
| A3 Dokumen → Supabase Storage | ✅ (alat) / 🟢 (eksekusi) | `04-storage.sql` (3 bucket privat, RLS Storage) + alat migrasi §C |
| A4 Supabase Auth dengan role & hak akses sama | ✅ | `02b-rpc-auth.sql`, `03-rls-policies.sql` (6 role: pelamar/operator/penguji/wawancara/kapdus/superadmin + observer via RBAC) |

## B. Migrasi Total Database

| Butir | Status | Bukti |
|---|---|---|
| B1 Audit menyeluruh Neon (bukan hanya tabel dashboard) | ✅ (prosedur) / 🟢 (eksekusi) | `LAPORAN-INVENTARISASI-NEON.md` §2 — audit SQL information_schema/pg_catalog (tabel, kolom, constraint, index, sequence, view, fungsi, trigger) |
| B2 Laporan inventarisasi otomatis | ✅ | template format wajib + audit otomatis di `LAPORAN-INVENTARISASI-NEON.md` |
| B3 Struktur 1:1 (nama kolom, tipe, PK, FK, constraint, index) | ✅ | `01-schema.sql` (16 tabel), `02-functions.sql` (trigger), parity v1.13.0 |
| B4 Migrasi seluruh baris, idempotent, checkpoint, laporan | ✅ (alat) / 🟢 (eksekusi) | `tools/migrasi-neon-ke-supabase.mjs` — seluruh tabel via `upsert` (aman diulang tanpa duplikasi), laporan JSON `laporan-migrasi/` |
| B5 Sequence & ID (tanpa benturan PK) | ✅ | `08-sync-sequence.sql` — sinkronisasi semua sequence ke max(id) + query verifikasi |
| B6 Verifikasi checksum/NULL/timestamp/relasi, 3 kategori status | ✅ | `09-verifikasi-checksum.sql` (18 tabel: baris, checksum, nulls, ts_rentang — dijalankan di Neon & Supabase) + `tools/verifikasi-migrasi.mjs` (relasi tanpa orphan, fisik dokumen, role) |

## C. Migrasi Dokumen

| Butir | Status | Bukti |
|---|---|---|
| C1 Metadata + fisik → Storage, path & checksum diperbarui | ✅ (alat) / 🟢 (eksekusi) | `tools/migrasi-neon-ke-supabase.mjs` — dataURL/bytea → bucket, upsert `files.storage_path` + checksum |
| C2 Dokumen terenkripsi lama (SIREKENC1) | ✅ | dideteksi otomatis; tanpa `DOCS_ENC_KEY` hanya metadata yang berpindah + dilaporkan (LAPORAN-MIGRASI §5 #4) |
| C3 File tidak ditemukan → ditandai, tanpa file pengganti | ✅ | laporan `fisik.gagal` verifikasi; aturan di `PANDUAN-CUTOVER.md` §2 |

## D–E. Supabase Tunggal & Frontend GitHub Pages

| Butir | Status | Bukti |
|---|---|---|
| D1 PostgreSQL + Auth + Storage + RLS + RPC sebagai satu-satunya backend | ✅ (kode) / 🟢 (cutover) | `js/sync.js` = satu-satunya lapis data (pengganti seluruh `/api/*`); RLS `03`; Storage `04`; RPC `02b/02c` |
| D2 Tanpa localStorage untuk data utama; tanpa Neon; tanpa Vercel | ✅ | `js/app.js` §381–403: localStorage hanya **token sesi Auth + preferensi tema** (bukan data aplikasi — disiplin ditegaskan komentar kode); tidak ada endpoint Neon/Vercel di kode |
| E1 Struktur frontend sesuai contoh brief | ✅ | `SIREK/index.html`, `css/{style,dashboard,responsive}.css`, `js/{supabase,app,utils,views-*}.js` (penamaan mengikuti kode asli — sesuai ketentuan "sesuaikan nama dengan kode asli") |
| E2 Deploy GitHub Pages tanpa CMD | ✅ | `PANDUAN-DEPLOY-GITHUB-PAGES.md` (seluruh langkah antarmuka web, termasuk fix repo privat) |

## F–G. Fitur & Keamanan

| Butir | Status | Bukti |
|---|---|---|
| F1–F24 Seluruh fitur lama dipertahankan | ✅ | Registrasi/login, profil, lamaran, lowongan/formasi, verifikasi, dokumen (signed URL), CBT + bank soal + impor/ekspor, hasil & pengumuman, kelola akun/role/unit, monitor dokumen (7 status), audit log + ekspor, notifikasi, sanggah, periode, wawancara/kapdus — `README.md` & `DAFTAR-PENGUJIAN.md` |
| G1 RLS, Storage policies, validasi role, kepemilikan data, audit log, anti akses lintas akun | ✅ | `03-rls-policies.sql` + `02-functions.sql` (trigger validasi server-side, shield mass-delete) + `04-storage.sql` |
| G2 Tanpa credential rahasia di frontend/repo | ✅ | blok konfigurasi `index.html` kosong (diisi URL + anon key milik pemilik); tanpa `service_role`/`sb_secret` di seluruh frontend (terverifikasi grep) |

## H. Cutover

| Butir | Status | Bukti |
|---|---|---|
| H1 Urutan 15 langkah + larangan dual-write + rollback + gerbang persetujuan | ✅ (dokumen) / 🟡 (eksekusi & persetujuan) | `PANDUAN-CUTOVER.md` — langkah 15 menuntut persetujuan tertulis pemilik + backup terverifikasi |

## I. Pengujian

| Butir | Status | Bukti |
|---|---|---|
| I1 Checklist wajib seluruh role (pelamar/operator/superadmin/observer), dokumen, RLS, lintas role, refresh, desktop/tablet/smartphone | ✅ (checklist) / 🟢 (uji hidup) | `DAFTAR-PENGUJIAN.md` §B1–B8; §A = yang sudah diuji di sandbox |
| I2 Uji dengan data asli hasil migrasi | 🟢 | setelah migrasi data berjalan (butir B/C) |

## J. Deliverable (1–18)

| # | Deliverable | Status | Lokasi |
|---|---|---|---|
| 1–4 | Source code + index.html + CSS + JS terpisah | ✅ | akar paket `SIREK/` |
| 5–7 | SQL tabel, relasi/constraint, RLS & Storage policies | ✅ | `supabase/01,02,02b,02c,03,04` |
| 8–9 | Script migrasi database & dokumen | ✅ | `tools/migrasi-neon-ke-supabase.mjs` (database + dokumen dalam satu alat) |
| 10 | Laporan inventarisasi Neon | ✅ (template+audit otomatis) / 🟢 (terisi saat eksekusi) | `docs/LAPORAN-INVENTARISASI-NEON.md` |
| 11–12 | Laporan perbandingan & integritas | ✅ (alat) / 🟢 | output `laporan-verifikasi-migrasi.json` + `09-verifikasi-checksum.sql` |
| 13–14 | Laporan file berhasil dipindah & tidak ditemukan | ✅ (alat) / 🟢 | `laporan-migrasi/laporan-migrasi.json` (fisik.cek/ok/gagal) |
| 15 | Dokumentasi konfigurasi | ✅ | `docs/PANDUAN-KONFIGURASI-SUPABASE.md` |
| 16 | Panduan deploy GitHub Pages tanpa CMD | ✅ | `docs/PANDUAN-DEPLOY-GITHUB-PAGES.md` |
| 17 | Panduan pemeliharaan & backup | ✅ | `docs/PANDUAN-PEMELIHARAAN-BACKUP.md` |
| 18 | Daftar pengujian & hasil | ✅ | `docs/DAFTAR-PENGUJIAN.md` |

## K. Kriteria Keberhasilan Mutlak — Posisi Jujur

| Kriteria | Posisi |
|---|---|
| 100% tabel diinventarisasi | 🟢 prosedur otomatis siap — angka final muncul saat audit Neon berjalan |
| 100% baris dipindahkan / pengecualian disetujui | 🟢 alat siap; belum dapat dieksekusi di sandbox (tidak ada `DATABASE_URL`) |
| Struktur relasi dipertahankan | ✅ parity 1:1 pada `01-schema.sql` |
| File fisik pindah & terverifikasi | 🟢 alat siap; eksekusi menunggu kredensial |
| Seluruh role dapat login & fitur berjalan | 🟢 setelah deploy Pages + migrasi (DAFTAR-PENGUJIAN §B) |
| Frontend di GitHub Pages, backend Supabase, tanpa Neon/Vercel/localStorage | ✅ (kode) / 🟢 (go-live mengikuti PANDUAN-DEPLOY) |
| Tanpa credential di repo publik | ✅ terverifikasi |

## Langkah Tersisa untuk Pemilik (urutan eksekusi)

1. Deploy Pages (PANDUAN-DEPLOY) + jalankan SQL `01…06` (PANDUAN-KONFIGURASI §2, §2b).
2. Di lingkungan aman: `node tools/migrasi-neon-ke-supabase.mjs` → periksa `laporan-migrasi/`.
3. `node tools/verifikasi-migrasi.mjs` (exit 0) **dan** `08-sync-sequence.sql` + `09-verifikasi-checksum.sql` di kedua database → isi laporan inventarisasi & verifikasi.
4. Ikuti `PANDUAN-CUTOVER.md` langkah 7–15; uji `DAFTAR-PENGUJIAN.md` §B dengan data asli.
5. Tanpa akses Neon? Jalankan `07-import-users-neon.sql` sebagai jalur alternatif akun (dokumentasi `LAPORAN-MIGRASI.md` §4b) — catatan: hanya menjangkau tabel `users`, bukan lamaran/dokumen.
