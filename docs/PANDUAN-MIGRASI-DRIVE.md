# PANDUAN MIGRASI DOKUMEN KE GOOGLE DRIVE — SIREK v2.4.0

Runbook migrasi **Supabase Storage + legacy (dataURL/BYTEA era Neon) → Google Drive**. Prinsip: **tidak ada data hilang, tidak ada penghapusan sebelum tervalidasi, resumable (boleh dijalankan ulang)**.

Perkiraan waktu: ~15 menit persiapan + ±1 detik per berkas (mis. 1.500 berkas ≈ 25–40 menit).

---

## 0. Prasyarat

- [ ] Patch `supabase/20-drive-metadata.sql` sudah dijalankan (tabel `drive_files`, `drive_folders`, `drive_recycle`, `drive_migration_log` ada).
- [ ] Edge Functions sudah dideploy + secrets terisi (`docs/PANDUAN-KONFIGURASI-GDRIVE.md` langkah 2–3).
- [ ] Service account sudah **Editor** pada folder `DOKUMEN_PELAMAR_SIREK`.
- [ ] `docsBackend` di `index.html` **masih `'storage'`** (cutover dilakukan SETELAH verifikasi lulus).
- [ ] Node.js ≥ 18 tersedia di komputer admin.

## 1. Backup sebelum menyentuh apa pun

1. Supabase Dashboard → **Database → Backups** → catat jadwal PITR aktif; bila paket mendukung *manual backup*, ambil sekarang.
2. Ekspor tabel metadata (SQL Editor → CSV):
   ```sql
   select id,user_id,lamaran_id,key,name,mime,size,bucket,storage_path,checksum,uploaded_at
     from files order by id;
   select * from templates;
   select id,name,foto from users where foto like 'avatar/%';
   ```
3. Unduh berkas fisik Storage (dua cara pilih satu):
   - Dashboard → Storage → bucket `dokumen-pelamar`/`template-dokumen`/`arsip-sirek` → unduh;
   - atau biarkan Storage apa adanya — **migrasi tidak pernah menghapus objek Storage**, sehingga "backup" tetap utuh di Supabase sampai Anda sendiri menghapusnya setelah berbulan-bulan stabil.

## 2. Siapkan lingkungan alat migrasi

Buat file `.env` di folder repo (JANGAN commit):

```env
SUPABASE_URL=https://xqaawnsyutlypkigrdlt.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service_role key — server only>
GDRIVE_SERVICE_ACCOUNT_JSON={"type":"service_account", ... }
GDRIVE_ROOT_FOLDER_ID=<folder id DOKUMEN_PELAMAR_SIREK>
```

> `GDRIVE_SERVICE_ACCOUNT_JSON` diisi **satu baris** (JSON inline). `SUPABASE_SERVICE_ROLE_KEY` dari Dashboard → Settings → API — **merahasiaan; jangan keluar dari komputer admin ini.**

## 3. Uji coba kering (dry-run)

```bash
node --env-file=.env tools/migrasi-storage-ke-drive.mjs --dry-run --limit=20
```

Periksa log: baris `[DRY] files …` menampilkan rencana per berkas. Tidak ada tulisan ke Drive/Supabase pada mode ini.

## 4. Eksekusi bertahap

```bash
# a) uji kecil — 25 berkas pertama
node --env-file=.env tools/migrasi-storage-ke-drive.mjs --limit=25

# b) periksa di Drive: struktur folder & beberapa berkas terbuka (unduh manual utk kaca mata)

# c) jalankan penuh (resumable — berkas yang sudah jadi otomatis dilewati)
node --env-file=.env tools/migrasi-storage-ke-drive.mjs
```

Alat akan:

- menyalin isi setiap baris `files` (dari Storage; bila kosong → dari kolom legacy `data`/`data_b`),
- mengunggah ke folder pengajuan/kategori yang benar di Drive,
- menulis identitas ke `drive_files` (drive_file_id, drive_folder_id, checksum SHA-256, `migrated=true`),
- mencatat per berkas ke `drive_migration_log` (status `ok`/`gagal`),
- menulis laporan `laporan-migrasi-drive-<waktu>.json`,
- mengolah `templates` dan foto profil (`users.foto`) dengan pola yang sama.

Bila ada `gagal` > 0: baca penyebab di laporan (umumnya rate-limit → jalankan ulang; berkas korup → dicatat `periksa`).

## 5. Verifikasi (WAJIB — gerbang cutover)

```bash
node --env-file=.env tools/verifikasi-migrasi-drive.mjs --sample=25
```

Cek yang dijalankan:

1. **Jumlah record**: setiap baris `files`/`templates`/avatar punya identitas Drive (`drive_files`).
2. **Ukuran**: meta Drive = metadata Supabase.
3. **Struktur folder**: tiap folder pelamar memuat 7 kategori resmi.
4. **Sampel isi**: unduh berkas dari Drive dan dari Storage → checksum SHA-256 identik.
5. Laporan JSON `laporan-verifikasi-drive-<waktu>.json` ditulis; keluar `0` = LOLOS.

Tambahan pemeriksaan manual yang disarankan:

```sql
-- sisa berkas tanpa identitas Drive (harus 0 baris, kecuali yang memang tanpa fisik)
select f.id, f.user_id, f.key from files f
  left join drive_files d on d.file_id = f.id
 where d.id is null and f.storage_path is not null;
-- ringkasan migrasi
select status, count(*) from drive_migration_log group by status;
```

Uji fungsional di aplikasi (masih mode `storage`): pratinjau dokumen lama tetap normal; setelah cutover pratinjau menampilkan sumber `drive`.

## 6. Cutover

1. Edit `index.html` → `docsBackend: 'drive'` → commit → push → tunggu Pages terdeploy.
2. Uji per role (matriks lengkap: `docs/DAFTAR-PENGUJIAN.md` + `docs/LAPORAN-REBUILD-BACKEND.md` §Hasil Uji):
   - Pelamar: unggah 5 jenis dokumen + pasfoto → pratinjau → ganti berkas → hapus (masuk recycle Drive).
   - Operator/Penguji/Wawancara: pratinjau dokumen pelamar unitnya; pelamar unit lain ditolak; **tombol Unduh tidak ada** untuk mereka.
   - Kapdus: pratinjau semua unit (baca saja).
   - Superadmin: template unggah/hapus, Monitor Dokumen memperlihatkan fisik Drive.
3. Pantau 3–7 hari operasional. Selama masa ini Storage tetap utuh sebagai jaring pengaman.

## 7. Setelah stabil (≥ 2 minggu, opsional)

- Kosongkan kolom legacy (isi binary/base64 era Neon) sehingga Supabase benar-benar bebas isi dokumen (kriteria #3):
  ```bash
  node --env-file=.env tools/migrasi-storage-ke-drive.mjs --clear-legacy
  ```
  (Aman: hanya baris yang sudah punya identitas Drive yang dikosongkan; metadata `files` tetap lengkap.)
- Buat aturan backup rutin untuk Drive (Takeout berkala / share ke domain) — lihat `docs/PANDUAN-PEMELIHARAAN-BACKUP.md`.
- Bucket Storage boleh dipertahankan sebagai arsip baca-saja atau dihapus pelan-pelan **hanya setelah** backup Drive kedua terbentuk.

## Gulir balik (rollback)

| Situasi | Langkah |
|---|---|
| Cutover baru saja, ada masalah | `index.html` → `docsBackend: 'storage'` → push. Storage belum pernah disentuh — sistem kembali persis. |
| Migrasi berjalan gagal di tengah | Jalankan ulang perintah migrasi (resumable); baris sukses dilewati. |
| Berkas Drive terhapus kelalaian | Pulihkan dari folder `ARSIP_SIREK/recycle-*` atau Trash Drive (30 hari), atau jalankan ulang migrasi (Storage masih ada). |
| Secret salah / SA diganti | `supabase secrets set` ulang → redeploy functions → registry `drive_folders` tetap valid (folder ID tidak berubah). |
