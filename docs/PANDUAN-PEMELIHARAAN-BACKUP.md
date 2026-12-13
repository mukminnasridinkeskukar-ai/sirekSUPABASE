# Panduan Pemeliharaan & Backup — SIREK v2 (Butir J.17 Brief)

Rutinitas operasional harian–bulanan untuk menjaga satu prinsip: **tidak ada data SIREK yang hilang**. Infrastruktur: Supabase PostgreSQL (data), Supabase Auth (akun), Supabase Storage (dokumen), GitHub Pages (frontend). Neon dipertahankan sebagai cadangan selama masa paralel (lihat PANDUAN-CUTOVER.md).

## 1. Jadwal Pemeliharaan

| Frekuensi | Kegiatan | Cara |
|---|---|---|
| Mingguan | Ringkasan kesehatan: jumlah baris tabel utama vs minggu lalu; audit log tumbuh wajar; kuota Storage/DB di Dashboard | Supabase Dashboard → Reports; `09-verifikasi-checksum.sql` (kolom `baris`) |
| Mingguan | Backup basis data (§2) | pg_dump / Supabase CLI |
| Bulanan | Backup dokumen Storage (§3) + uji restore sampel acak 5 berkas (buka, cocokkan checksum) | skrip §3 |
| Bulanan | Uji satu akun per role end-to-end (login → data lama tampil → dokumen terbuka) | DAFTAR-PENGUJIAN §B1–B4 ringkas |
| Per periode rekrutmen | Audit akses: review `audit` (login gagal beruntun, akses lintas akun ditolak), rotasi sandi akun staf, cek 2FA superadmin | Superadmin → Audit Log / Pengguna |
| Per deploy frontend | Naik versi cache `sw.js`/`index.html` (pita "Versi baru tersedia") | README §deploy |

## 2. Backup Basis Data

**Pilihan resmi — pilih satu dan jadwalkan (mis. mingguan):**

1. **Supabase Dashboard** (plan berbayar): Database → Backups — otomatis harian, retensi sesuai plan. Catatan penting: **plan gratis tidak menyediakan backup otomatis** — wajib pakai opsi 2/3.
2. **Supabase CLI** (disarankan, tanpa SQL Editor):

   ```bash
   supabase db dump --db-url "$SUPABASE_DB_URL" --file backup-sirek-$(date +%F).sql --data-only
   supabase db dump --db-url "$SUPABASE_DB_URL" --file skema-sirek-$(date +%F).sql
   ```
3. **pg_dump** langsung ke connection string Supabase (pooler port 6543/5432, ikuti format di Dashboard → Database → Connection string):

   ```bash
   pg_dump "$SUPABASE_DB_URL" --no-owner --no-privileges \
     --exclude-schema 'auth' --exclude-schema 'storage' \
     --file backup-sirek-$(date +%F).sql
   ```

Aturan penyimpanan backup: minimal **2 salinan di lokasi terpisah** (mis. komputer kantor + drive terenkripsi); **jangan** di-commit ke repo; nama berisi tanggal; simpan minimal 30 hari + 1 backup per periode rekrutmen secara permanen. Kredensial (`SUPABASE_DB_URL` berisi sandi) hanya ada di `.env` lokal/secret CI — tidak pernah masuk repo publik.

**Backup Neon (sebelum cutover & selama paralel):** pg_dump penuh sekali di awal cutover (PANDUAN-CUTOVER langkah 1) + dump ulang tepat sebelum Neon dinonaktifkan. Neon project yang masih aktif juga menyimpan historinya sendiri.

## 3. Backup Dokumen (Supabase Storage)

Dokumen fisik ada di bucket privat `dokumen-pelamar`, `template-dokumen`, `arsip-sirek`. Metadata (`files.storage_path` + checksum SHA-256) ada di PostgreSQL — **pasangan keduanya yang dibackup**:

```bash
# daftar objek + timestamp + ukuran (simpan sebagai manifest, bandingkan antar minggu)
supabase storage ls --output json supabase://<ref>/dokumen-pelamar > manifest-dokumen-$(date +%F).json
```

Untuk salinan isi berkas (mis. arsip akhir periode): unduh seluruh objek pada tanggal kunci (penutupan periode/berita acara) ke penyimpanan terenkripsi kantor. Integritas lintas-backup dicek dengan membandingkan kolom `checksum` di tabel `files` terhadap manifest.

## 4. Prosedur Restore (drill wajib 6 bulanan)

1. Pulihkan skema dulu bila database baru: jalankan `01…05` + `06` (PANDUAN-KONFIGURASI-SUPABASE §2), lalu `08-sync-sequence.sql`.
2. Restore data: `psql "$SUPABASE_DB_URL" -f backup-sirek-<tanggal>.sql` (data-only ke database yang sudah berskema) **atau** restore penuh dari dump gabungan.
3. Storage: unggah ulang objek dari backup §3 — path harus persis sama dengan `files.storage_path` (metadata tidak diubah).
4. Jalankan `09-verifikasi-checksum.sql` dan bandingkan dengan hasil checksum backup/Neon — harus identik sebelum aplikasi dibuka lagi.
5. Uji login 1 akun per role + buka 1 dokumen per bucket; baru umumkan pemulihan selesai.

## 5. Pemeliharaan Keamanan

- Rotasi kredensial migrasi (service role) setelah cutover selesai dan alat migrasi tidak lagi dipakai — simpan kosong/terkunci.
- `users.pass` berisi hash sandi lama sebagai data historis — tidak dipakai autentikasi; jangan pernah diekspos ke frontend (RLS sudah menyembunyikan kolom sensitif).
- Review berkala kebijakan RLS/Storage bila ada perubahan skema; uji akses lintas akun setelahnya (DAFTAR-PENGUJIAN §B6).
- Audit log (`audit`) append-only dengan rantai hash — jangan pernah dihapus/manual-edit; pemantauan justru bergantung padanya. Bila membengkak, ekspor CSV lama ke arsip (bukan DELETE) melalui kebijakan retensi yang disetujui pemilik.

## 6. Indikator Wajib Was (Alert Manual)

- Laporan verifikasi mingguan menunjukkan selisih baris → cek `laporan-verifikasi-migrasi.json` / log aplikasi.
- Berita `MASS_DELETE` / shield muncul tanpa kegiatan resmi → periksa `audit` (user, IP) segera.
- Kuota Storage > 80% → arsipkan periode lama (ekspor + kompres) sebelum upload periode baru.
- Pesan "BANK_SOAL_KURANG" / kegagalan login massal → cek pengaturan CBT dan status Auth di Dashboard.
