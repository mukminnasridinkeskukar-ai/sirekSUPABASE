-- ============================================================
-- SIREK - MIGRATION 0005: PERBAIKAN KEAMANAN & RLS (idempotent)
--
-- Jalankan file ini bila database Anda sudah pernah menjalankan
-- migration 0001-0004 versi lama. Untuk instalasi baru, jalankan
-- 0001-0005 berurutan sekali; 0005 aman diulang karena hanya
-- memakai create or replace / drop policy if exists /
-- create index if not exists.
--
-- Isi:
--   1. Guard peran pada sirek_post_health_test (penguji/admin),
--      sirek_post_interview (pewawancara/admin), dan
--      sirek_recapitulation (staf) - sebelumnya bisa dipanggil
--      pengguna mana pun termasuk pelamar.
--   2. Revoke PUBLIC pada sirek_recompute_verification (fungsi
--      internal, bukan RPC publik).
--   3. Policy RLS update/delete exam_participants - tanpa ini,
--      perubahan kehadiran & penghapusan peserta CBT dari UI
--      penguji tidak berpengaruh (diblok RLS tanpa galat).
--   4. Index FK tambahan untuk kinerja kueri staf/RLS.
-- ============================================================

-- ---------- 1. Fungsi bisnis dengan guard peran ----------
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

-- ---------- 2. Fungsi internal tidak lagi bisa dipanggil publik ----------
revoke execute on function public.sirek_recompute_verification(uuid) from public, anon;

-- ---------- 3. Policy RLS exam_participants (update & delete) ----------
drop policy if exists "exam_participants_update_examiner_admin" on public.exam_participants;
create policy "exam_participants_update_examiner_admin" on public.exam_participants
  for update to authenticated
  using (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin())
  with check (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin());

drop policy if exists "exam_participants_delete_examiner_admin" on public.exam_participants;
create policy "exam_participants_delete_examiner_admin" on public.exam_participants
  for delete to authenticated
  using (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin());

-- ---------- 4. Index FK tambahan (idempotent) ----------
create index if not exists idx_applications_institution on public.applications(institution_id);
create index if not exists idx_vacancies_institution on public.job_vacancies(institution_id);
create index if not exists idx_vacancies_period on public.job_vacancies(period_id);
create index if not exists idx_objections_application on public.objections(application_id);
create index if not exists idx_verifications_document on public.document_verifications(document_id);
create index if not exists idx_verifications_verifier on public.document_verifications(verifier_id);
create index if not exists idx_exam_schedules_period on public.exam_schedules(period_id);
create index if not exists idx_exam_schedules_bank on public.exam_schedules(bank_id);
create index if not exists idx_exam_schedules_vacancy on public.exam_schedules(vacancy_id);
create index if not exists idx_iv_schedules_period on public.interview_schedules(period_id);
create index if not exists idx_documents_verified_by on public.application_documents(verified_by);
