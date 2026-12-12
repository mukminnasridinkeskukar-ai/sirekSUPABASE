# SIREK v2 — Dokumentasi Database (Supabase PostgreSQL)

Sumber: `database/schema.sql` (struktur + fungsi) · `database/policies.sql` (RLS) · `database/seed.sql` (referensi).
Seluruh isi diwarisi dari migrasi v1 yang **teruji 73/73 asersi** (tests/pg) — konsolidasi diverifikasi ulang.

## Urutan eksekusi (wajib)
1. `schema.sql` — tabel, constraint, trigger, fungsi (termasuk helper peran & fungsi bisnis).
2. `policies.sql` — RLS (butuh tabel & fungsi helper sudah ada).
3. `seed.sql` — data referensi.

Alasan urutan: Postgres memvalidasi body fungsi `LANGUAGE SQL` saat CREATE, sehingga helper
(`is_admin` dll.) dibuat setelah tabel; RLS mereferensikan helper.

## Daftar 47 tabel (≥ 37 yang diminta spesifikasi)

**Identitas & akses**: `roles`, `profiles`, `user_roles`, `recruiter_assignments`
**Organisasi & formasi**: `recruitment_periods`, `healthcare_units`, `healthcare_professions`,
`job_vacancies`, `vacancy_requirements`, `document_types`
**Pelamar & lamaran**: `applicants`, `applicant_educations`, `applicant_experiences`,
`applicant_certifications`, `applications`, `application_documents`
**Verifikasi**: `verification_results`, `verification_logs`
**Seleksi**: `selection_stages`, `selection_schedules`, `selection_participants`
**CBT**: `cbt_question_banks`, `cbt_questions`, `cbt_options`, `cbt_exam_sessions`,
`cbt_attempts`, `cbt_attempt_questions`, `cbt_answers`, `cbt_results`
**Penilaian**: `skill_instruments`, `skill_assessments`, `skill_scores`,
`interview_questions`, `interview_assessments`, `interview_scores`,
`medical_examinations`, `medical_results`, `assessment_weights`
**Hasil akhir & administrasi**: `final_rankings`, `final_decisions`, `selection_appeals`,
`berita_acara`, `announcements`, `notifications`, `activity_logs`, `audit_logs`, `system_settings`

## Fungsi bisnis utama (di schema.sql)

| Fungsi | Peran | Keterangan |
|---|---|---|
| `fn_application_guard` | trigger | validasi lowongan aktif, periode disalin dari lowongan, transisi status (pelamar hanya draft→submitted, need_fix→submitted, batal), submit hanya saat periode dibuka + NIK terisi |
| `fn_appdoc_guard` | trigger | mime dalam whitelist jenis dokumen, ukuran ≤ maks, object key wajib `applications/{id}/docs/{tipe}/{uuid}.ekst`, versi naik saat unggah ulang |
| `fn_verification_guard` / `fn_verification_after` | trigger | transisi verifikasi baku; MS/TMS → status lamaran + peserta tahap + log + notifikasi peserta |
| `fn_score_guard` | trigger | nilai terfinalisasi terkunci (kecuali superadmin) |
| `fn_medical_guard/after` | trigger | verifikasi hasil, gate peserta, notifikasi |
| `fn_notification_guard` | trigger | pengguna hanya boleh menandai notifikasi terbaca |
| `start_cbt_attempt` | RPC peserta | validasi sesi terbit/jendela waktu/token/lamaran MS; sampling soal acak ke `cbt_attempt_questions` (urutan tetap → pemulihan sesi); mengembalikan soal TANPA kunci jawaban |
| `save_cbt_answer` | RPC peserta | upsert idempoten (unique attempt+soal) — autosave aman, validasi soal & opsi, timeout otomatis |
| `finish_cbt_attempt` + `fn_grade_cbt` | RPC | skor berbobot 0–100, statistik benar/salah/kosong, kelulusan vs passing grade |
| `recompute_final_scores` | RPC admin | gerbang administrasi/kesehatan → skor tahap → nilai akhir (bobot, total wajib 100) → ranking per formasi dengan tie-break → rekomendasi kuota (lulus/cadangan/tidak lulus); peserta gagal gerbang tampil `belum_dinilai` dan tidak pernah diusulkan lulus |
| `finalize_period_results` | RPC admin | mengunci ranking |
| `apply_period_recommendations` | RPC admin | keputusan resmi + alasan wajib |
| `publish_period_decisions` / `publish_cbt_results` | RPC admin | publikasi + notifikasi peserta |
| `fn_handle_new_user` | trigger auth | profil + peran applicant otomatis untuk setiap pengguna baru |
| `fn_audit_row` | trigger | audit append-only (nilai lama & baru) pada 20+ tabel sensitif |
| `log_activity` | RPC | log aktivitas pengguna |

## Constraint kunci
- NIK `^[0-9]{16}$` unik; bobot CBT+Praktik+Wawancara = 100; skor 0–100; ukuran file; status terbatas CHECK.
- Unik: user+role; pelamar+lowongan; lamaran+jenis dokumen; attempt+soal (anti duplikat autosave); sesi+lamaran+percobaan; nomor berita acara.
- `deleted_at` (soft delete) pada periode/unit/lowongan/bank soal/berita acara — tanpa penghapusan data otomatis.

## ERD
Diagram relasi lengkap: `docs/DATABASE.md` versi v1 tetap akurat untuk v2
(nama tabel & relasi identik; lihat folder `sirek/docs/` proyek sebelumnya) — atau
deretkan dari daftar di atas mengikuti FK yang tercantum di schema.sql.
