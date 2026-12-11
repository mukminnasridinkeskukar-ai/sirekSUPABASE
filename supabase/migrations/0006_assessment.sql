-- ============================================================
-- SIREK 0006 — Tes skill, wawancara, tes kesehatan, bobot penilaian
-- ============================================================

-- ---------- Instrumen penilaian skill (indikator jsonb per profesi) ----------
create table public.skill_instruments (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  profession_id uuid references public.healthcare_professions(id) on delete set null,
  indicators    jsonb not null default '[]'::jsonb
                check (jsonb_typeof(indicators) = 'array'), -- [{desc, max_score, weight}]
  scale_note    text default 'Skor per indikator 0..max_score',
  is_active     boolean not null default true,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------- Jadwal tes skill ----------
create table public.skill_assessments (
  id          uuid primary key default gen_random_uuid(),
  period_id   uuid not null references public.recruitment_periods(id) on delete cascade,
  unit_id     uuid references public.healthcare_units(id) on delete cascade,
  vacancy_id  uuid references public.job_vacancies(id) on delete cascade,
  instrument_id uuid references public.skill_instruments(id) on delete set null,
  title       text not null,
  location    text,
  scheduled_at timestamptz not null,
  status      text not null default 'draft' check (status in ('draft','aktif','berlangsung','selesai','dibatalkan')),
  is_published boolean not null default false,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index idx_skill_assessments_period on public.skill_assessments(period_id);

-- ---------- Nilai skill per penilai ----------
create table public.skill_scores (
  id             uuid primary key default gen_random_uuid(),
  assessment_id  uuid not null references public.skill_assessments(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  instrument_id  uuid references public.skill_instruments(id) on delete set null,
  assessor_id    uuid not null references public.profiles(id),
  scores         jsonb not null default '[]'::jsonb, -- [{indicator_idx, score}]
  total_score    numeric(5,2) not null default 0 check (total_score between 0 and 100),
  notes          text,
  finalized      boolean not null default false,
  finalized_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (assessment_id, application_id, assessor_id)
);

-- ---------- Bank pertanyaan wawancara ----------
-- Catatan: FK assessment_id ditambahkan setelah interview_assessments dibuat (bawah file ini).
create table public.interview_questions (
  id            uuid primary key default gen_random_uuid(),
  assessment_id uuid,
  profession_id uuid references public.healthcare_professions(id) on delete set null,
  question_text text not null,
  category      text default 'umum',
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

-- ---------- Jadwal wawancara ----------
create table public.interview_assessments (
  id          uuid primary key default gen_random_uuid(),
  period_id   uuid not null references public.recruitment_periods(id) on delete cascade,
  unit_id     uuid references public.healthcare_units(id) on delete cascade,
  vacancy_id  uuid references public.job_vacancies(id) on delete cascade,
  title       text not null,
  location    text,
  scheduled_at timestamptz not null,
  panel_size  int not null default 3 check (panel_size between 1 and 10),
  status      text not null default 'draft' check (status in ('draft','aktif','berlangsung','selesai','dibatalkan')),
  is_published boolean not null default false,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index idx_interview_assessments_period on public.interview_assessments(period_id);

alter table public.interview_questions
  add constraint fk_intq_assessment foreign key (assessment_id)
  references public.interview_assessments(id) on delete cascade;

-- ---------- Nilai wawancara per pewawancara (disimpan terpisah) ----------
create table public.interview_scores (
  id             uuid primary key default gen_random_uuid(),
  assessment_id  uuid not null references public.interview_assessments(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  interviewer_id uuid not null references public.profiles(id),
  scores         jsonb not null default '[]'::jsonb, -- [{indicator, score(0..100), note}]
  total_score    numeric(5,2) not null default 0 check (total_score between 0 and 100),
  recommendation text check (recommendation in ('sangat_rekomendasi','rekomendasi','dipertimbangkan','tidak_rekomendasi')),
  internal_notes text, -- catatan internal: tidak pernah tampil ke peserta (RLS)
  finalized      boolean not null default false,
  finalized_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (assessment_id, application_id, interviewer_id)
);

-- ---------- Jadwal tes kesehatan ----------
create table public.medical_examinations (
  id          uuid primary key default gen_random_uuid(),
  period_id   uuid not null references public.recruitment_periods(id) on delete cascade,
  unit_id     uuid references public.healthcare_units(id) on delete cascade,
  facility    text not null, -- fasilitas kesehatan tempat pemeriksaan
  scheduled_at timestamptz not null,
  officer_name text, -- petugas pemeriksa (ditugaskan)
  status      text not null default 'draft' check (status in ('draft','aktif','selesai','dibatalkan')),
  is_published boolean not null default false,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index idx_medical_period on public.medical_examinations(period_id);

-- ---------- Hasil pemeriksaan kesehatan (data pribadi spesifik: akses ketat) ----------
create table public.medical_results (
  id             uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.medical_examinations(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  examiner_id    uuid references public.profiles(id),
  status         text not null default 'belum_diperiksa'
                 check (status in ('belum_diperiksa','menunggu_hasil','ms','tms','perlu_lanjutan')),
  findings       jsonb not null default '{}'::jsonb, -- data klinis ringkas (terbatas)
  notes_restricted text, -- catatan pemeriksaan terbatas
  doc_key        text, -- surat keterangan sehat (R2)
  verified_by    uuid references public.profiles(id),
  verified_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (examination_id, application_id)
);

-- ---------- Bobot penilaian per periode ----------
create table public.assessment_weights (
  id               uuid primary key default gen_random_uuid(),
  period_id        uuid not null unique references public.recruitment_periods(id) on delete cascade,
  cbt_weight       numeric(5,2) not null default 40 check (cbt_weight between 0 and 100),
  skill_weight     numeric(5,2) not null default 35 check (skill_weight between 0 and 100),
  interview_weight numeric(5,2) not null default 25 check (interview_weight between 0 and 100),
  admin_required   boolean not null default true, -- seleksi administrasi sebagai gate
  medical_required boolean not null default true, -- tes kesehatan sebagai gate
  passing_grade    numeric(5,2) not null default 0 check (passing_grade between 0 and 100),
  tie_break_rule   text not null default 'cbt_then_age'
                   check (tie_break_rule in ('cbt_then_age','cbt_then_interview','cbt_then_skill')),
  updated_by       uuid references public.profiles(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (cbt_weight + skill_weight + interview_weight = 100) -- total bobot wajib 100%
);

create trigger trg_touch_skillinstr before update on public.skill_instruments
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_skillassess before update on public.skill_assessments
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_skillscores before update on public.skill_scores
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_interviewassess before update on public.interview_assessments
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_interviewscores before update on public.interview_scores
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_medical before update on public.medical_examinations
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_medresults before update on public.medical_results
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_weights before update on public.assessment_weights
  for each row execute function public.fn_touch_updated_at();

create trigger trg_audit_skillscores after insert or update or delete on public.skill_scores
  for each row execute function public.fn_audit_row();
create trigger trg_audit_interviewscores after insert or update or delete on public.interview_scores
  for each row execute function public.fn_audit_row();
create trigger trg_audit_medresults after insert or update or delete on public.medical_results
  for each row execute function public.fn_audit_row();
create trigger trg_audit_weights after insert or update or delete on public.assessment_weights
  for each row execute function public.fn_audit_row();
