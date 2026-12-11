-- ============================================================
-- SIREK 0010 — Fungsi bisnis, guard integritas, RPC CBT, rekapitulasi
-- ============================================================

-- ---------- util: assert superadmin ----------
create or replace function public.fn_assert_admin()
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    raise exception 'Akses ditolak: hanya superadmin.' using errcode = '42501';
  end if;
end $$;

-- ============================================================
-- GUARD: applications (transisi status & validasi pengajuan)
-- ============================================================
create or replace function public.fn_application_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_period record;
  v_vacancy record;
  v_is_admin boolean := is_admin();
  v_is_owner boolean := false;
begin
  if tg_op = 'INSERT' then
    select * into v_vacancy from public.job_vacancies where id = new.vacancy_id;
    if v_vacancy is null or v_vacancy.deleted_at is not null then
      raise exception 'Lowongan tidak ditemukan.';
    end if;
    if v_vacancy.status <> 'aktif' then
      raise exception 'Lowongan tidak dalam status aktif.';
    end if;
    if new.period_id is distinct from v_vacancy.period_id then
      new.period_id := v_vacancy.period_id;
    end if;
    select * into v_period from public.recruitment_periods where id = new.period_id;
    if v_period.deleted_at is not null or v_period.status not in ('draft','segera_dibuka','dibuka') then
      raise exception 'Periode rekrutmen tidak menerima pengajuan baru.';
    end if;
    -- tidak boleh ada lamaran aktif lain pada periode yang sama untuk formasi lain? (boleh >1 formasi)
    new.status := 'draft';
    new.submitted_at := null;
    return new;
  end if;

  -- UPDATE
  v_is_owner := exists (select 1 from public.applications a
                        where a.id = old.id and a.applicant_user_id = auth.uid());
  select * into v_vacancy from public.job_vacancies where id = old.vacancy_id;
  select * into v_period from public.recruitment_periods where id = old.period_id;

  -- kolom identitas tidak boleh berubah
  if new.applicant_id is distinct from old.applicant_id
     or new.vacancy_id is distinct from old.vacancy_id
     or new.period_id is distinct from old.period_id then
    if not v_is_admin then
      raise exception 'Lamaran tidak dapat dipindahkan ke lamaran/lowongan lain.';
    end if;
  end if;

  -- pelamar: hanya transisi tertentu
  if not v_is_admin and not (is_recruiter() and has_recruiter_access(
       (select v.unit_id from public.job_vacancies v where v.id = old.vacancy_id), old.period_id)) then
    if not v_is_owner then
      raise exception 'Akses ditolak.' using errcode = '42501';
    end if;
    if not (
      (old.status = 'draft' and new.status = 'submitted')
      or (old.status = 'need_fix' and new.status = 'submitted')
      or (new.status = 'dibatalkan' and old.status in ('draft','submitted'))
    ) then
      raise exception 'Perubahan status lamaran tidak diizinkan untuk pelamar.';
    end if;
    -- kolom lain yang boleh berubah: notes_applicant saja
    if (new.status is distinct from old.status)
       and to_jsonb(new) - 'status' - 'notes_applicant' - 'updated_at' - 'submitted_at'
        is distinct from
           to_jsonb(old) - 'status' - 'notes_applicant' - 'updated_at' - 'submitted_at' then
      raise exception 'Pelamar hanya dapat mengubah catatan dan status pengajuan.';
    end if;
  end if;

  -- validasi transisi umum
  if new.status <> old.status then
    case old.status || '->' || new.status
      when 'draft->submitted' then null;
      when 'need_fix->submitted' then null;
      when 'submitted->verifikasi_ms' then null;
      when 'submitted->verifikasi_tms' then null;
      when 'submitted->need_fix' then null;
      when 'submitted->sedang_diverifikasi' then null;
      when 'verifikasi_ms->diproses' then null;
      when 'verifikasi_tms->verifikasi_ms' then null; -- pembukaan kembali (admin, terekam audit)
      when 'verifikasi_ms->verifikasi_tms' then null;
      when 'verifikasi_tms->need_fix' then null;
      when 'diproses->final_lulus' then null;
      when 'diproses->final_tidak_lulus' then null;
      when 'diproses->final_cadangan' then null;
      when 'draft->dibatalkan' then null;
      when 'submitted->dibatalkan' then null;
      when 'need_fix->dibatalkan' then null;
      else
        if not v_is_admin then
          raise exception 'Transisi status % tidak diizinkan.', old.status || '->' || new.status;
        end if;
    end case;
  end if;

  -- mengajukan (submit) hanya saat periode dibuka
  if new.status = 'submitted' and (old.status in ('draft','need_fix')) then
    if v_period.status <> 'dibuka' or now() < v_period.open_at or now() > v_period.close_at then
      raise exception 'Periode pendaftaran sedang tidak dibuka.';
    end if;
    -- kelengkapan dokumen wajib minimal: ada data identitas
    if not exists (select 1 from public.applicants ap
                   where ap.id = new.applicant_id and ap.nik is not null) then
      raise exception 'Lengkapi identitas (NIK) sebelum mengajukan lamaran.';
    end if;
    new.submitted_at := now();
  end if;

  return new;
end $$;

create trigger trg_applications_guard
  before insert or update on public.applications
  for each row execute function public.fn_application_guard();

-- ============================================================
-- GUARD: dokumen lamaran (tipe/ukuran/struktur key/versi)
-- ============================================================
create or replace function public.fn_appdoc_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_dt record;
  v_app public.applications;
begin
  select * into v_dt from public.document_types where id = new.document_type_id;
  if v_dt is null or not v_dt.is_active then
    raise exception 'Jenis dokumen tidak valid.';
  end if;
  if not (new.mime_type = any (v_dt.allowed_mime)) then
    raise exception 'Tipe file % tidak diizinkan untuk dokumen %.',
      new.mime_type, v_dt.name using errcode = '23514';
  end if;
  if new.size_bytes > v_dt.max_size_mb::bigint * 1024 * 1024 then
    raise exception 'Ukuran file melebihi batas % MB untuk dokumen %.',
      v_dt.max_size_mb, v_dt.name using errcode = '23514';
  end if;
  select * into v_app from public.applications where id = new.application_id;
  if v_app is null then
    raise exception 'Lamaran tidak ditemukan.';
  end if;
  -- object key wajib berada di bawah folder lamaran (mencegah timpa lintas pengguna)
  if new.object_key !~ ('^applications/' || v_app.id::text || '/docs/[a-z0-9-]+/[a-f0-9-]{36}\.[a-z0-9]{2,5}$') then
    raise exception 'Object key tidak valid.';
  end if;
  if tg_op = 'INSERT' then
    if not is_admin() and v_app.status not in ('draft','need_fix') then
      raise exception 'Dokumen hanya dapat diunggah saat lamaran berstatus draft / perlu perbaikan.';
    end if;
    new.applicant_user_id := v_app.applicant_user_id;
    new.status := 'menunggu';
  elsif tg_op = 'UPDATE' then
    if not is_admin()
       and v_app.status not in ('draft','need_fix')
       and (new.object_key is distinct from old.object_key
            or new.file_name is distinct from old.file_name
            or new.mime_type is distinct from old.mime_type
            or new.size_bytes is distinct from old.size_bytes) then
      raise exception 'Dokumen terkunci untuk diunggah ulang pada status lamaran saat ini.';
    end if;
    if new.object_key is distinct from old.object_key then -- penggantian file
      new.version := old.version + 1;
      new.status := 'menunggu';
      new.uploaded_at := now();
    end if;
  end if;
  return new;
end $$;

create trigger trg_appdoc_guard
  before insert or update on public.application_documents
  for each row execute function public.fn_appdoc_guard();

-- ============================================================
-- VERIFIKASI: guard + efek samping (log, status lamaran, notifikasi)
-- ============================================================
create or replace function public.fn_verification_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_app public.applications;
begin
  select * into v_app from public.applications where id = new.application_id;
  if v_app is null then raise exception 'Lamaran tidak ditemukan.'; end if;

  if tg_op = 'INSERT' then
    if v_app.status not in ('submitted') then
      raise exception 'Verifikasi hanya untuk lamaran yang telah diajukan.';
    end if;
    if new.verifier_id is null then new.verifier_id := auth.uid(); end if;
    if new.status = 'menunggu' then new.status := 'sedang_diverifikasi'; end if;
    return new;
  end if;

  -- UPDATE
  if old.locked and not is_admin() then
    raise exception 'Hasil verifikasi sudah dikunci (finalisasi).';
  end if;
  if not is_admin() and new.status <> old.status then
    if not (
      (old.status = 'menunggu' and new.status = 'sedang_diverifikasi')
      or (old.status = 'sedang_diverifikasi' and new.status in ('ms','tms','perlu_perbaikan'))
      or (old.status = 'perlu_perbaikan' and new.status in ('sedang_diverifikasi','ms','tms'))
    ) then
      raise exception 'Transisi status verifikasi tidak diizinkan.';
    end if;
  end if;
  if new.status in ('ms','tms','perlu_perbaikan') and new.decided_at is null then
    new.decided_at := now();
  end if;
  return new;
end $$;

create trigger trg_verification_guard
  before insert or update on public.verification_results
  for each row execute function public.fn_verification_guard();

create or replace function public.fn_verification_after()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_stage smallint;
begin
  select id into v_stage from public.selection_stages where code = 'administrasi';

  if tg_op = 'INSERT' then
    insert into public.verification_logs (application_id, verification_id, actor_id, action, from_status, to_status, note)
    values (new.application_id, new.id, new.verifier_id, 'mulai_verifikasi', 'menunggu', new.status, null);
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.verification_logs (application_id, verification_id, actor_id, action, from_status, to_status, note)
    values (new.application_id, new.id, auth.uid(), 'set_status', old.status, new.status, new.notes);

    update public.applications set status =
      case new.status when 'ms' then 'verifikasi_ms'
                      when 'tms' then 'verifikasi_tms'
                      when 'perlu_perbaikan' then 'need_fix'
                      else status end
    where id = new.application_id;

    -- peserta tahap administrasi
    insert into public.selection_participants (application_id, stage_id, status, gate_status)
    values (
      new.application_id, v_stage,
      case new.status when 'ms' then 'ms' when 'tms' then 'tms' else 'perlu_perbaikan' end,
      case new.status when 'ms' then 'ms' when 'tms' then 'tms' else 'perlu_perbaikan' end)
    on conflict (application_id, stage_id) do update
      set status = excluded.status, gate_status = excluded.gate_status, updated_at = now();

    select applicant_user_id into v_user from public.applications where id = new.application_id;
    insert into public.notifications (user_id, application_id, kind, title, body)
    values (v_user, new.application_id, 'verifikasi',
      case new.status
        when 'ms' then 'Berkas Anda dinyatakan Memenuhi Syarat (MS)'
        when 'tms' then 'Berkas Anda dinyatakan Tidak Memenuhi Syarat (TMS)'
        when 'perlu_perbaikan' then 'Perlu Perbaikan Berkas'
        else 'Status verifikasi diperbarui' end,
      coalesce(new.notes, ''));
  end if;
  return new;
end $$;

create trigger trg_verification_after
  after insert or update on public.verification_results
  for each row execute function public.fn_verification_after();

-- ============================================================
-- GUARD nilai skill / wawancara (finalisasi = terkunci)
-- ============================================================
create or replace function public.fn_score_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.finalized and not is_admin() then
    raise exception 'Nilai sudah difinalisasi dan tidak dapat diubah tanpa otorisasi.';
  end if;
  if tg_op = 'UPDATE' and new.finalized and not old.finalized then
    new.finalized_at := now();
  end if;
  return new;
end $$;

create trigger trg_skillscores_guard before update on public.skill_scores
  for each row execute function public.fn_score_guard();
create trigger trg_intscores_guard before update on public.interview_scores
  for each row execute function public.fn_score_guard();

-- ============================================================
-- TES KESEHATAN: guard + gate + notifikasi
-- ============================================================
create or replace function public.fn_medical_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.examiner_id is null then
    new.examiner_id := auth.uid();
  end if;
  if new.status in ('ms','tms','perlu_lanjutan') and new.verified_at is null then
    new.verified_by := auth.uid();
    new.verified_at := now();
  end if;
  return new;
end $$;

create trigger trg_medical_guard before insert or update on public.medical_results
  for each row execute function public.fn_medical_guard();

create or replace function public.fn_medical_after()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_stage smallint;
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    select id into v_stage from public.selection_stages where code = 'kesehatan';
    insert into public.selection_participants (application_id, stage_id, status, gate_status)
    values (new.application_id, v_stage,
            case new.status when 'ms' then 'ms' when 'tms' then 'tms' else 'perlu_perbaikan' end,
            new.status)
    on conflict (application_id, stage_id) do update
      set status = excluded.status, gate_status = excluded.status, updated_at = now();

    select applicant_user_id into v_user from public.applications where id = new.application_id;
    insert into public.notifications (user_id, application_id, kind, title, body)
    values (v_user, new.application_id, 'tes_kesehatan',
      case new.status
        when 'ms' then 'Hasil tes kesehatan: Memenuhi Syarat'
        when 'tms' then 'Hasil tes kesehatan: Tidak Memenuhi Syarat'
        when 'perlu_lanjutan' then 'Hasil tes kesehatan: Perlu Pemeriksaan Lanjutan'
        else 'Status tes kesehatan diperbarui' end,
      'Status kelayakan diperbarui. Detail hanya tersedia pada hasil resmi.');
  end if;
  return new;
end $$;

create trigger trg_medical_after after update on public.medical_results
  for each row execute function public.fn_medical_after();

-- ============================================================
-- GUARD notifikasi (pengguna hanya boleh menandai terbaca)
-- ============================================================
create or replace function public.fn_notification_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    if new.user_id is distinct from old.user_id
       or new.kind is distinct from old.kind
       or new.title is distinct from old.title
       or new.body is distinct from old.body
       or new.payload is distinct from old.payload
       or new.application_id is distinct from old.application_id then
      raise exception 'Notifikasi hanya dapat ditandai sebagai terbaca.';
    end if;
    if new.is_read and new.read_at is null then
      new.read_at := now();
    end if;
  end if;
  return new;
end $$;

create trigger trg_notification_guard before update on public.notifications
  for each row execute function public.fn_notification_guard();

-- ============================================================
-- NOTIFIKASI OTOMATIS: jadwal & hasil
-- ============================================================
create or replace function public.fn_notify_schedule()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' and new.is_published) or
     (tg_op = 'UPDATE' and new.is_published and not old.is_published) then
    insert into public.notifications (user_id, application_id, kind, title, body)
    select a.applicant_user_id, sp.application_id, 'jadwal', 'Jadwal seleksi: ' || new.title,
           coalesce(to_char(new.start_at, 'DD Mon YYYY HH24:MI'), '') ||
           case when new.location is not null then ' — ' || new.location else '' end
    from public.selection_participants sp
    join public.applications a on a.id = sp.application_id
    where sp.schedule_id = new.id;
  end if;
  return new;
end $$;

create trigger trg_notify_schedule after insert or update on public.selection_schedules
  for each row execute function public.fn_notify_schedule();

create or replace function public.fn_notify_participant()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if tg_op = 'INSERT' and new.schedule_id is not null then
    select a.applicant_user_id into v_user
    from public.selection_schedules sc
    join public.applications a on true
    where sc.id = new.schedule_id and sc.is_published
      and a.id = new.application_id;
    if v_user is not null then
      insert into public.notifications (user_id, application_id, kind, title, body)
      values (v_user, new.application_id, 'jadwal', 'Anda dijadwalkan pada: ' ||
              (select title from public.selection_schedules where id = new.schedule_id),
              'Silakan pantau detail jadwal pada dashboard.');
    end if;
  end if;
  return new;
end $$;

create trigger trg_notify_participant after insert on public.selection_participants
  for each row execute function public.fn_notify_participant();

create or replace function public.fn_notify_cbt_result()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, application_id, kind, title, body)
  values (new.applicant_user_id, new.application_id, 'hasil_cbt', 'Hasil CBT tersedia',
    'Skor CBT Anda: ' || new.score::text || '. Status terbit: menunggu pengumuman resmi.');
  return new;
end $$;

create trigger trg_notify_cbt_result after insert on public.cbt_results
  for each row execute function public.fn_notify_cbt_result();

create or replace function public.fn_notify_decision()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if tg_op = 'UPDATE' and new.published and not old.published then
    select applicant_user_id into v_user from public.applications where id = new.application_id;
    if v_user is not null then
      insert into public.notifications (user_id, application_id, kind, title, body)
      values (v_user, new.application_id, 'hasil_akhir', 'Pengumuman hasil akhir',
        'Hasil seleksi Anda telah diumumkan: ' || upper(new.decision) || '.');
    end if;
  end if;
  return new;
end $$;

create trigger trg_notify_decision after update on public.final_decisions
  for each row execute function public.fn_notify_decision();

-- ============================================================
-- LOG AKTIVITAS (RPC dari aplikasi)
-- ============================================================
create or replace function public.log_activity(
  p_action text, p_entity text default null, p_entity_id text default null,
  p_meta jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path = public as $$
declare v_role text;
begin
  select r.key into v_role from public.user_roles ur
  join public.roles r on r.id = ur.role_id
  where ur.user_id = auth.uid()
  order by case r.key when 'superadmin' then 0 when 'recruiter' then 1 else 2 end
  limit 1;
  insert into public.activity_logs (user_id, role, action, entity, entity_id, meta)
  values (auth.uid(), v_role, p_action, p_entity, p_entity_id, p_meta);
end $$;

-- ============================================================
-- CBT: RPC peserta (kunci jawaban tidak pernah dikirim ke pelamar)
-- ============================================================
create or replace function public.start_cbt_attempt(p_session_id uuid, p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_sess public.cbt_exam_sessions;
  v_app public.applications;
  v_attempt public.cbt_attempts;
  v_deadline timestamptz;
  v_payload jsonb;
  v_pool int;
  v_stage smallint;
begin
  select * into v_sess from public.cbt_exam_sessions where id = p_session_id;
  if v_sess is null then raise exception 'Sesi ujian tidak ditemukan.'; end if;
  if v_sess.status not in ('aktif','berlangsung') or not v_sess.is_published then
    raise exception 'Sesi ujian tidak aktif.';
  end if;
  if now() < v_sess.start_at then raise exception 'Ujian belum dimulai.'; end if;
  if now() > v_sess.end_at then raise exception 'Jendela waktu ujian telah berakhir.'; end if;
  if lower(coalesce(p_token,'')) <> lower(v_sess.token) then
    raise exception 'Token ujian tidak valid.';
  end if;

  -- lamaran milik pengguna saat ini yang sesuai lingkup sesi
  select a.* into v_app
  from public.applications a
  join public.job_vacancies v on v.id = a.vacancy_id
  where a.applicant_user_id = auth.uid()
    and a.period_id = v_sess.period_id
    and a.status in ('verifikasi_ms','diproses')
    and (v_sess.vacancy_id is null or a.vacancy_id = v_sess.vacancy_id)
    and (v_sess.unit_id is null or v.unit_id = v_sess.unit_id)
  limit 1;
  if v_app is null then
    raise exception 'Anda bukan peserta sesi ujian ini atau belum MS administrasi.';
  end if;

  -- percobaan berjalan?
  select * into v_attempt from public.cbt_attempts
  where session_id = v_sess.id and application_id = v_app.id and status = 'berlangsung'
  order by attempt_no desc limit 1;

  if v_attempt.id is not null then
    v_deadline := v_attempt.started_at + make_interval(mins => v_sess.duration_minutes);
    if now() > v_deadline then
      perform public.fn_grade_cbt(v_attempt.id, 'timeout');
      raise exception 'Waktu ujian telah berakhir. Jawaban Anda telah dinilai.';
    end if;
  else
    if exists (select 1 from public.cbt_attempts
               where session_id = v_sess.id and application_id = v_app.id
                 and status in ('selesai','timeout')) then
      raise exception 'Anda telah menyelesaikan ujian ini.';
    end if;

    select count(*) into v_pool
    from public.cbt_questions
    where is_active and bank_id = any (v_sess.bank_ids);
    if v_pool < v_sess.question_count then
      raise exception 'Bank soal tidak mencukupi (% soal tersedia, dibutuhkan %).',
        v_pool, v_sess.question_count;
    end if;

    insert into public.cbt_attempts (session_id, application_id, applicant_user_id)
    values (v_sess.id, v_app.id, auth.uid())
    returning * into v_attempt;

    insert into public.cbt_attempt_questions (attempt_id, question_id, order_no)
    select v_attempt.id, q.id, row_number() over ()
    from (
      select id from public.cbt_questions
      where is_active and bank_id = any (v_sess.bank_ids)
      order by (case when v_sess.shuffle_questions then random() end) nulls last, id
      limit v_sess.question_count
    ) q;
  end if;

  -- peserta tahap CBT
  select id into v_stage from public.selection_stages where code = 'cbt';
  insert into public.selection_participants (application_id, stage_id, schedule_id, status)
  values (v_app.id, v_stage, null, 'hadir')
  on conflict (application_id, stage_id) do update
    set status = 'hadir', updated_at = now();

  v_deadline := v_attempt.started_at + make_interval(mins => v_sess.duration_minutes);

  select jsonb_build_object(
    'attempt_id', v_attempt.id,
    'started_at', v_attempt.started_at,
    'deadline', v_deadline,
    'title', v_sess.title,
    'duration_minutes', v_sess.duration_minutes,
    'shuffle_answers', v_sess.shuffle_answers,
    'questions', (
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'order_no', x.order_no, 'id', x.qid, 'text', x.question_text,
                 'image_key', x.image_key, 'options', x.opts
               ) order by x.order_no), '[]'::jsonb)
      from (
        select aq.order_no, q2.id as qid, q2.question_text, q2.image_key,
          (select coalesce(jsonb_agg(
                    jsonb_build_object('id', o.id, 'label', o.option_label,
                                       'text', o.option_text, 'image_key', o.image_key)
                    order by o.ord), '[]'::jsonb)
           from (select id, option_label, option_text, image_key,
                        case when v_sess.shuffle_answers then random() else 0 end as ord
                 from public.cbt_options where question_id = q2.id) o) as opts
        from public.cbt_attempt_questions aq
        join public.cbt_questions q2 on q2.id = aq.question_id
        where aq.attempt_id = v_attempt.id
      ) x
    )
  ) into v_payload;

  return v_payload;
end $$;

-- Autosave jawaban: idempoten (upsert), memvalidasi kepemilikan & batas waktu
create or replace function public.save_cbt_answer(
  p_attempt_id uuid, p_question_id uuid, p_option_id uuid default null, p_flagged boolean default false
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_attempt public.cbt_attempts;
  v_sess public.cbt_exam_sessions;
begin
  select * into v_attempt from public.cbt_attempts where id = p_attempt_id;
  if v_attempt is null or v_attempt.applicant_user_id <> auth.uid() then
    raise exception 'Sesi ujian tidak valid.' using errcode = '42501';
  end if;
  if v_attempt.status <> 'berlangsung' then
    return jsonb_build_object('ok', false, 'finished', true, 'status', v_attempt.status);
  end if;
  select * into v_sess from public.cbt_exam_sessions where id = v_attempt.session_id;
  if now() > v_attempt.started_at + make_interval(mins => v_sess.duration_minutes) then
    perform public.fn_grade_cbt(v_attempt.id, 'timeout');
    return jsonb_build_object('ok', false, 'finished', true, 'status', 'timeout');
  end if;
  if not exists (select 1 from public.cbt_attempt_questions
                 where attempt_id = v_attempt.id and question_id = p_question_id) then
    raise exception 'Soal tidak termasuk dalam sesi ujian ini.';
  end if;
  if p_option_id is not null and not exists (
    select 1 from public.cbt_options where id = p_option_id and question_id = p_question_id) then
    raise exception 'Pilihan jawaban tidak valid untuk soal ini.';
  end if;

  insert into public.cbt_answers (attempt_id, question_id, option_id, is_flagged, answered_at)
  values (v_attempt.id, p_question_id, p_option_id, p_flagged, now())
  on conflict (attempt_id, question_id) do update
    set option_id = excluded.option_id,
        is_flagged = excluded.is_flagged,
        answered_at = now();

  update public.cbt_attempts set last_activity_at = now() where id = v_attempt.id;
  return jsonb_build_object('ok', true, 'saved_at', now());
end $$;

-- Penilaian CBT (dipanggil internal & finish)
create or replace function public.fn_grade_cbt(p_attempt_id uuid, p_status text default 'selesai')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_attempt public.cbt_attempts;
  v_sess public.cbt_exam_sessions;
  v_total int; v_correct int; v_wrong int; v_blank int;
  v_score numeric; v_passed boolean;
begin
  select * into v_attempt from public.cbt_attempts where id = p_attempt_id;
  if v_attempt is null then raise exception 'Percobaan tidak ditemukan.'; end if;
  if v_attempt.status not in ('berlangsung') and p_status = 'selesai' then
    return; -- sudah dinilai
  end if;
  select * into v_sess from public.cbt_exam_sessions where id = v_attempt.session_id;

  select
    count(*)::int,
    count(*) filter (where o.is_correct)::int,
    count(*) filter (where a.id is not null and not coalesce(o.is_correct, false))::int,
    count(*) filter (where a.id is null or a.option_id is null)::int
  into v_total, v_correct, v_wrong, v_blank
  from public.cbt_attempt_questions aq
  left join public.cbt_answers a on a.attempt_id = aq.attempt_id and a.question_id = aq.question_id
  left join public.cbt_options o on o.id = a.option_id
  where aq.attempt_id = v_attempt.id;

  select round(100 * coalesce(sum(q.weight) filter (where o.is_correct), 0) / nullif(sum(q.weight), 0), 2)
  into v_score
  from public.cbt_attempt_questions aq
  join public.cbt_questions q on q.id = aq.question_id
  left join public.cbt_answers a on a.attempt_id = aq.attempt_id and a.question_id = aq.question_id
  left join public.cbt_options o on o.id = a.option_id
  where aq.attempt_id = v_attempt.id;

  v_score := coalesce(v_score, 0);
  v_passed := case when v_sess.passing_grade > 0 then v_score >= v_sess.passing_grade else null end;

  update public.cbt_attempts
  set status = p_status, finished_at = now(), last_activity_at = now()
  where id = v_attempt.id;

  insert into public.cbt_results (
    attempt_id, application_id, session_id, applicant_user_id,
    question_count, correct_count, wrong_count, blank_count, score, is_passed, graded_at
  ) values (
    v_attempt.id, v_attempt.application_id, v_attempt.session_id, v_attempt.applicant_user_id,
    v_total, v_correct, v_wrong, v_blank, v_score, v_passed, now())
  on conflict (attempt_id) do update set
    question_count = excluded.question_count,
    correct_count = excluded.correct_count,
    wrong_count = excluded.wrong_count,
    blank_count = excluded.blank_count,
    score = excluded.score,
    is_passed = excluded.is_passed,
    graded_at = now();

  -- peserta tahap CBT selesai
  update public.selection_participants sp set status = 'selesai', updated_at = now()
  from public.selection_stages s
  where s.code = 'cbt' and sp.stage_id = s.id and sp.application_id = v_attempt.application_id;
end $$;

-- Selesai ujian (peserta) — mengembalikan ringkasan hasil
create or replace function public.finish_cbt_attempt(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_attempt public.cbt_attempts;
  v_sess public.cbt_exam_sessions;
  v_res public.cbt_results;
  v_status text := 'selesai';
begin
  select * into v_attempt from public.cbt_attempts where id = p_attempt_id;
  if v_attempt is null then raise exception 'Percobaan tidak ditemukan.'; end if;
  if v_attempt.applicant_user_id <> auth.uid() and not is_admin() then
    raise exception 'Akses ditolak.' using errcode = '42501';
  end if;
  select * into v_sess from public.cbt_exam_sessions where id = v_attempt.session_id;
  if v_attempt.status = 'berlangsung' then
    if now() > v_attempt.started_at + make_interval(mins => v_sess.duration_minutes) then
      v_status := 'timeout';
    end if;
    perform public.fn_grade_cbt(v_attempt.id, v_status);
  end if;
  select * into v_res from public.cbt_results where attempt_id = v_attempt.id;
  return jsonb_build_object(
    'status', (select status from public.cbt_attempts where id = v_attempt.id),
    'question_count', v_res.question_count, 'correct_count', v_res.correct_count,
    'wrong_count', v_res.wrong_count, 'blank_count', v_res.blank_count,
    'score', v_res.score, 'is_passed', v_res.is_passed);
end $$;

-- ============================================================
-- REKAPITULASI & PEMERINGKATAN (superadmin)
-- ============================================================
create or replace function public.recompute_final_scores(p_period_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_w public.assessment_weights;
  v_count int;
begin
  perform fn_assert_admin();
  select * into v_w from public.assessment_weights where period_id = p_period_id;
  if v_w is null then
    raise exception 'Bobot penilaian periode belum diatur.';
  end if;
  if exists (select 1 from public.final_rankings where period_id = p_period_id and is_locked) then
    raise exception 'Ranking periode ini sudah dikunci (finalisasi). Buka kunci terlebih dahulu dengan otorisasi.';
  end if;

  delete from public.final_rankings where period_id = p_period_id and not is_locked;

  insert into public.final_rankings (
    period_id, application_id, vacancy_id, unit_id, profession_id,
    admin_status, medical_status, cbt_score, skill_score, interview_score,
    final_score, rank, recommendation, status, computed_by, computed_at
  )
  with apps as (
    select a.id as application_id, a.vacancy_id, v.unit_id, v.profession_id, v.quota, v.reserve_quota,
           vr.status as admin_status
    from public.applications a
    join public.job_vacancies v on v.id = a.vacancy_id
    left join public.verification_results vr on vr.application_id = a.id
    where a.period_id = p_period_id
      and a.status in ('verifikasi_ms','diproses','final_lulus','final_tidak_lulus','final_cadangan')
  ),
  med as (
    select mr.application_id,
           bool_or(mr.status = 'ms') as ok,
           (array_agg(mr.status order by mr.updated_at desc))[1] as latest_status
    from public.medical_results mr
    group by mr.application_id
  ),
  gates as (
    select g.*,
           (not v_w.admin_required or g.admin_status = 'ms') as admin_ok,
           coalesce(m.ok, false) as medical_ok,
           m.latest_status as medical_latest
    from apps g left join med m on m.application_id = g.application_id
  ),
  scores as (
    select g.application_id, g.vacancy_id, g.unit_id, g.profession_id, g.quota, g.reserve_quota,
           g.admin_ok, g.medical_ok,
           case when g.admin_ok then coalesce(g.admin_status, 'menunggu')
                else coalesce(g.admin_status, 'menunggu') end as admin_status,
           case when g.medical_ok then 'ms'
                else coalesce(g.medical_latest, 'belum_diperiksa') end as medical_status,
           (select max(cr.score) from public.cbt_results cr
             where cr.application_id = g.application_id) as cbt_score,
           (select round(avg(ss.total_score), 2) from public.skill_scores ss
             where ss.application_id = g.application_id and ss.finalized) as skill_score,
           (select round(avg(is2.total_score), 2) from public.interview_scores is2
             where is2.application_id = g.application_id and is2.finalized) as interview_score
    from gates g
  ),
  final as (
    select s.*,
      (s.admin_ok and s.medical_ok
        and s.cbt_score is not null
        and not (v_w.skill_weight > 0 and s.skill_score is null)
        and not (v_w.interview_weight > 0 and s.interview_score is null)) as complete
    from scores s
  )
  select
    p_period_id,
    f.application_id, f.vacancy_id, f.unit_id, f.profession_id,
    f.admin_status,
    f.medical_status,
    f.cbt_score, f.skill_score, f.interview_score,
    case when f.complete then
      round((coalesce(f.cbt_score,0) * v_w.cbt_weight
           + coalesce(f.skill_score,0) * v_w.skill_weight
           + coalesce(f.interview_score,0) * v_w.interview_weight) / 100.0, 2)
    else null end as final_score,
    case when f.complete then
      row_number() over (
        partition by f.vacancy_id
        order by (coalesce(f.cbt_score,0) * v_w.cbt_weight
                + coalesce(f.skill_score,0) * v_w.skill_weight
                + coalesce(f.interview_score,0) * v_w.interview_weight) desc nulls last,
          case when v_w.tie_break_rule = 'cbt_then_age'
               then (select ap.birth_date from public.applicants ap
                     join public.applications a on a.applicant_id = ap.id
                     where a.id = f.application_id) end asc nulls last,
          case when v_w.tie_break_rule = 'cbt_then_interview' then f.interview_score end asc nulls last,
          case when v_w.tie_break_rule = 'cbt_then_skill' then f.skill_score end asc nulls last,
          f.cbt_score desc nulls last
      ) end as rank,
    case when f.complete then
      case
        when row_number() over (partition by f.vacancy_id
             order by (coalesce(f.cbt_score,0) * v_w.cbt_weight
                     + coalesce(f.skill_score,0) * v_w.skill_weight
                     + coalesce(f.interview_score,0) * v_w.interview_weight) desc nulls last,
               case when v_w.tie_break_rule = 'cbt_then_age'
                    then (select ap.birth_date from public.applicants ap
                          join public.applications a on a.applicant_id = ap.id
                          where a.id = f.application_id) end asc nulls last,
               case when v_w.tie_break_rule = 'cbt_then_interview' then f.interview_score end asc nulls last,
               case when v_w.tie_break_rule = 'cbt_then_skill' then f.skill_score end asc nulls last,
               f.cbt_score desc nulls last)
        <= f.quota then 'lulus'
        when row_number() over (partition by f.vacancy_id
             order by (coalesce(f.cbt_score,0) * v_w.cbt_weight
                     + coalesce(f.skill_score,0) * v_w.skill_weight
                     + coalesce(f.interview_score,0) * v_w.interview_weight) desc nulls last,
               case when v_w.tie_break_rule = 'cbt_then_age'
                    then (select ap.birth_date from public.applicants ap
                          join public.applications a on a.applicant_id = ap.id
                          where a.id = f.application_id) end asc nulls last,
               case when v_w.tie_break_rule = 'cbt_then_interview' then f.interview_score end asc nulls last,
               case when v_w.tie_break_rule = 'cbt_then_skill' then f.skill_score end asc nulls last,
               f.cbt_score desc nulls last)
        <= f.quota + f.reserve_quota then 'cadangan'
        else 'tidak_lulus'
      end
    else null end as recommendation,
    case when f.complete then 'terhitung' else 'belum_dinilai' end as status,
    auth.uid(), now()
  from final f;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Finalisasi: kunci ranking (hasil resmi)
create or replace function public.finalize_period_results(p_period_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  perform fn_assert_admin();
  update public.final_rankings set is_locked = true, updated_at = now()
  where period_id = p_period_id and final_score is not null;
  get diagnostics v_count = row_count;
  perform log_activity('finalisasi_ranking', 'recruitment_periods', p_period_id::text,
                       jsonb_build_object('locked_rows', v_count));
  return v_count;
end $$;

-- Tetapkan hasil akhir sesuai rekomendasi sistem (dengan pencatatan alasan resmi)
create or replace function public.apply_period_recommendations(p_period_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  perform fn_assert_admin();

  insert into public.final_decisions (
    application_id, period_id, decision, final_score, rank, decided_by, reason, locked
  )
  select r.application_id, r.period_id, r.recommendation::text, r.final_score, r.rank,
         auth.uid(),
         'Ditetapkan sesuai rekomendasi sistem: ranking ' || coalesce(r.rank::text,'-') ||
         ' dengan nilai akhir ' || coalesce(r.final_score::text,'-') ||
         '. Persyaratan wajib (administrasi/kesehatan) telah diverifikasi.',
         true
  from public.final_rankings r
  where r.period_id = p_period_id and r.recommendation is not null
    and not exists (select 1 from public.final_decisions d where d.application_id = r.application_id)
  on conflict (application_id) do nothing;

  get diagnostics v_count = row_count;

  update public.final_rankings r set status = d.decision, updated_at = now()
  from public.final_decisions d
  where d.application_id = r.application_id and d.period_id = p_period_id;

  update public.applications a set status =
    case d.decision when 'lulus' then 'final_lulus'
                     when 'cadangan' then 'final_cadangan'
                     else 'final_tidak_lulus' end
  from public.final_decisions d
  where d.application_id = a.id and d.period_id = p_period_id;

  perform log_activity('tetapkan_hasil', 'recruitment_periods', p_period_id::text,
                       jsonb_build_object('rows', v_count));
  return v_count;
end $$;

-- Terbitkan pengumuman hasil akhir
create or replace function public.publish_period_decisions(p_period_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  perform fn_assert_admin();
  if not exists (select 1 from public.final_decisions
                 where period_id = p_period_id and locked) then
    raise exception 'Hasil belum ditetapkan.';
  end if;
  update public.final_decisions set published = true, published_at = now()
  where period_id = p_period_id and not published;
  get diagnostics v_count = row_count;
  perform log_activity('publikasi_hasil', 'recruitment_periods', p_period_id::text,
                       jsonb_build_object('published', v_count));
  return v_count;
end $$;

-- Terbitkan hasil CBT sesi
create or replace function public.publish_cbt_results(p_session_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  perform fn_assert_admin();
  update public.cbt_results set published_at = now()
  where session_id = p_session_id and published_at is null;
  get diagnostics v_count = row_count;
  perform log_activity('publikasi_hasil_cbt', 'cbt_exam_sessions', p_session_id::text,
                       jsonb_build_object('published', v_count));
  return v_count;
end $$;
