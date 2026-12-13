-- ============================================================
-- SIREK v2 — VERIFIKASI INTEGRITAS ANTAR-DATABASE (Butir B.6)
-- Jalankan query ini di NEON **dan** di SUPABASE (SQL Editor masing-
-- masing), lalu BANDINGKAN kedua grid hasil sel demi sel:
--   tabel | baris | checksum | nulls | ts_rentang
--   - baris      : jumlah baris (harus identik)
--   - checksum   : md5 urut-PK seluruh kolom data — identik = isi sama
--   - nulls      : jumlah NULL per kolom (butir "Data NULL")
--   - ts_rentang : min/max per kolom timestamp (butir "Timestamp")
-- ------------------------------------------------------------------
-- Catatan metodologi:
--   * Kolom timestamptz TIDAK ikut di-hash — nilai min/max-nya
--     dilaporkan terpisah (timezone disamakan ke UTC di baris pertama)
--     agar perbedaan rendering antar versi PostgreSQL tidak memicu
--     alarm palsu.
--   * Kolom legacy files.data/files.data_b/templates.data TIDAK ikut
--     diverifikasi di sini: isinya sengaja dipindahkan ke fisik Storage
--     (upsert migrasi men-metadata-kan). Fisiknya dibuktikan oleh
--     tools/verifikasi-migrasi.mjs (checksum file fisik per objek).
--   * Tabel kosong → checksum 'EMPTY'.
--   * Keputusan (butir B.6): seluruh baris identik = BERHASIL;
--     ada selisih = BELUM BERHASIL / PERLU PERHATIAN (wajib dijelaskan).
-- ============================================================

set timezone = 'UTC';

with q as (
  select 'users' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(name::text,'#NULL#'), coalesce(email::text,'#NULL#'), coalesce(role::text,'#NULL#'), coalesce(roles::text,'#NULL#'), coalesce(units::text,'#NULL#'), coalesce(active::text,'#NULL#'), coalesce(pass::text,'#NULL#'), coalesce(foto::text,'#NULL#'), coalesce(sess_ver::text,'#NULL#'), coalesce(totp_secret_enc::text,'#NULL#'), coalesce(totp_last::text,'#NULL#'), coalesce(totp_rc_hash::text,'#NULL#'), coalesce(reset_token::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'name', count(*) filter (where name is null), 'email', count(*) filter (where email is null), 'role', count(*) filter (where role is null), 'roles', count(*) filter (where roles is null), 'units', count(*) filter (where units is null), 'active', count(*) filter (where active is null), 'pass', count(*) filter (where pass is null), 'foto', count(*) filter (where foto is null), 'sess_ver', count(*) filter (where sess_ver is null), 'totp_secret_enc', count(*) filter (where totp_secret_enc is null), 'totp_last', count(*) filter (where totp_last is null), 'totp_rc_hash', count(*) filter (where totp_rc_hash is null), 'reset_token', count(*) filter (where reset_token is null), 'last_login_at', count(*) filter (where last_login_at is null), 'reset_expires', count(*) filter (where reset_expires is null), 'created_at', count(*) filter (where created_at is null)) as nulls,
    jsonb_build_object('last_login_at', jsonb_build_array(min(last_login_at)::text, max(last_login_at)::text), 'reset_expires', jsonb_build_array(min(reset_expires)::text, max(reset_expires)::text), 'created_at', jsonb_build_array(min(created_at)::text, max(created_at)::text)) as ts_rentang
  from users
union all
  select 'profiles' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(user_id::text,'#NULL#'), coalesce(nik::text,'#NULL#'), coalesce(tempat_lahir::text,'#NULL#'), coalesce(tgl_lahir::text,'#NULL#'), coalesce(gender::text,'#NULL#'), coalesce(agama::text,'#NULL#'), coalesce(status_nikah::text,'#NULL#'), coalesce(tinggi::text,'#NULL#'), coalesce(berat::text,'#NULL#'), coalesce(alamat::text,'#NULL#'), coalesce(domisili::text,'#NULL#'), coalesce(phone::text,'#NULL#'), coalesce(pendidikan::text,'#NULL#'), coalesce(pengalaman::text,'#NULL#'), coalesce(org::text,'#NULL#'), coalesce(provinsi::text,'#NULL#'), coalesce(kabupaten::text,'#NULL#'), coalesce(kecamatan::text,'#NULL#'), coalesce(kelurahan::text,'#NULL#'), coalesce(profesi::text,'#NULL#'), coalesce(str_no::text,'#NULL#'), coalesce(str_expired::text,'#NULL#'))), '' order by user_id), 'EMPTY')) as checksum,
    jsonb_build_object('user_id', count(*) filter (where user_id is null), 'nik', count(*) filter (where nik is null), 'tempat_lahir', count(*) filter (where tempat_lahir is null), 'tgl_lahir', count(*) filter (where tgl_lahir is null), 'gender', count(*) filter (where gender is null), 'agama', count(*) filter (where agama is null), 'status_nikah', count(*) filter (where status_nikah is null), 'tinggi', count(*) filter (where tinggi is null), 'berat', count(*) filter (where berat is null), 'alamat', count(*) filter (where alamat is null), 'domisili', count(*) filter (where domisili is null), 'phone', count(*) filter (where phone is null), 'pendidikan', count(*) filter (where pendidikan is null), 'pengalaman', count(*) filter (where pengalaman is null), 'org', count(*) filter (where org is null), 'provinsi', count(*) filter (where provinsi is null), 'kabupaten', count(*) filter (where kabupaten is null), 'kecamatan', count(*) filter (where kecamatan is null), 'kelurahan', count(*) filter (where kelurahan is null), 'profesi', count(*) filter (where profesi is null), 'str_no', count(*) filter (where str_no is null), 'str_expired', count(*) filter (where str_expired is null), 'updated_at', count(*) filter (where updated_at is null)) as nulls,
    jsonb_build_object('updated_at', jsonb_build_array(min(updated_at)::text, max(updated_at)::text)) as ts_rentang
  from profiles
union all
  select 'periode' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(nama::text,'#NULL#'), coalesce(mulai::text,'#NULL#'), coalesce(selesai::text,'#NULL#'), coalesce(aktif::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'nama', count(*) filter (where nama is null), 'mulai', count(*) filter (where mulai is null), 'selesai', count(*) filter (where selesai is null), 'aktif', count(*) filter (where aktif is null), 'created_at', count(*) filter (where created_at is null)) as nulls,
    jsonb_build_object('created_at', jsonb_build_array(min(created_at)::text, max(created_at)::text)) as ts_rentang
  from periode
union all
  select 'lowongan' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(kode::text,'#NULL#'), coalesce(jabatan::text,'#NULL#'), coalesce(jalur::text,'#NULL#'), coalesce(unit::text,'#NULL#'), coalesce(kuota::text,'#NULL#'), coalesce(kualifikasi::text,'#NULL#'), coalesce(deskripsi::text,'#NULL#'), coalesce(syarat::text,'#NULL#'), coalesce(nakes::text,'#NULL#'), coalesce(certs::text,'#NULL#'), coalesce(prof_kode::text,'#NULL#'), coalesce(periode_id::text,'#NULL#'), coalesce(status::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'kode', count(*) filter (where kode is null), 'jabatan', count(*) filter (where jabatan is null), 'jalur', count(*) filter (where jalur is null), 'unit', count(*) filter (where unit is null), 'kuota', count(*) filter (where kuota is null), 'kualifikasi', count(*) filter (where kualifikasi is null), 'deskripsi', count(*) filter (where deskripsi is null), 'syarat', count(*) filter (where syarat is null), 'nakes', count(*) filter (where nakes is null), 'certs', count(*) filter (where certs is null), 'prof_kode', count(*) filter (where prof_kode is null), 'periode_id', count(*) filter (where periode_id is null), 'status', count(*) filter (where status is null), 'deadline', count(*) filter (where deadline is null), 'buka', count(*) filter (where buka is null), 'created_at', count(*) filter (where created_at is null)) as nulls,
    jsonb_build_object('deadline', jsonb_build_array(min(deadline)::text, max(deadline)::text), 'buka', jsonb_build_array(min(buka)::text, max(buka)::text), 'created_at', jsonb_build_array(min(created_at)::text, max(created_at)::text)) as ts_rentang
  from lowongan
union all
  select 'questions' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(lowongan_id::text,'#NULL#'), coalesce(prof_kode::text,'#NULL#'), coalesce(text::text,'#NULL#'), coalesce(options::text,'#NULL#'), coalesce(answer::text,'#NULL#'), coalesce(tingkat::text,'#NULL#'), coalesce(nonaktif::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'lowongan_id', count(*) filter (where lowongan_id is null), 'prof_kode', count(*) filter (where prof_kode is null), 'text', count(*) filter (where text is null), 'options', count(*) filter (where options is null), 'answer', count(*) filter (where answer is null), 'tingkat', count(*) filter (where tingkat is null), 'nonaktif', count(*) filter (where nonaktif is null), 'created_at', count(*) filter (where created_at is null)) as nulls,
    jsonb_build_object('created_at', jsonb_build_array(min(created_at)::text, max(created_at)::text)) as ts_rentang
  from questions
union all
  select 'lamaran' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(pelamar_id::text,'#NULL#'), coalesce(lowongan_id::text,'#NULL#'), coalesce(periode_id::text,'#NULL#'), coalesce(stage::text,'#NULL#'), coalesce(snapshot::text,'#NULL#'), coalesce(berkas::text,'#NULL#'), coalesce(sanggah::text,'#NULL#'), coalesce(kompetensi::text,'#NULL#'), coalesce(wawancara::text,'#NULL#'), coalesce(kesehatan::text,'#NULL#'), coalesce(hasil::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'pelamar_id', count(*) filter (where pelamar_id is null), 'lowongan_id', count(*) filter (where lowongan_id is null), 'periode_id', count(*) filter (where periode_id is null), 'stage', count(*) filter (where stage is null), 'snapshot', count(*) filter (where snapshot is null), 'berkas', count(*) filter (where berkas is null), 'sanggah', count(*) filter (where sanggah is null), 'kompetensi', count(*) filter (where kompetensi is null), 'wawancara', count(*) filter (where wawancara is null), 'kesehatan', count(*) filter (where kesehatan is null), 'hasil', count(*) filter (where hasil is null), 'created_at', count(*) filter (where created_at is null), 'submitted_at', count(*) filter (where submitted_at is null)) as nulls,
    jsonb_build_object('created_at', jsonb_build_array(min(created_at)::text, max(created_at)::text), 'submitted_at', jsonb_build_array(min(submitted_at)::text, max(submitted_at)::text)) as ts_rentang
  from lamaran
union all
  select 'files' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(user_id::text,'#NULL#'), coalesce(lamaran_id::text,'#NULL#'), coalesce(key::text,'#NULL#'), coalesce(name::text,'#NULL#'), coalesce(mime::text,'#NULL#'), coalesce(size::text,'#NULL#'), coalesce(bucket::text,'#NULL#'), coalesce(storage_path::text,'#NULL#'), coalesce(checksum::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'user_id', count(*) filter (where user_id is null), 'lamaran_id', count(*) filter (where lamaran_id is null), 'key', count(*) filter (where key is null), 'name', count(*) filter (where name is null), 'mime', count(*) filter (where mime is null), 'size', count(*) filter (where size is null), 'bucket', count(*) filter (where bucket is null), 'storage_path', count(*) filter (where storage_path is null), 'checksum', count(*) filter (where checksum is null), 'uploaded_at', count(*) filter (where uploaded_at is null), 'restored_at', count(*) filter (where restored_at is null)) as nulls,
    jsonb_build_object('uploaded_at', jsonb_build_array(min(uploaded_at)::text, max(uploaded_at)::text), 'restored_at', jsonb_build_array(min(restored_at)::text, max(restored_at)::text)) as ts_rentang
  from files
union all
  select 'files_recycle' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(user_id::text,'#NULL#'), coalesce(lamaran_id::text,'#NULL#'), coalesce(key::text,'#NULL#'), coalesce(name::text,'#NULL#'), coalesce(mime::text,'#NULL#'), coalesce(size::text,'#NULL#'), coalesce(storage_path::text,'#NULL#'), coalesce(bucket::text,'#NULL#'), coalesce(checksum::text,'#NULL#'), coalesce(recycled_by::text,'#NULL#'), coalesce(reason::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'user_id', count(*) filter (where user_id is null), 'lamaran_id', count(*) filter (where lamaran_id is null), 'key', count(*) filter (where key is null), 'name', count(*) filter (where name is null), 'mime', count(*) filter (where mime is null), 'size', count(*) filter (where size is null), 'storage_path', count(*) filter (where storage_path is null), 'bucket', count(*) filter (where bucket is null), 'checksum', count(*) filter (where checksum is null), 'recycled_by', count(*) filter (where recycled_by is null), 'reason', count(*) filter (where reason is null), 'uploaded_at', count(*) filter (where uploaded_at is null), 'recycled_at', count(*) filter (where recycled_at is null)) as nulls,
    jsonb_build_object('uploaded_at', jsonb_build_array(min(uploaded_at)::text, max(uploaded_at)::text), 'recycled_at', jsonb_build_array(min(recycled_at)::text, max(recycled_at)::text)) as ts_rentang
  from files_recycle
union all
  select 'templates' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(key::text,'#NULL#'), coalesce(name::text,'#NULL#'), coalesce(mime::text,'#NULL#'), coalesce(size::text,'#NULL#'), coalesce(bucket::text,'#NULL#'), coalesce(storage_path::text,'#NULL#'))), '' order by key), 'EMPTY')) as checksum,
    jsonb_build_object('key', count(*) filter (where key is null), 'name', count(*) filter (where name is null), 'mime', count(*) filter (where mime is null), 'size', count(*) filter (where size is null), 'bucket', count(*) filter (where bucket is null), 'storage_path', count(*) filter (where storage_path is null), 'uploaded_at', count(*) filter (where uploaded_at is null)) as nulls,
    jsonb_build_object('uploaded_at', jsonb_build_array(min(uploaded_at)::text, max(uploaded_at)::text)) as ts_rentang
  from templates
union all
  select 'notifs' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(user_id::text,'#NULL#'), coalesce(title::text,'#NULL#'), coalesce(body::text,'#NULL#'), coalesce(read::text,'#NULL#'), coalesce(type::text,'#NULL#'), coalesce(link::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'user_id', count(*) filter (where user_id is null), 'title', count(*) filter (where title is null), 'body', count(*) filter (where body is null), 'read', count(*) filter (where read is null), 'type', count(*) filter (where type is null), 'link', count(*) filter (where link is null), 'ts', count(*) filter (where ts is null)) as nulls,
    jsonb_build_object('ts', jsonb_build_array(min(ts)::text, max(ts)::text)) as ts_rentang
  from notifs
union all
  select 'audit' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(user_id::text,'#NULL#'), coalesce(user_name::text,'#NULL#'), coalesce(role::text,'#NULL#'), coalesce(action::text,'#NULL#'), coalesce(target::text,'#NULL#'), coalesce(detail::text,'#NULL#'), coalesce(ip::text,'#NULL#'), coalesce(src::text,'#NULL#'), coalesce(prev_hash::text,'#NULL#'), coalesce(row_hash::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'user_id', count(*) filter (where user_id is null), 'user_name', count(*) filter (where user_name is null), 'role', count(*) filter (where role is null), 'action', count(*) filter (where action is null), 'target', count(*) filter (where target is null), 'detail', count(*) filter (where detail is null), 'ip', count(*) filter (where ip is null), 'src', count(*) filter (where src is null), 'prev_hash', count(*) filter (where prev_hash is null), 'row_hash', count(*) filter (where row_hash is null), 'ts', count(*) filter (where ts is null)) as nulls,
    jsonb_build_object('ts', jsonb_build_array(min(ts)::text, max(ts)::text)) as ts_rentang
  from audit
union all
  select 'settings' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(data::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'data', count(*) filter (where data is null)) as nulls,
    jsonb_build_object() as ts_rentang
  from settings
union all
  select 'counters' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(key::text,'#NULL#'), coalesce(value::text,'#NULL#'))), '' order by key), 'EMPTY')) as checksum,
    jsonb_build_object('key', count(*) filter (where key is null), 'value', count(*) filter (where value is null)) as nulls,
    jsonb_build_object() as ts_rentang
  from counters
union all
  select 'formasi_master' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(nama::text,'#NULL#'), coalesce(kode::text,'#NULL#'), coalesce(aktif::text,'#NULL#'), coalesce(created_by::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'nama', count(*) filter (where nama is null), 'kode', count(*) filter (where kode is null), 'aktif', count(*) filter (where aktif is null), 'created_by', count(*) filter (where created_by is null), 'created_at', count(*) filter (where created_at is null), 'updated_at', count(*) filter (where updated_at is null)) as nulls,
    jsonb_build_object('created_at', jsonb_build_array(min(created_at)::text, max(created_at)::text), 'updated_at', jsonb_build_array(min(updated_at)::text, max(updated_at)::text)) as ts_rentang
  from formasi_master
union all
  select 'questions_backup' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(reason::text,'#NULL#'), coalesce(rows::text,'#NULL#'), coalesce(data::text,'#NULL#'), coalesce(by_user::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'reason', count(*) filter (where reason is null), 'rows', count(*) filter (where rows is null), 'data', count(*) filter (where data is null), 'by_user', count(*) filter (where by_user is null), 'snapshot_at', count(*) filter (where snapshot_at is null)) as nulls,
    jsonb_build_object('snapshot_at', jsonb_build_array(min(snapshot_at)::text, max(snapshot_at)::text)) as ts_rentang
  from questions_backup
union all
  select 'backup_log' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(kind::text,'#NULL#'), coalesce(rows_users::text,'#NULL#'), coalesce(rows_profiles::text,'#NULL#'), coalesce(rows_lamaran::text,'#NULL#'), coalesce(rows_questions::text,'#NULL#'), coalesce(rows_files::text,'#NULL#'), coalesce(rows_formasi::text,'#NULL#'), coalesce(alert::text,'#NULL#'), coalesce(detail::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'kind', count(*) filter (where kind is null), 'rows_users', count(*) filter (where rows_users is null), 'rows_profiles', count(*) filter (where rows_profiles is null), 'rows_lamaran', count(*) filter (where rows_lamaran is null), 'rows_questions', count(*) filter (where rows_questions is null), 'rows_files', count(*) filter (where rows_files is null), 'rows_formasi', count(*) filter (where rows_formasi is null), 'alert', count(*) filter (where alert is null), 'detail', count(*) filter (where detail is null), 'taken_at', count(*) filter (where taken_at is null)) as nulls,
    jsonb_build_object('taken_at', jsonb_build_array(min(taken_at)::text, max(taken_at)::text)) as ts_rentang
  from backup_log
union all
  select 'application_status_history' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(lamaran_id::text,'#NULL#'), coalesce(from_stage::text,'#NULL#'), coalesce(to_stage::text,'#NULL#'), coalesce(changed_by::text,'#NULL#'), coalesce(role::text,'#NULL#'), coalesce(note::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'lamaran_id', count(*) filter (where lamaran_id is null), 'from_stage', count(*) filter (where from_stage is null), 'to_stage', count(*) filter (where to_stage is null), 'changed_by', count(*) filter (where changed_by is null), 'role', count(*) filter (where role is null), 'note', count(*) filter (where note is null), 'at', count(*) filter (where at is null)) as nulls,
    jsonb_build_object('at', jsonb_build_array(min(at)::text, max(at)::text)) as ts_rentang
  from application_status_history
union all
  select 'document_access_logs' as tabel, count(*)::bigint as baris,
    md5(coalesce(string_agg(md5(concat_ws(chr(31), coalesce(id::text,'#NULL#'), coalesce(file_id::text,'#NULL#'), coalesce(user_id::text,'#NULL#'), coalesce(actor_id::text,'#NULL#'), coalesce(actor_role::text,'#NULL#'), coalesce(action::text,'#NULL#'), coalesce(ok::text,'#NULL#'), coalesce(ip::text,'#NULL#'))), '' order by id), 'EMPTY')) as checksum,
    jsonb_build_object('id', count(*) filter (where id is null), 'file_id', count(*) filter (where file_id is null), 'user_id', count(*) filter (where user_id is null), 'actor_id', count(*) filter (where actor_id is null), 'actor_role', count(*) filter (where actor_role is null), 'action', count(*) filter (where action is null), 'ok', count(*) filter (where ok is null), 'ip', count(*) filter (where ip is null), 'at', count(*) filter (where at is null)) as nulls,
    jsonb_build_object('at', jsonb_build_array(min(at)::text, max(at)::text)) as ts_rentang
  from document_access_logs
)
select * from q order by tabel;
