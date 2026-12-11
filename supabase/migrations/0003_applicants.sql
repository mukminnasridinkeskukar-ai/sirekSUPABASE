-- ============================================================
-- SIREK 0003 — Pelamar, lamaran, dokumen, verifikasi
-- ============================================================

-- ---------- Profil pelamar (1:1 dengan akun auth) ----------
create table public.applicants (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references public.profiles(id) on delete cascade,
  nik        char(16) unique check (nik ~ '^[0-9]{16}$'),
  full_name  text not null,
  birth_place text,
  birth_date date,
  gender     char(1) check (gender in ('L','P')),
  address    text,
  phone      text,
  email      text,
  photo_key  text, -- object key R2 pas foto
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Riwayat pendidikan ----------
create table public.applicant_educations (
  id           uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.applicants(id) on delete cascade,
  level        text not null check (level in ('sma_smk','d1','d2','d3','d4','s1','s2','s3')),
  institution  text not null,
  major        text,
  start_year   int check (start_year between 1950 and 2100),
  end_year     int check (end_year between 1950 and 2100),
  gpa          numeric(3,2) check (gpa between 0 and 4),
  ijazah_number text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index idx_edu_applicant on public.applicant_educations(applicant_id);

-- ---------- Pengalaman kerja ----------
create table public.applicant_experiences (
  id           uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.applicants(id) on delete cascade,
  employer     text not null,
  position     text not null,
  start_date   date not null,
  end_date     date,
  description  text,
  doc_key      text, -- surat pengalaman kerja (R2)
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index idx_exp_applicant on public.applicant_experiences(applicant_id);

-- ---------- STR & sertifikasi ----------
create table public.applicant_certifications (
  id           uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.applicants(id) on delete cascade,
  kind         text not null check (kind in ('str','kompetensi','pelatihan','lainnya')),
  number       text,
  issuer       text,
  issued_date  date,
  expires_date date,
  doc_key      text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index idx_cert_applicant on public.applicant_certifications(applicant_id);

-- ---------- Lamaran ----------
-- applicant_user_id disalin otomatis oleh trigger untuk kecepatan & kesederhanaan RLS.
create table public.applications (
  id               uuid primary key default gen_random_uuid(),
  applicant_id     uuid not null references public.applicants(id) on delete cascade,
  applicant_user_id uuid not null references public.profiles(id) on delete cascade,
  vacancy_id       uuid not null references public.job_vacancies(id) on delete restrict,
  period_id        uuid not null references public.recruitment_periods(id) on delete restrict,
  status           text not null default 'draft'
                   check (status in ('draft','submitted','need_fix','verifikasi_ms','verifikasi_tms',
                                     'diproses','final_lulus','final_tidak_lulus','final_cadangan','dibatalkan')),
  notes_applicant  text,
  submitted_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (applicant_id, vacancy_id)
);
create index idx_applications_period on public.applications(period_id, status);
create index idx_applications_vacancy on public.applications(vacancy_id);
create index idx_applications_user on public.applications(applicant_user_id);

-- Sinkronisasi applicant_user_id (sumber kebenaran: applicants.user_id)
create or replace function public.fn_sync_application_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if tg_op = 'INSERT' then
    select user_id into v_user from public.applicants where id = new.applicant_id;
    if v_user is null then
      raise exception 'applicants % tidak ditemukan', new.applicant_id;
    end if;
    if new.applicant_user_id is distinct from v_user then
      new.applicant_user_id := v_user;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.applicant_id is distinct from old.applicant_id then
      select user_id into v_user from public.applicants where id = new.applicant_id;
      new.applicant_user_id := coalesce(v_user, old.applicant_user_id);
    end if;
  end if;
  return new;
end $$;

create trigger trg_sync_app_user before insert or update on public.applications
  for each row execute function public.fn_sync_application_user();

-- ---------- Dokumen lamaran (metadata; file di Cloudflare R2) ----------
create table public.application_documents (
  id               uuid primary key default gen_random_uuid(),
  application_id   uuid not null references public.applications(id) on delete cascade,
  document_type_id uuid not null references public.document_types(id) on delete restrict,
  applicant_user_id uuid not null references public.profiles(id) on delete cascade, -- diisi trigger
  object_key       text not null unique, -- key unik terstruktur di R2
  file_name        text not null,
  mime_type        text not null,
  size_bytes       bigint not null check (size_bytes between 1 and 26214400), -- <= 25 MB
  checksum         text,
  status           text not null default 'menunggu'
                   check (status in ('menunggu','valid','perlu_perbaikan','ditolak')),
  notes            text,
  version          int not null default 1,
  uploaded_at      timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (application_id, document_type_id)
);
create index idx_appdocs_application on public.application_documents(application_id);
create index idx_appdocs_user on public.application_documents(applicant_user_id);

create or replace function public.fn_sync_doc_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  select a.applicant_user_id into v_user from public.applications a where a.id = new.application_id;
  if v_user is null then
    raise exception 'application % tidak ditemukan', new.application_id;
  end if;
  new.applicant_user_id := v_user;
  return new;
end $$;

create trigger trg_sync_doc_user before insert or update on public.application_documents
  for each row execute function public.fn_sync_doc_user();

-- ---------- Hasil verifikasi administrasi ----------
create table public.verification_results (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.applications(id) on delete cascade,
  verifier_id    uuid references public.profiles(id),
  status         text not null default 'menunggu'
                 check (status in ('menunggu','sedang_diverifikasi','perlu_perbaikan','ms','tms')),
  checklist      jsonb not null default '{}'::jsonb, -- {doc_id: {status, note}}
  notes          text, -- catatan verifikator
  decided_at     timestamptz,
  locked         boolean not null default false, -- dikunci setelah finalisasi
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ---------- Riwayat verifikasi (append-only) ----------
create table public.verification_logs (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  verification_id uuid references public.verification_results(id) on delete set null,
  actor_id       uuid references public.profiles(id),
  action         text not null, -- mulai_verifikasi / set_status / catatan / finalisasi
  from_status    text,
  to_status      text,
  note           text,
  created_at     timestamptz not null default now()
);
create index idx_verlog_application on public.verification_logs(application_id, created_at desc);

-- ---------- Trigger ----------
create trigger trg_touch_applicants before update on public.applicants
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_edu before update on public.applicant_educations
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_exp before update on public.applicant_experiences
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_cert before update on public.applicant_certifications
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_applications before update on public.applications
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_appdocs before update on public.application_documents
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_verification before update on public.verification_results
  for each row execute function public.fn_touch_updated_at();

create trigger trg_audit_applications after insert or update or delete on public.applications
  for each row execute function public.fn_audit_row();
create trigger trg_audit_appdocs after insert or update or delete on public.application_documents
  for each row execute function public.fn_audit_row();
create trigger trg_audit_verification after insert or update or delete on public.verification_results
  for each row execute function public.fn_audit_row();
