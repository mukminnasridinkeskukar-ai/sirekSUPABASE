-- ============================================================
-- SIREK 0002 — Core: identitas, organisasi, periode, lowongan
-- ============================================================

-- ---------- Fungsi trigger umum ----------
create or replace function public.fn_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Audit row-level: mencatat INSERT/UPDATE/DELETE (nilai lama & baru) ke audit_logs.
-- SECURITY DEFINER agar penulisan audit tidak bisa diblokir/diubah oleh RLS pengguna.
create or replace function public.fn_audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_pk text;
  v_user uuid;
begin
  v_pk := coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id');
  v_user := auth.uid();
  insert into public.audit_logs (user_id, action, entity, entity_id, before_data, after_data)
  values (
    v_user,
    tg_op,
    tg_table_name,
    v_pk,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) else null end
  );
  return coalesce(new, old);
end $$;

-- ---------- Peran ----------
create table public.roles (
  id          smallserial primary key,
  key         text not null unique check (key in ('applicant','recruiter','superadmin')),
  label       text not null,
  description text,
  created_at  timestamptz not null default now()
);

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  email       text,
  phone       text,
  avatar_url  text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.user_roles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  role_id    smallint not null references public.roles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (user_id, role_id)
);
create index idx_user_roles_user on public.user_roles(user_id);

-- Penugasan tim rekrutmen: unit kerja + periode + tahap yang diberikan superadmin
-- Catatan: FK period_id/unit_id ditambahkan di akhir file ini (tabel acuan dibuat lebih dulu).
create table public.recruiter_assignments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  period_id   uuid,
  unit_id     uuid,
  stage_scope text not null default 'semua'
              check (stage_scope in ('administrasi','cbt','skill','wawancara','kesehatan','semua')),
  can_verify  boolean not null default true,
  can_score   boolean not null default true,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  unique (user_id, period_id, unit_id, stage_scope)
);
create index idx_recruiter_assign_user on public.recruiter_assignments(user_id);
-- Catatan: FK unit_id/period_id ditambahkan setelah tabel dibuat (lihat bawah file ini).

-- ---------- Periode rekrutmen ----------
create table public.recruitment_periods (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  year        int not null check (year between 2000 and 2100),
  open_at     timestamptz not null,
  close_at    timestamptz not null,
  status      text not null default 'draft'
              check (status in ('draft','segera_dibuka','dibuka','ditutup','dalam_seleksi','selesai','diarsipkan')),
  description text,
  is_public   boolean not null default true,
  settings    jsonb not null default '{}'::jsonb, -- aturan khusus periode (pencadangan, dsb.)
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  check (close_at > open_at)
);
create index idx_periods_status on public.recruitment_periods(status, is_public);

-- ---------- Unit kerja ----------
create table public.healthcare_units (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  code       text not null unique,
  type       text not null default 'puskesmas'
             check (type in ('dinas','puskesmas','rumah_sakit','laboratorium','bank_darah','lainnya')),
  address    text,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------- Profesi kesehatan ----------
create table public.healthcare_professions (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  code         text not null unique,
  description  text,
  requires_str boolean not null default true,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------- Lowongan / formasi ----------
create table public.job_vacancies (
  id            uuid primary key default gen_random_uuid(),
  period_id     uuid not null references public.recruitment_periods(id) on delete cascade,
  unit_id       uuid not null references public.healthcare_units(id) on delete restrict,
  profession_id uuid not null references public.healthcare_professions(id) on delete restrict,
  formation_name text not null, -- jenjang jabatan / nama formasi, mis. "Perawat Pelaksana"
  quota         int  not null check (quota > 0),
  reserve_quota int  not null default 0 check (reserve_quota >= 0),
  qualification text,
  job_desc      text,
  status        text not null default 'draft' check (status in ('draft','aktif','ditutup')),
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (period_id, unit_id, profession_id, formation_name)
);
create index idx_vacancies_period on public.job_vacancies(period_id, status);
create index idx_vacancies_unit on public.job_vacancies(unit_id);

-- ---------- Persyaratan per lowongan ----------
create table public.vacancy_requirements (
  id              uuid primary key default gen_random_uuid(),
  vacancy_id      uuid not null references public.job_vacancies(id) on delete cascade,
  requirement_type text not null
                  check (requirement_type in ('pendidikan','str','kompetensi','pengalaman','usia','dokumen','lainnya')),
  description     text not null,
  is_mandatory    boolean not null default true,
  config          jsonb not null default '{}'::jsonb, -- mis. {"min_years":2,"min_gpa":3.0,"doc_type_code":"ijazah"}
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index idx_vacreq_vacancy on public.vacancy_requirements(vacancy_id);

-- ---------- Jenis dokumen ----------
create table public.document_types (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  name         text not null,
  description  text,
  max_size_mb  int not null default 5 check (max_size_mb between 1 and 25),
  allowed_mime text[] not null default array['application/pdf','image/jpeg','image/png'],
  is_mandatory_default boolean not null default false,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------- FK penugasan (tabel sudah ada) ----------
alter table public.recruiter_assignments
  add constraint fk_ra_period foreign key (period_id)
  references public.recruitment_periods(id) on delete cascade;
alter table public.recruiter_assignments
  add constraint fk_ra_unit foreign key (unit_id)
  references public.healthcare_units(id) on delete cascade;

-- ---------- Trigger ----------
create trigger trg_touch_profiles before update on public.profiles
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_periods before update on public.recruitment_periods
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_units before update on public.healthcare_units
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_professions before update on public.healthcare_professions
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_vacancies before update on public.job_vacancies
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_vacreq before update on public.vacancy_requirements
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_doctypes before update on public.document_types
  for each row execute function public.fn_touch_updated_at();

create trigger trg_audit_periods after insert or update or delete on public.recruitment_periods
  for each row execute function public.fn_audit_row();
create trigger trg_audit_vacancies after insert or update or delete on public.job_vacancies
  for each row execute function public.fn_audit_row();
create trigger trg_audit_user_roles after insert or delete on public.user_roles
  for each row execute function public.fn_audit_row();
create trigger trg_audit_assignments after insert or update or delete on public.recruiter_assignments
  for each row execute function public.fn_audit_row();
