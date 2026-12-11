-- ============================================================
-- SIREK 0004 — Tahapan seleksi & jadwal
-- ============================================================

-- ---------- Referensi tahapan ----------
create table public.selection_stages (
  id        smallserial primary key,
  code      text not null unique
            check (code in ('administrasi','cbt','skill','wawancara','kesehatan')),
  name      text not null,
  order_no  int not null unique,
  is_active boolean not null default true
);

-- ---------- Jadwal seleksi ----------
create table public.selection_schedules (
  id          uuid primary key default gen_random_uuid(),
  period_id   uuid not null references public.recruitment_periods(id) on delete cascade,
  stage_id    smallint not null references public.selection_stages(id) on delete restrict,
  unit_id     uuid references public.healthcare_units(id) on delete cascade,
  vacancy_id  uuid references public.job_vacancies(id) on delete cascade, -- null = berlaku lintas lowongan
  title       text not null,
  location    text,
  start_at    timestamptz not null,
  end_at      timestamptz not null,
  notes       text,
  is_published boolean not null default false,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (end_at > start_at)
);
create index idx_schedules_period on public.selection_schedules(period_id, stage_id);

-- ---------- Peserta per tahap ----------
create table public.selection_participants (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  stage_id       smallint not null references public.selection_stages(id) on delete restrict,
  schedule_id    uuid references public.selection_schedules(id) on delete set null,
  status         text not null default 'diundang'
                 check (status in ('diundang','hadir','selesai','tidak_hadir','ms','tms','perlu_perbaikan')),
  gate_status    text, -- status kelayakan ringkas untuk tahap gate (administrasi/kesehatan), aman untuk rekrutmen umum
  assigned_to    uuid references public.profiles(id), -- penguji/petugas utama
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (application_id, stage_id)
);
create index idx_participants_application on public.selection_participants(application_id);
create index idx_participants_schedule on public.selection_participants(schedule_id);

create trigger trg_touch_schedules before update on public.selection_schedules
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_participants before update on public.selection_participants
  for each row execute function public.fn_touch_updated_at();

create trigger trg_audit_schedules after insert or update or delete on public.selection_schedules
  for each row execute function public.fn_audit_row();
