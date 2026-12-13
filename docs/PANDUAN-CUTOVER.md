# Panduan Cutover Neon → Supabase — SIREK v2 (Butir H Brief)

Checklist resmi peralihan. **Jangan memutus Neon di awal** — urutan di bawah bersifat wajib. Satu baris checklist = satu keputusan yang harus punya bukti (laporan/log) sebelum dicentang. Prinsip: tidak ada data SIREK yang hilang, tidak ada dokumen yang terputus dari asalnya, tidak ada fitur lama yang hilang.

## 0. Prasyarat

| # | Butir | Bukti |
|---|---|---|
| 0.1 | Kredensial migrasi tersedia di lingkungan aman (DATABASE_URL Neon, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, opsi DOCS_ENC_KEY) — **tidak pernah masuk repo/frontend** | `.env` lokal yang tidak di-commit |
| 0.2 | Skema Supabase lengkap: `01…05` dijalankan (PANDUAN-KONFIGURASI-SUPABASE §2) | SQL Editor "Success" |
| 0.3 | Akun staf dibuat: `06-users-awal.sql` | Tabel verifikasi 06 |
| 0.4 | Backup awal Neon diambil (PANDUAN-PEMELIHARAAN-BACKUP §2) | file dump + ukuran |

## 1. Urutan Cutover (15 langkah)

1. [ ] **Backup database Neon** — `pg_dump` penuh; simpan 2 salinan di tempat terpisah.
2. [ ] **Audit seluruh database Neon** — inventarisasi otomatis (LAPORAN-INVENTARISASI-NEON.md §2); catat tabel/kolom/baris/relasi yang tidak terduga.
3. [ ] **Struktur Supabase siap** — parity 1:1 (01-schema, index, trigger, RLS, storage).
4. [ ] **Migrasi seluruh data** — `node tools/migrasi-neon-ke-supabase.mjs` (idempotent — boleh diulang tanpa duplikasi).
5. [ ] **Migrasi dokumen** — fisik → Storage + metadata `storage_path` (berjalan dalam alat yang sama; laporan `uploaded/gagal`).
6. [ ] **Verifikasi** — `node tools/verifikasi-migrasi.mjs` exit 0 **dan** `09-verifikasi-checksum.sql` dijalankan di kedua database dengan hasil identik.
7. [ ] **Uji seluruh fitur dengan data asli** — DAFTAR-PENGUJIAN §B1–B7.
8. [ ] **Sinkronisasi akhir** — jalankan ulang alat migrasi (idempotent) untuk menyerap perubahan data yang terjadi selama migrasi berjalan.
9. [ ] **Hentikan sementara penulisan di Neon** — beku aplikasi lama (maintenance banner/mode), bukan dihapus.
10. [ ] **Final reconciliation** — checksum 09 diulang; selisih = 0 atau dijelaskan & disetujui pemilik.
11. [ ] **Alihkan aplikasi ke Supabase** — konfigurasi frontend mengarah ke project Supabase; GitHub Pages deploy ulang.
12. [ ] **Uji seluruh role** — pelamar, operator, penguji, wawancara, kapdus, superadmin, observer login + fungsi masing-masing.
13. [ ] **Pastikan seluruh fungsi berjalan** — checklist fitur (brief §F) lengkap pada data asli.
14. [ ] **Neon tetap hidup sebagai cadangan** — masa paralel berjalan; tidak ada query aplikasi ke Neon.
15. [ ] **Nonaktifkan Neon HANYA setelah** backup diverifikasi dapat direstore **dan** persetujuan tertulis pemilik proyek.

## 2. Aturan Selama Cutover

- **Larangan dual-write**: tidak boleh ada dua database menerima tulisan aktif tanpa mekanisme sinkronisasi. Selama langkah 4–10, satu-satunya penulis adalah Neon (aplikasi lama); Supabase hanya target baca-tulis alat migrasi.
- **Migrasi terputus**: jalankan ulang alat migrasi dari awal — seluruh operasi `upsert`, tidak menggandakan data; checkpoint berupa laporan JSON per tabel (`laporan-migrasi/`).
- **Rollback**: sampai langkah 11 selesai, aplikasi produksi tetap dapat dikembalikan ke Neon tanpa kehilangan data (Neon belum tersentuh penulisan). Setelah langkah 11, rollback berarti sinkronisasi balik manual — hindari dengan tidak melompati langkah 12–13.
- **File sumber tidak ditemukan**: ditandai `FILE SUMBER TIDAK DITEMUKAN` pada laporan; **dilarang membuat file pengganti**.
- **Keputusan status verifikasi** (butir B.6): seluruh baris & checksum identik → **BERHASIL**; ada selisih yang belum dijelaskan → **BELUM BERHASIL** (dilarang menyatakan selesai); selisih yang dijelaskan penyebabnya (mis. kolom legacy yang pindah ke Storage) → **PERLU PERHATIAN**.
