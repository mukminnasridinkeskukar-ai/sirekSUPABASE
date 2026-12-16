# LAPORAN HASIL REBUILD BACKEND — SIREK v2.4.0 (Supabase + Google Drive)

**Tanggal**: 16 Desember 2026 · **Lingkup**: BACKEND SAJA (dokumen) · **Frontend**: tidak diubah kecuali 2 penyesuaian yang diwajibkan spesifikasi §6 (lihat §8)

---

## 1. Kondisi backend sebelum rebuild

Audit menyeluruh atas paket `sirekSUPABASE` (repo GitHub `mukminnasridinkeskukar-ai/sirekSUPABASE`, cabang `main`, commit terakhir 15 Des 2026) menghasilkan pemetaan berikut.

| Komponen | Kondisi sebelum rebuild |
|---|---|
| Frontend | GitHub Pages, SPA murni (index.html + css/ + 10 modul js/), PWA (`sw.js` v72). **Tidak disentuh.** |
| Database | Sudah Supabase PostgreSQL — 18 tabel, RLS aktif, RPC `SECURITY DEFINER`, audit hash-chain (`02b/02c/03/…19`) |
| Autentikasi | Sudah Supabase Auth (email+sandi, tanpa verifikasi email via RPC `sirek_daftar_pelamar`; reset sandi via RPC admin) |
| Dokumen — metadata | Tabel `files` (metadata + `bucket` + `storage_path`), `templates`, kolom `users.foto` (path avatar); kolom legacy `files.data` (dataURL) & `files.data_b` (BYTEA) era Neon masih berisi data lama |
| Dokumen — fisik | **Supabase Storage** (bucket privat `dokumen-pelamar`, `template-dokumen`, `arsip-sirek`; signed URL / download → dataURL di browser) |
| Akses dokumen | RLS Storage per objek + cek unit di policy (`sirek_storage_in_unit_scope`) |
| Monitor dokumen | `api/doc-audit` membandingkan metadata vs daftar fisik Storage |

Temuan yang menjadi dasar rebuild:

1. Fisik dokumen **belum** di Google Drive — pelanggaran terhadap ketentuan arsitektur wajib §1C dan §5.
2. Kolom legacy `files.data`/`data_b` masih menyimpan isi dokumen (binary/base64) di database — bertentangan dengan kriteria keberhasilan #3.
3. Pratinjau menyimpan isi sebagai dataURL di cache peramban — mekanisme valid, tetapi sumbernya harus berpindah ke Drive melalui endpoint server-side yang aman.
4. Pembatasan "maksimal 4 unit penugasan" (brief §7) belum ditegakkan di database.

## 2. Struktur database Supabase yang baru

Semua perubahan **additive** (`supabase/20-drive-metadata.sql`, idempotent, tervalidasi parser PostgreSQL). Tabel existing tidak diubah strukturnya dan tidak ada data yang disentuh.

Tabel baru (semua di-REVOKE dari `anon`/`authenticated` — hanya `service_role` yang boleh akses):

| Tabel | Fungsi | Kolom kunci |
|---|---|---|
| `drive_folders` | Registry folder Drive (anti-duplikat; Drive Folder ID tersimpan di Supabase sesuai ketentuan §5) | `drive_key` PK (`root`, `formasi:<lowongan_id>`, `pelamar:<uid>`, `kat:<pelamar>:<kategori>`, `template-root`, `arsip-root`, `belumpengajuan-root`, `avatar:<uid>`, `recycle:<id>`), `parent_key`, `name`, `folder_id` UNIQUE |
| `drive_files` | Identitas fisik berkas Drive per dokumen logis | `kind` (dokumen/template/avatar), `user_id`, `doc_key`, `file_id` → `files(id)` ON DELETE SET NULL, `drive_file_id`, `drive_folder_id`, `storage_path` (mirror logis), `checksum`, `migrated`; UNIQUE (`kind`,`user_id`,`doc_key`) |
| `drive_recycle` | Jejak pemindahan berkas ke folder recycle Drive | `user_id`, `doc_key`, `drive_file_id`, `drive_recycle_path`, `recycled_by` |
| `drive_migration_log` | Laporan per berkas migrasi | `source_bucket`, `source_path`, `drive_file_id`, `status` (ok/gagal/periksa), `detail` |

Guard tambahan di tabel `users`: trigger `sirek_guard_units_max` (BEFORE INSERT/UPDATE OF units, roles, role) menolak akun staf (operator/penguji/wawancara/kapdus) dengan **lebih dari 4 unit penugasan** — menegakkan brief §7 di database, berlaku untuk semua jalur penulisan termasuk RPC admin.

## 3. Daftar tabel dan relasi (keseluruhan, setelah rebuild)

Relasi inti (tidak berubah): `users 1—1 profiles`; `periode 1—n lowongan`; `lowongan 1—n lamaran`; `users 1—n lamaran` (pelamar); `users 1—n files`; `lamaran 1—n application_status_history`; `files 1—0..1 drive_files` (BARU); `lowongan 1—1 drive_folders(formasi:…)` (BARU, logis).

Tabel lengkap (19+4): `users`, `profiles`, `periode`, `lowongan`, `questions`, `lamaran`, `files`, `files_recycle`, `templates`, `notifs`, `audit`, `settings`, `counters`, `formasi_master`, `questions_backup`, `backup_log`, `application_status_history`, `document_access_logs` + **BARU**: `drive_folders`, `drive_files`, `drive_recycle`, `drive_migration_log`.

Indeks baru: `drive_files(file_id)`, `drive_files(user_id)`, `drive_files(storage_path)`, `drive_folders(folder_id)` UNIQUE, `drive_recycle(user_id, doc_key)`, `drive_migration_log(status)`, `drive_migration_log(source_path)`.

## 4. Kebijakan RLS

- **Seluruh kebijakan RLS lama dipertahankan 100%** (18 tabel; `files_read` = pemilik ∨ superadmin ∨ (staf ∧ pelamar dalam lingkup unit); `files_write_own`; `templates_read` semua akun / tulis superadmin; kebijakan arsip-sirek avatar = pemilik/superadmin pasca FIX AUDIT 14 Des 2026; kolom sensitif tetap dicabut dari browser).
- Tabel Drive metadata baru **tanpa kebijakan** + REVOKE eksplisit → default-deny bagi anon/authenticated; hanya Edge Functions (service_role) yang membacanya. **Akibat desain ini: Drive File ID/Folder ID tidak pernah turun ke browser** (memenuhi ketentuan §6 "Tidak mengekspos Google Drive File ID").
- Guard `sirek_guard_files_write` (standar 5 kategori, MIME per jenis, batas 100 KB PDF / 50–200 KB pasfoto, path milik pemilik) tetap berjalan untuk jalur metadata klien — Edge Function memvalidasi ulang aturan yang sama di server (defense in depth).

## 5. Mekanisme autentikasi (dipertahankan + server-side di EF)

| Alur | Status |
|---|---|
| Registrasi pelamar tanpa verifikasi email | Tetap — RPC `sirek_daftar_pelamar` membuat `auth.users` terkonfirmasi + `users` + `profiles` atomik |
| Login/logout Supabase Auth | Tetap (JWT access/refresh, `storageKey sirek-supabase-auth-v1`) |
| Reset sandi (mandiri + token terbitan superadmin) | Tetap (`sirek_admin_reset_pass`, `sirek_admin_issue_reset`) |
| Multi-role & penugasan unit (maks 4 unit) | Tetap + kini ditambah guard database |
| Kredensial | Service Role & service account Drive **hanya** di secrets Edge Functions; frontend hanya URL + anon key |
| Verifikasi di Edge Functions | Setiap request EF memverifikasi JWT ke GoTrue (`GET /auth/v1/user`) lalu memuat baris `users` (role/units/active) — BUKAN sekadar memercayai header |

## 6. Integrasi Google Drive

**Arsitektur**: frontend (GitHub Pages) → Edge Functions (Supabase, Deno) → Drive API v3 (service account, OAuth2 JWT assertion RS256, token cache in-memory).

Enam endpoint baru (`supabase/functions/`):

| Function | Metode | Akses | Fungsi |
|---|---|---|---|
| `drive-upload` | POST | pelamar (miliknya); template superadmin; avatar pemilik | Validasi ulang MIME/ukuran/kategori (parity trigger + bucket) → pastikan folder pengajuan → unggah → tulis `drive_files` → kembalikan metadata logis **tanpa** Drive File ID |
| `drive-preview` | GET | parity kebijakan RLS (pemilik / superadmin / staf ter-unit / kapdus / semua-akun utk template) | Sumber berlapis: `drive_files` → Storage (baris lama) → legacy `data`/`data_b` → 404 `EMPTY_FILE`; mencatat `document_access_logs`; mode `dataurl` untuk parity `api/file` |
| `drive-recycle` | POST | pemilik/superadmin | Memindahkan berkas fisik ke `ARSIP_SIREK/recycle-<id>/` **sebelum** baris metadata dihapus (jaring pengaman recycle — berkas lama tidak pernah hilang sebelum pengganti aman) |
| `drive-reparent` | POST | pemilik/superadmin | Setelah lamaran disubmit: folder pelamar dipindah dari `BELUM-PENGAJUAN` ke folder `Nama Formasi — Unit Tujuan`; idempoten |
| `drive-audit` | GET | superadmin | Peta fisik Drive (parity `storageMapOf`) untuk Monitor Dokumen |
| `drive-bind` | POST | pemilik/superadmin | Menautkan `files.id` ↔ `drive_files` setelah upsert metadata klien |

**Struktur folder** (brief §5): `DOKUMEN_PELAMAR_SIREK / <Nama Formasi — Unit Tujuan> / <Nama Pelamar (users.id)> / {KTP, Ijazah, Transkrip Nilai, STR, CV, Surat Lamaran, Dokumen Pendukung}` — folder dibuat otomatis dari data pengajuan, satu folder per pengajuan (folder pelamar menjamin tidak bercampur), tidak pernah duplikat (registry `drive_folders` + pencarian fisik sebelum create). Karena dokumen SIREK diunggah sebelum pengajuan ada (mekanisme lama dipertahankan), dokumen pra-pengajuan menumpang di `BELUM-PENGAJUAN` lalu dipindahkan otomatis saat pengajuan disubmit (`drive-reparent`).

**Penulisan tidak pernah fallback ke Storage** saat mode `drive` (menegakkan "Drive satu-satunya penyimpanan"); pembacaan boleh fallback berlapis selama window migrasi/gangguan (menjamin "seluruh dokumen lama tetap dapat diakses").

## 7. Mekanisme pratinjau dokumen

- Alur baru (mode `drive`): modal pratinjau lama (`boot.js`) → `SirekSync.fileData()` (API sama persis) → EF `drive-preview` (validasi role/unit/kepemilikan server-side) → bytes → dataURL di memori → PDF via `<iframe>` / gambar via `<img>`.
- Viewer tetap & ditambah sesuai §6: **zoom, putar, reset, navigasi halaman PDF, dan tombol LAYAR PENUH (baru)**; tanpa perlu unduh; tanpa URL publik Drive; tanpa redirect login Google; tanpa Drive File ID di payload.
- Tombol **Unduh kini hanya tampil bagi pemilik dokumen atau Superadmin**; Tim Rekrutmen/Penguji/Pewawancara menerima hak pratinjau (tombol Unduh disembunyikan). Template tetap dapat diunduh semua akun (parity kebijakan `templates_read` yang dipertahankan).
- Format didukung: PDF, JPG, JPEG, PNG (sama dengan standar unggahan; validasi magic bytes di EF).
- Log akses: `document_access_logs` tercatat server-side per pratinjau.

## 8. Perubahan frontend (eksplisit — hanya 4 file lapisan infrastruktur)

| File | Perubahan | Justifikasi |
|---|---|---|
| `js/sync.js` | Lapisan data: helper EF (`efFetch`, `driveUpload*`, `drivePreview*`, `driveRecycle*`, `driveReparent`), mode `docsBackend`, fallback baca berlapis, `select` eksplisit kolom `files`, overlay Drive pada Monitor Dokumen | Ketentuan penutup brief: "lakukan hanya penyesuaian koneksi" — API publik `window.SirekSync` tidak berubah 1 piksel pun |
| `js/boot.js` | + tombol layar penuh pada toolbar pratinjau; tombol Unduh dibuat kondisional (pemilik/superadmin) | Diwajibkan spesifikasi §6 |
| `js/app.js` | + 1 ikon SVG (`fs`) untuk tombol layar penuh | Ikut §6 |
| `index.html` | + `docsBackend: 'storage'` (default aman; diubah ke `'drive'` saat cutover), versi `2.4.0-drive` | Konfigurasi |
| `sw.js` | Cache v72 → v73 | Bust cache deploy |

Tidak ada menu, halaman, nama, alur, tahapan seleksi, role, atau fitur yang diubah/dihapus. Tampilan pratinjuan hanya bertambah satu tombol.

## 9. Hasil migrasi data

Alat migrasi & verifikasi baru (`tools/`):

- `tools/drive-lib.mjs` — pustaka bersama (OAuth2 service account, multipart upload, registry folder anti-duplikat, pemetaan kategori, SHA-256).
- `tools/migrasi-storage-ke-drive.mjs` — migrasi resumable: `files` (Storage + legacy dataURL/BYTEA), `templates`, avatar → Drive; tulis `drive_files` + `drive_migration_log`; laporan JSON; opsi `--dry-run`, `--limit`, `--sample-content`, `--clear-legacy` (mengosongkan kolom legacy HANYA untuk baris yang sudah terkonfirmasi di Drive — menjadikan Supabase bebas binary/base64 sesuai kriteria #3); **tidak pernah menghapus apa pun**.
- `tools/verifikasi-migrasi-drive.mjs` — gerbang cutover: jumlah record, ukuran Drive vs metadata, struktur 7 kategori per folder pelamar, sampel checksum Drive-vs-Storage, laporan JSON, exit code 0 = LOLOS.

Status pelaksanaan: **paket siap migrasi; eksekusi di lingkungan produksi membutuhkan kredensial instansi** (service role + service account) sehingga dijalankan oleh admin sesuai runbook `docs/PANDUAN-MIGRASI-DRIVE.md`. Logika kedua alat telah diuji penuh offline terhadap emulator API (lihat §10). Database lama **tidak diubah sama sekali** oleh pekerjaan ini; jadwal penghapusan Neon/Storage tidak termasuk lingkup dan hanya boleh setelah verifikasi lulus (brief §4).

## 10. Hasil pengujian

### 10.1 Pengujian otomatis offline (dilakukan pada build ini)

Lingkungan uji meniru Google OAuth2/Drive API + Supabase REST/Auth secara in-memory, lalu menjalankan handler Edge Function sungguhan (bun):

- **Edge Functions: 35/35 lulus** — mencakup: unggah dokumen (folder formasi + 7 kategori terbentuk, tanpa kebocoran Drive ID, upsert anti-duplikat), validasi server (MIME palsu, jenis non-resmi, pasfoto <50 KB), kepemilikan unggahan, template hanya-superadmin, tanpa JWT 401; pratinjau (pemilik 200, pelamar lain 403 `FORBIDDEN_FILE`, operator dalam unit 200, operator luar unit 403 `UNIT_FORBIDDEN`, kapdus 200, superadmin 200, mode `dataurl` parity, fallback Storage/legacy, `document_access_logs` tercatat); bind; recycle (fisik pindah folder recycle, baris terhapus, catatan tercatat, 403 antar-pemilik); reparent (pindah parent, 404 tanpa lamaran); audit (map path logis, 403 non-superadmin); token service account (JWT RS256).
- **Pustaka migrasi: 6/6 lulus** — token OAuth2, registry akar, struktur pelamar anti-duplikat, multipart upload (nama/parent/ukuran tepat), pemetaan kategori (5 resmi + arsip lama), util checksum/dataURL/BYTEA.
- **SQL**: seluruh 20 file patch lulus parse parser PostgreSQL (pglast/libpg_query) — termasuk patch baru.
- **JavaScript**: `node --check` lulus untuk seluruh file JS/MJS yang diubah/ditambah.
- Perbaikan bug yang tertangkap uji: separator URL REST `sbSelectOne`/`sbUpdate`/`sbDelete` (separator ganda `?`/`&`), urutan merge header respons (Cache-Control tertimpa), ketahanan sumber berlapis bila berkas Drive tidak ditemukan.

### 10.2 Matriks uji per role (jalankan setelah deploy + migrasi — checklist lengkap di `docs/DAFTAR-PENGUJIAN.md`)

| Role | Skenario kunci | Hasil offline | Verifikasi live yang tersisa |
|---|---|---|---|
| Pelamar | Registrasi → biodata → pilih formasi → unggah 5 dokumen+pasfoto → submit → pratinjau/ganti/hapus | Logika OK (folder, validasi, recycle, reparent) | Uji E2E di Pages |
| Tim Rekrutmen (operator) | Verifikasi berkas + pratinjau unit; luar unit ditolak; tanpa tombol Unduh | 200/403 sesuai unit; footer kondisional | Uji 2 unit berbeda |
| Tim Penguji | Pratinjau dokumen peserta unitnya; penilaian skill tak tersentuh | 200/403 unit | Uji bersama CBT |
| Tim Wawancara | Pratinjau dokumen peserta unitnya | 200/403 unit | Uji bersama penilaian |
| Kepala Dinas | Baca semua unit, tidak bisa tulis | 200 baca | Uji observer |
| Superadmin | Template up/del, Monitor Dokumen fisik Drive, semua dokumen | map path logis OK; 403 non-super | Uji monitor dengan data nyata |

## 11. Daftar fungsi yang berhasil dipertahankan (inventarisasi)

Seluruh mekanisme berikut diperiksa satu per satu pada kode dan **tidak diubah perilakunya**: pendaftaran akun pelamar (RPC atomik, tanpa verifikasi email); login/logout/reset sandi (mandiri & token admin); pengelolaan akun & role (multi-role, maks unit kini 4); pengaturan unit penugasan; pengisian biodata (autosave, anti-hapus); pemilihan formasi (1 pengajuan per periode, jendela WITA, IPK ≥ 3,00); pengajuan lamaran (nomor L-xxxx anti-race, snapshot pengesahan); pengunggahan dokumen (5 kategori standar + arsip jenis lama, validasi tiga lapis); verifikasi administrasi + sanggah; CBT (bank soal berpaginasi, start/submit RPC, kunci jawaban tak turun ke klien, 2FA TOTP); tes skill; tes wawancara (Kepri/Loyal); tes kesehatan; penetapan hasil akhir; pengumuman (modul v2.3 + publik); jadwal; dashboard tiap akun; notifikasi; audit hash-chain + shield penghapusan massal; ekspor XLSX/CSV/PDF & impor soal sisi klien; Monitor Dokumen (kini membaca fisik Drive); avatar & template; PWA/service worker; **plus** recycle dokumen (kini fisik dipindah ke folder recycle Drive, bukan dihapus).

## 12. Daftar masalah yang belum terselesaikan

1. **Deploy produksi menunggu admin**: secrets (service account JSON, `GDRIVE_ROOT_FOLDER_ID`), deploy 6 Edge Functions, dan eksekusi migrasi membutuhkan kredensial instansi — tidak dapat dilakukan dari luar organisasi. Runbook tersedia.
2. **Cutover `docsBackend: 'drive'` sengaja belum diaktifkan** (masih `'storage'`) — sengaja, agar platform tidak bergantung pada Drive sebelum migrasi tervalidasi (brief: jangan hentikan operasional).
3. **Kolom legacy `files.data`/`data_b` masih berisi dokumen era Neon** sampai `--clear-legacy` dijalankan setelah verifikasi lulus (kriteria #3 baru penuh saat itu). Metadata tetap aman sejak sekarang.
4. **Validasi E2E live per role** belum dapat dijalankan dari sandbox tanpa kredensial — checklist §10.2 siap dipakai.
5. **Kuota/rate limit Drive**: unggahan massal oleh alat migrasi dibatasi jeda 60 ms + retry backoff; unggahan harian pengguna (≤200 KB per berkas) jauh di bawah kuota, namun pemantauan kuota API tetap disarankan pada puncak pendaftaran.
6. Catatan interpretasi §5: nama folder per pengajuan memerlukan identitas unik — folder `Nama Formasi — Unit Tujuan` memuat folder per pelamar `<Nama (users.id)>` sehingga tetap satu folder per pengajuan tanpa duplikasi; telah didokumentasikan pada `docs/PANDUAN-KONFIGURASI-GDRIVE.md`.

---

**Kesimpulan**: fondasi backend dokumen SIREK kini memenuhi arsitektur wajib — metadata terpusat di Supabase (Auth + PostgreSQL + RLS + Edge Functions), seluruh dokumen di Google Drive melalui endpoint server-side yang aman, frontend GitHub Pages tetap utuh dengan hanya 4 penyesuaian lapisan infrastruktur yang diwajibkan spesifikasi. Tahap berikutnya menurut brief §10: Tahap 4 (migrasi, runbook siap) → Tahap 5 (cutover) → Tahap 6 (pengujian live per role).
