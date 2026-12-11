# SIREK — Database (Supabase PostgreSQL)

Migrasi berversi di `supabase/migrations/` (urut abjad = urut eksekusi):

| File | Isi |
|---|---|
| `0002_core.sql` | fungsi trigger umum, peran, profil, penugasan, periode, unit, profesi, lowongan, persyaratan, jenis dokumen |
| `0003_applicants.sql` | pelamar, pendidikan, pengalaman, sertifikasi, lamaran, dokumen, verifikasi |
| `0004_selection.sql` | tahapan seleksi, jadwal, peserta |
| `0005_cbt.sql` | bank soal, soal, opsi, sesi, percobaan, daftar soal ujian, jawaban, hasil |
| `0006_assessment.sql` | instrumen & nilai tes skill, wawancara, tes kesehatan, bobot penilaian |
| `0007_finalization.sql` | ranking akhir, keputusan, sanggahan, berita acara |
| `0008_logs_settings.sql` | pengumuman, notifikasi, log aktivitas, audit log, settings, trigger profil baru |
| `0008b_helpers.sql` | fungsi peran (`is_admin`, `has_recruiter_access`, …) — dibuat setelah tabel (validasi SQL) |
| `0009_rls.sql` | Row Level Security penuh untuk seluruh tabel |
| `0010_functions.sql` | guard transisi, RPC CBT, grading, rekapitulasi, finalisasi, notifikasi |
| `0011_seed.sql` | data referensi (peran, tahapan, jenis dokumen, profesi umum, settings) — bukan data pelamar fiktif |

## ERD (ringkas)

```mermaid
erDiagram
  auth_users ||--o| profiles : "id"
  profiles ||--o{ user_roles : "user_id"
  roles ||--o{ user_roles : "role_id"
  profiles ||--o{ recruiter_assignments : "user_id"
  recruitment_periods ||--o{ recruiter_assignments : "period_id"
  healthcare_units ||--o{ recruiter_assignments : "unit_id"

  recruitment_periods ||--o{ job_vacancies : "period_id"
  healthcare_units ||--o{ job_vacancies : "unit_id"
  healthcare_professions ||--o{ job_vacancies : "profession_id"
  job_vacancies ||--o{ vacancy_requirements : "vacancy_id"

  profiles ||--|| applicants : "user_id"
  applicants ||--o{ applicant_educations : "applicant_id"
  applicants ||--o{ applicant_experiences : "applicant_id"
  applicants ||--o{ applicant_certifications : "applicant_id"
  applicants ||--o{ applications : "applicant_id"
  job_vacancies ||--o{ applications : "vacancy_id"
  recruitment_periods ||--o{ applications : "period_id"
  applications ||--o{ application_documents : "application_id"
  document_types ||--o{ application_documents : "document_type_id"
  applications ||--|| verification_results : "application_id"
  verification_results ||--o{ verification_logs : "verification_id"

  applications ||--o{ selection_participants : "application_id"
  selection_stages ||--o{ selection_participants : "stage_id"
  selection_schedules ||--o{ selection_participants : "schedule_id"
  recruitment_periods ||--o{ selection_schedules : "period_id"

  recruitment_periods ||--o{ cbt_exam_sessions : "period_id"
  cbt_question_banks ||--o{ cbt_questions : "bank_id"
  cbt_questions ||--o{ cbt_options : "question_id"
  cbt_exam_sessions ||--o{ cbt_attempts : "session_id"
  applications ||--o{ cbt_attempts : "application_id"
  cbt_attempts ||--o{ cbt_attempt_questions : "attempt_id"
  cbt_attempts ||--o{ cbt_answers : "attempt_id"
  cbt_questions ||--o{ cbt_answers : "question_id"
  cbt_options ||--o{ cbt_answers : "option_id"
  cbt_attempts ||--|| cbt_results : "attempt_id"

  recruitment_periods ||--o{ skill_assessments : "period_id"
  skill_instruments ||--o{ skill_scores : "instrument_id"
  skill_assessments ||--o{ skill_scores : "assessment_id"
  applications ||--o{ skill_scores : "application_id"

  recruitment_periods ||--o{ interview_assessments : "period_id"
  interview_assessments ||--o{ interview_scores : "assessment_id"
  applications ||--o{ interview_scores : "application_id"

  recruitment_periods ||--o{ medical_examinations : "period_id"
  medical_examinations ||--o{ medical_results : "examination_id"
  applications ||--o{ medical_results : "application_id"

  recruitment_periods ||--|| assessment_weights : "period_id"
  recruitment_periods ||--o{ final_rankings : "period_id"
  applications ||--|| final_rankings : "application_id"
  applications ||--|| final_decisions : "application_id"
  applications ||--o{ selection_appeals : "application_id"

  recruitment_periods ||--o{ berita_acara : "period_id"
  recruitment_periods ||--o{ announcements : "period_id"
  profiles ||--o{ notifications : "user_id"
```

## Kamus tabel utama (46 tabel)

**Identitas & akses**
- `roles` — applicant/recruiter/superadmin (CHECK).
- `profiles` — 1:1 `auth.users`; `is_active` untuk penonaktifan akun.
- `user_roles` — unik (user, role); ditambahkan superadmin.
- `recruiter_assignments` — penugasan unit/periode/tahap; NULL = "semua".

**Organisasi & lowongan**
- `recruitment_periods` — status draft→diarsipkan (CHECK), jendela `open_at/close_at` (CHECK close>open).
- `healthcare_units`, `healthcare_professions` (`requires_str`).
- `job_vacancies` — unik (periode, unit, profesi, formasi); kuota + cadangan.
- `vacancy_requirements` — tipe terstruktur + `config` jsonb.
- `document_types` — kode, batas ukuran, `allowed_mime[]`.

**Pelamar & lamaran**
- `applicants` — NIK 16 digit unik (CHECK regex).
- `applicant_educations/experiences/certifications`.
- `applications` — `applicant_user_id` disinkron trigger; status dengan CHECK; unik (pelamar, lowongan).
- `application_documents` — metadata R2: `object_key` unik & terstruktur (divalidasi guard), versi, checksum, status per dokumen.

**Verifikasi**
- `verification_results` — status menunggu→MS/TMS/perlu perbaikan; `locked`.
- `verification_logs` — append-only riwayat tindakan verifikator.

**Seleksi**
- `selection_stages` (5 tahap), `selection_schedules` (publikasi terkontrol), `selection_participants` (unik per lamaran+tahap; `gate_status` ringkas untuk tim umum).

**CBT**
- `cbt_question_banks/cbt_questions/cbt_options` (`is_correct` hanya dibaca superadmin),
- `cbt_exam_sessions` (token, durasi, jumlah soal, `bank_ids[]`, pengacakan, passing grade),
- `cbt_attempts` (unik sesi+lamaran+percobaan), `cbt_attempt_questions` (urutan tetap → pemulihan sesi),
- `cbt_answers` (unik attempt+soal → anti duplikat autosave), `cbt_results` (skor berbobot 0–100, B/S/K, kelulusan, publikasi).

**Penilaian**
- `skill_instruments` (indikator jsonb), `skill_assessments`, `skill_scores` (per penilai, finalisasi terkunci).
- `interview_questions`, `interview_assessments`, `interview_scores` (`internal_notes` tidak pernah tampil ke peserta).
- `medical_examinations`, `medical_results` (status kelayakan; detail klinis hanya pemeriksa + peserta + admin).
- `assessment_weights` — CHECK total bobot = 100; gate wajib; tie-break.

**Hasil akhir & administrasi**
- `final_rankings` (skor, rank per formasi, rekomendasi kuota, `is_locked`),
- `final_decisions` (keputusan resmi + alasan wajib + publikasi),
- `selection_appeals`, `berita_acara` (nomor unik; berkas opsional di R2),
- `announcements`, `notifications`, `activity_logs` & `audit_logs` (append-only), `system_settings`.

## Integritas & otomatisasi

- **Trigger**: `updated_at` semua tabel; audit row-level pada 20+ tabel sensitif;
  sinkronisasi `applicant_user_id`; guard transisi status lamaran & verifikasi;
  guard dokumen (mime/ukuran/struktur key/versi); guard nilai terfinalisasi;
  guard notifikasi (hanya tanda terbaca); notifikasi otomatis (verifikasi, jadwal, hasil CBT, hasil akhir, tes kesehatan).
- **CHECK constraint penting**: NIK 16 digit, bobot = 100, rentang skor 0–100, ukuran file, status enum.
- **Transaksi**: RPC CBT & rekapitulasi berjalan atomik (satu statement/transaction).
- **Soft delete**: `deleted_at` pada periode, unit, lowongan, bank soal, berita acara.
- **Index**: kolom filter/join utama (period, unit, applicant, attempt, entity audit, dsb.).

## Backup & restore

Lihat `OPERATIONS.md` (pg_dump berkala + ekspor JSON dari UI untuk data inti).
