-- ============================================================
-- SIREK v2 — RPC BANK SOAL, CBT, 2FA, HEALTH & SIDIK JARI SYNC
-- Jalankan SETELAH 02b-rpc-auth.sql. Idempotent.
-- ------------------------------------------------------------------
-- Port api/cbt.js, api/soal-import.js, api/_soal-ekspor-core.js, api/_2fa-core.js.
-- Kunci jawaban (questions.answer) TIDAK PERNAH keluar ke pelamar:
-- keanggotaan kolom diatur di 03-rls-policies.sql; superadmin membaca bank
-- via sirek_bank_soal().
-- ============================================================

-- ---------- Bank soal (superadmin) ----------
-- v2.0.4 PAGINASI: PostgREST (Supabase) memotong hasil SETOF function pada
-- db-max-rows (default 1000). Dengan p_limit/p_off (nilai default NULL =
-- perilaku lama, tanpa batas), klien dapat menarik bank soal per halaman
-- sehingga >1000 soal ikut termuat utuh. Kompatibel mundur — pemanggilan
-- lama tanpa parameter tetap berfungsi persis seperti sebelumnya.
create or replace function sirek_bank_soal(p_limit int default null, p_off int default null) returns setof json as $fn$
begin
  -- Bank Soal eksklusif Superadmin (kunci jawaban tidak boleh keluar)
  if not sirek_is_superadmin() then
    raise exception 'FORBIDDEN_BANK_SOAL: Bank Soal eksklusif Superadmin.';
  end if;
  return query select json_build_object(
    'id', q.id, 'lowongan_id', q.lowongan_id, 'prof_kode', q.prof_kode,
    'tingkat', q.tingkat, 'text', q.text, 'options', q.options,
    'answer', q.answer, 'nonaktif', q.nonaktif, 'created_at', q.created_at)
  from questions q order by q.created_at desc
  limit p_limit offset p_off;
end
$fn$ language plpgsql security definer stable set search_path = public, extensions;

create or replace function sirek_validate_question_row(q jsonb) returns text as $fn$
declare opts jsonb; a int;
begin
  if coalesce(q->>'id','') = '' or length(q->>'id') > 40 then return 'ID soal tidak valid.'; end if;
  if coalesce(q->>'text','') = '' or length(q->>'text') > 2000 then return 'Pertanyaan wajib diisi (maksimal 2000 karakter).'; end if;
  opts := q->'options';
  if jsonb_typeof(opts) <> 'array' or jsonb_array_length(opts) < 2 or jsonb_array_length(opts) > 5 then
    return 'Soal harus memiliki 2 sampai 5 opsi pilihan ganda.';
  end if;
  if exists (select 1 from jsonb_array_elements(opts) o where jsonb_typeof(o) <> 'string' or length(o#>>'{}') = 0 or length(o#>>'{}') > 300) then
    return 'Setiap opsi wajib diisi (maksimal 300 karakter).';
  end if;
  begin a := (q->>'answer')::int; exception when others then a := -1; end;
  if a is null or a < 0 or a >= jsonb_array_length(opts) then return 'Kunci jawaban tidak ada dalam daftar opsi.'; end if;
  if q->>'prof_kode' is not null and btrim(q->>'prof_kode') <> '' then
    if not exists (select 1 from formasi_master where lower(kode) = lower(btrim(q->>'prof_kode')))
       and upper(btrim(q->>'prof_kode')) not in ('SPOG','SPB','SPPK','SPRAD','SPAN','SPA','SPPD','SPN','DRU','DRG','PRW-P','PRW-V','BDN-P','APT','ELM','PSI-K','FTR','GIZ','RMIK') then
      return 'SOAL_PROF_KODE_INVALID: Kode profesi "' || btrim(q->>'prof_kode') || '" tidak dikenal.';
    end if;
  end if;
  if q->>'tingkat' is not null and (q->>'tingkat')::int not in (1,2,3) then
    return 'SOAL_TINGKAT_INVALID: Tingkat kesulitan tidak valid (1=mudah, 2=sedang, 3=sulit).';
  end if;
  return null;
end $fn$ language plpgsql stable set search_path = public, extensions;

create or replace function sirek_snapshot_bank(reason text) returns void as $fn$
declare snap jsonb; n int;
begin
  select coalesce(jsonb_agg(to_jsonb(q)), '[]'::jsonb), count(*) into snap, n from questions q;
  insert into questions_backup (reason, rows, data, by_user) values (reason, n, snap, coalesce(sirek_app_id(), 'system'));
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Upsert soal (CRUD bank soal superadmin; parity push questions via /api/sql)
create or replace function sirek_soal_upsert(p_rows jsonb) returns jsonb as $fn$
declare r jsonb; v text;
begin
  if not sirek_is_superadmin() then
    raise exception 'FORBIDDEN_BANK_SOAL: Bank Soal eksklusif Superadmin — role Anda tidak memiliki akses pengelolaan soal.';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v := sirek_validate_question_row(r);
    if v is not null then raise exception '%', v; end if;
  end loop;
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into questions (id, lowongan_id, prof_kode, text, options, answer, tingkat, nonaktif, created_at)
    values (r->>'id', (r->>'lowongan_id'), upper(nullif(btrim(coalesce(r->>'prof_kode','')), '')),
            r->>'text', coalesce(r->'options','[]'::jsonb), (r->>'answer')::int,
            (r->>'tingkat')::int, coalesce((r->>'nonaktif')::boolean, false),
            coalesce((r->>'created_at')::timestamptz, now()))
    on conflict (id) do update set
      lowongan_id = excluded.lowongan_id, prof_kode = excluded.prof_kode, text = excluded.text,
      options = excluded.options, answer = excluded.answer, tingkat = excluded.tingkat,
      nonaktif = excluded.nonaktif, created_at = excluded.created_at;
  end loop;
  return json_build_object('ok', true);
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Hapus soal (soft-delete tetap dimungkinkan lewat nonaktif; hard delete di sini)
create or replace function sirek_soal_delete(p_ids text[]) returns jsonb as $fn$
begin
  if not sirek_is_superadmin() then
    raise exception 'FORBIDDEN_BANK_SOAL: Bank Soal eksklusif Superadmin.';
  end if;
  perform sirek_snapshot_bank('pre-delete');
  delete from questions where id = any(p_ids);
  return json_build_object('ok', true, 'deleted', coalesce(array_length(p_ids,1),0));
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Impor CSV atomik (port soal-import: snapshot pra-impor → insert semua)
create or replace function sirek_soal_import(p_rows jsonb) returns jsonb as $fn$
declare r jsonb; v text;
begin
  if not sirek_is_superadmin() then
    raise exception 'FORBIDDEN: Hanya Superadmin yang dapat mengunggah soal massal via CSV.';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v := sirek_validate_question_row(r);
    if v is not null then raise exception '%', v; end if;
  end loop;
  perform sirek_snapshot_bank('pre-import-csv');
  insert into questions (id, lowongan_id, prof_kode, text, options, answer, tingkat, nonaktif, created_at)
  select r->>'id', (r->>'lowongan_id'), upper(nullif(btrim(coalesce(r->>'prof_kode','')), '')),
         r->>'text', coalesce(r->'options','[]'::jsonb), (r->>'answer')::int,
         (r->>'tingkat')::int, false, now()
  from jsonb_array_elements(p_rows) r;
  perform sirek_log_event('IMPORT_SOAL', 'bank-soal', jsonb_array_length(p_rows) || ' soal diimpor via CSV (atomik, snapshot pra-impor tersimpan)');
  return json_build_object('ok', true, 'inserted', jsonb_array_length(p_rows));
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Restore bank soal (insert-only, skip duplikat id/isi — parity _soal-ekspor-core)
create or replace function sirek_soal_restore(p_rows jsonb) returns jsonb as $fn$
declare r jsonb; inserted int := 0; skipped int := 0; errs jsonb := '[]'::jsonb; v text; n int;
begin
  if not sirek_is_superadmin() then
    raise exception 'FORBIDDEN_BANK_SOAL: Ekspor/restore bank soal eksklusif Superadmin.';
  end if;
  perform sirek_snapshot_bank('pre-restore');
  for r in select * from jsonb_array_elements(p_rows) loop
    v := sirek_validate_question_row(r);
    if v is not null then
      skipped := skipped + 1;
      errs := errs || jsonb_build_object('id', r->>'id', 'reason', v);
      continue;
    end if;
    if exists (select 1 from questions where id = r->>'id') then skipped := skipped + 1; continue; end if;
    if exists (select 1 from questions q
               where lower(q.text) = lower(r->>'text')
                 and coalesce(upper(q.prof_kode),'*') = coalesce(upper(btrim(coalesce(r->>'prof_kode',''))),'*')
                 and coalesce(q.lowongan_id::text,'*') = coalesce(r->>'lowongan_id','*')) then
      skipped := skipped + 1; continue;
    end if;
    insert into questions (id, lowongan_id, prof_kode, text, options, answer, tingkat, nonaktif, created_at)
    values (r->>'id', (r->>'lowongan_id'), upper(nullif(btrim(coalesce(r->>'prof_kode','')), '')),
            r->>'text', coalesce(r->'options','[]'::jsonb), (r->>'answer')::int,
            (r->>'tingkat')::int, coalesce((r->>'nonaktif')::boolean, false), coalesce((r->>'created_at')::timestamptz, now()));
    inserted := inserted + 1;
  end loop;
  return json_build_object('ok', true, 'restored', inserted, 'skipped', skipped, 'errors', errs);
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- ---------- CBT (port api/cbt.js) ----------
create or replace function sirek_cbt_cfg() returns jsonb as $fn$
declare c jsonb;
begin
  select coalesce((select data->'cbt' from settings where id = 1), '{}'::jsonb) into c;
  return json_build_object(
    'jmlUmum',   coalesce(greatest(1, least(200, coalesce((c->>'jmlUmum')::int, 20))), 20),
    'jmlKhusus', coalesce(greatest(1, least(300, coalesce((c->>'jmlKhusus')::int, 100))), 100),
    'durMin',    coalesce(greatest(5, least(300, coalesce((c->>'durMin')::int, 60))), 60),
    'kesulitan', coalesce((c->>'kesulitan'), 'semua'),
    'acakSoal',  coalesce((c->>'acakSoal') <> 'false', true),
    'acakOpsi',  coalesce((c->>'acakOpsi') = 'true', false)
  );
end $fn$ language plpgsql stable security definer set search_path = public, extensions;

-- Alokasi soal: komposisi wajib (jmlUmum umum + jmlKhusus khusus profesi/lowongan),
-- diacak deterministik per peserta (md5 seed) dan DISIMPAN di kompetensi.qIds —
-- refresh memakai komposisi & urutan yang sama. Respons tidak memuat kunci jawaban.
create or replace function sirek_cbt_start() returns jsonb as $fn$
declare au users; lam lamaran; lo lowongan; cfg jsonb; k jsonb; jadwal jsonb;
  umum_ids text[]; khusus_ids text[]; q_ids text[]; deadline bigint; started bigint;
  j_u int; j_k int; optmap jsonb := null; q_id text; perms int[]; opt_arr jsonb;
  nowts bigint := extract(epoch from now() at time zone 'utc') * 1000;
begin
  select * into au from sirek_app_user();
  if au.id is null then
    raise exception 'FORBIDDEN: Layanan ujian hanya untuk akun pelamar.';
  end if;
  select * into lam from lamaran where pelamar_id = au.id and (kompetensi->>'status') = 'dijadwalkan' limit 1;
  if lam.id is null then
    raise exception 'NO_ACTIVE_EXAM: Tidak ada ujian CBT yang aktif untuk akun Anda. Ujian muncul setelah Tim Penguji menjadwalkan.';
  end if;
  select * into lo from lowongan where id = lam.lowongan_id;
  k := coalesce(lam.kompetensi, '{}'::jsonb);
  jadwal := coalesce(k->'jadwal', '{}'::jsonb);
  cfg := sirek_cbt_cfg();
  if coalesce((jadwal->>'durMin')::int, 0) > 0 then cfg := jsonb_set(cfg, '{durMin}', to_jsonb((jadwal->>'durMin')::int)); end if;

  started := coalesce((k->>'startedAt')::bigint, 0);
  if (coalesce((jadwal->>'start')::bigint, 0) > 0) and nowts < (jadwal->>'start')::bigint and started = 0 then
    raise exception 'EXAM_LOCKED: Ujian belum dibuka — ujian terbuka pada %.', to_char(((jadwal->>'start')::bigint/1000)::timestamptz at time zone 'Asia/Makassar', 'DD Mon YYYY HH24:MI') || ' WITA.';
  end if;

  -- Kumpulan soal (nonaktif keluar dari sampling — parity v1.12.0)
  select array_agg(id) into umum_ids from questions
    where nonaktif is not true and lowongan_id is null and prof_kode is null
      and (cfg->>'kesulitan' = 'semua' or coalesce(tingkat,2) = case cfg->>'kesulitan' when 'mudah' then 1 when 'sulit' then 3 else 2 end);
  if lo.prof_kode is not null then
    select array_agg(id) into khusus_ids from questions
      where nonaktif is not true and upper(prof_kode) = upper(lo.prof_kode)
        and (cfg->>'kesulitan' = 'semua' or coalesce(tingkat,2) = case cfg->>'kesulitan' when 'mudah' then 1 when 'sulit' then 3 else 2 end);
  elsif lo.id is not null then
    select array_agg(id) into khusus_ids from questions
      where nonaktif is not true and prof_kode is null and lowongan_id = lo.id
        and (cfg->>'kesulitan' = 'semua' or coalesce(tingkat,2) = case cfg->>'kesulitan' when 'mudah' then 1 when 'sulit' then 3 else 2 end);
  end if;

  j_u := coalesce(nullif((k->>'jmlUmum')::int, 0), (cfg->>'jmlUmum')::int);
  j_k := coalesce(nullif((k->>'jmlKhusus')::int, 0), (cfg->>'jmlKhusus')::int);
  if coalesce(array_length(umum_ids,1),0) < j_u or coalesce(array_length(khusus_ids,1),0) < j_k then
    raise exception 'BANK_SOAL_KURANG: Ujian belum dapat dimulai — bank soal belum lengkap (soal umum %/%, soal khusus %/% untuk %). Komposisi ujian wajib % soal. Hubungi panitia untuk melengkapi bank soal.',
      coalesce(array_length(umum_ids,1),0), j_u, coalesce(array_length(khusus_ids,1),0), j_k,
      coalesce('kode profesi ' || lo.prof_kode, 'kode lowongan ' || lo.kode),
      (cfg->>'jmlUmum')::int + (cfg->>'jmlKhusus')::int;
  end if;

  -- Alokasi tersimpan valid? (refresh/keluar-masuk memakai komposisi sama)
  declare existing text[];
  begin
    select array_agg(x) into existing from jsonb_array_elements_text(coalesce(k->'qIds','[]'::jsonb)) x;
    if existing is not null and array_length(existing,1) = j_u + j_k then
      q_ids := existing;
    end if;
  end;
  if q_ids is null then
    -- acak deterministik per peserta: md5(seed|id) — seed = uid|lamId|mulai
    select array_agg(id) into umum_ids from (
      select id from unnest(umum_ids) id order by md5(au.id || '|' || lam.id || '|' || started::text || '|u|' || id) limit j_u) s;
    select array_agg(id) into khusus_ids from (
      select id from unnest(khusus_ids) id order by md5(au.id || '|' || lam.id || '|' || started::text || '|k|' || id) limit j_k) s;
    if (cfg->>'acakSoal')::boolean then
      select array_agg(id) into q_ids from (
        select id from (select id from unnest(umum_ids || khusus_ids) id) t order by md5(au.id || '|' || lam.id || '|' || started::text || '|' || id)) s;
    else
      q_ids := umum_ids || khusus_ids;
    end if;
  end if;

  k := jsonb_set(k, '{qIds}', to_jsonb(q_ids));
  k := jsonb_set(k, '{jmlUmum}', to_jsonb(j_u));
  k := jsonb_set(k, '{jmlKhusus}', to_jsonb(j_k));
  if (cfg->>'acakOpsi')::boolean then
    if k->'optMap' is null or jsonb_typeof(k->'optMap') <> 'object' then
      optmap := '{}'::jsonb;
      for q_id in select unnest(q_ids) loop
        select options into opt_arr from questions where id = q_id;
        select array_agg(i order by md5('o' || au.id || '|' || lam.id || '|' || q_id || '|' || i::text)) into perms
          from generate_series(0, jsonb_array_length(opt_arr) - 1) i;
        optmap := jsonb_set(optmap, array[q_id], to_jsonb(perms));
      end loop;
      k := jsonb_set(k, '{optMap}', optmap);
    end if;
  elsif k ? 'optMap' then
    k := k - 'optMap';
  end if;
  if (k->>'startedAt')::bigint is null or (k->>'startedAt')::bigint = 0 then
    k := jsonb_set(k, '{startedAt}', to_jsonb(nowts));
    started := nowts;
  else
    started := (k->>'startedAt')::bigint;
  end if;
  if k->'answers' is null then k := jsonb_set(k, '{answers}', '{}'::jsonb); end if;
  if k->'flags' is null then k := jsonb_set(k, '{flags}', '[]'::jsonb); end if;
  deadline := started + (cfg->>'durMin')::int * 60000;

  update lamaran set kompetensi = k where id = lam.id;
  perform sirek_log_event('START_CBT', lam.id, 'Ujian dimulai/dilanjutkan — ' || (j_u + j_k) || ' soal (' || j_u || ' umum + ' || j_k || ' khusus' ||
    coalesce(' profesi ' || lo.prof_kode, '') || ')');
  return json_build_object('ok', true, 'lamId', lam.id, 'qIds', to_jsonb(q_ids),
    'startedAt', started, 'deadline', deadline, 'jmlUmum', j_u, 'jmlKhusus', j_k,
    'kesulitan', cfg->>'kesulitan', 'acakOpsi', (cfg->>'acakOpsi')::boolean,
    'optMap', case when (cfg->>'acakOpsi')::boolean then k->'optMap' else null end);
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Pengumpulan & penilaian server-side (kunci tidak pernah turun ke klien).
-- Jawaban di luar daftar soal sesi diabaikan (anti manipulasi).
create or replace function sirek_cbt_submit(p_answers jsonb) returns jsonb as $fn$
declare au users; lam lamaran; k jsonb; q_ids text[]; q questions%rowtype; idx int; perm int[];
  correct int := 0; answered int := 0; total int; score numeric;
  auto_flag boolean; dur int; nama text; lamid text;
begin
  select * into au from sirek_app_user();
  if au.id is null then raise exception 'FORBIDDEN: Layanan ujian hanya untuk akun pelamar.'; end if;
  select * into lam from lamaran where pelamar_id = au.id and (kompetensi->>'status') = 'dijadwalkan' limit 1;
  if lam.id is null then raise exception 'NO_ACTIVE_EXAM: Tidak ada ujian CBT aktif.'; end if;
  k := lam.kompetensi;
  select array_agg(x) into q_ids from jsonb_array_elements_text(coalesce(k->'qIds','[]'::jsonb)) x;
  if q_ids is null then raise exception 'NO_ALLOCATION: Sesi ujian tidak valid — alokasi soal belum tersimpan. Muat ulang halaman ujian.'; end if;
  dur := coalesce(nullif((k->'jadwal'->>'durMin')::int,0), (sirek_cbt_cfg()->>'durMin')::int);
  declare nowts bigint := extract(epoch from now() at time zone 'utc') * 1000;
  begin
    auto_flag := nowts > coalesce((k->>'startedAt')::bigint, nowts) + dur * 60000 + 120000;
  end;
  total := 0;
  for lamid in select unnest(q_ids) loop
    select * into q from questions where id = lamid;
    if q.id is null then continue; end if;
    total := total + 1;
    idx := null;
    begin idx := (p_answers ->> lamid)::int; exception when others then idx := null; end;
    if k ? 'optMap' and k->'optMap' ? lamid then
      select array_agg(x::int) into perm from jsonb_array_elements_text(k->'optMap'->lamid) x;
      -- perm berisi indeks ASLI (basis 0) yang diacak; array PG 1-based:
      -- tampilan ke-i (0-based) memetakan ke perm[i+1].
      if idx is null or perm is null or idx < 0 or idx + 1 > array_length(perm,1) then continue; end if;
      idx := perm[idx + 1];
    end if;
    if idx is not null and idx >= 0 and idx < jsonb_array_length(coalesce(q.options,'[]'::jsonb)) then
      answered := answered + 1;
      if idx = q.answer then correct := correct + 1; end if;
    end if;
  end loop;
  total := greatest(total, array_length(q_ids,1));
  score := (round(correct::numeric * 1000 / greatest(total,1)) / 10)::double precision;  -- JSON bersih (100, bukan 100.0000…)
  k := k || jsonb_build_object('status', 'selesai', 'score', score, 'mode', 'cbt',
    'completedAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'auto', auto_flag, 'jmlBenar', correct, 'jmlSoal', total);
  update lamaran set kompetensi = k where id = lam.id;
  nama := au.name;
  insert into notifs (id, user_id, title, body, ts, read, type, link)
  values ('n-' || replace(encode(gen_random_bytes(9), 'base64'), '+', '-'), au.id, 'CBT selesai',
    'Nilai Test Kompetensi Anda: ' || score || '. Menunggu tahapan selanjutnya.', now(), false, 'ok', '#/pelamar/cbt');
  insert into notifs (id, user_id, title, body, ts, read, type, link)
  select 'n-' || replace(encode(gen_random_bytes(9), 'base64'), '+', '-'), u.id, 'Peserta menyelesaikan CBT',
    nama || ' menyelesaikan Test Kompetensi ' || lam.id || ' dengan nilai ' || score || ' (' || correct || '/' || total || ' benar, ' || answered || ' dijawab).', now(), false, 'ok', '#/penguji/nilai'
  from users u where u.role = 'penguji' or u.roles::text like '%"penguji"%';
  perform sirek_log_event('SUBMIT_CBT', lam.id, coalesce('Auto-submit (waktu habis) — ', '') || 'Nilai ' || score || ' (' || correct || '/' || total || ' benar) — dinilai server');
  return json_build_object('ok', true, 'score', score, 'correct', correct, 'total', total, 'auto', auto_flag);
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- ---------- Health & sidik jari sync ----------
create or replace function sirek_health() returns jsonb as $fn$
declare reachable boolean; n int; is_super boolean := sirek_is_superadmin();
begin
  begin
    select count(*) into n from users;
    reachable := true;
  exception when others then
    reachable := false; n := null;
  end;
  if not is_super then
    return json_build_object('ok', reachable, 'service', 'sirek-api', 'time', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'version', '2.0.0-supabase', 'db', json_build_object('configured', true, 'reachable', reachable));
  end if;
  return json_build_object('ok', reachable, 'service', 'sirek-api', 'time', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'version', '2.0.0-supabase',
    'db', json_build_object('configured', true, 'reachable', reachable, 'users', n));
end $fn$ language plpgsql security definer stable set search_path = public, extensions;


create or replace function sirek_sync_fp(p_kind text default 'staff') returns text as $fn$
declare r record; fp text;
begin
  -- files: jumlah + id maksimum + waktu unggah terakhir
  select count(*)::text c, coalesce(max(id)::text,'0') m, coalesce(max(uploaded_at)::text,'0') t
    into r from files;
  fp := r.c || ':' || r.m || ':' || r.t;
  -- templates
  select count(*)::text c, coalesce(max(uploaded_at)::text,'0') t into r from templates;
  fp := fp || '|' || r.c || ':' || r.t;
  -- questions
  select count(*)::text c, coalesce(max(created_at)::text,'0') t into r from questions;
  fp := fp || '|' || r.c || ':' || r.t;
  -- lowongan: jumlah + dibuat + total kuota + deadline terjauh + status
  select count(*)::text c, coalesce(max(created_at)::text,'0') t, coalesce(sum(kuota)::text,'0') q,
         coalesce(max(deadline)::text,'0') d, coalesce(max(status),'') s into r from lowongan;
  fp := fp || '|' || r.c || ':' || r.t || ':' || r.q || ':' || r.d || ':' || r.s;
  -- periode
  select count(*)::text c, coalesce(max(created_at)::text,'0') t,
         coalesce(sum(case when aktif then 1 else 0 end)::text,'0') a into r from periode;
  fp := fp || '|' || r.c || ':' || r.t || ':' || r.a;
  -- lamaran: tahapan + status berkas/sanggah/hasil
  select count(*)::text c, coalesce(max(id)::text,'0') m, coalesce(max(stage),'') st,
         coalesce(max(berkas->>'status'),'') bs, coalesce(max(sanggah->>'status'),'') ss,
         coalesce(max(hasil->>'status'),'') hs into r from lamaran;
  fp := fp || '|' || r.c || ':' || r.m || ':' || r.st || ':' || r.bs || ':' || r.ss || ':' || r.hs;
  -- profiles
  select count(*)::text c, coalesce(max(updated_at)::text,'0') t into r from profiles;
  fp := fp || '|' || r.c || ':' || r.t;
  -- notifs
  select count(*)::text c, coalesce(max(ts)::text,'0') t into r from notifs;
  fp := fp || '|' || r.c || ':' || r.t;
  -- users: jumlah + aktif + jejak nama/email
  select count(*)::text c,
         (select count(*)::text from users where active) a,
         coalesce(sum(length(coalesce(name,'')) + length(coalesce(email,'')))::text,'0') n
    into r from users;
  fp := fp || '|' || r.c || ':' || r.a || ':' || r.n;
  -- settings & counters
  select count(*)::text c, coalesce(max(length(data::text))::text,'0') m into r from settings;
  fp := fp || '|' || r.c || ':' || r.m;
  select count(*)::text c, coalesce(sum(value)::text,'0') s into r from counters;
  fp := fp || '|' || r.c || ':' || r.s;
  if p_kind = 'guest' then
    fp := fp || '|guest';
  elsif p_kind = 'superadmin' then
    select count(*)::text c, coalesce(max(ts)::text,'0') t into r from audit;
    fp := fp || '|audit:' || r.c || ':' || r.t;
  end if;
  return fp;
end $fn$ language plpgsql stable security definer set search_path = public, extensions;

-- ---------- 2FA TOTP (port api/_2fa-core.js) ----------
-- Secret disimpan pada users.totp_secret_enc (kolom TIDAK dapat dibaca klien —
-- keanggotaan kolom di-revoke di 03-rls-policies.sql). Verifikasi RFC 6238:
-- HOTP-SHA1 6 digit, jendela ±1 (30 dtk), proteksi replay (totp_last),
-- recovery codes 10x sekali-pakai (SHA-256 di users.totp_rc_hash).

create or replace function sirek_totp_code(secret_b32 text, counter bigint) returns text as $fn$
declare key_bytes bytea; msg bytea; h bytea; off int; bin bigint;
begin
  key_bytes := sirek_b32dec(secret_b32);
  msg := int8send(counter);
  h := hmac(msg, key_bytes, 'sha1');
  -- Dynamic truncation RFC 4226 — get_byte BERBASIS 0, tanpa +1:
  off := get_byte(h, length(h) - 1) & 15;
  bin := ( (get_byte(h, off) & 127)::bigint << 24 )
       + ( get_byte(h, off + 1)::bigint << 16 )
       + ( get_byte(h, off + 2)::bigint << 8 )
       +   get_byte(h, off + 3)::bigint;
  return lpad((bin % 1000000)::text, 6, '0');
end $fn$ language plpgsql stable security definer set search_path = public, extensions;

create or replace function sirek_b32dec(s text) returns bytea as $fn$
declare B32 text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; bits int := 0; val int := 0;
  out_b text := ''; i int; ch text; idx int;
begin
  s := upper(regexp_replace(coalesce(s,''), '[=\s]', '', 'g'));
  for i in 1..length(s) loop
    ch := substr(s, i, 1);
    idx := position(ch in B32) - 1;
    if idx < 0 then continue; end if;
    val := (val << 5) | idx; bits := bits + 5;
    if bits >= 8 then
      out_b := out_b || lpad(to_hex(((val >> (bits - 8)) & 255)::int), 2, '0');
      bits := bits - 8;
    end if;
  end loop;
  return decode(out_b, 'hex');
end $fn$ language plpgsql stable security definer set search_path = public, extensions;

create or replace function sirek_totp_verify(secret_b32 text, p_otp text) returns bigint as $fn$
declare t bigint; c text; w int;
begin
  if p_otp !~ '^\d{6}$' then return null; end if;
  t := floor((extract(epoch from now() at time zone 'utc') / 30))::bigint;
  for w in -1..1 loop
    c := sirek_totp_code(secret_b32, t + w);
    if c = btrim(p_otp) then return t + w; end if;
  end loop;
  return null;
end $fn$ language plpgsql stable security definer set search_path = public, extensions;

create or replace function sirek_2fa_needs(r text) returns boolean as $fn$
  select r in ('superadmin','operator');
$fn$ language sql stable security definer set search_path = public, extensions;

create or replace function sirek_2fa_status() returns jsonb as $fn$
declare u users; rs text[]; enforced boolean; enabled boolean; rc int := 0;
begin
  select * into u from sirek_app_user();
  if u.id is null then raise exception 'AUTH: Masuk untuk mengelola 2FA.'; end if;
  select sirek_roles() into rs;
  enforced := exists (select 1 from unnest(rs) x where sirek_2fa_needs(x));
  enabled := u.totp_secret_enc is not null and length(u.totp_secret_enc) > 0;
  if u.totp_rc_hash is not null and jsonb_typeof(u.totp_rc_hash) = 'array' then
    rc := jsonb_array_length(u.totp_rc_hash);
  end if;
  return json_build_object('ok', true, 'enabled', enabled, 'enforced', enforced, 'recoveryLeft', rc);
end $fn$ language plpgsql security definer stable set search_path = public, extensions;

create or replace function sirek_2fa_setup(p_pass text) returns jsonb as $fn$
declare u users; rs text[]; enforced boolean; secret text; uri text;
begin
  select * into u from sirek_app_user();
  select sirek_roles() into rs;
  if u.id is null then raise exception 'AUTH: Masuk untuk mengelola 2FA.'; end if;
  enforced := exists (select 1 from unnest(rs) x where sirek_2fa_needs(x));
  if not enforced then raise exception 'FORBIDDEN_2FA: 2FA hanya untuk Superadmin dan Operator.'; end if;
  if not sirek_verify_pass(p_pass) then raise exception 'REAUTH: Kata sandi salah — verifikasi ulang untuk mengelola 2FA.'; end if;
  if u.totp_secret_enc is not null then raise exception 'ALREADY_ENABLED: 2FA sudah aktif. Nonaktifkan dahulu bila ingin mengganti perangkat.'; end if;
  secret := upper(replace(encode(gen_random_bytes(20), 'base64'), E'\n', ''));
  secret := regexp_replace(secret, '[^A-Z2-7]', '', 'g');
  update users set totp_secret_enc = secret, totp_last = null, totp_rc_hash = null where id = u.id;
  uri := 'otpauth://totp/' || encode(convert_to('SIREK:' || u.email, 'UTF8'), 'escape') ||
         '?secret=' || secret || '&issuer=SIREK&algorithm=SHA1&digits=6&period=30';
  perform sirek_log_event('2FA_SETUP', u.email, 'Mulai aktivasi 2FA (menunggu verifikasi OTP pertama).');
  return json_build_object('ok', true, 'secret', secret, 'uri', uri);
end $fn$ language plpgsql security definer set search_path = public, extensions;

create or replace function sirek_2fa_activate(p_pass text, p_otp text) returns jsonb as $fn$
declare u users; rs text[]; ctr bigint; codes text[] := array[]::text[]; hashes jsonb := '[]'::jsonb; i int;
begin
  select * into u from sirek_app_user();
  select sirek_roles() into rs;
  if u.id is null then raise exception 'AUTH: Masuk untuk mengelola 2FA.'; end if;
  if not exists (select 1 from unnest(rs) x where sirek_2fa_needs(x)) then
    raise exception 'FORBIDDEN_2FA: 2FA hanya untuk Superadmin dan Operator.';
  end if;
  if not sirek_verify_pass(p_pass) then raise exception 'REAUTH: Kata sandi salah — verifikasi ulang untuk mengelola 2FA.'; end if;
  if u.totp_secret_enc is null then raise exception 'NO_SETUP: Jalankan setup 2FA terlebih dahulu.'; end if;
  ctr := sirek_totp_verify(u.totp_secret_enc, btrim(p_otp));
  if ctr is null then raise exception 'OTP_INVALID: Kode OTP salah atau kedaluwarsa — coba kode terbaru.'; end if;
  if u.totp_last is not null and u.totp_last::bigint = ctr then
    raise exception 'OTP_REPLAY: Kode OTP sudah pernah dipakai — tunggu kode berikutnya.';
  end if;
  for i in 1..10 loop
    codes := codes || ('RC' || upper(encode(gen_random_bytes(6), 'hex')));
  end loop;
  select jsonb_agg(encode(digest(c, 'sha256'), 'hex')) into hashes from unnest(codes) c;
  update users set totp_last = ctr::text, totp_rc_hash = hashes where id = u.id;
  perform sirek_log_event('2FA_AKTIF', u.email, '2FA diaktifkan (TOTP) — recovery codes diterbitkan.');
  return json_build_object('ok', true, 'recoveryCodes', to_jsonb(codes));
end $fn$ language plpgsql security definer set search_path = public, extensions;

create or replace function sirek_2fa_disable(p_pass text, p_otp text) returns jsonb as $fn$
declare u users; ctr bigint; matched boolean := false; rc jsonb;
begin
  select * into u from sirek_app_user();
  if u.id is null then raise exception 'AUTH: Masuk untuk mengelola 2FA.'; end if;
  if not sirek_verify_pass(p_pass) then raise exception 'REAUTH: Kata sandi salah — verifikasi ulang untuk mengelola 2FA.'; end if;
  if u.totp_secret_enc is null then raise exception 'NO_SETUP: 2FA belum aktif.'; end if;
  ctr := sirek_totp_verify(u.totp_secret_enc, btrim(p_otp));
  if ctr is not null and (u.totp_last is null or u.totp_last::bigint <> ctr) then matched := true; end if;
  rc := u.totp_rc_hash;
  if not matched and btrim(p_otp) <> '' and rc is not null and jsonb_typeof(rc) = 'array' then
    if exists (select 1 from jsonb_array_elements_text(rc) x where x = encode(digest(upper(btrim(p_otp)), 'sha256'), 'hex')) then
      matched := true;
    end if;
  end if;
  if not matched then
    raise exception 'OTP_INVALID: Verifikasi kedua (OTP/recovery code) gagal — 2FA tidak dinonaktifkan.';
  end if;
  update users set totp_secret_enc = null, totp_last = null, totp_rc_hash = null where id = u.id;
  perform sirek_log_event('2FA_NONAKTIF', u.email, '2FA dinonaktifkan atas autentikasi ulang.');
  return json_build_object('ok', true);
end $fn$ language plpgsql security definer set search_path = public, extensions;

-- Verifikasi OTP saat login (dipanggil sesudah signInWithPassword pada akun ber-2FA)
create or replace function sirek_2fa_login_verify(p_otp text) returns jsonb as $fn$
declare u users; ctr bigint; ok boolean := false; is_recovery boolean := false; rc jsonb;
begin
  select * into u from sirek_app_user();
  if u.id is null then raise exception 'AUTH: Pengguna tidak ditemukan.'; end if;
  if u.totp_secret_enc is null then return json_build_object('ok', true); end if;
  ctr := sirek_totp_verify(u.totp_secret_enc, btrim(p_otp));
  if ctr is not null and (u.totp_last is null or u.totp_last::bigint <> ctr) then
    ok := true;
    update users set totp_last = ctr::text where id = u.id;
  elsif length(btrim(p_otp)) >= 8 then
    rc := u.totp_rc_hash;
    if rc is not null and jsonb_typeof(rc) = 'array' and
       exists (select 1 from jsonb_array_elements_text(rc) x where x = encode(digest(upper(btrim(p_otp)), 'sha256'), 'hex')) then
      ok := true; is_recovery := true;
      update users set totp_rc_hash = (select jsonb_agg(x) from jsonb_array_elements_text(rc) x
                                        where x <> encode(digest(upper(btrim(p_otp)), 'sha256'), 'hex')) where id = u.id;
    end if;
  end if;
  if not ok then
    raise exception 'OTP_INVALID: %', case when is_recovery then 'Recovery code tidak valid.' else 'Kode OTP salah atau kedaluwarsa — gunakan kode terbaru.' end;
  end if;
  perform sirek_log_event('LOGIN_2FA_OK', u.email, case when is_recovery then 'Login via recovery code (sekali pakai)' else 'Login dengan OTP TOTP' end);
  return json_build_object('ok', true);
end $fn$ language plpgsql security definer set search_path = public, extensions;
