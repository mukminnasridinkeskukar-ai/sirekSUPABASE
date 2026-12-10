-- ============================================================
-- SIREK - MIGRATION 0001: STRUKTUR DATABASE
-- Sistem Rekrutmen Kesehatan (Supabase PostgreSQL)
-- Konvensi: uuid PK, foreign key, index pada kolom pencarian,
-- timestamp timestamptz, constraint integritas.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- Identitas & peran ----------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text not null default '',
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('applicant','verifier','examiner','interviewer','head','admin')),
  primary key (user_id, role)
);

create table public.applicant_data (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  nik text not null default '',
  place_of_birth text not null default '',
  date_of_birth date,
  gender text not null default 'L' check (gender in ('L','P')),
  religion text not null default '',
  marital_status text not null default '',
  address text not null default '',
  city text not null default '',
  province text not null default '',
  education text not null default '',
  university text not null default '',
  major text not null default '',
  graduation_year integer,
  gpa numeric(4,2),
  str_number text,
  str_expiry date,
  work_experience_years integer not null default 0,
  current_employer text
);

-- ---------- Master data ----------

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  type text not null default 'Dinas',
  address text not null default '',
  phone text,
  created_at timestamptz not null default now()
);

create table public.recruitment_periods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date date not null,
  end_date date not null,
  objection_deadline date not null,
  status text not null default 'draft' check (status in ('draft','active','closed','archived')),
  created_at timestamptz not null default now(),
  constraint period_dates_check check (end_date >= start_date)
);

create table public.selection_stages (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.recruitment_periods(id) on delete cascade,
  order_num integer not null,
  code text not null default '',
  name text not null,
  enabled boolean not null default true,
  weight numeric(5,2) not null default 0 check (weight between 0 and 100),
  unique (period_id, order_num)
);

create table public.job_vacancies (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text not null default '',
  institution_id uuid not null references public.institutions(id),
  period_id uuid not null references public.recruitment_periods(id),
  assignment_type text not null default 'umum' check (assignment_type in ('umum','pkd')),
  quota integer not null check (quota > 0),
  requires_str boolean not null default false,
  requires_pkd boolean not null default false,
  education_level text not null default '',
  status text not null default 'draft' check (status in ('draft','open','closed')),
  open_date date not null,
  close_date date not null,
  created_at timestamptz not null default now(),
  constraint vacancy_dates_check check (close_date >= open_date)
);

-- ---------- Pendaftaran & dokumen ----------

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  registration_number text not null unique,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  vacancy_id uuid not null references public.job_vacancies(id),
  institution_id uuid not null references public.institutions(id),
  period_id uuid not null references public.recruitment_periods(id),
  stage text not null default 'registration' check (stage in (
    'registration','verification','objection','cbt','health','interview','recap','approval','published')),
  stage_status text not null default 'in_review' check (stage_status in ('pending','in_review','fix_required','passed','failed')),
  overall_status text not null default 'in_process' check (overall_status in ('in_process','passed','failed','published')),
  assigned_verifier_id uuid references public.profiles(id),
  final_score numeric(5,2),
  rank integer,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (applicant_id, vacancy_id)
);

create table public.document_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  required boolean not null default true,
  max_size_mb numeric(6,2) not null default 2,
  allowed_mimes text[] not null default '{application/pdf}',
  description text not null default ''
);

create table public.application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  type_id uuid not null references public.document_types(id),
  object_key text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  status text not null default 'uploaded' check (status in ('uploaded','verified','rejected','fix_required')),
  notes text,
  uploaded_at timestamptz not null default now(),
  verified_at timestamptz,
  verified_by uuid references public.profiles(id)
);

create table public.document_verifications (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.application_documents(id) on delete cascade,
  verifier_id uuid not null references public.profiles(id),
  action text not null check (action in ('verified','rejected','fix_required')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- Sanggah ----------

create table public.objections (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  stage text not null default 'verification',
  subject text not null,
  message text not null,
  status text not null default 'submitted' check (status in ('submitted','in_review','accepted','rejected')),
  assigned_to uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create table public.objection_responses (
  id uuid primary key default gen_random_uuid(),
  objection_id uuid not null references public.objections(id) on delete cascade,
  responder_id uuid not null references public.profiles(id),
  message text not null,
  created_at timestamptz not null default now()
);

-- ---------- Bank soal & CBT ----------

create table public.exam_question_banks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  subject text not null default '',
  description text not null default '',
  status text not null default 'draft' check (status in ('draft','active','archived')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  bank_id uuid not null references public.exam_question_banks(id) on delete cascade,
  type text not null default 'multiple_choice' check (type in ('multiple_choice','essay','true_false')),
  text text not null,
  options text[] not null default '{}',
  answer_key text not null default '',
  score numeric(5,2) not null default 10 check (score > 0),
  difficulty text not null default 'easy' check (difficulty in ('easy','medium','hard')),
  created_at timestamptz not null default now()
);

create table public.exam_schedules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  period_id uuid not null references public.recruitment_periods(id),
  bank_id uuid not null references public.exam_question_banks(id),
  vacancy_id uuid not null references public.job_vacancies(id),
  start_at timestamptz not null,
  end_at timestamptz not null,
  duration_minutes integer not null default 120 check (duration_minutes > 0),
  location text not null default '',
  quota integer not null default 50 check (quota > 0),
  status text not null default 'scheduled' check (status in ('draft','scheduled','ongoing','completed')),
  created_at timestamptz not null default now(),
  constraint exam_schedule_times_check check (end_at > start_at)
);

create table public.exam_participants (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.exam_schedules(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  seat_number text not null default '',
  status text not null default 'invited' check (status in ('invited','present','absent','completed')),
  score numeric(5,2),
  unique (schedule_id, application_id)
);

create table public.exam_results (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null unique references public.exam_participants(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  total_score numeric(5,2) not null,
  max_score numeric(5,2) not null default 100,
  passed boolean not null default false,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Tes kesehatan ----------

create table public.health_test_results (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  examiner_id uuid references public.profiles(id),
  scheduled_at timestamptz not null default now(),
  height_cm numeric(5,1),
  weight_kg numeric(5,1),
  blood_pressure text not null default '',
  vision text not null default 'Normal',
  conclusion text not null default 'fit' check (conclusion in ('fit','fit_with_notes','unfit')),
  passed boolean not null default true,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- Wawancara ----------

create table public.interview_schedules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  period_id uuid not null references public.recruitment_periods(id),
  start_at timestamptz not null,
  end_at timestamptz not null,
  location text not null default '',
  panel_members text[] not null default '{}',
  status text not null default 'scheduled' check (status in ('draft','scheduled','ongoing','completed')),
  created_at timestamptz not null default now(),
  constraint interview_schedule_times_check check (end_at > start_at)
);

create table public.interview_participants (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.interview_schedules(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  slot_start timestamptz not null default now(),
  status text not null default 'waiting' check (status in ('waiting','done','absent')),
  unique (schedule_id, application_id)
);

create table public.interview_assessments (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.interview_schedules(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  interviewer_id uuid not null references public.profiles(id),
  scores jsonb not null default '{}'::jsonb,
  total_score numeric(5,2) not null default 0,
  notes text not null default '',
  recommendation text not null default 'recommended' check (recommendation in ('strongly_recommended','recommended','not_recommended')),
  created_at timestamptz not null default now(),
  unique (application_id, interviewer_id)
);

-- ---------- Hasil, pengumuman, notifikasi, audit, pengaturan ----------

create table public.selection_results (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  stage text not null check (stage in ('verification','objection','cbt','health','interview','recap','approval','published')),
  score numeric(5,2) not null default 0,
  rank integer,
  passed boolean not null default false,
  approved_by uuid references public.profiles(id),
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience text[] not null default '{applicant}',
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null default '',
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  actor_role text not null default '',
  action text not null,
  entity text not null,
  entity_id text not null default '',
  summary text not null default '',
  before_data jsonb,
  after_data jsonb,
  ip_address text not null default '',
  created_at timestamptz not null default now()
);

create table public.system_settings (
  key text primary key,
  value text not null default '',
  label text not null default '',
  category text not null default 'Umum',
  updated_at timestamptz
);

-- ---------- Index untuk kolom yang sering dicari ----------

create index idx_user_roles_role on public.user_roles(role);
create index idx_applications_applicant on public.applications(applicant_id);
create index idx_applications_vacancy on public.applications(vacancy_id);
create index idx_applications_period on public.applications(period_id);
create index idx_applications_stage on public.applications(stage, stage_status);
create index idx_applications_overall on public.applications(overall_status);
create index idx_applications_verifier on public.applications(assigned_verifier_id);
create index idx_applications_created on public.applications(created_at desc);
create index idx_documents_application on public.application_documents(application_id);
create index idx_documents_applicant on public.application_documents(applicant_id);
create index idx_documents_status on public.application_documents(status);
create index idx_documents_type on public.application_documents(type_id);
create index idx_documents_uploaded on public.application_documents(uploaded_at desc);
create index idx_verifications_created on public.document_verifications(created_at desc);
create index idx_objections_status on public.objections(status);
create index idx_objections_applicant on public.objections(applicant_id);
create index idx_questions_bank on public.exam_questions(bank_id);
create index idx_exam_participants_schedule on public.exam_participants(schedule_id);
create index idx_exam_participants_application on public.exam_participants(application_id);
create index idx_exam_results_application on public.exam_results(application_id);
create index idx_health_application on public.health_test_results(application_id);
create index idx_iv_participants_schedule on public.interview_participants(schedule_id);
create index idx_iv_participants_application on public.interview_participants(application_id);
create index idx_iv_assessments_application on public.interview_assessments(application_id);
create index idx_iv_assessments_interviewer on public.interview_assessments(interviewer_id);
create index idx_selection_results_application on public.selection_results(application_id);
create index idx_notifications_user on public.notifications(user_id, read);
create index idx_audit_created on public.audit_logs(created_at desc);
create index idx_audit_action on public.audit_logs(action);
create index idx_stages_period on public.selection_stages(period_id, order_num);

-- ---------- Trigger: profil otomatis saat registrasi auth ----------

create or replace function public.sirek_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email,''), '@', 1))
  );
  insert into public.user_roles (user_id, role) values (new.id, 'applicant');
  insert into public.applicant_data (profile_id) values (new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.sirek_handle_new_user();
