# PANDUAN 19 — MODUL PENGUMUMAN (v2.3.0, 15 Des 2026)

Modul TAMBAHAN di atas SIREK yang sudah berjalan. Tidak ada rebuild, tidak
ada pergantian arsitektur: frontend tetap GitHub Pages, backend tetap
Supabase, autentikasi dan role tetap sistem yang sudah ada.

---

## 1. Ringkasan fitur

| Bagian | Isi |
|---|---|
| Menu Pengumuman | Muncul di sidebar **semua akun** (Pelamar, Operator Berkas, Tim Penguji, Tim Wawancara, Kepala Dinas, Superadmin) dengan ikon megafon + badge jumlah belum dibaca |
| Panel dashboard | "Pengumuman Terbaru" (maks. 3) tampil di atas dashboard setiap akun |
| Kelola (Superadmin) | Menu **Kelola Pengumuman** pada grup Sistem: buat, edit, terbitkan, arsipkan, hapus, statistik pembacaan |
| Prioritas | SEGERA (merah, ikon alert) · PENTING (oranye, ikon alert-circle) · BIASA (biru, ikon info) — label selalu tampil |
| Notifikasi | Badge belum-baca, penanda "Baru", filter prioritas, filter status baca — data dari **Supabase**, refresh otomatis tiap 60 detik + saat pindah halaman |
| Lampiran | PDF saja, maks 5 MB, bucket Storage **privat** `pengumuman`; non-Superadmin hanya **LIHAT DOKUMEN** di viewer dalam aplikasi (signed URL 10 menit, tanpa tombol unduh, tanpa URL publik) |
| Status baca | Tersimpan di tabel `announcement_reads` (1 baris per pengguna per pengumuman) → konsisten lintas perangkat |

## 2. Langkah pemasangan (URUTAN WAJIB)

### Langkah A — SQL database (WAJIB lebih dulu)

1. Buka **Supabase Dashboard → SQL Editor**.
2. Tempel **SELURUH isi** `supabase/18-modul-pengumuman.sql` → **Run**.
3. Pastikan keluaran menunjukkan `CEK 1 OK` sampai `CEK 5 OK`.

Yang dilakukan skrip (idempotent, additive — aman dijalankan ulang):
- Tabel `announcements` (judul, isi, prioritas, sasaran, lampiran, status draft/terbit/arsip, waktu publikasi).
- Tabel `announcement_reads` (status baca, UNIQUE per pengguna per pengumuman).
- RLS: baca sesuai sasaran role; **kelola hanya Superadmin**; status baca hanya milik sendiri.
- Bucket Storage privat `pengumuman`: hanya `application/pdf`, batas 5 MB.
- Helper `sirek_ann_roles()` dan `sirek_ann_is_visible()` — memakai identitas SIREK yang sudah ada (`users.roles` jsonb / `users.role`), **tanpa sistem identitas baru**.

### Langkah B — Deploy kode

1. Salin seluruh isi paket v2.3.0 ke repo GitHub Pages (ganti penuh, jangan menyisakan berkas lama) — pastikan `js/announcements.js` ikut terunggah.
2. Tunggu Pages build ±1 menit.
3. Muat halaman **2×** hingga Service Worker `sirek-v71-supabase` aktif
   (DevTools → Application → Service Workers).

Tidak ada perubahan `window.SIREK_CONFIG`, tidak ada environment variables
baru, tidak ada kredensial tambahan apa pun.

## 3. Pemetaan sasaran penerima ↔ role SIREK (sesuai role yang SUDAH ADA)

| Pilihan sasaran di spesifikasi | Role SIREK di form | Catatan |
|---|---|---|
| Semua akun | `*` (Semua akun) | Centang "Semua akun" otomatis memilih semua role |
| Pelamar | `pelamar` — Pelamar | |
| Operator Verifikasi Berkas | `operator` — Operator Berkas | |
| Operator Unit Kerja | `operator` — Operator Berkas | Sistem SIREK memakai SATU role operator dengan **lingkup unit** (`users.units`); tidak ada role terpisah agar tidak melanggar "jangan membuat role baru" |
| Observer | `kapdus` — Kepala Dinas | Role pemantau (ikon mata) pada SIREK; tidak ada role "observer" terpisah |
| (tambahan yang tersedia) | `penguji` — Tim Penguji, `wawancara` — Tim Wawancara, `superadmin` | Form mengambil daftar role langsung dari `ROLES` aplikasi |

Pengumuman "Semua akun" otomatis menjangkau keenam role; Superadmin selalu
dapat membaca semua pengumuman termasuk draft (RLS).

## 4. Konfigurasi Supabase Storage (sudah otomatis oleh Langkah A)

Bucket `pengumuman` dibuat oleh skrip — **tidak ada langkah manual** di
Storage UI. Jika ingin memeriksa: **Storage → pengumuman** harus berstatus
**Private**, kebijakan objek:
- `sirek pengumuman read` — Superadmin, atau pengguna yang berhak membaca pengumuman pemilik objek (`sirek_ann_is_visible`).
- `sirek pengumuman insert/update/delete` — hanya Superadmin.
- Batas: `file_size_limit = 5 MB`, `allowed_mime_types = {application/pdf}`.

Isi berkas TIDAK disimpan sebagai Base64 di database — database hanya
menyimpan metadata (`attachment_path`, `attachment_name`, `attachment_size`).

## 5. Daftar berkas

**DITAMBAHKAN (baru):**
- `js/announcements.js` — seluruh modul (data layer Supabase, halaman pengumuman semua akun, manajer Superadmin, viewer PDF, badge, panel dashboard).
- `supabase/18-modul-pengumuman.sql` — migrasi database + RLS + bucket.
- `docs/PANDUAN-19-MODUL-PENGUMUMAN.md` — dokumen ini.

**DIMODIFIKASI (perubahan seminimal mungkin):**
| Berkas | Perubahan | Alasan |
|---|---|---|
| `index.html` | +1 baris `<script src="js/announcements.js">` setelah views-superadmin; versi `2.3.0-supabase` | Memuat modul setelah seluruh helper inti tersedia |
| `js/app.js` | +1 ikon `mega` di peta `IC`; +1 entri menu `#/pengumuman` di `navItemsFor` (semua role); +1 entri `#/admin/pengumuman` di grup Sistem superadmin; 1 baris badge di `shellHTML` | Menu wajib tampil di sidebar seluruh akun + indikator belum dibaca |
| `sw.js` | Cache `sirek-v71-supabase`; +`./js/announcements.js` di SHELL | Pre-cache modul agar offline-ready mengikuti pola yang sudah ada |

**TIDAK DISINGGUNG:** `js/sync.js`, `js/boot.js`, `js/utils.js`, `js/supabase.js`, `js/data-tools*.js`, seluruh `js/views-*.js`, seluruh tabel/kebijakan lama, autentikasi, login/logout, role, desain tema, konfigurasi deployment.

## 6. Hasil pengujian (J)

Otomatis (`scripts/test_announcements.js`, 41 PASS / 0 FAIL — klien Supabase
palsu dengan simulasi RLS):
- J.1 menu terdaftar untuk 6 role ✓ · J.2/J.3/J.4 kelola + prioritas + sasaran ✓
- J.5 sasaran disaring ✓ · J.6 draft tidak terlihat (status `draft` + RLS insert/update/delete superadmin-only, insert pelamar ditolak di uji) ✓
- J.7 warna & label 3 kategori konsisten ✓ · J.8 status baca via tabel Supabase + anti-duplikat ✓
- J.9 validasi PDF (ekstensi/MIME/5 MB) ✓ · J.10 viewer iframe + signed URL 600 detik ✓
- J.11 tanpa tombol unduh / tanpa URL permanen ✓ · J.12 INSERT non-superadmin ditolak (simulasi RLS) ✓
- Tanpa Service Role Key di modul ✓

Regresi (sistem lama tidak terganggu): `test_data_tools.js` **29/29 PASS**,
`test_login_branches.js` **13/13 PASS**, `node --check` seluruh `js/*.js` + `sw.js` OK.

Uji manual per akun setelah deploy (gunakan akun sungguhan):
1. **Pelamar** — sidebar memuat Pengumuman + badge; dashboard menampilkan panel; buka detail → status jadi "Sudah dibaca"; PDF tampil di viewer tanpa unduh.
2. **Operator Berkas** — hanya melihat pengumuman ber-sasaran operator/"semua akun"; tidak ada tombol Buat.
3. **Tim Penguji / Tim Wawancara** — sama seperti operator sesuai sasarannya.
4. **Kepala Dinas (observer)** — melihat pengumuman ber-sasaran kapdus/"semua akun".
5. **Superadmin** — menu Kelola Pengumuman; buat draft → tidak muncul di akun lain; terbitkan → muncul; arsipkan → hilang dari daftar; hapus → hilang permanen; statistik pembacaan bertambah saat akun lain membaca.
6. **Regresi visual** — login, verifikasi berkas, CBT, dokumen, dashboard tampil seperti sebelumnya (tidak ada perubahan tata letak halaman lain).

## 7. Catatan keamanan

- Pembatasan unduhan bersifat *application-level*: seperti dicatat pada spesifikasi, pengguna ber teknis tetap dapat menyalin dokumen lewat cara eksternal (tangkapan layar, alat pengunduh). Keamanan sesungguhnya ada di RLS + bucket privat + signed URL berumur pendek.
- Tidak ada Service Role Key di frontend — modul hanya memakai Anon Key yang sudah ada di `window.SIREK_CONFIG`.
