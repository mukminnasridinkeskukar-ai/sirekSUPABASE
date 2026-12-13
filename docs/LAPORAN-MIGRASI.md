# Laporan Migrasi Infrastruktur SIREK — Neon/Vercel → Supabase/GitHub Pages

Tanggal: 13 Desember 2026 · Ruang lingkup: migrasi infrastruktur **tanpa mengubah fungsi & struktur sistem**.

---

## 1. Hasil Audit Kode Asli (sirek.zip)

Platform lama: SPA statis (`index.html` + `css/styles.css` + `js/01–11`) yang dilayani Vercel, dengan backend **14 Vercel Serverless Functions** (`api/*.js`) yang meneruskan SQL berparameter ke **Neon PostgreSQL** melalui HTTP SQL API.

**Temuan utama audit:**

| Aspek | Kondisi lama |
|---|---|
| Tabel database | 16 tabel inti + 4 tabel pendukung (users, profiles, periode, lowongan, questions, lamaran, files, files_recycle, templates, notifs, audit, formasi_master, settings, counters, questions_backup, backup_log, application_status_history, document_access_logs) |
| Role | 6 role (pelamar, operator, penguji, wawancara, kapdus, superadmin) + guest; multi-role maks 3; UBAC unit (`users.units` × `lowongan.unit`) |
| Auth | Token HMAC stateless + PBKDF2 100k server-side + `sess_ver` revocation + 2FA TOTP (v1.12.0) + token reset sekali pakai (v1.9.1) |
| Dokumen | dataURL teks (lama) → BYTEA terenkripsi AES-256-GCM (v1.13.0) **di database**; checksum SHA-256; recycle-bin metadata; on-demand fetch `/api/file?id=` |
| Sinkronisasi | `09-db-sync.js`: push diff per-baris (debounce 0,5 dtk), pull 30 dtk dengan gating sidik jari (`/api/sync?mode=meta`), anti-wipe files/templates, shield mass-delete, pull-shrink guard |
| Keamanan server | Whitelist tabel per-role + allowlist statement kanonik + scoping baris (`ownRowOk`), proyeksi pull (email/foto/NIK/kunci jawaban), rate limit, sanitasi pesan |

**Masalah lama yang diselesaikan arsitektur baru** (ketentuan §7 brief):

1. "Data tidak konsisten/hilang" → seluruh tulisan kini langsung dieksekusi ke Supabase (tanpa antre push lintas-proxy SQL); toast sukses tetap hanya setelah `flush()` dikonfirmasi.
2. "Metadata tanpa file fisik" → isi dokumen berpindah ke **Supabase Storage**; setiap unggahan menghasilkan `storage_path` + checksum SHA-256; Monitor Dokumen memverifikasi keberadaan fisik per baris; recycle fisik otomatis saat hapus.
3. "Tidak muncul di dashboard operator/superadmin" → scoping & proyeksi per-role kini berupa **view + RLS di database** (users_view/profiles_view) — bukan logika proxy yang harus sinkron dengan klien.
4. localStorage tetap bukan sumber data; kegagalan penyimpanan tampil jujur (autosave biodata + guard double-submit + LAMARAN_* rollback dipertahankan).
5. "Relasi tidak sinkron" → FK, unique partial index (satu lamaran per periode), trigger pengesahan (`submitted_at`+snapshot) ditegakkan **di level database**.

## 2. Pemetaan Endpoints → Supabase

| Endpoint lama | Pengganti |
|---|---|
| `POST /api/sql` (proxy SQL) | Query langsung Supabase JS Client (`select/upsert/delete`) + RLS + trigger validasi (`02-functions.sql` memuat port `validateProfileWrite`, `validateLamaranWrite`, `validateNotifWrite`, `validateAuditWrite`, `validateCounterWrite`, `validateLowonganWrite`, `validateFormasiWrite`, `validateQuestionWrite`) |
| `POST /api/sync` (+`?mode=meta`) | Pull per-tabel via klien (views scoping) + RPC `sirek_sync_fp(p_kind)` untuk sidik jari gating |
| `POST /api/login` / `logout` | `supabase.auth.signInWithPassword` + RPC `sirek_2fa_login_verify` / `sirek_after_login`; logout `signOut({scope:'global'})` (mencabut sesi seluruh perangkat — parity `sess_ver`) |
| `POST /api/register` | `supabase.auth.signUp` + RPC `sirek_register_profile` (baris users+profiles+audit; role dipaksa `pelamar`) |
| `POST /api/pass` | Verifikasi sandi lama RPC `sirek_verify_pass` (bcrypt di server) → `supabase.auth.updateUser`; reset target → RPC `sirek_admin_reset_pass` (+cabut sesi) |
| `POST /api/user` (buat akun staf) | RPC `sirek_admin_create_user` — membuat `auth.users` (bcrypt `gen_salt('bf')`), `auth.identities`, baris `users` (id format `u-…` dipertahankan), profiles bila pelamar |
| `POST /api/forgot-request` / `POST /api/reset` | RPC `sirek_admin_issue_reset` (token 32-byte, hash SHA-256, TTL 15 mnt) / RPC `sirek_reset_pass` — alur & pesan identik |
| `POST /api/cbt` start/submit | RPC `sirek_cbt_start` / `sirek_cbt_submit` — komposisi (jmlUmum/jmlKhusus/kesulitan/acak) dari `settings.cbt`, alokasi deterministik per peserta tersimpan di `kompetensi.qIds`, `optMap` permutasi opsi, penilaian server, notifikasi penguji, audit |
| `GET /api/file?id=` | Metadata via tabel `files` + **Storage download** → dataURL (kompatibel pratinjau/unduh/"Buka di Tab Baru"); audit akses staf via `sirek_log_event` |
| `GET /api/template?key=` | Storage `template-dokumen` → `Response` blob + `Content-Disposition` (nama/ekstensi asli) |
| `POST /api/soal-import` | Parser CSV **port verbatim** di `js/sync.js` (header 8/9 kolom, validasi per baris, duplikat, maks 200/512 KB) + RPC `sirek_soal_import` (snapshot pra-impor → insert atomik) |
| `GET/POST /api/soal-ekspor` | RPC `sirek_bank_soal` (GET) / `sirek_soal_restore` (POST, insert-only + snapshot) |
| `GET /api/pelamar?export=xlsx` | Generator **.xlsx klien** (`js/utils.js`, port `api/_xlsx.js`) + agregasi port `api/pelamar.js` — 21 kolom identik |
| `GET /api/profil-pelamar?export=xlsx` | Idem — 2 sheet (Profil 28 kolom + Riwayat Pendidikan) port `api/profil-pelamar.js` |
| `GET /api/doc-audit` (+aksi) | Pemindaian metadata+Storage+recycle di `js/sync.js`; aksi recheck / fix-size / dedupe / restore / verify (SHA-256 WebCrypto) / unlock-pengajuan / backfill-bytea (no-op dengan catatan) |
| `GET /api/2fa/status|setup|activate|disable` | RPC `sirek_2fa_*` (TOTP RFC 6238: HMAC-SHA1, jendela ±1, replay, recovery codes) |
| `GET /api/health` | RPC `sirek_health` (publik ok/reachable; detail untuk superadmin) |
| `POST /api/guest` | Tidak diperlukan — baca publik lowongan/settings/counters via RLS anon |

## 3. Pemetaan Tabel (nama & kolom dipertahankan)

Seluruh nama tabel & kolom Neon **tetap**; tambahan hanya `users.auth_uid` (tautan ke Supabase Auth) dan kolom metadata Storage (`files.bucket`, `files.storage_path`, `templates.bucket`, `templates.storage_path`). Kolom `files.data`, `files.data_b`, `templates.data` dipertahankan untuk kompatibilitas data lama namun **tidak pernah diisi** pada unggahan baru (isi fisik berpindah ke Storage — ketentuan "database hanya menyimpan metadata").

Index, partial unique index (`uniq_periode_aktif`, `uniq_lowongan_kode`, `uniq_lamaran_pelamar_periode`, `uniq_formasi_kode/nama`), trigger periode lamaran, dan FK didefinisikan identik di `01-schema.sql`.

## 4. Prosedur Migrasi Data (bertahap — ketentuan §10)

```bash
# Di komputer/server Anda (Node ≥ 18); kredensial HANYA di sini, bukan frontend:
npm i pg @supabase/supabase-js

# 1–2) Audit & skema: selesaikan §2 PANDUAN-KONFIGURASI-SUPABASE (SQL Editor)
# 3) Audit dokumen sumber (opsional, lihat catatan enkripsi di bawah)

# 4) Migrasi data + dokumen:
DATABASE_URL="postgresql://…neon…" \
SUPABASE_URL="https://xxx.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="eyJ…" \
node migrasi-neon-ke-supabase.mjs

# 5) Cocokkan jumlah & uji fisik dokumen:
DATABASE_URL="…" SUPABASE_URL="…" SUPABASE_SERVICE_ROLE_KEY="…" \
node verifikasi-migrasi.mjs     # exit 0 = lulus semua pemeriksaan
```

Alat migrasi:
- Memigrasi **14 kelompok tabel** sesuai urutan FK; ID & timestamp dipertahankan; tanpa tabel duplikat; tanpa penghapusan data lama.
- Mengunggah setiap isi dokumen (dataURL / bytea) ke bucket + menulis metadata (`storage_path`, checksum SHA-256) → "metadata tanpa fisik" tidak terjadi pada baris yang bermigrasi; baris legacy yang isinya sudah hilang di Neon diberi `storage_path = null` dan terlihat di Monitor Dokumen (parity kondisi asli).
- Mencetak **laporan JSON** (`laporan-migrasi/`) + file **`sandi-awal-akun-RAHASIA.json`** (lihat kendala #1).
- Neon **tidak dimatikan** — tetap sumber cadangan sampai verifikasi lulus dan masa paralel berakhir (ketentuan §10 poin 12).

### 4b. Alternatif tanpa akses Neon: impor `users` dari CSV

Bila `DATABASE_URL` Neon sudah tidak tersedia dan yang tinggal hanya ekspor **CSV** tabel `users` (mis. `public.users.loaded-rows.csv` dari aplikasi DB GUI), pakai `supabase/07-import-users-neon.sql` — hasil konversi CSV, idempotent, dijalankan di SQL Editor **setelah** `06-users-awal.sql`. Per baris CSV dibuat `auth.users` + `auth.identities` (adaptif schema — fix 428C9) + `users` (id lama dipertahankan agar dapat menautkan data lama nanti) + `profiles` untuk pelamar.

Yang **tidak** dapat dipertahankan (keputusan terdokumentasi di header file):
- **Sandi lama** — hash lama bukan bcrypt, Supabase Auth tidak bisa memverifikasinya → semua akun memakai sandi awal `v_sandi` (ganti di file sebelum Run) dan wajib diganti setelah login pertama.
- **`foto` dataURL** (20 akun) → `null` (skema baru memakai path Storage).
- **`unit`, `perms`** → dibuang (kosong semua di ekspor).

Pengaturan penting: `v_import_pelamar` — `true` bila akun pelamar lama dipertahankan (untuk menautkan data lamaran lama / kelanjutan periode), `false` bila pelamar mendaftar ulang mandiri. Import CSV via **Table Editor → Insert → Import Data from CSV** sebaiknya **tidak** dipakai untuk tabel `users`: barisnya tidak akan terhubung ke `auth.users` (akun tidak bisa login), kolom `unit`/`perms` tidak ada di skema baru, dan `foto` dataURL ikut terimpor.

## 5. Kendala Teknis & Solusi (jujur, per ketentuan §14)

| # | Kendala | Solusi yang diterapkan | Status |
|---|---|---|---|
| 1 | Hash sandi Neon (PBKDF2/legacy DJB2) **tidak dapat dipindahkan** ke Supabase Auth (GoTrue memakai bcrypt) | Alat migrasi membuat akun Auth dengan **kata sandi acak per akun** (24 karakter) yang tercantum di `sandi-awal-akun-RAHASIA.json` untuk disampaikan via kanal resmi; alternatif: Superadmin menerbitkan **token reset sekali pakai** (fitur asli tetap ada) untuk tiap akun. Hash lama tetap tersimpan di `users.pass` sebagai data historis (tidak dipakai autentikasi). | Selesai — wajib tindak lanjut administratif |
| 2 | 2FA TOTP membutuhkan verifikasi di server tanpa serverless | Diimplementasikan **penuh di PL/pgSQL** (HMAC-SHA1, window ±1, proteksi replay, recovery codes, secret pada kolom yang tidak dapat dibaca klien) | Selesai |
| 3 | Pembuatan akun staf oleh Superadmin tanpa service key di frontend | RPC `SECURITY DEFINER` `sirek_admin_create_user` menulis `auth.users` + `auth.identities` (bcrypt via pgcrypto) | Selesai |
| 4 | Dokumen v1.13.0 di Neon terenkripsi AES-256-GCM dengan kunci `DOCS_ENC_KEY` | Alat migrasi mengenali magic `SIREKENC1`; baris terenkripsi **tanpa kunci** hanya dimigrasi metadatanya dan dilaporkan (jumlah tercatat). Jalankan migrasi dengan `DOCS_ENC_KEY` yang benar jika tersedia, atau dekripsi laporan; sisi aplikasi versi baru membaca fisik dari Storage | Terdokumentasi |
| 5 | Kunci jawaban CBT tidak boleh turun ke pelamar | Column-level grant (revoke `answer`) + penilaian di RPC server + bank soal superadmin via RPC | Selesai |
| 6 | Rate limit per-IP versi serverless | Supabase PostgREST memiliki pembatasan bawaan per project; untuk kebutuhan ketat dapat mengaktifkan Rate Limiting/Protect di dashboard | Terdokumentasi |

## 6. Pengujian yang Sudah Dijalankan (lokal, tanpa backend hidup)

Rincian lengkap + checklist pengujian yang memerlukan Supabase hidup: **[DAFTAR-PENGUJIAN.md](DAFTAR-PENGUJIAN.md)**.

| Pengujian | Metode | Hasil |
|---|---|---|
| Sintaks seluruh 11 file JS | `node --check` | ✅ 0 gagal |
| Kelengkapan pemecahan CSS | Normalisasi gabungan 3 file vs styles asli | ✅ seluruh aturan utuh (media query dipindah ke akhir — efek kaskade setara) |
| Server statis (simulasi Pages) | `http.server` :8088 — 9 aset diuji HTTP 200 | ✅ semua 200 |
| Boot aplikasi + splash + routing hash | Headless Chrome (agent-browser) | ✅ splash → login/landing → nol error halaman & konsol |
| Halaman: landing, lowongan publik, register, login | Snapshot DOM headless | ✅ dirender lengkap, bentuk identik |
| Refresh halaman (`F5` di `#/register`) | Headless | ✅ tidak 404 |
| Responsif 375 / 768 / 1440 px | `scrollWidth ≤ clientWidth` + screenshot | ✅ tanpa scroll horizontal |
| Jalur konfigurasi salah + login gagal | Konfigurasi palsu → percobaan login | ✅ pesan ramah ("Email atau kata sandi salah."), nol error konsol, aplikasi tidak mati |
| Generator .xlsx | Unit test Node + validasi ZIP python | ✅ ZIP valid, 6 entri OOXML |
| Permukaan API adapter | Inspeksi runtime (`window.SirekSync`, shim `fetch('api/health')`) | ✅ 31 metrik API tersedia, bentuk respons identik |

## 6b. Perbaikan Hasil Pengujian Eksekusi Nyata (putaran kedua)

Setelah laporan awal, seluruh SQL diuji **dieksekusi sungguhan** pada PostgreSQL 16 lokal (dengan stub `auth`/`storage` Supabase). Hasil 48/48 lulus, dan pengujian ini menemukan + memperbaiki 10 kelemahan sebelum pengguna terdampak, yang penting:

1. **Celah fail-open pengecekan role** — pada sesi NULL, `sirek_is_superadmin()` mengembalikan NULL sehingga `if not <NULL>` melewati gate. Kini seluruh predikat role memakai `coalesce(..., false)` dan `sirek_roles()` menyaring elemen NULL.
2. **EXECUTE fungsi terbuka untuk PUBLIC** — kini dicabut dan diberikan kembali: anon hanya `sirek_health`, `sirek_sync_fp`, `sirek_reset_pass`; sisanya `authenticated` (pengecekan role tetap di dalam fungsi).
3. **Off-by-one dynamic truncation TOTP** (`get_byte` berbasis 0) — terverifikasi vektor resmi RFC 6238 (kode `287082`).
4. Gate superadmin pada `sirek_bank_soal` + perbaikan struktur `begin/end`.
5. Guard users/profiles kini mem-bypass konteks **tanpa sesi** (SQL Editor/migrasi/service role) sehingga penurunan superadmin pertama dan migrasi data tidak terblokir; perubahan role oleh pemegang sesi non-superadmin tetap ditolak (ROLES_FORBIDDEN).
6. `sirek_user_admin_upsert` mendukung pembaruan parsial (tanpa `roles` → pertahankan eksisting).
7. Perbaikan lain: `q questions%rowtype`, multi-kolom INTO di `sirek_sync_fp`, variabel `full` (kata kunci), regex tautan notifikasi, `row_hash` ambigu di `sirek_log_event`, `ok:true` pada `admin_create_user`, normalisasi skor CBT, `durMin`/`optMap`/`acakSoal`.

## 7. Yang TIDAK Bisa Diverifikasi di Sandbox

Sandbox tidak memiliki project Supabase aktif, sehingga pengujian berikut **terdokumentasi sebagai checklist** (bukan klaim berhasil) dan wajib dijalankan setelah konfigurasi: registrasi/login nyata, seluruh alur role (verifikasi berkas → CBT → wawancara → kesehatan → hasil), unggah/pratinjau/unduh dokumen PDF & gambar dari Storage, RLS antar-role, migrasi data sungguhan, dan pengujian 2FA. Jangan menyatakan migrasi "berhasil" sebelum `verifikasi-migrasi.mjs` lulus dan checklist pengujian tercentang.

## 8. Struktur Deliverable

Seluruh hasil berada di folder `SIREK/` (lihat README §1). Skrip lama yang **sengaja tidak dibawa** (gugus infrastruktur yang digantikan): `api/*.js` (semua serverless), `dev-server.mjs`, `vercel.json`, `.vercelignore`, `push-to-github.sh`, `deploy-vercel.sh`, dan test suite berbasis mock Neon — seluruh **fungsinya** telah dipindahkan, bukan dihilangkan.
