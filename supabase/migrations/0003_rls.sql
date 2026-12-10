-- ============================================================
-- SIREK - MIGRATION 0003: ROW LEVEL SECURITY
-- Prinsip Least Privilege: setiap pengguna hanya dapat mengakses
-- data sesuai peran dan kepemilikan datanya.
-- ============================================================

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.applicant_data enable row level security;
alter table public.institutions enable row level security;
alter table public.recruitment_periods enable row level security;
alter table public.selection_stages enable row level security;
alter table public.job_vacancies enable row level security;
alter table public.applications enable row level security;
alter table public.document_types enable row level security;
alter table public.application_documents enable row level security;
alter table public.document_verifications enable row level security;
alter table public.objections enable row level security;
alter table public.objection_responses enable row level security;
alter table public.exam_question_banks enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_schedules enable row level security;
alter table public.exam_participants enable row level security;
alter table public.exam_results enable row level security;
alter table public.health_test_results enable row level security;
alter table public.interview_schedules enable row level security;
alter table public.interview_participants enable row level security;
alter table public.interview_assessments enable row level security;
alter table public.selection_results enable row level security;
alter table public.announcements enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.system_settings enable row level security;

-- ---------- profiles ----------
create policy "profiles_select_self_or_staff" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.sirek_is_staff());
create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.sirek_is_admin())
  with check (id = auth.uid() or public.sirek_is_admin());

-- ---------- user_roles ----------
create policy "user_roles_select_self_or_staff" on public.user_roles
  for select to authenticated
  using (user_id = auth.uid() or public.sirek_is_staff());

-- ---------- applicant_data ----------
create policy "applicant_data_select_own_or_staff" on public.applicant_data
  for select to authenticated
  using (profile_id = auth.uid() or public.sirek_is_staff());
create policy "applicant_data_update_own" on public.applicant_data
  for update to authenticated
  using (profile_id = auth.uid() or public.sirek_is_admin())
  with check (profile_id = auth.uid() or public.sirek_is_admin());
create policy "applicant_data_insert_own" on public.applicant_data
  for insert to authenticated
  with check (profile_id = auth.uid());

-- ---------- master data: dibaca semua pengguna terautentikasi ----------
create policy "institutions_read" on public.institutions
  for select to authenticated using (true);
create policy "institutions_write_admin" on public.institutions
  for all to authenticated
  using (public.sirek_is_admin()) with check (public.sirek_is_admin());

create policy "periods_read" on public.recruitment_periods
  for select to authenticated using (true);
create policy "periods_write_admin" on public.recruitment_periods
  for all to authenticated
  using (public.sirek_is_admin()) with check (public.sirek_is_admin());

create policy "stages_read" on public.selection_stages
  for select to authenticated using (true);
create policy "stages_write_admin" on public.selection_stages
  for all to authenticated
  using (public.sirek_is_admin()) with check (public.sirek_is_admin());

create policy "vacancies_read" on public.job_vacancies
  for select to authenticated using (true);
create policy "vacancies_write_admin" on public.job_vacancies
  for all to authenticated
  using (public.sirek_is_admin()) with check (public.sirek_is_admin());

create policy "document_types_read" on public.document_types
  for select to authenticated using (true);
create policy "document_types_write_admin" on public.document_types
  for all to authenticated
  using (public.sirek_is_admin()) with check (public.sirek_is_admin());

-- ---------- applications ----------
create policy "applications_select_own_or_staff" on public.applications
  for select to authenticated
  using (applicant_id = auth.uid() or public.sirek_is_staff());
-- Pendaftaran hanya lewat RPC sirek_apply_to_vacancy (security definer).
create policy "applications_update_admin_or_verifier" on public.applications
  for update to authenticated
  using (
    public.sirek_is_admin()
    or assigned_verifier_id = auth.uid()
    or public.sirek_has_role(auth.uid(), 'head')
  )
  with check (
    public.sirek_is_admin()
    or assigned_verifier_id = auth.uid()
    or public.sirek_has_role(auth.uid(), 'head')
  );

-- ---------- application_documents ----------
create policy "documents_select_own_or_staff" on public.application_documents
  for select to authenticated
  using (applicant_id = auth.uid() or public.sirek_is_staff());
create policy "documents_insert_own" on public.application_documents
  for insert to authenticated
  with check (
    applicant_id = auth.uid()
    and exists (
      select 1 from public.applications a
      where a.id = application_id and a.applicant_id = auth.uid()
        and a.stage in ('registration','verification')
    )
  );
create policy "documents_delete_own_unverified" on public.application_documents
  for delete to authenticated
  using (applicant_id = auth.uid() and status <> 'verified');
-- Perubahan status verifikasi hanya lewat RPC sirek_verify_document.

-- ---------- document_verifications ----------
create policy "verifications_read_staff" on public.document_verifications
  for select to authenticated using (public.sirek_is_staff());
create policy "verifications_insert_verifier" on public.document_verifications
  for insert to authenticated
  with check (
    verifier_id = auth.uid()
    and (public.sirek_has_role(auth.uid(), 'verifier') or public.sirek_is_admin())
  );

-- ---------- objections ----------
create policy "objections_select_own_or_staff" on public.objections
  for select to authenticated
  using (applicant_id = auth.uid() or public.sirek_is_staff());
create policy "objections_insert_own" on public.objections
  for insert to authenticated
  with check (
    applicant_id = auth.uid()
    and exists (
      select 1 from public.applications a
      where a.id = application_id and a.applicant_id = auth.uid()
    )
  );

-- ---------- objection_responses ----------
create policy "responses_read_own_or_staff" on public.objection_responses
  for select to authenticated
  using (
    public.sirek_is_staff()
    or exists (
      select 1 from public.objections o
      where o.id = objection_id and o.applicant_id = auth.uid()
    )
  );
create policy "responses_insert_staff" on public.objection_responses
  for insert to authenticated
  with check (responder_id = auth.uid() and public.sirek_is_staff());

-- ---------- bank soal & CBT (staf) ----------
create policy "banks_read_staff" on public.exam_question_banks
  for select to authenticated using (public.sirek_is_staff());
create policy "banks_write_examiner_admin" on public.exam_question_banks
  for all to authenticated
  using (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin())
  with check (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin());

create policy "questions_read_staff" on public.exam_questions
  for select to authenticated using (public.sirek_is_staff());
create policy "questions_write_examiner_admin" on public.exam_questions
  for all to authenticated
  using (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin())
  with check (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin());

create policy "exam_schedules_read_staff" on public.exam_schedules
  for select to authenticated using (public.sirek_is_staff());
create policy "exam_schedules_write_examiner_admin" on public.exam_schedules
  for all to authenticated
  using (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin())
  with check (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin());

create policy "exam_participants_read_staff" on public.exam_participants
  for select to authenticated
  using (
    public.sirek_is_staff()
    or exists (
      select 1 from public.applications a
      where a.id = exam_participants.application_id and a.applicant_id = auth.uid()
    )
  );
-- Tanpa kebijakan UPDATE/DELETE, kehadiran (status) dan penghapusan peserta
-- CBT dari UI penguji tidak berpengaruh (diblok RLS tanpa galat).
create policy "exam_participants_update_examiner_admin" on public.exam_participants
  for update to authenticated
  using (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin())
  with check (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin());
create policy "exam_participants_delete_examiner_admin" on public.exam_participants
  for delete to authenticated
  using (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin());

create policy "exam_results_read_staff" on public.exam_results
  for select to authenticated
  using (
    public.sirek_is_staff()
    or exists (
      select 1 from public.applications a
      where a.id = exam_results.application_id and a.applicant_id = auth.uid()
    )
  );

-- ---------- tes kesehatan ----------
create policy "health_read_staff" on public.health_test_results
  for select to authenticated
  using (
    public.sirek_is_staff()
    or exists (
      select 1 from public.applications a
      where a.id = health_test_results.application_id and a.applicant_id = auth.uid()
    )
  );
create policy "health_write_examiner_admin" on public.health_test_results
  for all to authenticated
  using (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin())
  with check (public.sirek_has_role(auth.uid(), 'examiner') or public.sirek_is_admin());

-- ---------- wawancara ----------
create policy "iv_schedules_read_staff" on public.interview_schedules
  for select to authenticated using (public.sirek_is_staff());
create policy "iv_schedules_write_admin" on public.interview_schedules
  for all to authenticated
  using (public.sirek_is_admin()) with check (public.sirek_is_admin());

create policy "iv_participants_read_staff" on public.interview_participants
  for select to authenticated
  using (
    public.sirek_is_staff()
    or exists (
      select 1 from public.applications a
      where a.id = interview_participants.application_id and a.applicant_id = auth.uid()
    )
  );

create policy "iv_assessments_read_staff" on public.interview_assessments
  for select to authenticated
  using (
    public.sirek_is_staff()
    or exists (
      select 1 from public.applications a
      where a.id = interview_assessments.application_id and a.applicant_id = auth.uid()
    )
  );
create policy "iv_assessments_insert_self" on public.interview_assessments
  for insert to authenticated
  with check (interviewer_id = auth.uid() and public.sirek_has_role(auth.uid(), 'interviewer'));
create policy "iv_assessments_update_self_or_admin" on public.interview_assessments
  for update to authenticated
  using (interviewer_id = auth.uid() or public.sirek_is_admin())
  with check (interviewer_id = auth.uid() or public.sirek_is_admin());

-- ---------- selection_results ----------
create policy "results_read_own_or_staff" on public.selection_results
  for select to authenticated
  using (
    public.sirek_is_staff()
    or exists (
      select 1 from public.applications a
      where a.id = selection_results.application_id and a.applicant_id = auth.uid()
    )
  );
-- Penulisan hasil hanya lewat RPC (security definer).

-- ---------- announcements ----------
create policy "announcements_read" on public.announcements
  for select to authenticated using (true);
create policy "announcements_write_admin" on public.announcements
  for all to authenticated
  using (public.sirek_is_admin()) with check (public.sirek_is_admin());

-- ---------- notifications ----------
create policy "notifications_own_all" on public.notifications
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- audit_logs (append-only, hanya admin membaca) ----------
create policy "audit_select_admin" on public.audit_logs
  for select to authenticated using (public.sirek_is_admin());
-- Tidak ada policy insert/update/delete untuk pengguna biasa:
-- penulisan hanya terjadi melalui fungsi SECURITY DEFINER sirek_audit.

-- ---------- system_settings ----------
create policy "settings_read" on public.system_settings
  for select to authenticated using (true);
create policy "settings_write_admin" on public.system_settings
  for all to authenticated
  using (public.sirek_is_admin()) with check (public.sirek_is_admin());

-- ---------- Hak akses fungsi (RPC) ----------
revoke execute on function public.sirek_audit(text,text,text,text,jsonb,jsonb) from public, anon;
revoke execute on function public.sirek_broadcast(text,text,text,text,uuid[]) from public, anon;
revoke execute on function public.sirek_create_user(text,text,text,text[],text) from public, anon;
revoke execute on function public.sirek_set_roles(uuid,text[]) from public, anon;
revoke execute on function public.sirek_delete_user(uuid) from public, anon;
revoke execute on function public.sirek_delete_institution(uuid) from public, anon;
revoke execute on function public.sirek_delete_period(uuid) from public, anon;
revoke execute on function public.sirek_activate_period(uuid) from public, anon;
revoke execute on function public.sirek_delete_vacancy(uuid) from public, anon;
revoke execute on function public.sirek_apply_to_vacancy(uuid) from public, anon;
revoke execute on function public.sirek_verify_document(uuid,text,text) from public, anon;
revoke execute on function public.sirek_set_stage(uuid,text,text) from public, anon;
revoke execute on function public.sirek_respond_objection(uuid,text,text) from public, anon;
revoke execute on function public.sirek_delete_bank(uuid) from public, anon;
revoke execute on function public.sirek_delete_exam_schedule(uuid) from public, anon;
revoke execute on function public.sirek_add_exam_participants(uuid,uuid[]) from public, anon;
revoke execute on function public.sirek_submit_exam_score(uuid,numeric) from public, anon;
revoke execute on function public.sirek_post_health_test(uuid,boolean) from public, anon;
revoke execute on function public.sirek_delete_interview_schedule(uuid) from public, anon;
revoke execute on function public.sirek_add_interview_participants(uuid,uuid[]) from public, anon;
revoke execute on function public.sirek_post_interview(uuid,numeric,text) from public, anon;
revoke execute on function public.sirek_recapitulation(uuid,uuid,text) from public, anon;
revoke execute on function public.sirek_approve_application(uuid) from public, anon;
revoke execute on function public.sirek_approve_all(uuid) from public, anon;
revoke execute on function public.sirek_publish_results(uuid) from public, anon;
-- Fungsi internal (dipanggil lewat sirek_verify_document), bukan RPC publik:
-- tanpa revoke, PUBLIC bisa memanggilnya langsung dan memaksa rekomputasi
-- tahapan aplikasi apa pun, melewati RLS.
revoke execute on function public.sirek_recompute_verification(uuid) from public, anon;

grant execute on function public.sirek_audit(text,text,text,text,jsonb,jsonb) to authenticated;
grant execute on function public.sirek_broadcast(text,text,text,text,uuid[]) to authenticated;
grant execute on function public.sirek_create_user(text,text,text,text[],text) to authenticated;
grant execute on function public.sirek_set_roles(uuid,text[]) to authenticated;
grant execute on function public.sirek_delete_user(uuid) to authenticated;
grant execute on function public.sirek_delete_institution(uuid) to authenticated;
grant execute on function public.sirek_delete_period(uuid) to authenticated;
grant execute on function public.sirek_activate_period(uuid) to authenticated;
grant execute on function public.sirek_delete_vacancy(uuid) to authenticated;
grant execute on function public.sirek_apply_to_vacancy(uuid) to authenticated;
grant execute on function public.sirek_verify_document(uuid,text,text) to authenticated;
grant execute on function public.sirek_set_stage(uuid,text,text) to authenticated;
grant execute on function public.sirek_respond_objection(uuid,text,text) to authenticated;
grant execute on function public.sirek_delete_bank(uuid) to authenticated;
grant execute on function public.sirek_delete_exam_schedule(uuid) to authenticated;
grant execute on function public.sirek_add_exam_participants(uuid,uuid[]) to authenticated;
grant execute on function public.sirek_submit_exam_score(uuid,numeric) to authenticated;
grant execute on function public.sirek_post_health_test(uuid,boolean) to authenticated;
grant execute on function public.sirek_delete_interview_schedule(uuid) to authenticated;
grant execute on function public.sirek_add_interview_participants(uuid,uuid[]) to authenticated;
grant execute on function public.sirek_post_interview(uuid,numeric,text) to authenticated;
grant execute on function public.sirek_recapitulation(uuid,uuid,text) to authenticated;
grant execute on function public.sirek_approve_application(uuid) to authenticated;
grant execute on function public.sirek_approve_all(uuid) to authenticated;
grant execute on function public.sirek_publish_results(uuid) to authenticated;
