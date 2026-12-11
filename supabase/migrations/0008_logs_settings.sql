-- ============================================================
-- SIREK 0008 — Pengumuman, notifikasi, log aktivitas, audit log, settings,
--               trigger pembuatan profil otomatis untuk pengguna baru
-- ============================================================

-- ---------- Pengumuman ----------
create table public.announcements (
  id           uuid primary key default gen_random_uuid(),
  period_id    uuid references public.recruitment_periods(id) on delete cascade,
  title        text not null,
  body         text not null,
  is_published boolean not null default false,
  show_public  boolean not null default true,
  published_at timestamptz,
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index idx_announcements_public on public.announcements(is_published, show_public, published_at desc);

-- ---------- Notifikasi per pengguna ----------
create table public.notifications (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  application_id uuid references public.applications(id) on delete cascade,
  kind           text not null, -- pendaftaran / verifikasi / jadwal / hasil_cbt / hasil_akhir / dst.
  title          text not null,
  body           text,
  payload        jsonb not null default '{}'::jsonb,
  is_read        boolean not null default false,
  read_at        timestamptz,
  created_at     timestamptz not null default now()
);
create index idx_notifications_user on public.notifications(user_id, is_read, created_at desc);

-- ---------- Log aktivitas pengguna (append-only) ----------
create table public.activity_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.profiles(id) on delete set null,
  role       text,
  action     text not null,
  entity     text,
  entity_id  text,
  ip         inet,
  user_agent text,
  meta       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index idx_activity_user on public.activity_logs(user_id, created_at desc);
create index idx_activity_created on public.activity_logs(created_at desc);

-- ---------- Audit log (append-only, ditulis trigger; admin hanya baca) ----------
create table public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles(id) on delete set null,
  action      text not null, -- INSERT / UPDATE / DELETE
  entity      text not null,
  entity_id   text,
  before_data jsonb,
  after_data  jsonb,
  reason      text,
  created_at  timestamptz not null default now()
);
create index idx_audit_entity on public.audit_logs(entity, entity_id);
create index idx_audit_created on public.audit_logs(created_at desc);
create index idx_audit_user on public.audit_logs(user_id, created_at desc);

-- ---------- Pengaturan sistem ----------
create table public.system_settings (
  key         text primary key,
  value       jsonb not null default '{}'::jsonb,
  description text,
  is_public   boolean not null default false, -- bisa dibaca publik (tanpa login)
  updated_by  uuid references public.profiles(id),
  updated_at  timestamptz not null default now()
);

-- ---------- Profil otomatis untuk setiap pengguna baru (role applicant default) ----------
create or replace function public.fn_handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_role smallint;
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1))
  );
  select id into v_role from public.roles where key = 'applicant';
  if v_role is not null then
    insert into public.user_roles (user_id, role_id) values (new.id, v_role);
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.fn_handle_new_user();

create trigger trg_touch_announcements before update on public.announcements
  for each row execute function public.fn_touch_updated_at();
create trigger trg_touch_settings before update on public.system_settings
  for each row execute function public.fn_touch_updated_at();

create trigger trg_audit_announcements after insert or update or delete on public.announcements
  for each row execute function public.fn_audit_row();
create trigger trg_audit_settings after insert or update or delete on public.system_settings
  for each row execute function public.fn_audit_row();
