# Deployment SIREK

Arsitektur deployment yang disarankan (tidak diubah tanpa alasan teknis kuat):

- **Frontend**: GitHub -> Cloudflare Pages (build statis Vite).
- **Database & Auth**: Supabase PostgreSQL.
- **Dokumen**: Cloudflare R2 via Worker `sirek-r2-api`.

## 1. Push source code ke GitHub

```bash
git remote add origin git@github.com:<organisasi-anda>/sirek.git
git push -u origin main
```

## 2. Hubungkan Cloudflare Pages

1. Cloudflare dashboard > **Workers & Pages > Create > Pages > Connect to Git**.
2. Pilih repositori `sirek`.
3. Konfigurasi build:

| Pengaturan | Nilai |
|---|---|
| Framework preset | None (atau Vite) |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | `/` |

4. **Environment variables** (Production dan Preview):

```
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
VITE_DOC_API_URL=https://sirek-r2-api.<subdomain>.workers.dev
```

5. Deploy. Setiap push ke `main` (produksi) atau cabang lain (preview)
   otomatis memicu build baru.

File `public/_headers` ikut ter-deploy dan mengatur cache aset (`immutable`
untuk berkas ber-hash) serta header keamanan. Fallback SPA **tidak** memakai
`_redirects`: pada jalur Workers (static assets), deep-link ditangani otomatis
oleh `not_found_handling: "single-page-application"` yang wrangler set saat
deployment pertama.

> **Penting: jangan menambahkan kembali `public/_redirects` berisi
> `/* /index.html 200`.** Pada Workers static assets, aturan tersebut ditolak
> saat deploy dengan galat `Invalid _redirects configuration: Infinite loop
> detected in this rule [code: 100324]` karena bentrok dengan penanganan HTML
> bawaan (`html_handling` default). `_redirects` hanya diperlukan bila Anda
> memilih jalur Pages klasik (bukan Workers).

Bila proyek dibuat sebagai **Worker dengan static assets** (deployment Git
baru Cloudflare; log build menampilkan `Executing user deploy command: npx
wrangler deploy`), pengaturannya: Build command `npm run build`, Deploy
command `npx wrangler deploy`, output `dist`. Wrangler otomatis mendeteksi
Vite, membuat `wrangler.jsonc` dengan SPA handling, dan men-deploy folder
`dist`.

## 3. Deploy Worker R2 API

Lakukan sekali (dan ulangi saat kode worker berubah):

```bash
cd workers/r2-api
npm install
# pastikan account_id & SUPABASE_URL sudah diisi di wrangler.toml
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put SUPABASE_JWT_SECRET
npx wrangler secret put R2_ACCOUNT_ID
npx wrangler secret put R2_ACCESS_KEY_ID
npx wrangler secret put R2_SECRET_ACCESS_KEY
npx wrangler secret put R2_BUCKET_NAME
npx wrangler deploy
```

Pastikan nilai `VITE_DOC_API_URL` di Pages sama dengan URL worker.

## 4. Database produksi (Supabase)

1. Jalankan migration sesuai `docs/INSTALASI.md` bagian 3.2 (0001-0005;
   0005 idempotent dan wajib bila database pernah memakai 0001-0004 versi lama).
2. Aktifkan Email Auth; sesuaikan Site URL dan Redirect URL.
3. Buat akun Super Admin pertama.
4. **Jangan melakukan perubahan destruktif** pada skema produksi. Perubahan
   skema harus lewat migration baru (berkas bernomor berikutnya) dan didahului
   analisis dampak. Tabel/kolom tidak dihapus tanpa analisis.

## 5. Domain kustom (opsional)

1. Pages > proyek > **Custom domains** > tambahkan domain (misal
   `rekrutmen.dinkes.go.id`) dan ikuti instruksi DNS.
2. Worker > `sirek-r2-api` > **Settings > Domains & Routes** bila ingin
   menyajikan API pada subdomain yang sama (misal `api.rekrutmen.dinkes.go.id`).

## 6. Checklist go-live

- [ ] Migration 0001-0005 terpasang di proyek Supabase produksi
- [ ] RLS aktif: `select relname, relrowsecurity from pg_class where relname like '%';` atau cek di Table Editor
- [ ] Worker deployed dan endpoint `GET /api/documents/<id>/url` merespons 401 tanpa token
- [ ] Environment variables Pages terisi (Production + Preview)
- [ ] Site URL / Redirect URL Supabase menunjuk ke domain produksi
- [ ] Super Admin dibuat; staf dibuat dari menu Pengguna & Role
- [ ] Uji alur penuh: daftar lowongan -> unggah dokumen -> verifikasi -> sanggah -> CBT -> tes kesehatan -> wawancara -> persetujuan -> publikasi
- [ ] Audit log mencatat aktivitas kunci
- [ ] Lighthouse Performance/Accessibility/Best Practices >= 90 pada domain produksi

## 7. Rollback

- Frontend: Pages > Deployments > pilih deployment sebelumnya > **Rollback**.
- Worker: simpan output `wrangler versions upload` atau deploy ulang commit
  sebelumnya; database tidak pernah diubah destruktif oleh deploy frontend.

## 8. Pemeliharaan

- Mode pemeliharaan dapat diaktifkan dari **Pengaturan Sistem** (Super Admin).
- Pantau error Worker: `npx wrangler tail`.
- Cadangan: aktifkan Point-in-Time Restore Supabase (paket berbayar) atau
  `pg_dump` terjadwal.
