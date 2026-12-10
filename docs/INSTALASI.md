# Instalasi SIREK

Panduan menyiapkan SIREK untuk pengembangan lokal dan lingkungan produksi
(Supabase + Cloudflare). Ikuti urutan langkah berikut.

## 1. Prasyarat

- Node.js 20.19+ / 22.12+ (direkomendasikan 22 LTS atau lebih baru)
- Akun Supabase (paket gratis memadai untuk memulai)
- Akun Cloudflare (Pages, Workers, R2)
- Git (untuk alur GitHub -> Cloudflare Pages)

## 2. Menjalankan dalam mode demo (tanpa server)

Mode demo berjalan tanpa konfigurasi apa pun - data tersimpan di browser:

```bash
git clone <url-repository-anda> sirek && cd sirek
npm install
npm run dev
```

Buka `http://localhost:3000`. Gunakan tombol masuk cepat di halaman login
(kata sandi seluruh akun contoh: `demo123`). Klik "Reset data demo" pada banner
untuk mengembalikan data awal.

> Mode demo tidak pernah dipakai sebagai data produksi. Banner "MODE DEMO"
> selalu tampil selama variabel Supabase belum diisi.

## 3. Menyiapkan Supabase (produksi)

### 3.1 Buat proyek

1. Masuk ke [supabase.com](https://supabase.com) dan buat proyek baru.
2. Catat dari **Project Settings > API**:
   - `Project URL` (akan menjadi `VITE_SUPABASE_URL`)
   - `anon public` key (`VITE_SUPABASE_ANON_KEY`)
   - `service_role` key (dipakai Cloudflare Worker saja - JANGAN disimpan di frontend)
   - `JWT Secret` (dipakai Cloudflare Worker saja)

### 3.2 Jalankan migration

Dari **SQL Editor** di dashboard Supabase, jalankan berkas berikut secara
berurutan (salin-tempel seluruh isi, jalankan satu per satu):

1. `supabase/migrations/0001_schema.sql` - tabel, index, trigger profil otomatis
2. `supabase/migrations/0002_functions.sql` - fungsi bisnis (RPC security definer)
3. `supabase/migrations/0003_rls.sql` - kebijakan Row Level Security + hak akses RPC
4. `supabase/migrations/0004_seed.sql` - tipe dokumen & pengaturan bawaan
5. `supabase/migrations/0005_fixes.sql` - perbaikan keamanan & RLS (idempotent,
   aman untuk instalasi baru maupun database yang sudah pernah menjalankan
   0001-0004 versi lama)

Alternatif CLI (direkomendasikan untuk tim):

```bash
npm install -D supabase
npx supabase link --project-ref <REF_PROYEK_ANDA>
npx supabase db push
```

### 3.3 Konfigurasi Auth

Di **Authentication > Providers**: aktifkan Email (default).
Di **Authentication > URL Configuration**: isi `Site URL` dengan domain Pages
Anda dan tambahkan domain pratinjau Pages ke daftar Redirect URL.

### 3.4 Buat akun Super Admin pertama

1. Daftarkan akun lewat halaman **Daftar** aplikasi (peran awal: Pelamar).
2. Di SQL Editor, berikan peran admin:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from public.profiles where email = '<EMAIL_ADMIN_ANDA>'
on conflict (user_id, role) do nothing;
```

3. Masuk kembali ke aplikasi - sidebar Super Admin akan muncul.
4. Buat instansi, periode rekrutmen, tahapan seleksi, dan lowongan melalui menu
   administrasi. Akun staf lain dibuat dari menu **Pengguna & Role**.

> Catatan teknis: pembuatan akun staf oleh admin memakai RPC
> `sirek_create_user` yang menulis ke `auth.users`. Bila versi Supabase Anda
> membatasi penulisan langsung ke skema auth, buat akun tersebut melalui
> User Management di dashboard Supabase, lalu tetapkan perannya dari aplikasi.

## 4. Menyiapkan Cloudflare R2 + Worker

```bash
cd workers/r2-api
npm install
npx wrangler login
```

1. **Buat bucket privat** bernama `sirek-documents` (Cloudflare dashboard > R2).
   Jangan aktifkan akses publik.
2. **Buat API token R2** (R2 > Manage API Tokens > Object Read & Write) dan catat
   `Access Key ID` + `Secret Access Key`.
3. Edit `workers/r2-api/wrangler.toml`: isi `account_id` dan `SUPABASE_URL`.
4. Simpan secret (sekali per nilai):

```bash
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put SUPABASE_JWT_SECRET
npx wrangler secret put R2_ACCOUNT_ID
npx wrangler secret put R2_ACCESS_KEY_ID
npx wrangler secret put R2_SECRET_ACCESS_KEY
npx wrangler secret put R2_BUCKET_NAME
```

5. Deploy:

```bash
npx wrangler deploy
```

Catat URL Worker (contoh `https://sirek-r2-api.<subdomain>.workers.dev`) -
ini nilai `VITE_DOC_API_URL`.

## 5. Environment variables frontend

Isi pada Cloudflare Pages (Produksi) atau `.env.local` (lokal):

| Variabel | Nilai | Rahasia? |
|---|---|---|
| `VITE_SUPABASE_URL` | Project URL Supabase | Tidak |
| `VITE_SUPABASE_ANON_KEY` | anon public key | Tidak (dilindungi RLS) |
| `VITE_DOC_API_URL` | URL Worker R2 API | Tidak |

Service Role Key, JWT secret, dan kredensial R2 **tidak pernah** masuk ke
variabel frontend - semuanya hanya sebagai secret Worker.

## 6. Pengembangan lokal dengan backend nyata

```bash
cp .env.example .env.local
# isi ketiga variabel di atas
npm run dev
```

Aplikasi otomatis beralih dari mode demo ke mode Supabase.

## 7. Pemeriksaan pasca-instalasi

- [ ] `npm run typecheck` tanpa galat
- [ ] Registrasi pelamar baru membuat profil + peran Pelamar (trigger `sirek_handle_new_user`)
- [ ] Unggah dokumen berhasil dan berkas terlihat di bucket R2
- [ ] Verifikator dapat menyetujui/menolak dokumen; pelamar menerima notifikasi
- [ ] Entri muncul di **Audit Log** untuk login, unggah, dan verifikasi
- [ ] Percobaan akses `/admin/*` sebagai pelamar dialihkan ke halamannya
