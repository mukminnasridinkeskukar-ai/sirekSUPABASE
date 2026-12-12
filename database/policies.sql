-- ============================================================
-- SIREK — ROW LEVEL SECURITY (policies.sql)
-- Jalankan SETELAH schema.sql
-- ============================================================
-- ============================================================
-- SIREK 0009 — Row Level Security (RLS) untuk seluruh tabel.
-- Prinsip: default-deny; publik hanya data yang memang untuk publik;
-- pelamar hanya data miliknya; tim rekrutmen hanya unit/periode/tahap
-- yang ditugaskan; superadmin penuh. Log audit append-only.
-- ============================================================

alter table public.roles                 enable row level security;
alter table public.profiles              enable row level security;
alter table public.user_roles            enable row level security;
alter table public.recruiter_assignments enable row level security;
alter table public.recruitment_periods   enable row level security;
alter table public.healthcare_units      enable row level security;
alter table public.healthcare_professions enable row level security;
alter table public.job_vacancies         enable row level security;
alter table public.vacancy_requirements  enable row level security;
alter table public.document_types        enable row level security;
alter table public.applicants            enable row level security;
alter table public.applicant_educations  enable row level security;
alter table public.applicant_experiences enable row level security;
alter table public.applicant_certifications enable row level security;
alter table public.applications          enable row level security;
alter table public.application_documents enable row level security;
alter table public.verification_results  enable row level security;
alter table public.verification_logs     enable row level security;
alter table public.selection_stages      enable row level security;
alter table public.selection_schedules   enable row level security;
alter table public.selection_participants enable row level security;
alter table public.cbt_question_banks    enable row level security;
alter table public.cbt_questions         enable row level security;
alter table public.cbt_options           enable row level security;
alter table public.cbt_exam_sessions     enable row level security;
alter table public.cbt_attempts          enable row level security;
alter table public.cbt_attempt_questions enable row level security;
alter table public.cbt_answers           enable row level security;
alter table public.cbt_results           enable row level security;
alter table public.skill_instruments     enable row level security;
alter table public.skill_assessments     enable row level security;
alter table public.skill_scores          enable row level security;
alter table public.interview_questions   enable row level security;
alter table public.interview_assessments enable row level security;
alter table public.interview_scores      enable row level security;
alter table public.medical_examinations  enable row level security;
alter table public.medical_results       enable row level security;
alter table public.assessment_weights    enable row level security;
alter table public.final_rankings        enable row level security;
alter table public.final_decisions       enable row level security;
alter table public.selection_appeals     enable row level security;
alter table public.berita_acara          enable row level security;
alter table public.announcements         enable row level security;
alter table public.notifications         enable row level security;
alter table public.activity_logs         enable row level security;
alter table public.audit_logs            enable row level security;
alter table public.system_settings       enable row level security;

-- ============================================================
-- roles / selection_stages / document_types — referensi publik
-- ============================================================
create policy "roles_read" on public.roles
  for select to anon, authenticated using (true);

create policy "stages_read" on public.selection_stages
  for select to anon, authenticated using (true);

create policy "doctypes_read" on public.document_types
  for select to anon, authenticated using (is_active or is_admin());
create policy "doctypes_admin_write" on public.document_types
  for all to authenticated using (is_admin()) with check (is_admin());

-- ============================================================
-- profiles
-- ============================================================
create policy "profiles_read" on public.profiles
  for select to authenticated using (
    id = auth.uid()
    or is_admin()
    or (is_recruiter() and id in (
      select a.applicant_user_id from public.applications a
      join public.job_vacancies v on v.id = a.vacancy_id
      where has_recruiter_access(v.unit_id, a.period_id)))
  );
create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = auth.uid() and is_active_user(auth.uid()))
  with check (id = auth.uid());
create policy "profiles_admin_all" on public.profiles
  for all to authenticated using (is_admin()) with check (is_admin());
create policy "profiles_admin_delete" on public.profiles
  for delete to authenticated using (is_admin());

-- ============================================================
-- user_roles: baca sendiri; kelola superadmin
-- ============================================================
create policy "userroles_read_own" on public.user_roles
  for select to authenticated using (user_id = auth.uid() or is_admin());
create policy "userroles_admin_all" on public.user_roles
  for all to authenticated using (is_admin()) with check (is_admin());

-- ============================================================
-- recruiter_assignments: baca sendiri; kelola superadmin
-- ============================================================
create policy "assignments_read" on public.recruiter_assignments
  for select to authenticated using (user_id = auth.uid() or is_admin());
create policy "assignments_admin_all" on public.recruiter_assignments
  for all to authenticated using (is_admin()) with check (is_admin());

-- ============================================================
-- recruitment_periods
-- ============================================================
create policy "periods_read" on public.recruitment_periods
  for select to anon, authenticated using (
    deleted_at is null
    and (
      (is_public and status in ('segera_dibuka','dibuka','ditutup','dalam_seleksi','selesai'))
      or is_admin() or is_recruiter()
    )
  );
create policy "periods_admin_write" on public.recruitment_periods
  for all to authenticated using (is_admin() and deleted_at is null) with check (is_admin());

-- ============================================================
-- healthcare_units / professions
-- ============================================================
create policy "units_read" on public.healthcare_units
  for select to anon, authenticated using (deleted_at is null);
create policy "units_admin_write" on public.healthcare_units
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "professions_read" on public.healthcare_professions
  for select to anon, authenticated using (true);
create policy "professions_admin_write" on public.healthcare_professions
  for all to authenticated using (is_admin()) with check (is_admin());

-- ============================================================
-- job_vacancies + vacancy_requirements
-- ============================================================
create policy "vacancies_read" on public.job_vacancies
  for select to anon, authenticated using (
    deleted_at is null
    and (
      is_admin() or is_recruiter()
      or (status = 'aktif' and exists (
        select 1 from public.recruitment_periods p
        where p.id = period_id and p.is_public
          and p.status in ('segera_dibuka','dibuka','ditutup','dalam_seleksi','selesai')))
    )
  );
create policy "vacancies_admin_write" on public.job_vacancies
  for all to authenticated using (is_admin() and deleted_at is null) with check (is_admin());

create policy "vacreq_read" on public.vacancy_requirements
  for select to anon, authenticated using (
    is_admin() or exists (
      select 1 from public.job_vacancies v
      where v.id = vacancy_id and v.deleted_at is null
        and (v.status = 'aktif' or is_admin() or is_recruiter()))
  );
create policy "vacreq_admin_write" on public.vacancy_requirements
  for all to authenticated using (is_admin()) with check (is_admin());

-- ============================================================
-- applicants
-- ============================================================
create policy "applicants_read" on public.applicants
  for select to authenticated using (
    user_id = auth.uid() or is_admin() or (is_recruiter() and id in (
      select a.applicant_user_id from public.applications a
      join public.job_vacancies v on v.id = a.vacancy_id
      where has_recruiter_access(v.unit_id, a.period_id)))
  );
create policy "applicants_insert_own" on public.applicants
  for insert to authenticated with check (user_id = auth.uid() and is_active_user());
create policy "applicants_update_own" on public.applicants
  for update to authenticated
  using (user_id = auth.uid() and is_active_user())
  with check (user_id = auth.uid());
create policy "applicants_admin_all" on public.applicants
  for all to authenticated using (is_admin()) with check (is_admin());

-- ============================================================
-- pendidikan / pengalaman / sertifikasi (milik pelamar sendiri)
-- ============================================================
create policy "edu_read" on public.applicant_educations
  for select to authenticated using (
    is_admin()
    or exists (select 1 from public.applicants ap
               where ap.id = applicant_id and ap.user_id = auth.uid())
    or (is_recruiter() and applicant_id in (
      select a.applicant_id from public.applications a
      join public.job_vacancies v on v.id = a.vacancy_id
      where has_recruiter_access(v.unit_id, a.period_id)))
  );
create policy "edu_write_own" on public.applicant_educations
  for all to authenticated
  using (exists (select 1 from public.applicants ap where ap.id = applicant_id and ap.user_id = auth.uid()))
  with check (exists (select 1 from public.applicants ap where ap.id = applicant_id and ap.user_id = auth.uid()));
create policy "edu_admin_all" on public.applicant_educations
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "exp_read" on public.applicant_experiences
  for select to authenticated using (
    is_admin()
    or exists (select 1 from public.applicants ap
               where ap.id = applicant_id and ap.user_id = auth.uid())
    or (is_recruiter() and applicant_id in (
      select a.applicant_id from public.applications a
      join public.job_vacancies v on v.id = a.vacancy_id
      where has_recruiter_access(v.unit_id, a.period_id)))
  );
create policy "exp_write_own" on public.applicant_experiences
  for all to authenticated
  using (exists (select 1 from public.applicants ap where ap.id = applicant_id and ap.user_id = auth.uid()))
  with check (exists (select 1 from public.applicants ap where ap.id = applicant_id and ap.user_id = auth.uid()));
create policy "exp_admin_all" on public.applicant_experiences
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "cert_read" on public.applicant_certifications
  for select to authenticated using (
    is_admin()
    or exists (select 1 from public.applicants ap
               where ap.id = applicant_id and ap.user_id = auth.uid())
    or (is_recruiter() and applicant_id in (
      select a.applicant_id from public.applications a
      join public.job_vacancies v on v.id = a.vacancy_id
      where has_recruiter_access(v.unit_id, a.period_id)))
  );
create policy "cert_write_own" on public.applicant_certifications
  for all to authenticated
  using (exists (select 1 from public.applicants ap where ap.id = applicant_id and ap.user_id = auth.uid()))
  with check (exists (select 1 from public.applicants ap where ap.id = applicant_id and ap.user_id = auth.uid()));
create policy "cert_admin_all" on public.applicant_certifications
  for all to authenticated using (is_admin()) with check (is_admin());

-- ============================================================
-- applications
-- ============================================================
create policy "applications_read" on public.applications
  for select to authenticated using (
    applicant_user_id = auth.uid()
    or is_admin()
    or (is_recruiter() and has_recruiter_access(
          (select v.unit_id from public.job_vacancies v where v.id = vacancy_id),
          period_id))
  );
create policy "applications_insert_own" on public.applications
  for insert to authenticated
  with check (applicant_user_id = auth.uid() and is_active_user() and is_applicant());
create policy "applications_update_own" on public.applications
  for update to authenticated
  using (applicant_user_id = auth.uid() and status in ('draft','need_fix') and is_active_user())
  with check (applicant_user_id = auth.uid());
create policy "applications_staff_update" on public.applications
  for update to authenticated
  using (
    is_admin()
    or (is_recruiter() and has_recruiter_access(
          (select v.unit_id from public.job_vacancies v where v.id = vacancy_id),
          period_id))
  )
  with check (
    is_admin()
    or (is_recruiter() and has_recruiter_access(
          (select v.unit_id from public.job_vacancies v where v.id = vacancy_id),
          period_id))
  );
create policy "applications_admin_delete" on public.applications
  for delete to authenticated using (is_admin());

-- ============================================================
-- application_documents
-- ============================================================
create policy "appdocs_read" on public.application_documents
  for select to authenticated using (
    applicant_user_id = auth.uid()
    or is_admin()
    or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id)))
  );
create policy "appdocs_insert_own" on public.application_documents
  for insert to authenticated
  with check (
    exists (select 1 from public.applications a
            where a.id = application_id and a.applicant_user_id = auth.uid()
              and a.status in ('draft','need_fix') and is_active_user())
    or is_admin()
  );
create policy "appdocs_update_own" on public.application_documents
  for update to authenticated
  using (
    applicant_user_id = auth.uid()
      and exists (select 1 from public.applications a
                  where a.id = application_id and a.status in ('draft','need_fix'))
    or is_admin()
  )
  with check (
    applicant_user_id = auth.uid()
      and exists (select 1 from public.applications a
                  where a.id = application_id and a.status in ('draft','need_fix'))
    or is_admin()
  );
create policy "appdocs_staff_update" on public.application_documents
  for update to authenticated
  using (
    is_admin() or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id)))
  )
  with check (
    is_admin() or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id)))
  );
create policy "appdocs_delete_own" on public.application_documents
  for delete to authenticated
  using (
    is_admin()
    or (applicant_user_id = auth.uid()
        and exists (select 1 from public.applications a
                    where a.id = application_id and a.status in ('draft','need_fix')))
  );

-- ============================================================
-- verifikasi administrasi
-- ============================================================
create policy "verification_read" on public.verification_results
  for select to authenticated using (
    is_admin()
    or exists (select 1 from public.applications a
               where a.id = application_id and a.applicant_user_id = auth.uid())
    or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id, 'administrasi')))
  );
create policy "verification_staff_write" on public.verification_results
  for all to authenticated
  using (
    is_admin() or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id, 'administrasi')))
  )
  with check (
    is_admin() or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id, 'administrasi')))
  );

create policy "verlog_read" on public.verification_logs
  for select to authenticated using (
    is_admin()
    or exists (select 1 from public.applications a
               where a.id = application_id and a.applicant_user_id = auth.uid())
    or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id, 'administrasi')))
  );
create policy "verlog_staff_insert" on public.verification_logs
  for insert to authenticated with check (
    is_admin() or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id, 'administrasi')))
  );

-- ============================================================
-- jadwal & peserta seleksi
-- ============================================================
create policy "schedules_read" on public.selection_schedules
  for select to anon, authenticated using (
    (is_published and exists (
      select 1 from public.recruitment_periods p
      where p.id = period_id and p.is_public
        and p.status in ('segera_dibuka','dibuka','ditutup','dalam_seleksi','selesai')))
    or is_admin()
    or (is_recruiter() and has_recruiter_access(
          unit_id, period_id,
          (select s.code from public.selection_stages s where s.id = stage_id)))
  );
create policy "schedules_staff_write" on public.selection_schedules
  for all to authenticated
  using (
    is_admin() or (is_recruiter() and has_recruiter_access(
      unit_id, period_id,
      (select s.code from public.selection_stages s where s.id = stage_id)))
  )
  with check (
    is_admin() or (is_recruiter() and has_recruiter_access(
      unit_id, period_id,
      (select s.code from public.selection_stages s where s.id = stage_id)))
  );

create policy "participants_read" on public.selection_participants
  for select to authenticated using (
    is_admin()
    or exists (select 1 from public.applications a
               where a.id = application_id and a.applicant_user_id = auth.uid())
    or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id,
              (select s.code from public.selection_stages s where s.id = stage_id))))
  );
create policy "participants_staff_write" on public.selection_participants
  for all to authenticated
  using (
    is_admin() or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id,
              (select s.code from public.selection_stages s where s.id = stage_id))))
  )
  with check (
    is_admin() or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id,
              (select s.code from public.selection_stages s where s.id = stage_id))))
  );

-- ============================================================
-- CBT — kunci jawaban & bank soal hanya superadmin
-- ============================================================
create policy "banks_admin" on public.cbt_question_banks
  for all to authenticated using (is_admin()) with check (is_admin());
create policy "banks_recruiter_read" on public.cbt_question_banks
  for select to authenticated using (is_recruiter());

create policy "questions_admin" on public.cbt_questions
  for all to authenticated using (is_admin()) with check (is_admin());
create policy "options_admin" on public.cbt_options
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "sessions_read_staff" on public.cbt_exam_sessions
  for select to authenticated using (
    is_admin()
    or (is_recruiter() and has_recruiter_access(unit_id, period_id, 'cbt'))
  );
create policy "sessions_admin_write" on public.cbt_exam_sessions
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "attempts_read" on public.cbt_attempts
  for select to authenticated using (
    applicant_user_id = auth.uid()
    or is_admin()
    or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id, 'cbt')))
  );

create policy "attemptq_read" on public.cbt_attempt_questions
  for select to authenticated using (
    is_admin() or exists (
      select 1 from public.cbt_attempts at
      where at.id = attempt_id and at.applicant_user_id = auth.uid())
  );

create policy "answers_read" on public.cbt_answers
  for select to authenticated using (
    is_admin() or exists (
      select 1 from public.cbt_attempts at
      where at.id = attempt_id and at.applicant_user_id = auth.uid())
  );
create policy "answers_write_own" on public.cbt_answers
  for all to authenticated
  using (
    exists (select 1 from public.cbt_attempts at
            where at.id = attempt_id and at.applicant_user_id = auth.uid()
              and at.status = 'berlangsung')
    or is_admin()
  )
  with check (
    exists (select 1 from public.cbt_attempts at
            where at.id = attempt_id and at.applicant_user_id = auth.uid()
              and at.status = 'berlangsung')
    or is_admin()
  );

create policy "cbtresults_read" on public.cbt_results
  for select to authenticated using (
    is_admin()
    or (applicant_user_id = auth.uid() and published_at is not null)
    or (is_recruiter() and exists (
      select 1 from public.applications a
      where a.id = application_id
        and has_recruiter_access(
              (select v.unit_id from public.job_vacancies v where v.id = a.vacancy_id),
              a.period_id, 'cbt')))
  );
create policy "cbtresults_admin_write" on public.cbt_results
  for update to authenticated using (is_admin()) with check (is_admin());

-- ============================================================
-- tes skill
-- ============================================================
create policy "skillinstr_read" on public.skill_instruments
  for select to authenticated using (is_admin() or is_recruiter());
create policy "skillinstr_admin_write" on public.skill_instruments
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "skillassess_read" on public.skill_assessments
  for select to authenticated using (
    is_admin()
    or (is_recruiter() and has_recruiter_access(unit_id, period_id, 'skill'))
  );
create policy "skillassess_staff_write" on public.skill_assessments
  for all to authenticated
  using (is_admin() or (is_recruiter() and has_recruiter_access(unit_id, period_id, 'skill')))
  with check (is_admin() or (is_recruiter() and has_recruiter_access(unit_id, period_id, 'skill')));

create policy "skillscores_read" on public.skill_scores
  for select to authenticated using (
    is_admin()
    or assessor_id = auth.uid()
    or (is_recruiter() and exists (
      select 1 from public.skill_assessments sa
      where sa.id = assessment_id
        and has_recruiter_access(sa.unit_id, sa.period_id, 'skill')))
  );
create policy "skillscores_assessor_write" on public.skill_scores
  for all to authenticated
  using (
    is_admin()
    or (assessor_id = auth.uid() and exists (
      select 1 from public.skill_assessments sa
      where sa.id = assessment_id
        and has_recruiter_access(sa.unit_id, sa.period_id, 'skill')))
  )
  with check (
    is_admin()
    or (assessor_id = auth.uid() and exists (
      select 1 from public.skill_assessments sa
      where sa.id = assessment_id
        and has_recruiter_access(sa.unit_id, sa.period_id, 'skill')))
  );

-- ============================================================
-- wawancara
-- ============================================================
create policy "intq_read" on public.interview_questions
  for select to authenticated using (is_admin() or is_recruiter());
create policy "intq_admin_write" on public.interview_questions
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "intassess_read" on public.interview_assessments
  for select to authenticated using (
    is_admin()
    or (is_recruiter() and has_recruiter_access(unit_id, period_id, 'wawancara'))
  );
create policy "intassess_staff_write" on public.interview_assessments
  for all to authenticated
  using (is_admin() or (is_recruiter() and has_recruiter_access(unit_id, period_id, 'wawancara')))
  with check (is_admin() or (is_recruiter() and has_recruiter_access(unit_id, period_id, 'wawancara')));

create policy "intscores_read" on public.interview_scores
  for select to authenticated using (
    is_admin()
    or interviewer_id = auth.uid()
    or (is_recruiter() and exists (
      select 1 from public.interview_assessments ia
      where ia.id = assessment_id
        and has_recruiter_access(ia.unit_id, ia.period_id, 'wawancara')))
  );
create policy "intscores_interviewer_write" on public.interview_scores
  for all to authenticated
  using (
    is_admin()
    or (interviewer_id = auth.uid() and exists (
      select 1 from public.interview_assessments ia
      where ia.id = assessment_id
        and has_recruiter_access(ia.unit_id, ia.period_id, 'wawancara')))
  )
  with check (
    is_admin()
    or (interviewer_id = auth.uid() and exists (
      select 1 from public.interview_assessments ia
      where ia.id = assessment_id
        and has_recruiter_access(ia.unit_id, ia.period_id, 'wawancara')))
  );

-- ============================================================
-- tes kesehatan (data pribadi spesifik — akses ketat)
-- ============================================================
create policy "medexam_read" on public.medical_examinations
  for select to authenticated using (
    is_admin()
    or (is_recruiter() and has_recruiter_access(unit_id, period_id, 'kesehatan'))
  );
create policy "medexam_staff_write" on public.medical_examinations
  for all to authenticated
  using (is_admin() or (is_recruiter() and has_recruiter_access(unit_id, period_id, 'kesehatan')))
  with check (is_admin() or (is_recruiter() and has_recruiter_access(unit_id, period_id, 'kesehatan')));

create policy "medresults_read" on public.medical_results
  for select to authenticated using (
    is_admin()
    or examiner_id = auth.uid()
    or (is_recruiter() and exists (
      select 1 from public.medical_examinations me
      where me.id = examination_id
        and has_recruiter_access(me.unit_id, me.period_id, 'kesehatan')))
    or exists (select 1 from public.applications a
               where a.id = application_id and a.applicant_user_id = auth.uid())
  );
create policy "medresults_staff_write" on public.medical_results
  for all to authenticated
  using (
    is_admin()
    or (examiner_id = auth.uid() and exists (
      select 1 from public.medical_examinations me
      where me.id = examination_id
        and has_recruiter_access(me.unit_id, me.period_id, 'kesehatan')))
  )
  with check (
    is_admin()
    or (examiner_id = auth.uid() and exists (
      select 1 from public.medical_examinations me
      where me.id = examination_id
        and has_recruiter_access(me.unit_id, me.period_id, 'kesehatan')))
  );

-- ============================================================
-- bobot, rekap, keputusan, sanggahan, berita acara
-- ============================================================
create policy "weights_read" on public.assessment_weights
  for select to authenticated using (is_admin() or is_recruiter());
create policy "weights_admin_write" on public.assessment_weights
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "rankings_read" on public.final_rankings
  for select to authenticated using (
    is_admin()
    or (is_recruiter() and has_recruiter_access(unit_id, period_id))
    or (exists (select 1 from public.applications a
                where a.id = application_id and a.applicant_user_id = auth.uid())
        and application_id in (
          select d.application_id from public.final_decisions d where d.published))
  );
create policy "rankings_admin_write" on public.final_rankings
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "decisions_read" on public.final_decisions
  for select to authenticated using (
    is_admin()
    or (exists (select 1 from public.applications a
                where a.id = application_id and a.applicant_user_id = auth.uid())
        and published)
    or (is_recruiter() and has_recruiter_access(
          (select v.unit_id from public.job_vacancies v
           join public.applications a on a.vacancy_id = v.id
           where a.id = application_id),
          period_id))
  );
create policy "decisions_admin_write" on public.final_decisions
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "appeals_read" on public.selection_appeals
  for select to authenticated using (
    is_admin()
    or exists (select 1 from public.applications a
               where a.id = application_id and a.applicant_user_id = auth.uid())
    or (is_recruiter() and has_recruiter_access(
          (select v.unit_id from public.job_vacancies v
           join public.applications a on a.vacancy_id = v.id
           where a.id = application_id),
          (select a2.period_id from public.applications a2
           join public.job_vacancies v2 on a2.vacancy_id = v2.id
           where a2.id = application_id)))
  );
create policy "appeals_insert_own" on public.selection_appeals
  for insert to authenticated with check (
    exists (select 1 from public.applications a
            where a.id = application_id and a.applicant_user_id = auth.uid())
  );
create policy "appeals_staff_update" on public.selection_appeals
  for update to authenticated
  using (is_admin() or is_recruiter())
  with check (is_admin() or is_recruiter());

create policy "ba_read" on public.berita_acara
  for select to authenticated using (
    is_admin()
    or (is_recruiter() and has_recruiter_access(unit_id, period_id))
  );
create policy "ba_staff_write" on public.berita_acara
  for all to authenticated
  using (is_admin() or (is_recruiter() and has_recruiter_access(unit_id, period_id)))
  with check (is_admin() or (is_recruiter() and has_recruiter_access(unit_id, period_id)));

-- ============================================================
-- pengumuman, notifikasi, log, settings
-- ============================================================
create policy "announcements_read" on public.announcements
  for select to anon, authenticated using (
    is_admin()
    or (is_published and show_public)
  );
create policy "announcements_admin_write" on public.announcements
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "notifications_read_own" on public.notifications
  for select to authenticated using (user_id = auth.uid() or is_admin());
create policy "notifications_update_own" on public.notifications
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy "notifications_admin_all" on public.notifications
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "activity_insert_own" on public.activity_logs
  for insert to authenticated with check (user_id = auth.uid());
create policy "activity_admin_read" on public.activity_logs
  for select to authenticated using (is_admin());

create policy "audit_admin_read" on public.audit_logs
  for select to authenticated using (is_admin());
-- Tanpa policy insert/update/delete untuk pengguna: audit_logs hanya ditulis trigger
-- (security definer) → tidak dapat dimodifikasi atau dihapus oleh pengguna mana pun.

create policy "settings_read" on public.system_settings
  for select to anon, authenticated using (is_public or is_admin());
create policy "settings_admin_write" on public.system_settings
  for all to authenticated using (is_admin()) with check (is_admin());
