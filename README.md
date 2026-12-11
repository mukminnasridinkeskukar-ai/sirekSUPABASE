# SIREK - Sistem Rekrutmen Kesehatan

Platform rekrutmen tenaga kesehatan yang aman, cepat, hemat bandwidth, dan siap
produksi: pendaftaran pelamar, verifikasi berkas terpusat, CBT, tes kesehatan,
wawancara, rekapitulasi, hingga publikasi hasil - dengan enam peran pengguna,
audit log menyeluruh, dan perlindungan data berbasis Row Level Security.

## Arsitektur

```
+----------------+        +-------------------+        +---------------------+
|  Cloudflare    |  --->  |  Supabase         |        |  Cloudflare R2      |
|  Pages         |  Auth  |  PostgreSQL +     |  RPC   |  (bucket privat)    |
|  (frontend     |  Data  |  Auth + RLS       |        |  dokumen pelamar    |
|  statis SPA)   | -----> |                   |        |                     |
+----------------+        +-------------------+        +---------------------+
        |                                                        ^
        |                    +------------------------------+    |
        +------------------> |  Cloudflare Workers           | ---+
        (VITE_DOC_API_URL)   |  sirek-r2-api (signed URL)    |
                             +------------------------------+
        GitHub  ->  Cloudflare Pages (deployment otomatis per push)
```

- **Frontend**: Vite + React 19 + TypeScript + Tailwind CSS v4. Output statis,
  code splitting per halaman, ikon SVG (lucide), grafik SVG ringan buatan sendiri,
  font sistem (tanpa unduhan webfont) - dirancang untuk Lighthouse 90+ dan jaringan seluler.
- **Database & Auth**: Supabase PostgreSQL. Seluruh akses data tunduk pada RLS;
  operasi penting lewat fungsi RPC `SECURITY DEFINER` (lihat `supabase/migrations`).
- **Dokumen**: Cloudflare R2 bucket privat. Metadata saja di PostgreSQL; berkas
  hanya diakses melalui signed URL berjangka pendek dari Cloudflare Worker.
- **Tidak menggunakan**: Vercel, Firebase, penyimpanan dokumen di PostgreSQL,
  maupun penempatan Service Role Key / kredensial R2 di frontend.

## Peran pengguna

| Peran | Ruang lingkup |
|---|---|
| Pelamar | Registrasi, biodata, memilih lowongan, unggah dokumen, status verifikasi, sanggah, jadwal & hasil CBT/tes kesehatan/wawancara, hasil akhir, bukti pendaftaran |
| Verifikator Berkas | Antrian verifikasi, periksa dokumen (setujui/tolak/minta perbaikan + catatan), riwayat, proses sanggah |
| Tim Penguji | Bank soal & CBT, jadwal & peserta, kehadiran, input nilai, hasil pengujian, tes kesehatan |
| Tim Pewawancara | Jadwal wawancara, peserta, input nilai rubrik 5 komponen, riwayat penilaian |
| Kepala Dinas | Dashboard eksekutif, rekapitulasi nilai, persetujuan hasil, publikasi hasil, laporan CSV |
| Super Admin | Pengguna & role, instansi, periode, tahapan seleksi (tanpa ubah kode), lowongan, monitor dokumen, distribusi berkas, broadcast notifikasi, audit log, pengaturan sistem |

Prinsip **Least Privilege** ditegakkan di dua lapis: menu/aksi di frontend
(`src/lib/rbac.ts`) dan kebijakan RLS + RPC di server.

## Mode Demo vs Produksi

Aplikasi berjalan otomatis dalam dua mode berdasarkan environment variables:

| Kondisi | Mode | Perilaku |
|---|---|---|
| `VITE_SUPABASE_URL` kosong | **DEMO** | Data tersimpan di browser (localStorage + IndexedDB); akun contoh tersedia di halaman masuk (kata sandi: `demo123`); banner "MODE DEMO" tampil di header |
| `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` terisi | **PRODUKSI** | Supabase + RLS + Worker R2 aktif; banner demo hilang |

Mode demo hanya untuk pratinjau/pelatihan dan tidak pernah menyentuh server.

## Struktur proyek

```
src/
  lib/            types, RBAC, label tahapan, konteks auth/tema
  lib/data/       kontrak DataSource + adapter demo + adapter Supabase
  components/     design system (ui, DataTable, charts SVG), AppShell
  pages/          auth, shared, applicant, verifier, examiner,
                  interviewer, head, admin (lazy per halaman)
supabase/
  migrations/     0001 schema, 0002 fungsi bisnis (RPC), 0003 RLS, 0004 seed,
                  0005 perbaikan keamanan & RLS (idempotent)
workers/r2-api/   Cloudflare Worker signed URL R2 + wrangler.toml
docs/             INSTALASI, DEPLOYMENT, API
public/           _headers (cache & keamanan; SPA fallback diset wrangler)
```

## Menjalankan secara lokal

```bash
cp .env.example .env.local   # kosongkan saja untuk mode demo
npm install
npm run dev                  # http://localhost:3000
```

Pratinjau tanpa konfigurasi apa pun langsung berjalan dalam MODE DEMO.

## Perintah penting

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan (port 3000) |
| `npm run build` | Build produksi ke `dist/` (output statis untuk Pages) |
| `npm run typecheck` | Pemeriksaan TypeScript ketat |
| `cd workers/r2-api && npx wrangler deploy` | Deploy Worker R2 API |

## Dokumentasi lanjutan

- [Instalasi & konfigurasi Supabase](docs/INSTALASI.md)
- [Deployment GitHub -> Cloudflare Pages](docs/DEPLOYMENT.md)
- [Referensi API (Worker + RPC + tabel)](docs/API.md)

## Keamanan

- RLS aktif pada seluruh tabel; pengguna hanya membaca data miliknya atau
  data operasional sesuai peran.
- Perubahan status alur seleksi (verifikasi, nilai, persetujuan, publikasi)
  hanya melalui fungsi server yang memvalidasi peran dan aturan bisnis.
- Dokumen: bucket privat, signed URL berumur pendek (GET 5 menit, PUT 10 menit),
  validasi MIME/ukuran, object key UUID (bukan nama berkas asli), audit akses.
- Audit log append-only; pengguna biasa tidak dapat menulis/mengubahnya.
- Secret (Service Role Key, JWT secret, kredensial R2) hanya di Worker dan
  Cloudflare Pages env - tidak pernah dikirim ke browser.

## Efisiensi bandwidth

- Code splitting per halaman; bundle vendor awal ~17 KB gzip.
- Grafik SVG buatan sendiri (tanpa library visualisasi besar).
- Font sistem, tanpa gambar latar, ikon SVG tree-shaken.
- Semua daftar dipaginasi + kolom dipilih eksplisit (tanpa `SELECT *`),
  pencarian dengan debounce 400 ms, tanpa polling, tanpa realtime otomatis.
- Metadata dokumen tampil lebih dulu; pratinjau/unduhan hanya saat diminta.
- Cache `immutable` untuk aset ber-hash via `public/_headers`.
