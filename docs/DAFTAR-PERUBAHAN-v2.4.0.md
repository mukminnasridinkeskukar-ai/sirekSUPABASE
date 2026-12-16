# DAFTAR PERUBAHAN FILE — REBUILD BACKEND v2.4.0 (Google Drive)

Manifest lengkap perubahan terhadap paket v2.3.1-supabase. Lingkup: **backend dokumen saja**. Frontend, menu, alur, tahapan seleksi, dan mekanisme kerja role tidak diubah.

## Berkas DIUBAH (6)

| Berkas | Isi perubahan | Mengapa boleh (brief) |
|---|---|---|
| `js/sync.js` | Lapisan data saja: mode `docsBackend`, klien Edge Functions (`efFetch`, `driveUploadDokumen/Template/Avatar`, `drivePreviewBlob`, `driveRecycleFile`, `driveReparent`, `driveBindDokumen`), jalur Drive pada `pushFilesJob`, `pushTemplateJob`, `maybeUploadAvatar`, `fetchFileData`, `resolveAvatar`, `apiFile`, `apiTemplate`, `execDelete` (files/templates), overlay Drive pada `storageMapOf` (Monitor Dokumen); fallback baca berlapis; `select` kolom eksplisit pada `files` | §penutup: "penyesuaian koneksi agar frontend yang sudah ada dapat berkomunikasi dengan backend baru" — API `window.SirekSync` 1:1 |
| `js/boot.js` | Viewer dokumen: + tombol layar penuh (`doc-fs`), tombol Unduh kondisional (pemilik/superadmin saja; template tetap unduh semua akun) | §6 (wajib) |
| `js/app.js` | + 1 ikon SVG `fs` (layar penuh) — tidak menyentuh logika apa pun | §6 (wajib) |
| `index.html` | `SIREK_CONFIG.docsBackend: 'storage'` (+ komentar cutover), versi `2.4.0-drive` | Konfigurasi; cutover setelah migrasi tervalidasi |
| `sw.js` | Cache `sirek-v72-supabase` → `sirek-v73-drive` + catatan versi | Bust cache agar klien memuat lapisan data baru |
| `README.md` | Bagian v2.4.0, daftar file baru, 3 baris troubleshooting baru, langkah pemasangan Drive | Dokumentasi |

## Berkas BARU (14)

| Berkas | Fungsi |
|---|---|
| `supabase/20-drive-metadata.sql` | Tabel metadata Drive (`drive_folders`, `drive_files`, `drive_recycle`, `drive_migration_log` — service-role only, REVOKE eksplisit) + trigger `sirek_guard_units_max` (maks 4 unit, brief §7) + verifikasi |
| `supabase/functions/_shared/supadb.ts` | Klien Supabase service-role (REST, auth user, Storage fallback/recycle) |
| `supabase/functions/_shared/gdrive.ts` | Klien Google Drive API (OAuth2 JWT RS256 + token cache, upload multipart, download, folder, move, list) |
| `supabase/functions/_shared/http.ts` | CORS allowlist, JSON error, util dataURL |
| `supabase/functions/_shared/validate.ts` | Validasi server-side parity (5 kategori, magic bytes, 100 KB PDF / 50–200 KB pasfoto, nama standar, SHA-256) |
| `supabase/functions/_shared/authz.ts` | Resolusi aktor (JWT → users) + otorisasi parity RLS (owner/superadmin/staf ter-unit/kapdus/template/avatar) + log `document_access_logs` |
| `supabase/functions/_shared/folders.ts` | Struktur folder `DOKUMEN_PELAMAR_SIREK / formasi / pelamar / 7 kategori` + template/arsip/recycle; anti-duplikat |
| `supabase/functions/_shared/handlers.ts` | Logika keenam endpoint (upload/preview/recycle/reparent/audit/bind) dengan sumber berlapis migrasi |
| `supabase/functions/drive-*/index.ts` (6 file) | Entrypoint Deno.serve per function |
| `tools/drive-lib.mjs` | Pustaka migrasi (Drive API + REST + registry folder + kategori + checksum) |
| `tools/migrasi-storage-ke-drive.mjs` | Migrasi Storage + legacy dataURL/BYTEA → Drive (resumable, dry-run, laporan JSON, `--clear-legacy`) |
| `tools/verifikasi-migrasi-drive.mjs` | Verifikasi jumlah/ukuran/struktur/checksum sampel — gerbang cutover |
| `docs/PANDUAN-KONFIGURASI-GDRIVE.md` | Service account, folder akar, secrets, deploy EF, struktur folder, cek cepat |
| `docs/PANDUAN-MIGRASI-DRIVE.md` | Runbook: backup → dry-run → eksekusi → verifikasi → cutover → rollback |
| `docs/LAPORAN-REBUILD-BACKEND.md` | Laporan teknis lengkap (brief §12) |

Total: 6 diubah + 14 baru (9 di antaranya di `supabase/functions/`). Tidak ada berkas frontend tampilan lain yang tersentuh; tidak ada SQL lama yang dimodifikasi (patch baru bersifat additive).
