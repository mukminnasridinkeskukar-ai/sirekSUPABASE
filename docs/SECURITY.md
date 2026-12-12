# SIREK v2 — Keamanan & Perlindungan Data

## 1. Model ancaman utama

| Ancaman | Mitigasi |
|---|---|
| Akses data lintas pelamar | RLS ketat per baris; seluruh kueri pribadi melewati filter `applicant_user_id`/kepemilikan; diuji otomatis |
| Verifikator mengakses unit lain | `has_recruiter_access(unit, periode, tahap)` pada setiap policy; NULL hanya untuk penugasan eksplisit |
| Kebocoran kunci jawaban CBT | `is_correct` hanya dibaca superadmin; peserta menerima soal lewat RPC SECURITY DEFINER yang menyaring kolom; diuji (payload tanpa `is_correct`) |
| Manipulasi nilai dari frontend | Tulis nilai hanya via RLS (penilai sendiri) + guard finalisasi; rekap/finalisasi = RPC admin-only |
| Perubahan data tanpa jejak | Trigger `fn_audit_row` pada 20+ tabel (nilai lama & baru, pengguna, waktu); audit_logs append-only tanpa policy tulis |
| Dokumen bocor publik | Bucket R2 privat; akses hanya via Worker: verifikasi JWT + otorisasi per dokumen; signed URL 300 detik |
| Upload berbahaya | Validasi ganda (Worker + guard database): mime whitelist per jenis dokumen, ukuran maks, struktur object key, checksum SHA-256 |
| Credential bocor | Service role/JWT secret/kredensial R2 hanya di Worker & Supabase (server); frontend hanya anon key; build menolak placeholder |
| Brute force login | Supabase Auth rate limiting bawaan + kebijakan kata sandi; rekomendasi tambahan di §5 |
| Data kesehatan tersebar | `medical_results` hanya pemeriksa/peserta/admin; tim umum hanya `gate_status` ringkas di `selection_participants` |
| SQL injection | seluruh akses via supabase-js (PostgREST, parameterized); fungsi PL/pgSQL tanpa string concatenation input pengguna |
| XSS | semua render lewat `U.esc()`; tanpa `innerHTML` untuk input pengguna yang tidak di-escape |

## 2. Matriks RLS (ringkasan; detail di `0009_rls.sql`)

| Tabel | Anon | Pelamar | Rekrutmen (berpenugasan) | Superadmin |
|---|---|---|---|---|
| periode/unit/profesi/lowongan/persyaratan/jenis dokumen | baca publik (non-draft) | baca | baca | penuh |
| applicants, pendidikan/pengalaman/sertifikasi | — | milik sendiri | baca unit yang ditugaskan | penuh |
| applications | — | milik sendiri (+transisi terbatas) | baca unit; ubah status terbatas | penuh |
| application_documents | — | CRUD milik sendiri (draft/need_fix) | baca + ubah status dokumen | penuh |
| verification_results/logs | — | baca milik sendiri | baca+tulis tahap administrasi | penuh |
| selection_schedules/participants | baca jadwal terbit | baca milik sendiri | baca+tulis sesuai tahap | penuh |
| cbt_questions/options/banks | — | **tidak ada akses** | bank: baca saja | penuh |
| cbt_exam_sessions | — | **tidak ada akses** (via RPC) | baca sesi unit | penuh |
| cbt_attempts/answers | — | milik sendiri (aktif) | baca | penuh |
| cbt_results | — | baca setelah `published_at` | baca unit | penuh |
| skill/interview scores | — | **tidak ada** (baca via rekap) | penilai: tulis milik sendiri; baca unit | penuh |
| medical_results | — | baca milik sendiri | **hanya** penugasan tahap kesehatan | penuh |
| final_rankings/decisions | — | baca setelah publikasi | baca unit | penuh |
| audit_logs / activity_logs | — | — | — | baca saja (insert via trigger/RPC definer) |
| notifications | — | milik sendiri (tandai terbaca) | — | penuh |

## 3. Hasil pengujian keamanan (nyata, terdokumentasi)

Suite `tests/pg/run-tests.mjs` (73 PASS) membuktikan, antara lain:
- anon ditolak membuat lamaran (RLS violation); draft periode tersembunyi dari publik;
- pelamar B tidak melihat dokumen/lamaran/verifikasi pelamar A;
- verifikator unit A ditolak (42501) memverifikasi lamaran unit B;
- penilai lintas unit ditolak menyimpan `skill_scores`;
- tim rekrutmen unit lain **tidak melihat data kesehatan**;
- pelamar tidak dapat membaca tabel sesi CBT (token aman) maupun kunci jawaban;
- catatan internal wawancara tidak terbaca pelamar;
- audit_logs tidak bisa diubah/dihapus (0 baris terdampak, data utuh);
- pelamar tidak dapat menetapkan MS sendiri; transisi ilegal ditolak guard.

Suite worker (16 PASS): token hilang/expired/salah → 401; upload lamaran orang lain → 403;
mime tidak diizinkan → 415; non-pemilik download → 403; recruiter berpenugasan & superadmin
diizinkan; signed URL berisi `X-Amz-Signature` & `X-Amz-Expires=300`.

## 4. Perlindungan data pribadi spesifik (UU PDP alignment)

- Data kesehatan: minimalisasi (`findings` terbatas, catatan terpisah), akses berbasis peran,
  tidak pernah masuk pengumuman publik.
- NIK & dokumen identitas: tidak pernah tampil di halaman publik; pengumuman publik hanya
  nama/keputusan yang diterbitkan resmi.
- Hak subjek data: pelamar melihat status seluruh datanya, dapat mengajukan sanggahan
  (`selection_appeals`), riwayat dokumen & verifikasi terekam.
- Retensi: periode `diarsipkan` tidak lagi tampil publik; penghapusan data mengikuti kebijakan
  instansi (lihat OPERATIONS.md § retensi).

## 5. Rekomendasi pengerasan tambahan (opsional, pasca-deploy)

1. Aktifkan **MFA** untuk seluruh akun superadmin (Supabase Auth → MFA).
2. Batasi sign-up dengan **email domain tertentu** bila kebijakan instansi menghendaki.
3. Tambahkan rate limit pada Worker (Cloudflare WAF rules, mis. 30 req/menit/IP untuk /upload).
4. Aktifkan **Cloudflare Turnstile** pada halaman registrasi untuk menahan bot.
5. Kunci tabel sensitif tambahan dengan `FORCE ROW LEVEL SECURITY` jika ada akses non-owner
   ke database langsung.
6. Aktifkan PITR (Point-in-Time Recovery) Supabase pada paket berbayar untuk RPO lebih kecil.

## 6. Manajemen secret

| Secret | Lokasi | Catatan |
|---|---|---|
| SUPABASE_ANON_KEY | Pages env → config.js | aman untuk publik (RLS yang menjaga) |
| SUPABASE_SERVICE_ROLE_KEY | Worker secret only | **jangan** pernah di frontend |
| SUPABASE_JWT_SECRET | Worker secret only | verifikasi token pengguna |
| R2_ACCESS_KEY_ID / SECRET | Worker secret only | token terbatas bucket |
