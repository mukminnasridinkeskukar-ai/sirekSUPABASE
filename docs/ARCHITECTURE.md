# SIREK — Arsitektur

## 1. Gambaran

SIREK adalah aplikasi web yang seluruh logika bisnisnya berada di dua tempat aman:
**database Supabase (PostgreSQL + RLS + fungsi)** dan **Cloudflare Worker (proxy R2)**.
Frontend adalah SPA statis yang hanya menjadi antarmuka — tidak menyimpan state penting
dan tidak pernah memegang secret.

```
                    ┌────────────────────┐
   Pelamar/Tim/     │  Cloudflare Pages  │   SPA statis (public/)
   Superadmin ────▶ │  (frontend statis) │   hash routing, tanpa build
                    └─────┬───────┬──────┘
              data/API    │       │  dokumen
                    ┌─────▼───┐ ┌─▼─────────────┐
                    │ Supabase│ │ CF Worker     │────▶ R2 bucket privat
                    │ Postgres│ │ (verify JWT,  │     (applications/{id}/docs/…)
                    │ Auth+RLS│ │  validasi,    │
                    │ fungsi  │ │  signed URL)  │
                    └─────────┘ └───────────────┘
```

## 2. Prinsip Single Source of Truth

| Data | Sumber | Catatan |
|---|---|---|
| Data relasional (profil, lamaran, nilai, keputusan) | Supabase PostgreSQL | metadata dokumen juga di sini |
| Isi dokumen | Cloudflare R2 (privat) | Supabase hanya menyimpan `object_key` |
| Kode | GitHub | sumber commit tunggal |
| Hosting | Cloudflare Pages | deploy otomatis dari GitHub |

Tidak ada duplikasi penyimpanan data; `localStorage` tidak digunakan sebagai database
(maksimal hanya token sesi CBT sementara `sirek-cbt-token` selama ujian berlangsung, bukan data).

## 3. Frontend

- **Teknologi**: HTML/CSS/JS murni, tanpa build step → deployable langsung sebagai folder statis.
- **Modul**: `utils.js` (escape/format/ekspor), `store.js` (data layer dua backend),
  `ui.js` (tabel/paginasi/modal/toast/grafik SVG), `router.js` (hash router + guard peran),
  `app.js` (shell + notifikasi), `auth.js` (sesi & peran).
- **Store dua backend**: `SupabaseBackend` (supabase-js via CDN UMD) dan `DemoBackend`
  (dataset contoh in-memory, berlabel "MODE DEMO"). Seluruh view memanggil `DB.*` —
  logika produksi dan pratinjau tidak berbeda kode.
- **Keamanan frontend**: semua data dinamis di-escape (`U.esc`) sebelum render (XSS);
  tidak ada eval; kunci jawaban CBT tidak pernah diterima dari server.

## 4. Database (Supabase)

- 46 tabel (lihat `DATABASE.md`), semua dengan RLS aktif (default deny).
- Fungsi bisnis SECURITY DEFINER: guard transisi status, RPC CBT
  (`start_cbt_attempt`, `save_cbt_answer`, `finish_cbt_attempt`), penilaian
  (`fn_grade_cbt`), rekapitulasi (`recompute_final_scores`), finalisasi
  (`finalize_period_results`, `apply_period_recommendations`, `publish_period_decisions`),
  notifikasi otomatis (trigger), audit row-level (`fn_audit_row`).
- `audit_logs` & `activity_logs` append-only: tidak ada policy update/delete untuk siapa pun.

## 5. Cloudflare Worker (dokumen R2)

- Endpoint: `POST /upload`, `GET /download/:docId`, `DELETE /delete/:docId`.
- Verifikasi JWT Supabase (HS256) server-side sebelum operasi apa pun.
- Upload: validasi kepemilikan lamaran, tipe file sesuai `document_types.allowed_mime`,
  ukuran sesuai `max_size_mb`; object key terstruktur & unik
  `applications/{application_id}/docs/{docTypeCode}/{uuid}.{ext}`; checksum SHA-256.
- Download: otorisasi (pemilik / recruiter berpenugasan / superadmin) → presigned GET 300 detik.
- Secret: `SUPABASE_JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, kredensial R2 — hanya
  di Worker (wrangler secret), tidak pernah di frontend.

## 6. Alur data utama

### Pendaftaran
1. Pelamar mengisi identitas/pendidikan/STR → tabel milik sendiri (RLS `user_id`).
2. Unggah dokumen: file → Worker → R2; metadata row → `application_documents`
   (guard memvalidasi mime/ukuran/struktur key di database juga — defense in depth).
3. Kirim lamaran → guard menvalidasi jendela periode & kelengkapan NIK.

### Verifikasi
1. Recruiter (dengan penugasan unit/periode) membuka lamaran → checklist per dokumen.
2. Penetapan MS/TMS/Perlu Perbaikan → trigger memperbarui `applications.status`,
   membuat `selection_participants` tahap administrasi, menulis `verification_logs`,
   dan mengirim notifikasi ke peserta. Peserta TMS terkunci dari tahap berikutnya
   (guard transisi + aturan gate pada rekapitulasi).

### CBT
1. Superadmin membuat bank soal + sesi (token, durasi, jumlah soal, pengacakan, passing grade).
2. `start_cbt_attempt` (SECURITY DEFINER) memvalidasi: sesi aktif & terbit, jendela waktu,
   token, lamaran MS, dan mengambil sampel soal acak ke `cbt_attempt_questions`
   (urutan tetap untuk pemulihan sesi). Payload hanya berisi teks soal + opsi — tanpa `is_correct`.
3. `save_cbt_answer` upsert idempoten (unique attempt+question) — autosave aman, anti duplikat.
4. Waktu habis → otomatis dinilai (status `timeout`); `finish_cbt_attempt` → `fn_grade_cbt`
   menghitung skor berbobot (0–100), status kelulusan terhadap passing grade, statistik B/S/K.

### Rekapitulasi & hasil akhir
1. `assessment_weights` per periode (CHECK total = 100, gate administrasi/kesehatan, tie-break).
2. `recompute_final_scores`: gate → skor tahap → nilai akhir (rumus berbobot) → ranking
   per formasi dengan tie-break → rekomendasi kuota (lulus/cadangan/tidak lulus).
   Peserta yang gagal gate tetap tampil dengan status `belum_dinilai` + alasan gate (transparan,
   tidak pernah diusulkan lulus).
3. `finalize_period_results` mengunci ranking; `apply_period_recommendations` membuat
   `final_decisions` resmi dengan alasan; `publish_period_decisions` menerbitkan + notifikasi.
4. Semua tahap terekam `audit_logs` dan `activity_logs`.

## 7. Keputusan desain penting

1. **Tanpa build step** — mengurangi kegagalan deployment & memudahkan audit kode oleh instansi.
2. **Metadata-vs-file dipisah** — database kecil & cepat; file besar di R2 (biaya efisien).
3. **Gate vs komponen nilai** — administrasi & kesehatan sebagai gerbang kelayakan; CBT/skill/
   wawancara sebagai komponen numerik sesuai spesifikasi.
4. **Penilaian per-penilai** — `skill_scores`/`interview_scores` disimpan terpisah per penilai,
   agregasi rata-rata hanya atas nilai yang difinalisasi.
5. **Rekomendasi ≠ keputusan** — sistem hanya merekomendasikan; penetapan resmi selalu butuh
   tindakan superadmin dengan alasan, terekam audit.
6. **Demo berlabel** — memungkinkan pratinjau penuh tanpa kredensial, tanpa risiko dianggap data nyata.
