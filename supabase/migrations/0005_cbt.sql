-- ============================================================
-- SIREK 0005 — CBT: bank soal, sesi ujian, jawaban, hasil
-- ============================================================

-- ---------- Bank soal ----------
create table public.cbt_question_banks (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  period_id     uuid references public.recruitment_periods(id) on delete set null,
  profession_id uuid references public.healthcare_professions(id) on delete set null,
  category      text not null default 'umum'
                check (category in ('umum','teknis','khusus')),
  description   text,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

-- ---------- Soal ----------
create table public.cbt_questions (
  id            uuid primary key default gen_random_uuid(),
  bank_id       uuid not null references public.cbt_question_banks(id) on delete cascade,
  type          text not null default 'pilihan_ganda' check (type in ('pilihan_ganda')),
  question_text text not null,
  image_key     text, -- gambar soal tersimpan di R2
  difficulty    text not null default 'sedang' check (difficulty in ('mudah','sedang','sulit')),
  topic         text,
  weight        numeric(5,2) not null default 1 check (weight > 0),
  explanation   text, -- pembahasan internal (tidak pernah dikirim ke pelamar)
  is_active     boolean not null default true,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index idx_questions_bank on public.cbt_questions(bank_id, is_active);

-- ---------- Pilihan jawaban (kunci: is_correct, tak pernah keluar via RPC) ----------
create table public.cbt_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.cbt_questions(id) on delete cascade,
  option_label char(1) not null check (option_label in ('A','B','C','D','E')),
  option_text text not null,
  image_key   text,
  is_correct  boolean not null default false,
  unique (question_id, option_label)
);
create index idx_options_question on public.cbt_options(question_id);

-- ---------- Sesi ujian ----------
create table public.cbt_exam_sessions (
  id               uuid primary key default gen_random_uuid(),
  period_id        uuid not null references public.recruitment_periods(id) on delete cascade,
  unit_id          uuid references public.healthcare_units(id) on delete cascade,
  vacancy_id       uuid references public.job_vacancies(id) on delete cascade,
  title            text not null,
  start_at         timestamptz not null,
  end_at           timestamptz not null, -- jendela waktu ujian
  duration_minutes int not null check (duration_minutes between 5 and 300),
  question_count   int not null check (question_count between 1 and 200),
  bank_ids         uuid[] not null default '{}', -- kumpulan bank soal
  token            text not null, -- token ujian
  shuffle_questions boolean not null default true,
  shuffle_answers  boolean not null default true,
  passing_grade    numeric(5,2) not null default 0 check (passing_grade between 0 and 100),
  status           text not null default 'draft'
                   check (status in ('draft','aktif','berlangsung','selesai','dibatalkan')),
  is_published     boolean not null default false,
  created_by       uuid references public.profiles(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (end_at > start_at)
);
create index idx_cbt_sessions_period on public.cbt_exam_sessions(period_id, status);

-- ---------- Percobaan ujian peserta ----------
create table public.cbt_attempts (
  id               uuid primary key default gen_random_uuid(),
  session_id       uuid not null references public.cbt_exam_sessions(id) on delete cascade,
  application_id   uuid not null references public.applications(id) on delete cascade,
  applicant_user_id uuid not null references public.profiles(id) on delete cascade,
  attempt_no       int not null default 1 check (attempt_no between 1 and 3),
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  status           text not null default 'berlangsung'
                   check (status in ('berlangsung','selesai','timeout','dibatalkan')),
  last_activity_at timestamptz not null default now(),
  unique (session_id, application_id, attempt_no)
);
create index idx_attempts_user on public.cbt_attempts(applicant_user_id);

-- ---------- Daftar soal yang diujikan per percobaan (urutan tetap untuk pemulihan sesi) ----------
create table public.cbt_attempt_questions (
  attempt_id  uuid not null references public.cbt_attempts(id) on delete cascade,
  question_id uuid not null references public.cbt_questions(id) on delete restrict,
  order_no    int not null,
  primary key (attempt_id, question_id)
);
create index idx_attemptq_question on public.cbt_attempt_questions(question_id);

-- ---------- Jawaban (autosave upsert idempoten) ----------
create table public.cbt_answers (
  id          uuid primary key default gen_random_uuid(),
  attempt_id  uuid not null references public.cbt_attempts(id) on delete cascade,
  question_id uuid not null references public.cbt_questions(id) on delete cascade,
  option_id   uuid references public.cbt_options(id) on delete set null,
  is_flagged  boolean not null default false,
  answered_at timestamptz not null default now(),
  unique (attempt_id, question_id) -- mencegah jawaban ganda
);
create index idx_answers_attempt on public.cbt_answers(attempt_id);

-- ---------- Hasil ----------
create table public.cbt_results (
  id             uuid primary key default gen_random_uuid(),
  attempt_id     uuid not null unique references public.cbt_attempts(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  session_id     uuid not null references public.cbt_exam_sessions(id) on delete cascade,
  applicant_user_id uuid not null references public.profiles(id) on delete cascade,
  question_count int not null,
  correct_count  int not null default 0,
  wrong_count    int not null default 0,
  blank_count    int not null default 0,
  score          numeric(5,2) not null check (score between 0 and 100),
  is_passed      boolean,
  ranking        int,
  graded_at      timestamptz not null default now(),
  published_at   timestamptz -- diisi saat admin menerbitkan hasil
);
create index idx_cbtresults_application on public.cbt_results(application_id);
create index idx_cbtresults_session on public.cbt_results(session_id);

create trigger trg_touch_banks before update on public.cbt_question_banks
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_questions before update on public.cbt_questions
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_sessions before update on public.cbt_exam_sessions
  for each row execute function public.fn_touch_updated_at();

create trigger trg_audit_questions after insert or update or delete on public.cbt_questions
  for each row execute function public.fn_audit_row();
create trigger trg_audit_options after insert or update or delete on public.cbt_options
  for each row execute function public.fn_audit_row();
create trigger trg_audit_sessions after insert or update or delete on public.cbt_exam_sessions
  for each row execute function public.fn_audit_row();
