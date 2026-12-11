-- ============================================================
-- SIREK 0007 — Rekapitulasi akhir, keputusan, sanggahan, berita acara
-- ============================================================

-- ---------- Rekap & ranking (dihitung oleh fn_recompute_final_scores) ----------
create table public.final_rankings (
  id             uuid primary key default gen_random_uuid(),
  period_id      uuid not null references public.recruitment_periods(id) on delete cascade,
  application_id uuid not null unique references public.applications(id) on delete cascade,
  vacancy_id     uuid not null references public.job_vacancies(id) on delete cascade,
  unit_id        uuid not null references public.healthcare_units(id) on delete restrict,
  profession_id  uuid not null references public.healthcare_professions(id) on delete restrict,
  admin_status   text,  -- ms / tms / menunggu (gate)
  medical_status text,  -- ms / tms / perlu_lanjutan / menunggu (gate)
  cbt_score      numeric(5,2),
  skill_score    numeric(5,2),
  interview_score numeric(5,2),
  final_score    numeric(5,2),
  rank           int,
  recommendation text, -- saran sistem: lulus / cadangan / tidak_lulus (quota-based), bukan keputusan
  status         text not null default 'terhitung'
                 check (status in ('terhitung','belum_dinilai','lulus','tidak_lulus','cadangan')),
  computed_at    timestamptz not null default now(),
  computed_by    uuid references public.profiles(id),
  is_locked      boolean not null default false, -- dikunci saat finalisasi
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index idx_rankings_period on public.final_rankings(period_id, vacancy_id, rank);
create index idx_rankings_application on public.final_rankings(application_id);

-- ---------- Keputusan resmi hasil akhir ----------
create table public.final_decisions (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.applications(id) on delete cascade,
  period_id      uuid not null references public.recruitment_periods(id) on delete cascade,
  decision       text not null check (decision in ('lulus','tidak_lulus','cadangan')),
  final_score    numeric(5,2),
  rank           int,
  decided_by     uuid not null references public.profiles(id),
  reason         text not null, -- alasan resmi (wajib, masuk audit)
  published      boolean not null default false,
  published_at   timestamptz,
  berita_acara_id uuid, -- FK ditambahkan setelah berita_acara dibuat (bawah file ini)
  locked         boolean not null default true, -- terkunci setelah finalisasi; buka hanya dgn otorisasi
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index idx_decisions_period on public.final_decisions(period_id, published);

-- ---------- Sanggahan / keberatan peserta ----------
create table public.selection_appeals (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  stage_code     text check (stage_code in ('administrasi','cbt','skill','wawancara','kesehatan')),
  reason         text not null,
  status         text not null default 'diajukan'
                 check (status in ('diajukan','ditinjau','disetujui','ditolak')),
  response       text,
  responded_by   uuid references public.profiles(id),
  responded_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ---------- Berita acara & dokumentasi (file di R2, metadata di sini) ----------
create table public.berita_acara (
  id          uuid primary key default gen_random_uuid(),
  period_id   uuid not null references public.recruitment_periods(id) on delete cascade,
  stage_code  text check (stage_code in ('administrasi','cbt','skill','wawancara','kesehatan','rekapitulasi','hasil_akhir')),
  unit_id     uuid references public.healthcare_units(id) on delete set null,
  code        text not null unique, -- nomor berita acara
  title       text not null,
  kind        text not null default 'berita_acara'
              check (kind in ('berita_acara','daftar_hadir','daftar_penguji','dokumentasi')),
  object_key  text unique, -- optional: BA hasil unggahan (R2)
  file_name   text,
  mime_type   text,
  size_bytes  bigint check (size_bytes between 1 and 52428800),
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index idx_ba_period on public.berita_acara(period_id, stage_code);

alter table public.final_decisions
  add constraint fk_decisions_ba foreign key (berita_acara_id)
  references public.berita_acara(id) on delete set null;

create trigger trg_touch_rankings before update on public.final_rankings
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_decisions before update on public.final_decisions
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_appeals before update on public.selection_appeals
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_ba before update on public.berita_acara
  for each row execute function public.fn_touch_updated_at();

create trigger trg_audit_rankings after insert or update or delete on public.final_rankings
  for each row execute function public.fn_audit_row();
create trigger trg_audit_decisions after insert or update or delete on public.final_decisions
  for each row execute function public.fn_audit_row();
create trigger trg_audit_ba after insert or update or delete on public.berita_acara
  for each row execute function public.fn_audit_row();
