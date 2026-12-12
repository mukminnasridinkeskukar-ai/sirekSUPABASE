# SIREK v2 — Panduan Deployment (Supabase + Cloudflare R2/Workers/Pages + GitHub)

Domain produksi: **https://sirek.sdmkdinkeskukar.org**

Kredensial tidak pernah masuk kode sumber. Ikuti langkah berikut berurutan.
Perkiraan waktu: ±1–2 jam untuk pertama kali.

## 1. GitHub

```bash
git init && git add -A && git commit -m "SIREK v1.0"
git remote add origin git@github.com:<org>/sirek.git && git push -u origin main
```

## 2. Supabase

1. Buat project baru di <https://supabase.com> (region terdekat, mis. Singapore).
2. **SQL Editor → New query** → jalankan isi file migrasi satu per satu sesuai urutan
   (`0002_core.sql` … `0011_seed.sql`). Cara alternatif: Supabase CLI
   `supabase link --project-ref <ref> && supabase db push` (file database/*.sql, urutan sama).
3. **Authentication → Providers**: aktifkan Email. Untuk reset password, konfigurasi SMTP
   (Authentication → Emails) — default bawaan cocok untuk pengujian saja.
4. **Authentication → URL Configuration**: isi Site URL = domain Pages Anda (untuk link reset).
5. **Project Settings → API**: catat
   - `Project URL` → `SUPABASE_URL`
   - `anon public` key → `SUPABASE_ANON_KEY`
   - `service_role` key → dipakai **hanya di Worker** (langkah 4)
   - `JWT Secret` (Settings → API → JWT Settings) → dipakai **hanya di Worker**
6. Buat superadmin pertama: Authentication → Add user (email+password, konfirmasi).
   Lalu di SQL Editor:
   ```sql
   insert into public.user_roles (user_id, role_id)
   select u.id, r.id from auth.users u, public.roles r
   where u.email = 'admin@dinkes-kukar.go.id' and r.key = 'superadmin';
   ```
7. Isi data master lewat UI superadmin (unit kerja, profesi, periode, lowongan) atau SQL.

## 3. Cloudflare R2

1. Dashboard Cloudflare → **R2** → Create bucket: `sirek-documents`
   — **Location: Automatic; Access: *Restrict* (privat)**. Jangan aktifkan akses publik.
2. R2 → **Manage R2 API Tokens** → Create API Token dengan izin *Object Read & Write*
   pada bucket `sirek-documents` → catat `Access Key ID` & `Secret Access Key`.
3. Catat `Account ID` (halaman utama R2).

## 4. Cloudflare Workers (proxy dokumen)

```bash
cd worker
npm install -g wrangler && wrangler login
wrangler secret put SUPABASE_JWT_SECRET          # JWT Secret dari langkah 2.5
wrangler secret put SUPABASE_SERVICE_ROLE_KEY    # service role key
wrangler secret put R2_ACCESS_KEY_ID             # token R2
wrangler secret put R2_SECRET_ACCESS_KEY
wrangler vars put SUPABASE_URL https://xxxx.supabase.co
wrangler vars put R2_ACCOUNT_ID <account id>
wrangler vars put R2_BUCKET sirek-documents
wrangler deploy
```
Catat URL worker, mis. `https://sirek-docs.<subdomain>.workers.dev`.
Uji cepat: `curl -i https://<url-worker>/download/xyz` → harus `401` tanpa token.

## 5. Cloudflare Pages (frontend)

1. Dashboard Cloudflare → **Workers & Pages → Create → Pages → Connect to Git** → pilih repo.
2. Konfigurasi build:
   - **Build command**: `bash scripts/build-config.sh`
   - **Build output directory**: `/` (index.html di root)
3. **Environment variables** (Production & Preview):
   ```
   SUPABASE_URL=https://xxxx.supabase.co
   SUPABASE_ANON_KEY=<anon key>
   WORKER_URL=https://sirek-docs.<subdomain>.workers.dev
   ```
4. Deploy. `build-config.sh` menulis `assets/js/config.js` dari env —
   **build gagal dengan pesan jelas bila ada placeholder yang belum diisi** (mencegah
   frontend demo tak sengaja tayang sebagai produksi).
5. Custom domain (opsional): Pages → Custom domains → tambahkan mis. `sirek.dinkes.kukarkab.go.id`.

## 6. Verifikasi pasca-deploy (wajib)

- [ ] Buka domain → halaman publik tanpa banner "MODE DEMO".
- [ ] Registrasi akun pelamar nyata → email verifikasi terkirim.
- [ ] Login superadmin → buat periode + lowongan.
- [ ] Pelamar daftar + unggah dokumen (uji 1 file) → cek objek masuk bucket R2
      (Dashboard R2 → Objects) dan metadata muncul di `application_documents`.
- [ ] Tim rekrutmen verifikasi MS → pelamar menerima notifikasi.
- [ ] Sesi CBT + ikut uji 1 sesi nyata → nilai muncul.
- [ ] Rekapitulasi dihitung → finalisasi → penetapan → pengumuman.
- [ ] Audit log berisi seluruh aksi di atas.
- [ ] `curl -i <worker>/download/<id>` tanpa token → 401.

## 7. Pembaruan (CI/CD)

Setiap `git push` ke branch produksi → Pages otomatis build & deploy.
Migrasi database berikutnya dijalankan manual/CLI (urut nama file) — **selalu backup dulu**
(`docs/OPERATIONS.md`).

## Troubleshooting cepat

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| Banner MODE DEMO di produksi | config.js belum tertulis | cek env Pages + jalankan ulang deploy |
| Upload 500 di worker | secret R2 salah / bucket name beda | `wrangler secret list`, cek wrangler.toml |
| Upload 403 "bukan milik Anda" | JWT sub ≠ applicant_user_id | pastikan pelamar login akun sendiri |
| RLS 42501 saat verifikasi | penugasan rekrutmen belum dibuat | admin → Penugasan Rekrutmen |
| Reset email tidak terkirim | SMTP belum diset | Supabase Auth → Emails → SMTP |
