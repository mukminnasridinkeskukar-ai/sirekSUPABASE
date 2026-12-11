-- ============================================================
-- SIREK 0008b — Helper functions (role & access checks)
-- Ditempatkan SETELAH seluruh tabel dibuat dan SEBELUM RLS:
-- Postgres memvalidasi body fungsi LANGUAGE SQL saat CREATE,
-- sehingga fungsi ini harus dibuat setelah tabel yang direferensikan.
-- Semua helper SECURITY DEFINER + search_path terkunci (mencegah
-- RLS recursion pada user_roles & pembajakan search_path).
-- ============================================================

-- Apakah user saat ini superadmin
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = auth.uid() and r.key = 'superadmin'
  );
$$;

-- Apakah user saat ini tim rekrutmen
create or replace function public.is_recruiter()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = auth.uid() and r.key = 'recruiter'
  );
$$;

-- Apakah user saat ini pelamar
create or replace function public.is_applicant()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = auth.uid() and r.key = 'applicant'
  );
$$;

-- Apakah akun aktif (dapat dinonaktifkan superadmin)
create or replace function public.is_active_user(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_active from public.profiles p where p.id = p_user), false);
$$;

-- Kewenangan tim rekrutmen atas unit/periode/tahap tertentu.
-- unit_id / period_id NULL pada penugasan berarti "semua unit / semua periode".
create or replace function public.has_recruiter_access(
  p_unit uuid, p_period uuid, p_stage text default null
) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.recruiter_assignments ra
    where ra.user_id = auth.uid()
      and (ra.period_id is null or ra.period_id = p_period)
      and (ra.unit_id is null or ra.unit_id = p_unit)
      and (p_stage is null or ra.stage_scope = 'semua' or ra.stage_scope = p_stage)
  );
$$;

-- Unit yang diberikan penugasan kepada tim rekrutmen saat ini (untuk filter UI)
create or replace function public.my_assigned_units(p_period uuid default null)
returns table (unit_id uuid) language sql stable security definer set search_path = public as $$
  select distinct ra.unit_id from public.recruiter_assignments ra
  where ra.user_id = auth.uid()
    and ra.unit_id is not null
    and (p_period is null or ra.period_id is null or ra.period_id = p_period);
$$;
