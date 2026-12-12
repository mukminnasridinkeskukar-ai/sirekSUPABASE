# SIREK v2 — Operasi, Backup, Pemeliharaan & Runbook

## 1. Backup

### 1.1 Database (wajib berkala)
```bash
# via Supabase CLI (disarankan)
supabase db dump --file backup/$(date +%F)-sirek.sql --data-only --use-copy
# atau pg_dump langsung (connection string dari Supabase → Database → Connection string)
pg_dump "$DATABASE_URL" --no-owner --no-privileges -F c -f backup/$(date +%F)-sirek.dump
```
Jadwalkan harian (cron server internal / GitHub Actions). Simpan ≥ 30 hari di luar Supabase.

### 1.2 Dokumen R2
Objek R2 berada di zona availability yang redundan, namun untuk kepatuhan arsip:
```bash
# Sinkronisasi berkala ke penyimpanan instansi (rclone)
rclone sync :r2:sirek-documents backup-r2/ --config rclone.conf
```

### 1.3 Ekspor cepat dari UI
Superadmin → Pengaturan Sistem → **Unduh Ekspor JSON (data inti)** untuk snapshot
master data (periode/unit/profesi/lowongan/persyaratan). Laporan peserta dapat diekspor
CSV/Excel dari menu Laporan.

### 1.4 Restore
```bash
# restore penuh (hati-hati: menimpa)
pg_restore --clean --if-exists -d "$DATABASE_URL" backup/2026-12-01-sirek.dump
# restore selektif (satu tabel)
pg_restore -d "$DATABASE_URL" --table=applications backup/...dump
```
**Wajib**: hentikan penulisan (informasi ke pengguna), backup kondisi saat ini sebelum restore,
jalankan di masa window maintenance, dan uji pada database staging bila tersedia.

## 2. Pemeliharaan rutin

| Frekuensi | Tugas |
|---|---|
| Harian | cek backup sukses; pantau Dashboard Supabase (API usage, DB size) |
| Mingguan | review audit log (anomali); cek monitoring dokumen (R2) di UI; update dependensi minor |
| Bulanan | uji restore ke staging; cek kuota R2 & Supabase; review penugasan rekrutmen yang kedaluwarsa |
| Per periode rekrutmen | arsipkan periode selesai; cetak/simpan berita acara; backup penuh sebelum operasi besar |

## 3. Monitoring biaya & efisiensi

- Supabase Dashboard → Usage: Active users, DB size, egress, MAU auth.
- Cloudflare → R2: Storage, Class A/B operations; Workers: requests.
- Penghematan yang sudah diterapkan sistem: pagination server-side (`TABLE_PAGE_SIZE`),
  select kolom spesifik, index pada kolom filter, batch insert soal, tanpa polling
  (notifikasi ditarik saat interaksi, bukan interval), dokumen tidak pernah melewati database.
- Batas praktis: ±10.000 pengajuan/periode masih nyaman pada paket free/Pro.

## 4. Runbook insiden

| Insiden | Langkah |
|---|---|
| **Login massal gagal / brute force** | Supabase Auth → cek rate limit; blokir IP di Cloudflare WAF; aktifkan MFA; komunikasi ke pengguna via pengumuman |
| **Pelamar melaporkan dokumen salah tampil** | Audit log → cari entity `application_documents` → verifikasi object_key & applicant_user_id; jika ada anomali akses, rotasi kredensial Worker + review policy |
| **Nilai berubah tak sah** | Audit log (entity skill/interview/cbt) identifikasi user & waktu; kunci ranking (finalisasi); koreksi resmi oleh superadmin dengan alasan (terekam audit); suspensi akun terkait (Pengguna → Nonaktifkan) |
| **Worker error 5xx massal** | `wrangler tail` untuk log; cek secret; rollback versi worker sebelumnya (`wrangler rollback`) |
| **Supabase down** | Cari status.supabase.com; aktifkan halaman pengumuman (ubah via dashboard Pages? tidak perlu — halaman publik statis menampilkan banner dari status koneksi) ; tangguhkan jendela pendaftaran dengan menutup periode setelah pulih |
| **Kehilangan data parsial** | Identifikasi tabel & rentang waktu via audit log; restore selektif ke staging; pindahkan baris yang hilang; catat insiden |
| **Kunci jawaban terindikasi bocor** | Nonaktifkan sesi CBT (status `dibatalkan`); rotasi token; audit `cbt_answers` anomali waktu jawab; buat sesi ulang untuk peserta terdampak; terekam seluruhnya di audit |

## 5. Troubleshooting teknis

| Gejala | Sebab | Solusi |
|---|---|---|
| "JWT expired" saat upload | sesi login kedaluwarsa | refresh halaman (supabase-js refresh otomatis); pastikan jam server/browser benar |
| Upload 413 | file > max_size_mb jenis dokumen | kompres / perkecil / naikkan batas di Master → Persyaratan & Dokumen |
| RLS violation di log saat verifikasi | verifikator tanpa penugasan unit/periode | admin → Penugasan Rekrutmen |
| Ranking kosong setelah recompute | bobot belum disimpan / tidak ada CBT/finalisasi nilai | lengkapi bobot & nilai final; cek status `belum_dinilai` + gate |
| Peserta tidak menerima notifikasi | email salah / SMTP belum aktif | cek `notifications` (in-app tetap ada); aktifkan SMTP Supabase |
| Halaman publik menampilkan MODE DEMO | config.js belum tertulis saat build | periksa environment variables Pages; build ulang |

## 6. Retensi & penghapusan data

- Periode selesai → status `diarsipkan` (tidak tampil publik; data tetap untuk kepatuhan).
- Penghapusan permanen data pelamar (permintaan subjek data) dilakukan admin via SQL
  dengan backup terlebih dahulu; seluruh langkah dicatat.
- Dokumen R2 terhapus otomatis saat metadata dihapus oleh pelamar (Worker DELETE)
  atau oleh admin.

## 7. Kontak eskalasi (diisi instansi)

| Peran | Nama | Kontak |
|---|---|---|
| Admin platform (superadmin) | 【diisi instansi】 | 【diisi】 |
| Penanggung jawab aplikasi (Dinkes) | 【diisi instansi】 | 【diisi】 |
| Support Supabase/Cloudflare | akun instansi | dashboard |
