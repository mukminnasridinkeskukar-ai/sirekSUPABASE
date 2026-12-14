# PANDUAN — Data Utuh Tanpa Batas 1000 (SIREK v2.0.4)

## 1. Akar masalah: mengapa data berhenti di 1000

Supabase menjalankan PostgREST dengan `db-max-rows = 1000`: **setiap response
SELECT — termasuk hasil fungsi `SETOF` — dipotong maksimal 1000 baris**, tanpa
pesan kesalahan. Versi sebelumnya menarik data memakai `select('*')` polos,
sehingga:

| Tabel | Efek saat > 1000 baris |
|---|---|
| `users` (via `users_view`) | Daftar Pengguna & Role berhenti di 1000 akun |
| `lamaran` | Kelola Data Pelamar / verifikasi operator tidak melihat seluruh pelamar |
| `files`, `files_recycle`, `templates` | Monitor Dokumen memeriksa maksimal 1000 berkas |
| `audit`, `notifs` | Jejak/riwayat lama tidak termuat |
| Bank Soal (RPC `sirek_bank_soal`) | Terpotong 1000 soal |

Angka di halaman **Status Sistem** (`sirek_health`) dihitung `count(*)` di server
dan **tidak terpotong** — itulah mengapa jumlah di server dan daftar di aplikasi
bisa berbeda.

## 2. Perbaikan v2.0.4 (arsitektur tidak berubah)

1. **`js/sync.js` — pull berpaginasi (`qAll`)**: seluruh pull kini memakai
   halaman `range(0-999) → range(1000-1999) → …` sampai habis (guard anti-loop
   500 halaman ≈ 500.000 baris). Berlaku untuk semua tabel: `users_view`,
   `lamaran`, `files`, `audit`, `notifs`, `templates`, `files_recycle`,
   `questions`, `lowongan`, `periode`, `formasi_master`.
2. **Bank soal**: RPC `sirek_bank_soal` menerima parameter opsional
   `p_limit`/`p_off` (patch SQL, kompatibel mundur); klien menarik per halaman.
   Bila patch SQL belum dijalankan, klien otomatis memakai pemanggilan lama dan
   mencatat pengingat di status internal — aplikasi tetap berjalan.
3. **Monitor Dokumen + verifikasi checksum** ikut memakai pull berpaginasi.
4. **UI Pengguna & Role**: seluruh pengguna tetap termuat (tidak dibatasi);
   tabel dirender per halaman 15 baris + tombol Sebelumnya/Berikutnya + pencarian
   & filter yang sudah ada. Perhitungan jumlah lamaran per pengguna dioptimalkan
   (peta O(n+m), sebelumnya O(n×m)).
5. **Status Sistem** kini menampilkan dua baris: *Pengguna terdaftar di server*
   dan *Salinan lokal perangkat ini* — bila lokal lebih kecil dari server,
   diberi keterangan "belum lengkap, akan melengkapi saat sinkronisasi".
6. **`sw.js`**: cache `sirek-v63-supabase` (memuat v62: jangan bajak request
   lintas-origin Supabase + v63: paginasi ini).

Yang **tidak** berubah: skema database, RLS, alur bisnis, format data lokal,
kompatibilitas offline — sistem yang sudah terbangun tetap utuh.

## 3. Langkah deploy (± 5 menit)

1. **Salin 4 berkas ke repository GitHub** (posisi sama seperti sebelumnya):
   - `sw.js` (root)
   - `js/sync.js`
   - `js/views-superadmin.js`
   - `js/boot.js`
2. **Commit → push** → tunggu GitHub Pages selesai build (± 1 menit).
3. **(Opsional, hanya untuk Bank Soal > 1000 soal)** — SQL Editor Supabase →
   tempel seluruh isi `supabase/12-paginasi-bank-soal.sql` → **Run**.
   Berjalan idempotent; aman diulang.
4. **Muat ulang aplikasi 2×** (reload kedua mengaktifkan Service Worker baru).
5. Verifikasi: `view-source:https://sirekv1.sdmkdinkeskukar.org/sw.js` memuat
   `sirek-v63-supabase`.

## 4. Cara memverifikasi "sesuai dengan data di Supabase"

1. Buka aplikasi sebagai Superadmin → **Status Sistem** (Pengaturan): bandingkan
   *Pengguna terdaftar di server* dengan *Salinan lokal perangkat ini* —
   keduanya harus sama (lokal berlabel "(lengkap)").
2. **Pengguna & Role**: jumlah di kepala halaman ("N akun terdaftar") harus sama
   dengan angka server di Status Sistem; daftar tampil per halaman 15 baris,
   footer menampilkan "X dari N pengguna ditampilkan".
3. **Kelola Data Pelamar**: kartu *Total Pelamar* harus sama dengan jumlah
   pelamar yang dilihat di Supabase (Table Editor → users, role pelamar).
4. Di Supabase (SQL Editor), angka pembanding resmi:
   ```sql
   select (select count(*) from users)            as pengguna,
          (select count(*) from lamaran)          as lamaran,
          (select count(*) from questions)        as soal,
          (select count(*) from files)            as berkas;
   ```
   Semua angka tersebut kini termuat utuh di aplikasi.

## 5. Catatan teknis singkat

- Paginasi memakai `Range` header standar PostgREST (supabase-js `.range()`),
  bukan RPC tambahan — tidak ada perubahan keamanan/RLS.
- Guard **PULL-SHRINK** yang sudah ada tetap aktif: bila jumlah baris yang
  diterima turun drastis dibanding sebelumnya (mis. salah koneksi branch),
  data lokal dipertahankan dan muncul peringatan.
- `storage.list` per-folder tetap berbatas seperti sebelumnya (berkas tersimpan
  per-pengguna — jumlah per folder kecil).
