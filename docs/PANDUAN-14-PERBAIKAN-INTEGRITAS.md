# PANDUAN — Patch 14: Perbaikan Integritas & Keamanan (v2.0.6, 14 Des 2026)

> Hasil audit forensik menyeluruh terhadap repository + integrasi Supabase.
> Patch ini **wajib dijalankan SEBELUM** deploy kode v2.0.6 (sw v65).
> Idempotent, tanpa DROP/TRUNCATE, tanpa perubahan struktur tabel —
> seluruh data yang ada dipertahankan.

## Masalah yang diperbaiki

| # | Masalah | Dampak sebelum perbaikan |
|---|---------|--------------------------|
| A | Privilege tabel inti dicabut tanpa GRANT ulang (`03-rls-policies.sql` lama) | Jika skrip 03 versi lama dijalankan ulang: seluruh push/pull lamaran, dokumen, lowongan, audit, dst. gagal "permission denied" → data tidak tersimpan / tidak muncul |
| B | Trigger `sirek_guard_lamaran_insert` memvalidasi ulang pembaruan baris lama | **Autosave jawaban CBT ditolak `LAMARAN_WINDOW` setelah deadline lowongan lewat** → jawaban peserta hilang |
| C | Penghapusan akun superadmin tidak bekerja (DELETE users di-revoke; akun Auth tidak ikut dihapus) | Akun "dihapus" tetap bisa login; dokumen Storage menjadi yatim |
| D | Counter nomor lamaran dapat diatur ulang oleh pengguna mana pun | Nomor lamaran L-xxxx duplikat |
| E | Policy Storage membuka **seluruh** foto profil (`avatar/%`) ke semua akun | Foto profil setiap akun dapat diunduh siapa pun yang login |
| F | Perubahan email oleh superadmin tidak menyentuh `auth.users` | Login tetap memakai email lama |

## Langkah A — Jalankan patch di SQL Editor (±10 detik)

1. Supabase Dashboard → project `xqaawnsyutlypkigrdlt` → **SQL Editor** → New query.
2. Tempel **seluruh isi** `supabase/14-perbaikan-integritas.sql`.
3. **Run** → tunggu notifikasi `CEK 1 OK` … `CEK 5 OK` di tab Output.
4. Bila ada `CEK … GAGAL`: jalankan ulang patch (idempotent) dan ulangi verifikasi.

Isi patch: GRANT privilege (A), guard lamaran (B), RPC baru
`sirek_admin_delete_user` (C), guard counter monotonic (D), policy avatar (E),
sinkronisasi email `sirek_user_admin_upsert` (F), plus audit trail
`PATCH_14` pada tabel audit.

## Langkah B — Deploy kode v2.0.6 ke GitHub (Pages)

Commit & push berkas berikut (posisi tetap):

- `js/sync.js` — penghapusan akun via RPC + retry alokasi nomor lamaran
- `js/views-superadmin.js` — tombol dev "Reset Seluruh Data" dihapus
- `js/boot.js` — handler `reset-data` dihapus
- `js/views-public.js`, `js/views-pelamar.js` — teks sandi minimal 8 karakter
- `sw.js` — cache **v65** (wajib, agar klien mengambil kode baru)
- `index.html` — versi `2.0.6-supabase`
- `supabase/01–03, 04, 02-functions, 02b, 10, 14` — versi terkoreksi (untuk instalasi baru)

Setelah push, tunggu build GitHub Pages ±1 menit.

## Langkah C — Verifikasi (2× muat ulang)

1. Buka `https://sirekv1.sdmkdinkuskukar.org/sw.js` (atau domain CNAME Anda) → harus memuat `sirek-v65-supabase`.
2. Muat ulang halaman **2×** (reload kedua mengaktifkan Service Worker baru).
3. Login pelamar → isi jawaban CBT/ubah biodata → refresh → data tetap ada.
4. Superadmin → Pengguna → Hapus akun uji → akun hilang di users **dan** tidak bisa login lagi.
5. Superadmin → Pengaturan → kartu "Status Sistem" menampilkan Terhubung; tombol "Reset Seluruh Data" sudah tidak ada.

## Catatan keamanan lanjutan

- `supabase/10-pemulihan-superadmin.sql` tidak lagi menyimpan sandi; skrip
  menolak dijalankan selama `v_sandi` masih placeholder. Sandi superadmin
  lama pernah tertulis di repositori → **anggap bocor**: ganti sandi + aktifkan 2FA.
- Skrip `13-tautkan-akun-auth.sql` tetap menjadi langkah aktif untuk
  menautkan ±1.121 akun lama (lihat CEKLIS-PULIHKAN-LOGIN.md).
