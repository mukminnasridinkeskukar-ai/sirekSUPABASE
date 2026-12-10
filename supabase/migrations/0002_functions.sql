-- ============================================================
-- SIREK - MIGRATION 0002: FUNGSI BISNIS (RPC)
-- Seluruh operasi penting divalidasi di sisi server melalui
-- fungsi SECURITY DEFINER ini. Frontend tidak pernah memutasi
-- status tahapan secara langsung.
-- ============================================================

-- ---------- Helper peran ----------

create or replace function public.sirek_my_roles()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(role), '{}') from public.user_roles where user_id = auth.uid();
$$;

create or replace function public.sirek_has_role(p_user uuid, p_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = p_role);
$$;

create or replace function public.sirek_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.sirek_has_role(auth.uid(), 'admin');
$$;

create or replace function public.sirek_is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role in ('verifier','examiner','interviewer','head','admin')
  );
$$;

-- ---------- Audit log (append-only) ----------

create or replace function public.sirek_audit(
  p_action text, p_entity text, p_entity_id text, p_summary text,
  p_before jsonb default null, p_after jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (actor_id, actor_role, action, entity, entity_id, summary, before_data, after_data)
  values (
    auth.uid(),
    (select role from public.user_roles where user_id = auth.uid() order by role limit 1),
    p_action, p_entity, p_entity_id, p_summary, p_before, p_after
  );
end;
$$;

-- ---------- Notifikasi broadcast ----------

create or replace function public.sirek_broadcast(
  p_title text, p_body text, p_link text,
  p_audience text, p_target uuid[]
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  v_user record;
begin
  if not public.sirek_is_admin() then
    raise exception 'Hanya Super Admin yang dapat mengirim notifikasi.';
  end if;
  for v_user in
    select u.id from public.profiles u
    where (
      (p_audience = 'all') or
      (p_audience = 'applicants' and public.sirek_has_role(u.id, 'applicant')) or
      (p_audience = 'staff' and exists (
        select 1 from public.user_roles r where r.user_id = u.id
          and r.role in ('verifier','examiner','interviewer','head','admin'))) or
      (p_audience = 'by_period' and p_target is not null and exists (
        select 1 from public.applications a
        where a.applicant_id = u.id and a.period_id = p_target[1])) or
      (p_audience = 'individual' and p_target is not null and u.id = any(p_target))
    )
  loop
    insert into public.notifications (user_id, title, body, link)
    values (v_user.id, p_title, p_body, p_link);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- ---------- Manajemen pengguna (admin) ----------

create or replace function public.sirek_create_user(
  p_email text, p_full_name text, p_password text, p_roles text[], p_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.sirek_is_admin() then
    raise exception 'Hanya Super Admin yang dapat menambahkan pengguna.';
  end if;
  if p_password is null or length(p_password) < 8 then
    raise exception 'Kata sandi minimal 8 karakter.';
  end if;
  if exists (select 1 from auth.users where lower(email) = lower(p_email)) then
    raise exception 'Email sudah terdaftar.';
  end if;
  v_id := gen_random_uuid();
  -- Membuat akun auth langsung di database (pola terkontrol; lihat docs/INSTALASI.md
  -- bila versi Supabase Anda menerapkan skema auth yang berbeda).
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
    lower(p_email), crypt(p_password, gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', p_full_name),
    now(), now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at, email)
  values (
    gen_random_uuid(), v_id, 'email', 'email',
    jsonb_build_object('sub', v_id::text, 'email', lower(p_email), 'email_verified', true),
    now(), now(), now(), lower(p_email)
  );
  update public.profiles set phone = coalesce(p_phone, phone) where id = v_id;
  delete from public.user_roles where user_id = v_id;
  insert into public.user_roles (user_id, role)
  select v_id, unnest(p_roles);
  return v_id;
exception
  when others then
    delete from auth.users where id = v_id;
    raise;
end;
$$;

create or replace function public.sirek_set_roles(p_user uuid, p_roles text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.sirek_is_admin() then
    raise exception 'Hanya Super Admin yang dapat mengubah role.';
  end if;
  if p_user = auth.uid() and not ('admin' = any(p_roles)) then
    raise exception 'Anda tidak dapat mencabut role admin dari akun sendiri.';
  end if;
  delete from public.user_roles where user_id = p_user;
  insert into public.user_roles (user_id, role) select p_user, unnest(p_roles);
end;
$$;

create or replace function public.sirek_delete_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.sirek_is_admin() then
    raise exception 'Hanya Super Admin yang dapat menghapus pengguna.';
  end if;
  if p_user = auth.uid() then
    raise exception 'Tidak dapat menghapus akun sendiri.';
  end if;
  delete from auth.users where id = p_user;
end;
$$;

-- ---------- Guard hapus master data ----------

create or replace function public.sirek_delete_institution(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.sirek_is_admin() then
    raise exception 'Hanya Super Admin.';
  end if;
  if exists (select 1 from public.job_vacancies where institution_id = p_id) then
    raise exception 'Instansi masih memiliki lowongan aktif dan tidak dapat dihapus.';
  end if;
  delete from public.institutions where id = p_id;
end;
$$;

create or replace function public.sirek_delete_period(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.sirek_is_admin() then
    raise exception 'Hanya Super Admin.';
  end if;
  if exists (select 1 from public.job_vacancies where period_id = p_id) then
    raise exception 'Periode masih memiliki lowongan dan tidak dapat dihapus.';
  end if;
  delete from public.recruitment_periods where id = p_id;
end;
$$;

create or replace function public.sirek_activate_period(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.sirek_is_admin() then
    raise exception 'Hanya Super Admin.';
  end if;
  update public.recruitment_periods set status = 'closed' where status = 'active';
  update public.recruitment_periods set status = 'active' where id = p_id;
end;
$$;

create or replace function public.sirek_delete_vacancy(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.sirek_is_admin() then
    raise exception 'Hanya Super Admin.';
  end if;
  if exists (select 1 from public.applications where vacancy_id = p_id) then
    raise exception 'Lowongan sudah memiliki pendaftar dan tidak dapat dihapus.';
  end if;
  delete from public.job_vacancies where id = p_id;
end;
$$;

-- ---------- Pendaftaran pelamar ----------

create or replace function public.sirek_apply_to_vacancy(p_vacancy uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_applicant uuid := auth.uid();
  v_vac public.job_vacancies%rowtype;
  v_seq integer;
  v_reg text;
  v_app uuid;
begin
  select * into v_vac from public.job_vacancies where id = p_vacancy;
  if not found then
    raise exception 'Lowongan tidak ditemukan.';
  end if;
  if v_vac.status <> 'open' then
    raise exception 'Lowongan sudah ditutup.';
  end if;
  if not exists (select 1 from public.recruitment_periods where id = v_vac.period_id and status = 'active') then
    raise exception 'Periode rekrutmen tidak aktif.';
  end if;
  if current_date > v_vac.close_date then
    raise exception 'Masa pendaftaran lowongan ini telah berakhir.';
  end if;
  if exists (select 1 from public.applications where applicant_id = v_applicant and vacancy_id = p_vacancy) then
    raise exception 'Anda sudah terdaftar pada lowongan ini.';
  end if;
  if v_vac.requires_str and coalesce((select str_number from public.applicant_data where profile_id = v_applicant), '') = '' then
    raise exception 'Lowongan ini mensyaratkan STR. Lengkapi nomor STR pada biodata terlebih dahulu.';
  end if;
  select count(*) + 1 into v_seq from public.applications where period_id = v_vac.period_id;
  v_reg := 'REG-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
  insert into public.applications (
    registration_number, applicant_id, vacancy_id, institution_id, period_id,
    stage, stage_status, overall_status, submitted_at
  ) values (
    v_reg, v_applicant, v_vac.id, v_vac.institution_id, v_vac.period_id,
    'registration', 'in_review', 'in_process', now()
  ) returning id into v_app;
  insert into public.notifications (user_id, title, body, link)
  values (
    v_applicant, 'Pendaftaran diterima',
    'Pendaftaran Anda pada lowongan ' || v_vac.title || ' telah diterima dengan nomor ' || v_reg ||
    '. Lengkapi dokumen persyaratan.', '/app/documents'
  );
  return v_app;
end;
$$;

-- ---------- Verifikasi dokumen ----------

create or replace function public.sirek_recompute_verification(p_application uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app public.applications%rowtype;
  v_vac public.job_vacancies%rowtype;
  v_required uuid[];
  v_relevant record;
  v_has_rejected boolean := false;
  v_has_fix boolean := false;
  v_all_verified boolean := true;
  v_missing integer;
  v_new_status text;
begin
  select * into v_app from public.applications where id = p_application;
  if not found or v_app.stage = 'published' or v_app.stage = 'approval' then
    return;
  end if;
  select * into v_vac from public.job_vacancies where id = v_app.vacancy_id;
  select array_agg(id) into v_required
  from public.document_types
  where required or code = case when v_vac.requires_str then 'STR' else null end
        or code = case when v_vac.requires_pkd then 'PKD' else null end;
  select
    bool_or(d.status = 'rejected'),
    bool_or(d.status = 'fix_required'),
    bool_and(d.status = 'verified'),
    count(*)::int
  into v_has_rejected, v_has_fix, v_all_verified, v_missing
  from public.application_documents d
  where d.application_id = p_application and d.type_id = any(v_required);
  v_missing := coalesce(array_length(v_required, 1), 0) - coalesce(v_missing, 0);
  if v_has_rejected then
    v_new_status := 'failed';
  elsif v_has_fix then
    v_new_status := 'fix_required';
  elsif v_missing > 0 or not v_all_verified then
    v_new_status := 'in_review';
  else
    v_new_status := 'passed';
  end if;
  if v_new_status <> v_app.stage_status then
    update public.applications
    set stage = case when stage = 'registration' then 'verification' else stage end,
        stage_status = v_new_status,
        overall_status = case when v_new_status = 'failed' then 'failed' else overall_status end
    where id = p_application;
  end if;
end;
$$;

create or replace function public.sirek_verify_document(
  p_document uuid, p_action text, p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doc public.application_documents%rowtype;
  v_actor uuid := auth.uid();
begin
  if not (public.sirek_has_role(v_actor, 'verifier') or public.sirek_has_role(v_actor, 'admin')) then
    raise exception 'Hanya Verifikator atau Super Admin yang dapat memverifikasi dokumen.';
  end if;
  if p_action not in ('verified','rejected','fix_required') then
    raise exception 'Aksi verifikasi tidak valid.';
  end if;
  if p_action in ('rejected','fix_required') and coalesce(p_notes, '') = '' then
    raise exception 'Catatan wajib diisi untuk penolakan atau permintaan perbaikan.';
  end if;
  select * into v_doc from public.application_documents where id = p_document;
  if not found then
    raise exception 'Dokumen tidak ditemukan.';
  end if;
  update public.application_documents
  set status = p_action, notes = nullif(p_notes, ''), verified_at = now(), verified_by = v_actor
  where id = p_document;
  insert into public.document_verifications (document_id, verifier_id, action, notes)
  values (p_document, v_actor, p_action, coalesce(p_notes, ''));
  perform public.sirek_recompute_verification(v_doc.application_id);
  insert into public.notifications (user_id, title, body, link)
  values (
    v_doc.applicant_id, 'Status dokumen diperbarui',
    v_doc.file_name || ': ' || case p_action
      when 'verified' then 'dokumen disetujui.'
      when 'rejected' then 'dokumen ditolak. ' || coalesce(p_notes, '')
      else 'dokumen perlu diperbaiki. ' || coalesce(p_notes, '') end,
    '/app/verification'
  );
  return to_jsonb(v_doc);
end;
$$;

-- ---------- Perubahan tahapan (admin) ----------

create or replace function public.sirek_set_stage(
  p_application uuid, p_stage text, p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app public.applications%rowtype;
begin
  if not public.sirek_is_admin() then
    raise exception 'Hanya Super Admin yang dapat mengubah tahapan.';
  end if;
  select * into v_app from public.applications where id = p_application;
  if not found then
    raise exception 'Aplikasi tidak ditemukan.';
  end if;
  update public.applications set stage = p_stage, stage_status = p_status where id = p_application;
  insert into public.notifications (user_id, title, body, link)
  values (
    v_app.applicant_id, 'Status seleksi diperbarui',
    'Tahapan pendaftaran Anda diperbarui menjadi: ' || p_stage || '.', '/app/dashboard'
  );
end;
$$;

-- ---------- Sanggah ----------

create or replace function public.sirek_respond_objection(
  p_objection uuid, p_message text, p_decision text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_obj public.objections%rowtype;
  v_actor uuid := auth.uid();
  v_res uuid;
begin
  if not (public.sirek_has_role(v_actor, 'verifier') or public.sirek_is_admin()) then
    raise exception 'Hanya Verifikator atau Super Admin yang dapat menanggapi sanggahan.';
  end if;
  if p_decision not in ('accepted','rejected') then
    raise exception 'Keputusan tidak valid.';
  end if;
  if coalesce(p_message, '') = '' then
    raise exception 'Tanggapan wajib diisi.';
  end if;
  select * into v_obj from public.objections where id = p_objection;
  if not found then
    raise exception 'Sanggahan tidak ditemukan.';
  end if;
  insert into public.objection_responses (objection_id, responder_id, message)
  values (p_objection, v_actor, p_message) returning id into v_res;
  update public.objections
  set status = p_decision, responded_at = now(), assigned_to = v_actor
  where id = p_objection;
  if p_decision = 'accepted' then
    update public.applications
    set stage = 'verification', stage_status = 'fix_required', overall_status = 'in_process'
    where id = v_obj.application_id and stage in ('verification','objection');
  end if;
  insert into public.notifications (user_id, title, body, link)
  values (
    v_obj.applicant_id, 'Tanggapan sanggahan',
    'Sanggahan Anda ' || case when p_decision = 'accepted' then 'diterima' else 'ditolak' end ||
    ': ' || p_message,
    case when p_decision = 'accepted' then '/app/documents' else '/app/objection' end
  );
  return v_res;
end;
$$;

-- ---------- Bank soal & CBT ----------

create or replace function public.sirek_delete_bank(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin()) then
    raise exception 'Hanya Tim Penguji atau Super Admin.';
  end if;
  if exists (select 1 from public.exam_schedules where bank_id = p_id) then
    raise exception 'Bank soal dipakai pada jadwal CBT dan tidak dapat dihapus.';
  end if;
  delete from public.exam_question_banks where id = p_id;
end;
$$;

create or replace function public.sirek_delete_exam_schedule(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin()) then
    raise exception 'Hanya Tim Penguji atau Super Admin.';
  end if;
  if exists (select 1 from public.exam_participants where schedule_id = p_id) then
    raise exception 'Jadwal sudah memiliki peserta dan tidak dapat dihapus.';
  end if;
  delete from public.exam_schedules where id = p_id;
end;
$$;

create or replace function public.sirek_add_exam_participants(
  p_schedule uuid, p_applications uuid[]
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sched public.exam_schedules%rowtype;
  v_existing integer;
  v_seat integer;
  v_added integer := 0;
  v_app public.applications%rowtype;
  v_first text;
begin
  if not (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin()) then
    raise exception 'Hanya Tim Penguji atau Super Admin.';
  end if;
  select * into v_sched from public.exam_schedules where id = p_schedule;
  if not found then
    raise exception 'Jadwal tidak ditemukan.';
  end if;
  select count(*) into v_existing from public.exam_participants where schedule_id = p_schedule;
  if v_existing + coalesce(array_length(p_applications, 1), 0) > v_sched.quota then
    raise exception 'Kuota peserta (%) tidak mencukupi. Tersedia % slot.', v_sched.quota, greatest(0, v_sched.quota - v_existing);
  end if;
  select substring(regexp_replace(v_sched.name, '[^A-Za-z]', '', 'g'), 1, 1) into v_first;
  for i in 1..coalesce(array_length(p_applications, 1), 0) loop
    select * into v_app from public.applications where id = p_applications[i];
    exit when not found;
    continue when exists (
      select 1 from public.exam_participants
      where schedule_id = p_schedule and application_id = v_app.id);
    v_seat := v_existing + v_added + 1;
    insert into public.exam_participants (schedule_id, application_id, seat_number, status)
    values (
      p_schedule, v_app.id,
      coalesce(nullif(v_first, ''), 'A') || '-' || lpad(v_seat::text, 2, '0'),
      'invited'
    );
    v_added := v_added + 1;
    insert into public.notifications (user_id, title, body, link)
    values (
      v_app.applicant_id, 'Undangan CBT',
      'Anda diundang mengikuti ' || v_sched.name || ' pada ' ||
      to_char(v_sched.start_at, 'DD Mon YYYY HH24:MI') || '. Lokasi: ' || v_sched.location || '.',
      '/app/cbt'
    );
  end loop;
  return v_added;
end;
$$;

create or replace function public.sirek_submit_exam_score(p_participant uuid, p_score numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_part public.exam_participants%rowtype;
  v_sched public.exam_schedules%rowtype;
  v_app public.applications%rowtype;
  v_passing numeric;
  v_passed boolean;
begin
  if not (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin()) then
    raise exception 'Hanya Tim Penguji atau Super Admin.';
  end if;
  if p_score < 0 or p_score > 100 then
    raise exception 'Nilai harus dalam rentang 0-100.';
  end if;
  select * into v_part from public.exam_participants where id = p_participant;
  if not found then
    raise exception 'Peserta tidak ditemukan.';
  end if;
  select * into v_sched from public.exam_schedules where id = v_part.schedule_id;
  select * into v_app from public.applications where id = v_part.application_id;
  v_passing := coalesce((select value::numeric from public.system_settings where key = 'exam_passing_grade'), 60);
  v_passed := p_score >= v_passing;
  update public.exam_participants set score = p_score, status = 'completed' where id = p_participant;
  insert into public.exam_results (participant_id, application_id, total_score, passed)
  values (p_participant, v_part.application_id, p_score, v_passed)
  on conflict (participant_id) do update set total_score = excluded.total_score, passed = excluded.passed;
  if v_app.stage in ('verification','cbt') then
    update public.applications
    set stage = 'cbt', stage_status = case when v_passed then 'passed' else 'failed' end,
        overall_status = case when v_passed then overall_status else 'failed' end
    where id = v_app.id;
  end if;
  insert into public.selection_results (application_id, stage, score, passed)
  values (v_app.id, 'cbt', p_score, v_passed)
  on conflict do nothing;
  insert into public.notifications (user_id, title, body, link)
  values (
    v_app.applicant_id, 'Hasil CBT diinput',
    'Nilai CBT Anda: ' || p_score || ' (' || case when v_passed then 'LULUS' else 'TIDAK LULUS' end || ').',
    '/app/cbt'
  );
end;
$$;

-- ---------- Tes kesehatan ----------

create or replace function public.sirek_post_health_test(p_application uuid, p_passed boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app public.applications%rowtype;
begin
  if not (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin()) then
    raise exception 'Hanya Tim Penguji atau Super Admin yang dapat menerbitkan hasil tes kesehatan.';
  end if;
  select * into v_app from public.applications where id = p_application;
  if not found then
    raise exception 'Pendaftaran tidak ditemukan.';
  end if;
  update public.applications
  set stage = 'health',
      stage_status = case when p_passed then 'passed' else 'failed' end,
      overall_status = case when p_passed then overall_status else 'failed' end
  where id = p_application;
  insert into public.selection_results (application_id, stage, score, passed)
  values (p_application, 'health', 0, p_passed);
  insert into public.notifications (user_id, title, body, link)
  values (
    v_app.applicant_id, 'Hasil tes kesehatan',
    'Hasil tes kesehatan Anda: ' || case when p_passed then 'SEHAT' else 'TIDAK SEHAT' end || '.',
    '/app/health'
  );
end;
$$;

-- ---------- Wawancara ----------

create or replace function public.sirek_delete_interview_schedule(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.sirek_is_admin()) then
    raise exception 'Hanya Super Admin.';
  end if;
  if exists (select 1 from public.interview_participants where schedule_id = p_id) then
    raise exception 'Jadwal sudah memiliki peserta dan tidak dapat dihapus.';
  end if;
  delete from public.interview_schedules where id = p_id;
end;
$$;

create or replace function public.sirek_add_interview_participants(
  p_schedule uuid, p_applications uuid[]
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sched public.interview_schedules%rowtype;
  v_existing integer;
  v_added integer := 0;
  v_app public.applications%rowtype;
  v_slot timestamptz;
begin
  if not (public.sirek_is_admin() or public.sirek_has_role(auth.uid(), 'interviewer')) then
    raise exception 'Hanya Super Admin atau Tim Pewawancara.';
  end if;
  select * into v_sched from public.interview_schedules where id = p_schedule;
  if not found then
    raise exception 'Jadwal tidak ditemukan.';
  end if;
  select count(*) into v_existing from public.interview_participants where schedule_id = p_schedule;
  for i in 1..coalesce(array_length(p_applications, 1), 0) loop
    select * into v_app from public.applications where id = p_applications[i];
    exit when not found;
    continue when exists (
      select 1 from public.interview_participants
      where schedule_id = p_schedule and application_id = v_app.id);
    v_slot := v_sched.start_at + make_interval(hours => v_existing + v_added);
    insert into public.interview_participants (schedule_id, application_id, slot_start, status)
    values (p_schedule, v_app.id, v_slot, 'waiting');
    v_added := v_added + 1;
    insert into public.notifications (user_id, title, body, link)
    values (
      v_app.applicant_id, 'Undangan wawancara',
      'Anda diundang mengikuti ' || v_sched.name || ' pada ' ||
      to_char(v_slot, 'DD Mon YYYY HH24:MI') || '. Lokasi: ' || v_sched.location || '.',
      '/app/interview'
    );
  end loop;
  return v_added;
end;
$$;

create or replace function public.sirek_post_interview(
  p_application uuid, p_score numeric, p_recommendation text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app public.applications%rowtype;
  v_passing numeric;
  v_passed boolean;
begin
  if not (public.sirek_has_role(auth.uid(), 'interviewer') or public.sirek_is_admin()) then
    raise exception 'Hanya Tim Pewawancara atau Super Admin yang dapat menerbitkan hasil wawancara.';
  end if;
  select * into v_app from public.applications where id = p_application;
  if not found then
    raise exception 'Pendaftaran tidak ditemukan.';
  end if;
  v_passing := coalesce((select value::numeric from public.system_settings where key = 'exam_passing_grade'), 60);
  v_passed := p_score >= v_passing and p_recommendation <> 'not_recommended';
  update public.applications
  set stage = 'interview',
      stage_status = case when v_passed then 'passed' else 'failed' end,
      overall_status = case when v_passed then overall_status else 'failed' end,
      final_score = p_score
  where id = p_application;
  insert into public.selection_results (application_id, stage, score, passed)
  values (p_application, 'interview', p_score, v_passed);
  insert into public.notifications (user_id, title, body, link)
  values (
    v_app.applicant_id, 'Hasil wawancara diinput',
    'Nilai wawancara Anda: ' || p_score || ' (' || case when v_passed then 'LULUS' else 'TIDAK LULUS' end || ').',
    '/app/interview'
  );
end;
$$;

-- ---------- Rekapitulasi ----------

create or replace function public.sirek_recapitulation(
  p_period uuid default null, p_vacancy uuid default null, p_search text default null
)
returns table (
  application_id uuid, registration_number text, applicant_name text,
  vacancy_title text, institution_name text, assignment_type text,
  verification_passed boolean, exam_score numeric, health_passed boolean,
  interview_score numeric, final_score numeric, rank integer,
  overall_status text, published boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
-- Nama kolom hasil (OUT) bentrok dengan kolom tabel pada kueri di bawah;
-- use_column membuat referensi tanpa alias mengacu ke kolom, bukan variabel.
#variable_conflict use_column
begin
  if not (public.sirek_is_staff()) then
    raise exception 'Hanya staf yang dapat melihat rekapitulasi.';
  end if;
  return query
  with base as (
    select a.id, a.registration_number, p.full_name as applicant_name,
           v.title as vacancy_title, i.name as institution_name, v.assignment_type,
           (a.stage <> 'registration' and (a.stage <> 'verification' or a.stage_status = 'passed')) as verification_passed,
           a.overall_status, a.stage, a.rank, a.final_score as app_final,
           (select er.total_score from public.exam_results er
             join public.exam_participants ep on ep.id = er.participant_id
             where ep.application_id = a.id order by er.created_at desc limit 1) as exam_score,
           (select h.passed from public.health_test_results h
             where h.application_id = a.id order by h.created_at desc limit 1) as health_passed,
           (select round(avg(ia.total_score), 0) from public.interview_assessments ia
             where ia.application_id = a.id) as interview_score
    from public.applications a
    join public.profiles p on p.id = a.applicant_id
    join public.job_vacancies v on v.id = a.vacancy_id
    join public.institutions i on i.id = a.institution_id
    where (p_period is null or a.period_id = p_period)
      and (p_vacancy is null or a.vacancy_id = p_vacancy)
      and (p_search is null or a.registration_number ilike '%' || p_search || '%' or p.full_name ilike '%' || p_search || '%')
  ),
  weighted as (
    select b.*,
      case
        when b.exam_score is not null and b.interview_score is not null then
          round((b.exam_score * coalesce((select weight from public.selection_stages s
                   join public.applications a2 on a2.id = b.id where s.code = 'cbt' and s.period_id = a2.period_id and s.enabled), 50)
              + b.interview_score * coalesce((select weight from public.selection_stages s
                   join public.applications a3 on a3.id = b.id where s.code = 'interview' and s.period_id = a3.period_id and s.enabled), 50))
              / (coalesce((select weight from public.selection_stages s
                   join public.applications a4 on a4.id = b.id where s.code = 'cbt' and s.period_id = a4.period_id and s.enabled), 50)
                + coalesce((select weight from public.selection_stages s
                   join public.applications a5 on a5.id = b.id where s.code = 'interview' and s.period_id = a5.period_id and s.enabled), 50)), 1)
        else null
      end as computed_final
    from base b
  ),
  ranked as (
    select w.*, case
      when w.computed_final is not null and w.overall_status in ('passed','published') then
        row_number() over (partition by w.id order by w.computed_final desc)
      else null
    end as computed_rank
    from weighted w
  )
  select r.id, r.registration_number, r.applicant_name, r.vacancy_title, r.institution_name,
         r.assignment_type, r.verification_passed, r.exam_score, r.health_passed,
         r.interview_score, coalesce(r.app_final, r.computed_final), r.rank, r.overall_status,
         r.overall_status = 'published'
  from ranked r;
end;
$$;

-- ---------- Persetujuan & publikasi (Kepala Dinas) ----------

create or replace function public.sirek_approve_application(p_application uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app public.applications%rowtype;
begin
  if not (public.sirek_has_role(auth.uid(), 'head') or public.sirek_is_admin()) then
    raise exception 'Hanya Kepala Dinas atau Super Admin yang dapat menyetujui hasil.';
  end if;
  select * into v_app from public.applications where id = p_application;
  if not found then
    raise exception 'Pendaftaran tidak ditemukan.';
  end if;
  if not exists (select 1 from public.interview_assessments where application_id = p_application) then
    raise exception 'Nilai wawancara belum diinput untuk pelamar ini.';
  end if;
  update public.applications
  set stage = 'approval',
      overall_status = case when v_app.stage_status = 'failed' then 'failed' else 'passed' end
  where id = p_application;
  insert into public.notifications (user_id, title, body, link)
  values (
    v_app.applicant_id, 'Hasil disetujui',
    'Hasil seleksi Anda telah disetujui dan menunggu publikasi.', '/app/result'
  );
end;
$$;

create or replace function public.sirek_approve_all(p_period uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  v_app record;
begin
  if not (public.sirek_has_role(auth.uid(), 'head') or public.sirek_is_admin()) then
    raise exception 'Hanya Kepala Dinas atau Super Admin.';
  end if;
  for v_app in
    select * from public.applications
    where period_id = p_period and overall_status = 'in_process'
      and stage in ('interview','recap')
  loop
    update public.applications
    set stage = 'approval',
        overall_status = case when v_app.stage_status = 'failed' then 'failed' else 'passed' end
    where id = v_app.id;
    insert into public.notifications (user_id, title, body, link)
    values (v_app.applicant_id, 'Hasil disetujui',
      'Hasil seleksi Anda telah disetujui dan menunggu publikasi.', '/app/result');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.sirek_publish_results(p_period uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  v_app record;
  v_rank integer;
begin
  if not (public.sirek_has_role(auth.uid(), 'head') or public.sirek_is_admin()) then
    raise exception 'Hanya Kepala Dinas atau Super Admin yang dapat mempublikasikan hasil.';
  end if;
  for v_app in
    select * from public.applications
    where period_id = p_period and overall_status in ('passed','failed')
      and stage in ('approval','recap')
  loop
    v_rank := null;
    if v_app.overall_status = 'passed' then
      select count(*) + 1 into v_rank
      from public.applications a2
      where a2.vacancy_id = v_app.vacancy_id
        and a2.overall_status = 'published'
        and coalesce(a2.final_score, 0) > coalesce(v_app.final_score, 0);
    end if;
    update public.applications
    set stage = 'published', overall_status = 'published', published_at = now(),
        rank = coalesce(v_app.rank, v_rank)
    where id = v_app.id;
    update public.exam_results
    set published = true
    where application_id = v_app.id;
    insert into public.selection_results (application_id, stage, score, rank, passed, approved_by, published_at)
    values (
      v_app.id, 'published', coalesce(v_app.final_score, 0), coalesce(v_app.rank, v_rank),
      v_app.overall_status = 'passed', auth.uid(), now()
    );
    insert into public.notifications (user_id, title, body, link)
    values (
      v_app.applicant_id, 'Hasil seleksi dipublikasikan',
      case when v_app.overall_status = 'passed'
        then 'Selamat! Hasil seleksi Anda telah dipublikasikan. Silakan lihat detail pada menu Hasil Seleksi.'
        else 'Hasil seleksi telah dipublikasikan. Silakan lihat detail pada menu Hasil Seleksi.' end,
      '/app/result'
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
