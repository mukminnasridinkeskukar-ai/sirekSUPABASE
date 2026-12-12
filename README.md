# SIREK — Sistem Rekrutmen Tenaga Medis dan Tenaga Kesehatan
**Dinas Kesehatan Kabupaten Kutai Kartanegara · Produksi: https://sirek.sdmkdinkeskukar.org**

Platform resmi rekrutmen tenaga kesehatan: pendaftaran → verifikasi administrasi (MS/TMS) →
CBT → uji praktik → wawancara → pemeriksaan kesehatan → rekapitulasi & pemeringkatan →
penetapan hasil → pengumuman. Multiuser tiga peran, terekam audit, dokumen pada bucket privat.

## 1. Struktur File

```text
sirek-v2/
├── index.html                  # SATU-SATUNYA file HTML; semua halaman via routing hash internal
├── assets/
│   ├── css/
│   │   ├── style.css           # fondasi visual (palet navy/deep/teal), layout, sidebar, hero, auth
│   │   ├── components.css      # komponen: kartu, tabel, form, modal, toast, grafik, CBT, cetak
│   │   └── responsive.css      # breakpoint tablet/ponsel, drawer, reduced-motion
│   ├── js/                     # modul JS terpisah (muat berurutan, tanpa bundler)
│   │   ├── config.js           # konfigurasi runtime (URL Supabase, anon key, URL Worker)
│   │   ├── supabase.js         # lapisan data tunggal (DB.*) — Supabase Auth+Postgres+RLS
│   │   ├── auth.js             # sesi, konteks peran, guard, logout
│   │   ├── app.js              # router hash internal, shell (sidebar/topbar), layar penyiapan
│   │   ├── dashboard.js        # dashboard 3 peran
│   │   ├── applicant.js        # modul pelamar (profil, pendidikan, STR, lamaran, jadwal)
│   │   ├── recruitment.js      # pengelolaan master, pengguna, penugasan, jadwal, audit, settings
│   │   ├── verification.js     # verifikasi administrasi MS/TMS + riwayat
│   │   ├── cbt.js              # bank soal, sesi ujian, antarmuka peserta + autosave
│   │   ├── skill-test.js       # uji kompetensi praktik (instrumen, penilaian, finalisasi)
│   │   ├── interview.js        # wawancara (panel, nilai per pewawancara, rekomendasi)
│   │   ├── medical.js          # pemeriksaan kesehatan (hasil, status kelayakan)
│   │   ├── results.js          # bobot, rekapitulasi/ranking, finalisasi, penetapan, sanggahan
│   │   ├── documents.js        # komponen dokumen (unggah/pratinjau/hapus via Worker)
│   │   ├── reports.js          # laporan CSV/Excel/PDF, berita acara, rekap unit
│   │   ├── notifications.js    # lonceng notifikasi + halaman notifikasi
│   │   ├── utils.js            # escape XSS, format, ikon SVG, ekspor, CSV parser
│   │   ├── ui.js               # kit UI (tabel, paginasi, modal, states, grafik SVG)
│   │   └── e2e-mock.js         # HARNESS UJI — inert di produksi (aktif hanya ?e2e=1)
│   ├── images/logo.svg
│   └── icons/logo.svg
├── worker/
│   ├── src/index.js            # Cloudflare Worker: upload/preview/download/delete R2 + verifikasi JWT
│   └── wrangler.toml
├── database/
│   ├── schema.sql              # 47 tabel, FK/unique/check/index, trigger, fungsi bisnis & RPC
│   ├── policies.sql            # Row Level Security penuh (102 policy)
│   └── seed.sql                # data referensi (peran, tahapan, jenis dokumen, profesi, settings)
├── scripts/build-config.sh     # Pages build: env → config.js (menolak placeholder)
├── tests/                      # pengujian nyata + bukti (pg, worker, ui)
└── docs/                       # AUDIT_REPORT, DATABASE, ACCESS_CONTROL, TEST_REPORT, FEATURES,
                                # DEPLOYMENT, SECURITY, OPERATIONS, USER_MANUAL
```

Modul tambahan di luar 17 peta contoh (`ui.js`, `public.js`, `e2e-mock.js`) dijelaskan di
`docs/AUDIT_REPORT.md` — semuanya berfungsi nyata, bukan placeholder.

## 2. Konfigurasi Supabase
1. Buat project → **SQL Editor** jalankan berurutan: `database/schema.sql` → `policies.sql` → `seed.sql`
   (atau `supabase db push` dengan file yang sama, urutan tetap).
2. **Authentication → Providers**: Email aktif; konfigurasi SMTP resmi untuk verifikasi/reset.
3. **URL Configuration**: Site URL = `https://sirek.sdmkdinkeskukar.org`.
4. Buat user superadmin pertama (Authentication → Add user) lalu beri peran via SQL:
   ```sql
   insert into public.user_roles (user_id, role_id)
   select u.id, r.id from auth.users u, public.roles r
   where u.email = 'admin@dinkes-kukar.go.id' and r.key = 'superadmin';
   ```
5. Catat: Project URL, **anon/publishable key** (frontend), **service_role** & **JWT Secret** (Worker saja).

## 3. Konfigurasi R2
1. Cloudflare → R2 → buat bucket `sirek-documents`, **Access: Restrict (privat)**.
2. R2 API Token dengan izin Object Read & Write untuk bucket tersebut.
3. Catat Account ID, Access Key ID, Secret Access Key.

## 4. Konfigurasi Worker
```bash
cd worker
npm i -g wrangler && wrangler login
wrangler secret put SUPABASE_JWT_SECRET          # verifikasi token pengguna
wrangler secret put SUPABASE_SERVICE_ROLE_KEY    # metadata (hanya server-side)
wrangler secret put R2_ACCESS_KEY_ID
wrangler secret put R2_SECRET_ACCESS_KEY
wrangler vars put SUPABASE_URL https://xxxx.supabase.co
wrangler vars put R2_ACCOUNT_ID <account-id>
wrangler vars put R2_BUCKET sirek-documents
wrangler deploy
```
Wajib: `SUPABASE_URL`, `R2_ACCOUNT_ID`, `R2_BUCKET` juga dapat diset sebagai secret —
lihat komentar `worker/wrangler.toml`. Worker memverifikasi identitas & hak akses pengguna
pada SETIAP operasi (upload/download/delete).

## 5. Environment Variables (Cloudflare Pages)
| Variabel | Isi | Boleh publik? |
|---|---|---|
| `SUPABASE_URL` | https://xxxx.supabase.co | ya |
| `SUPABASE_ANON_KEY` | anon/publishable key | ya (RLS yang menjaga) |
| `WORKER_URL` | https://sirek-docs.<subdomain>.workers.dev | ya |

Service role key, JWT secret, kredensial R2 **tidak pernah** ada di frontend/repo.

## 6. Database Migration
- Urutan wajib: `schema.sql` (tabel+fungsi) → `policies.sql` (RLS) → `seed.sql` (referensi).
- Migrasi berikutnya: beri nama versi baru, **backup dulu** (`docs/OPERATIONS.md`), jalankan manual/CLI,
  jangan destruktif tanpa persetujuan.

## 7. RLS Policies
Semua tabel `ENABLE ROW LEVEL SECURITY` + default-deny; 102 policy memetakan:
anon (data publik terbit), pelamar (milik sendiri), operator (unit/periode/tahap penugasan
via `has_recruiter_access`), superadmin (penuh); audit log append-only. Matriks lengkap:
`docs/ACCESS_CONTROL.md`.

## 8. Deployment Cloudflare Pages
1. Push repo ke GitHub.
2. Pages → Connect to Git → pilih repo, branch `main`.
3. Build command: `bash scripts/build-config.sh` · Output directory: `/` (root — index.html di root).
4. Isi Environment Variables (§5) untuk Production & Preview → Deploy.
5. Build GAGAL dengan pesan jelas bila placeholder belum diganti (mencegah demo tak sengaja tayang).

## 9. Deployment Worker
Lihat §4. Setelah deploy: `curl -i https://<worker>/download/x` tanpa token → harus **401**.

## 10. Pengaturan Domain
1. Pages → Custom domains → tambah `sirek.sdmkdinkeskukar.org` (dan `www` bila perlu).
2. Ikuti instruksi DNS (CNAME) pada registrar domain.
3. Supabase Auth → URL Configuration → Site URL & redirect ke domain tersebut.
4. HTTPS otomatis oleh Cloudflare.

## 11. Backup & Restore
- Database: `supabase db dump` / `pg_dump` harian → simpan ≥30 hari (runbook: `docs/OPERATIONS.md`).
- R2: sinkronisasi berkala `rclone sync :r2:sirek-documents backup-r2/`.
- Restore: hanya di window maintenance, backup kondisi-terkini dulu, uji di staging bila ada.
- Ekspor cepat dari UI: Superadmin → Pengaturan Sistem → Unduh Ekspor JSON (data inti).

## 12. Pemeliharaan & Troubleshooting
- Rutin harian/mingguan/bulanan dan runbook insiden: `docs/OPERATIONS.md`.
- Gejala umum (401 worker, 42501 RLS, banner penyiapan, ranking kosong) + solusi: `docs/OPERATIONS.md` §7.

## Pengujian (bukti nyata, tersimpan di repo)
| Suite | Perintah | Hasil |
|---|---|---|
| Database (skema konsolidasi, RLS lintas peran, CBT, rekapitulasi, audit) | `cd tests/pg && npm i && node run-tests.mjs` | **73 PASSED / 0 FAILED** |
| Worker R2 | `cd tests/worker && npm i && node worker.test.mjs` | **16 PASSED / 0 FAILED** |
| UI E2E (16 langkah 3 peran, responsif 375px, layar penyiapan) | `python3 scripts/serve_no_store.py 8906` → buka `?e2e=1&run=1` | **LULUS** — log & bukti `tests/ui/` |

## Aturan yang dipegang kode ini
- Satu `index.html`; CSS & JS terpisah; tanpa localStorage sebagai penyimpanan data.
- Tanpa data dummy di jalur produksi — config placeholder → layar penyiapan.
- Kunci jawaban CBT tidak pernah dikirim ke frontend (RPC server-side).
- Dokumen hanya via Worker (privat + signed URL pendek); metadata di Supabase.
- Setiap perubahan penting terekam `audit_logs` (append-only).
