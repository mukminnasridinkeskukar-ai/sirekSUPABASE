// ============================================================
// SIREK — Pengujian database nyata (Postgres tertanam / PGlite)
// Menjalankan seluruh migrasi Supabase + pengujian integritas,
// trigger audit, RLS lintas peran, alur CBT, rekapitulasi & finalisasi.
// Jalankan: node run-tests.mjs
// ============================================================
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const dbDir = path.join(here, '..', '..', 'database');
// Urutan eksekusi eksplisit (bukan alfabetis): schema → policies → seed
const MIGRATION_FILES = ['schema.sql', 'policies.sql', 'seed.sql'];

const db = new PGlite();
let passed = 0, failed = 0;
const failures = [];
const log = [];

function ok(name, cond, detail = '') {
  if (cond) { passed++; log.push(`PASS  ${name}`); console.log(`PASS  ${name}`); }
  else { failed++; failures.push({ name, detail }); log.push(`FAIL  ${name}  ${detail}`); console.log(`FAIL  ${name}  ${detail}`); }
}
async function expectError(name, fn, match = '') {
  try { await fn(); ok(name, false, 'tidak melempar error seperti diharapkan'); }
  catch (e) { await safeRollback(); ok(name, match ? String(e.message).toLowerCase().includes(match.toLowerCase()) : true, e.message); }
}

async function safeRollback() { try { await db.query(`rollback`); } catch {} }

async function asUser(userId, fn) {
  await db.query(`set role authenticated`);
  await db.query(`set request.jwt.claims = '{"sub":"${userId}","role":"authenticated"}'`);
  try { return await fn(); }
  finally { await safeRollback(); await db.query(`reset role`); await db.query(`reset request.jwt.claims`); }
}
async function asAnon(fn) {
  await db.query(`set role anon`);
  try { return await fn(); }
  finally { await safeRollback(); await db.query(`reset role`); }
}

// ---------- 1. Shim + migrasi ----------
console.log('== Menjalankan shim + migrasi ==');
try {
  await db.exec(readFileSync(path.join(here, 'shim.sql'), 'utf8'));
  log.push('SHIM OK');
} catch (e) {
  log.push(`SHIM GAGAL: ${e.message}`);
  ok('shim', false, e.message);
}
const migrations = MIGRATION_FILES;
for (const f of migrations) {
  try {
    await db.exec(readFileSync(path.join(dbDir, f), 'utf8'));
    log.push(`MIGRASI OK  ${f}`);
    console.log(`MIGRASI OK  ${f}`);
  } catch (e) {
    log.push(`MIGRASI GAGAL  ${f}: ${e.message}`);
    console.log(`MIGRASI GAGAL  ${f}: ${e.message}`);
    ok(`migrasi ${f}`, false, e.message);
  }
}
ok('seluruh migrasi dijalankan tanpa error', !log.some(l => l.startsWith('MIGRASI GAGAL')), log.filter(l => l.startsWith('MIGRASI GAGAL') || l.startsWith('SHIM GAGAL')).join(' | '));

// ---------- 2. Seed referensi ----------
{
  const r = await db.query(`select key from public.roles order by key`);
  ok('seed roles (3 peran)', r.rows.length === 3 && r.rows.map(x => x.key).join(',') === 'applicant,recruiter,superadmin');
  const s = await db.query(`select count(*)::int c from public.selection_stages`);
  ok('seed 5 tahapan seleksi', s.rows[0].c === 5);
  const d = await db.query(`select count(*)::int c from public.document_types`);
  ok('seed jenis dokumen >= 11', d.rows[0].c >= 11);
}

// ---------- 3. Buat pengguna (simulasi signup Supabase Auth) ----------
async function signup(email, fullName) {
  const r = await db.query(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [email, JSON.stringify({ full_name: fullName })]);
  return r.rows[0].id;
}
const adminId = await signup('admin@dinkes-kukar.go.id', 'Admin SIREK');
const rec1Id = await signup('verifikator.a@dinkes-kukar.go.id', 'Verifikator Unit A');
const rec2Id = await signup('verifikator.b@dinkes-kukar.go.id', 'Verifikator Unit B');
const app1Id = await signup('pelamar1@mail.com', 'Andi Pelamar Satu');
const app2Id = await signup('pelamar2@mail.com', 'Bunga Pelamar Dua');
const app3Id = await signup('pelamar3@mail.com', 'Citra Pelamar Tiga');

{
  const r = await db.query(`select id, full_name from public.profiles order by email`);
  ok('trigger handle_new_user membuat profiles', r.rows.length === 6);
  const roles = await db.query(
    `select r.key, count(*)::int c from public.user_roles ur join public.roles r on r.id=ur.role_id group by r.key order by r.key`);
  const m = Object.fromEntries(roles.rows.map(x => [x.key, x.c]));
  ok('role applicant otomatis untuk semua user baru', m.applicant === 6);
}
// beri role tambahan
await db.query(`insert into public.user_roles (user_id, role_id)
  select $1, id from public.roles where key='superadmin'`, [adminId]);
await db.query(`insert into public.user_roles (user_id, role_id)
  select $1, id from public.roles where key='recruiter'`, [rec1Id]);
await db.query(`insert into public.user_roles (user_id, role_id)
  select $1, id from public.roles where key='recruiter'`, [rec2Id]);
await expectError('user_roles unik per (user,role)', () =>
  db.query(`insert into public.user_roles (user_id, role_id)
    select $1, id from public.roles where key='superadmin'`, [adminId]), 'duplicate key');

// ---------- 4. Data master & periode ----------
const u1 = (await db.query(`insert into public.healthcare_units (name, code, type, address)
  values ('Puskesmas Sejahtera A','PUSK-A','puskesmas','Jl. Merdeka 1') returning id`)).rows[0].id;
const u2 = (await db.query(`insert into public.healthcare_units (name, code, type, address)
  values ('Puskesmas Sejahtera B','PUSK-B','puskesmas','Jl. Merdeka 2') returning id`)).rows[0].id;
const prof = (await db.query(`select id from public.healthcare_professions where code='perawat'`)).rows[0].id;

const p1 = (await db.query(`insert into public.recruitment_periods (name, year, open_at, close_at, status, description)
  values ('Rekrutmen Tenaga Kesehatan Gel. I', 2026, now() - interval '1 day', now() + interval '30 days', 'dibuka', 'Periode uji')
  returning id`)).rows[0].id;
const p2 = (await db.query(`insert into public.recruitment_periods (name, year, open_at, close_at, status)
  values ('Periode Draft 2027', 2027, now() + interval '1 day', now() + interval '60 days', 'draft')
  returning id`)).rows[0].id;
const p3 = (await db.query(`insert into public.recruitment_periods (name, year, open_at, close_at, status)
  values ('Periode Tutup 2025', 2025, now() - interval '10 days', now() - interval '1 day', 'ditutup')
  returning id`)).rows[0].id;

const v1 = (await db.query(`insert into public.job_vacancies (period_id, unit_id, profession_id, formation_name, quota, reserve_quota, qualification, status)
  values ($1,$2,$3,'Perawat Pelaksana',2,1,'D3/S1 Keperawatan, STR aktif','aktif') returning id`, [p1, u1, prof])).rows[0].id;
const v2 = (await db.query(`insert into public.job_vacancies (period_id, unit_id, profession_id, formation_name, quota, reserve_quota, qualification, status)
  values ($1,$2,$3,'Perawat Pelaksana',1,0,'D3/S1 Keperawatan','aktif') returning id`, [p1, u2, prof])).rows[0].id;

// penugasan tim rekrutmen
await db.query(`insert into public.recruiter_assignments (user_id, period_id, unit_id, stage_scope)
  values ($1,$2,$3,'semua')`, [rec1Id, p1, u1]);
await db.query(`insert into public.recruiter_assignments (user_id, period_id, unit_id, stage_scope)
  values ($1,$2,$3,'semua')`, [rec2Id, p1, u2]);

ok('unit/periode/lowongan dibuat', !!u1 && !!p1 && !!v1);

// ---------- 5. RLS: visibilitas publik & draft ----------
{
  const r = await asAnon(() => db.query(`select count(*)::int c from public.recruitment_periods`));
  ok('anon hanya melihat periode publik (draft tersembunyi)', r.rows[0].c === 2, `dapat ${r.rows[0].c}, harap 2 (p1,p3)`);
  const rv = await asAnon(() => db.query(`select count(*)::int c from public.job_vacancies`));
  ok('anon melihat lowongan aktif', rv.rows[0].c === 2);
  const rq = await asAnon(() => db.query(`select count(*)::int c from public.cbt_questions`));
  ok('anon tidak melihat bank soal', rq.rows[0].c === 0);
}

// ---------- 6. Pelamar: profil, lamaran ----------
async function makeApplicantProfile(userId, nik, name, birthDate) {
  await asUser(userId, async () => {
    await db.query(`insert into public.applicants (user_id, nik, full_name, birth_place, birth_date, gender, address, phone)
      values ($1,$2,$3,'Tenggarong',$4,'L','Jl. Kutai No.1','081200000001')`,
      [userId, nik, name, birthDate]);
  });
}
await makeApplicantProfile(app1Id, '6402010101800001', 'Andi Pelamar Satu', '1980-01-01');
await makeApplicantProfile(app2Id, '6402010101850002', 'Bunga Pelamar Dua', '1985-01-01');
await makeApplicantProfile(app3Id, '6402010101870003', 'Citra Pelamar Tiga', '1987-01-01');

// anon tidak dapat membuat lamaran (RLS: tanpa policy insert untuk anon)
{
  const apidAnon = (await db.query(`select id from public.applicants where user_id=$1`, [app1Id])).rows[0].id;
  await expectError('anon ditolak membuat lamaran', () =>
    asAnon(() => db.query(`insert into public.applications (applicant_id, applicant_user_id, vacancy_id, period_id)
      values ($1,$2,$3,$4)`, [apidAnon, app1Id, v1, p1])), 'row-level security');
}

await expectError('NIK harus 16 digit', () =>
  asUser(app1Id, () => db.query(`update public.applicants set nik='123' where user_id=$1`, [app1Id])), 'check');

const a1 = await asUser(app1Id, async () => {
  const r = await db.query(`insert into public.applications (applicant_id, applicant_user_id, vacancy_id, period_id)
    select id, user_id, $2, $3 from public.applicants where user_id = $1 returning id`, [app1Id, v1, p1]);
  // pendidikan + pengalaman + sertifikat
  const app = r.rows[0].id;
  await db.query(`insert into public.applicant_educations (applicant_id, level, institution, major, start_year, end_year, gpa)
    select applicant_id, 'd3', 'Poltekkes Kemenkes', 'Keperawatan', 2018, 2021, 3.55 from public.applications where id=$1`, [app]);
  await db.query(`insert into public.applicant_experiences (applicant_id, employer, position, start_date)
    select applicant_id, 'RSUD Tenggarong', 'Perawat Ruangan', '2022-01-01' from public.applications where id=$1`, [app]);
  await db.query(`insert into public.applicant_certifications (applicant_id, kind, number, issuer)
    select applicant_id, 'str', 'STR-123456', 'PPNI' from public.applications where id=$1`, [app]);
  return app;
});

const a2 = (await asUser(app2Id, () =>
  db.query(`insert into public.applications (applicant_id, applicant_user_id, vacancy_id, period_id)
    select id, user_id, $2, $3 from public.applicants where user_id = $1 returning id`, [app2Id, v1, p1]))).rows[0].id;
const a3 = (await asUser(app3Id, () =>
  db.query(`insert into public.applications (applicant_id, applicant_user_id, vacancy_id, period_id)
    select id, user_id, $2, $3 from public.applicants where user_id = $1 returning id`, [app3Id, v2, p1]))).rows[0].id;

await expectError('lamaran ganda pada formasi sama ditolak', () =>
  asUser(app1Id, () => db.query(`insert into public.applications (applicant_id, applicant_user_id, vacancy_id, period_id)
    select id, user_id, $2, $3 from public.applicants where user_id = $1`, [app1Id, v1, p1])), 'duplicate key');

// pelamar hanya melihat miliknya
{
  const r = await asUser(app1Id, () => db.query(`select count(*)::int c from public.applications`));
  ok('pelamar A hanya melihat lamarannya sendiri', r.rows[0].c === 1, `dapat ${r.rows[0].c}, harap 1`);
  // pelamar tidak bisa submit setelah periode ditutup (draft dibuat saat masih dibuka)
  const p4 = (await db.query(`insert into public.recruitment_periods (name, year, open_at, close_at, status)
    values ('Periode Tutup Uji', 2026, now() - interval '1 day', now() + interval '30 days', 'dibuka') returning id`)).rows[0].id;
  const v4 = (await db.query(`insert into public.job_vacancies (period_id, unit_id, profession_id, formation_name, quota, status)
    values ($1,$2,$3,'Perawat Pelaksana',1,'aktif') returning id`, [p4, u2, prof])).rows[0].id;
  const a3p4 = (await asUser(app3Id, () => db.query(`insert into public.applications (applicant_id, applicant_user_id, vacancy_id, period_id)
    select id, user_id, $2, $3 from public.applicants where user_id=$1 returning id`, [app3Id, v4, p4]))).rows[0].id;
  await db.query(`update public.recruitment_periods set status='ditutup' where id=$1`, [p4]);
  await expectError('submit ditolak saat periode tutup', () =>
    asUser(app3Id, () => db.query(`update public.applications set status='submitted' where id=$1`, [a3p4])), 'tidak dibuka');
}

// ---------- 7. Dokumen (metadata; key R2) ----------
const dtIjazah = (await db.query(`select id from public.document_types where code='ijazah'`)).rows[0].id;
const app1uuid = (await db.query(`select gen_random_uuid() k`)).rows[0].k; // segmen file unik
await asUser(app1Id, () => db.query(
  `insert into public.application_documents (application_id, document_type_id, object_key, file_name, mime_type, size_bytes)
   values ($1,$2,$3,'ijazah-d3.pdf','application/pdf',$4)`,
  [a1, dtIjazah, `applications/${a1}/docs/ijazah/${app1uuid}.pdf`, 150000]));
{
  const r = await asUser(app2Id, () => db.query(`select count(*)::int c from public.application_documents`));
  ok('pelamar B tidak melihat dokumen pelamar A', r.rows[0].c === 0);
}
const exeUuid = (await db.query(`select gen_random_uuid() k`)).rows[0].k;
await expectError('mime tidak diizinkan ditolak', () =>
  asUser(app1Id, () => db.query(
    `insert into public.application_documents (application_id, document_type_id, object_key, file_name, mime_type, size_bytes)
     values ($1,$2,$3,'x.exe','application/x-msdownload',100)`,
    [a1, dtIjazah, `applications/${a1}/docs/ktp/${exeUuid}.exe`])), 'tipe file');
await expectError('object key lintas lamaran ditolak', () =>
  asUser(app2Id, () => db.query(
    `insert into public.application_documents (application_id, document_type_id, object_key, file_name, mime_type, size_bytes)
     values ($1,$2,$3,'y.pdf','application/pdf',100)`,
    [a2, dtIjazah, `applications/${a1}/docs/ijazah/${app1uuid}.pdf`])), 'object key');

// ---------- 8. Submit + verifikasi (MS/TMS) ----------
await asUser(app1Id, () => db.query(`update public.applications set status='submitted' where id=$1`, [a1]));
await asUser(app2Id, () => db.query(`update public.applications set status='submitted' where id=$1`, [a2]));

// pelamar tidak dapat menetapkan MS sendiri (RLS memfilter: 0 baris berubah)
{
  const r = await asUser(app1Id, () =>
    db.query(`update public.applications set status='verifikasi_ms' where id=$1`, [a1]));
  ok('pelamar tidak dapat menetapkan MS sendiri (0 baris)', r.rowCount === 0, `rowCount=${r.rowCount}`);
}

// verifikator unit B tidak dapat menyentuh lamaran unit A
{
  const r = await asUser(rec2Id, () =>
    db.query(`update public.applications set status='dibatalkan' where id=$1`, [a1]));
  ok('verifikator unit lain tidak dapat mengubah lamaran (0 baris)', r.rowCount === 0, `rowCount=${r.rowCount}`);
}

// verifikator unit A memverifikasi: mulai → periksa → tetapkan MS
await asUser(rec1Id, () => db.query(
  `insert into public.verification_results (application_id, verifier_id, status, checklist)
   values ($1,$2,'menunggu', '{"c1":"valid"}'::jsonb)`, [a1, rec1Id]));
await asUser(rec1Id, () => db.query(
  `update public.verification_results set status='ms', notes='Dokumen lengkap dan sesuai' where application_id=$1`, [a1]));
{
  const st = await db.query(`select status from public.applications where id=$1`, [a1]);
  ok('verifikasi MS memperbarui status lamaran', st.rows[0].status === 'verifikasi_ms', st.rows[0].status);
  const part = await db.query(`select status, gate_status from public.selection_participants sp
    join public.selection_stages s on s.id=sp.stage_id where sp.application_id=$1 and s.code='administrasi'`, [a1]);
  ok('peserta tahap administrasi terbentuk (MS)', part.rows[0]?.status === 'ms');
  const n = await asUser(app1Id, () => db.query(
    `select count(*)::int c from public.notifications where kind='verifikasi'`));
  ok('notifikasi verifikasi diterima pelamar', n.rows[0].c >= 1);
  const vr = await asUser(rec2Id, () => db.query(`select count(*)::int c from public.verification_results`));
  ok('verifikator unit B tidak melihat verifikasi unit A', vr.rows[0].c === 0, `dapat ${vr.rows[0].c}`);
}
// verifikasi pelamar C (unit B) oleh verifikator unit A → ditolak policy
await asUser(app3Id, () => db.query(`update public.applications set status='submitted' where id=$1`, [a3]));
await expectError('verifikator unit A tidak dapat memverifikasi lamaran unit B', () =>
  asUser(rec1Id, () => db.query(
    `insert into public.verification_results (application_id, verifier_id, status) values ($1,$2,'sedang_diverifikasi')`, [a3, rec1Id])), 'row-level security');

// ---------- 9. CBT ----------
const bank = (await db.query(`insert into public.cbt_question_banks (name, profession_id, category)
  values ('Bank Soal Perawat 2026', $1, 'teknis') returning id`, [prof])).rows[0].id;
const questionIds = [];
for (let i = 0; i < 5; i++) {
  const q = (await db.query(`insert into public.cbt_questions (bank_id, question_text, difficulty, topic)
    values ($1,$2,'sedang','Asuhan Keperawatan') returning id`, [bank, `Soal ${i + 1}: tindakan yang benar adalah?`])).rows[0].id;
  questionIds.push(q);
  for (let j = 0; j < 4; j++) {
    await db.query(`insert into public.cbt_options (question_id, option_label, option_text, is_correct)
      values ($1,$2,$3,$4)`, [q, 'ABCD'[j], `Pilihan ${j + 1}`, j === 0]);
  }
}
const sess = (await db.query(`insert into public.cbt_exam_sessions
  (period_id, unit_id, vacancy_id, title, start_at, end_at, duration_minutes, question_count, bank_ids, token, passing_grade, status, is_published)
  values ($1,$2,$3,'CBT Perawat Gel I', now() - interval '1 hour', now() + interval '1 day', 60, 4, $4, 'RAHASIA123', 60, 'aktif', true)
  returning id`, [p1, u1, v1, [bank]])).rows[0].id;

await expectError('token salah ditolak', () =>
  asUser(app1Id, () => db.query(`select start_cbt_attempt($1, 'SALAH')`, [sess])), 'token');
await expectError('pelamar non-MS ditolak ikut CBT', () =>
  asUser(app2Id, () => db.query(`select start_cbt_attempt($1, 'RAHASIA123')`, [sess])), 'peserta');

const payload1 = (await asUser(app1Id, () =>
  db.query(`select start_cbt_attempt($1,'RAHASIA123') p`, [sess]))).rows[0].p;
ok('CBT: 4 soal diujikan dari bank 5 soal', payload1.questions.length === 4);
ok('CBT: payload tidak mengandung kunci jawaban', !JSON.stringify(payload1).includes('is_correct'));
const attempt1 = payload1.attempt_id;
const payload1b = (await asUser(app1Id, () =>
  db.query(`select start_cbt_attempt($1,'RAHASIA123') p`, [sess]))).rows[0].p;
ok('CBT: sesi dipulihkan (attempt sama)', payload1b.attempt_id === attempt1);

// jawab: benar utk 3 soal, salah utk 1, kosong utk 0 (dari 4)
// kunci jawaban diambil dari DB hanya untuk keperluan pengujian (pelamar tak pernah menerima kunci)
const qs = payload1.questions;
const keyRows = await db.query(
  `select q.id qid,
     (select o.id from public.cbt_options o where o.question_id=q.id and o.is_correct limit 1) correct_id,
     (select o.id from public.cbt_options o where o.question_id=q.id and not o.is_correct limit 1) wrong_id
   from public.cbt_questions q where q.id = any($1::uuid[])`, [qs.map(x => x.id)]);
const keyMap = Object.fromEntries(keyRows.rows.map(r => [r.qid, r]));
const pick = i => keyMap[qs[i].id];
await asUser(app1Id, () => db.query(`select save_cbt_answer($1,$2,$3,false)`, [attempt1, qs[0].id, pick(0).correct_id]));
await asUser(app1Id, () => db.query(`select save_cbt_answer($1,$2,$3,false)`, [attempt1, qs[1].id, pick(1).wrong_id])); // salah
await asUser(app1Id, () => db.query(`select save_cbt_answer($1,$2,$3,false)`, [attempt1, qs[2].id, pick(2).correct_id]));
await asUser(app1Id, () => db.query(`select save_cbt_answer($1,$2,$3,false)`, [attempt1, qs[3].id, pick(3).correct_id]));
{
  // upsert idempoten: ganti jawaban soal 1 tetap 1 baris
  await asUser(app1Id, () => db.query(`select save_cbt_answer($1,$2,$3,false)`, [attempt1, qs[0].id, pick(0).correct_id]));
  const r = await db.query(`select count(*)::int c from public.cbt_answers where attempt_id=$1`, [attempt1]);
  ok('CBT: tidak ada jawaban ganda (upsert idempoten)', r.rows[0].c === 4);
}
await expectError('pelamar lain tidak dapat menyimpan jawaban sesi orang lain', () =>
  asUser(app2Id, () => db.query(`select save_cbt_answer($1,$2,$3,false)`, [attempt1, qs[0].id, qs[0].options[0].id])), 'tidak valid');

const fin1 = (await asUser(app1Id, () =>
  db.query(`select finish_cbt_attempt($1) p`, [attempt1]))).rows[0].p;
ok('CBT: hasil 3 benar 1 salah 0 kosong', fin1.correct_count === 3 && fin1.wrong_count === 1 && fin1.blank_count === 0,
  JSON.stringify(fin1));
ok('CBT: skor 75 (bobot rata)', Number(fin1.score) === 75, `skor=${fin1.score}`);
ok('CBT: lulus passing grade 60', fin1.is_passed === true);

// timeout otomatis
const sess2 = (await db.query(`insert into public.cbt_exam_sessions
  (period_id, unit_id, vacancy_id, title, start_at, end_at, duration_minutes, question_count, bank_ids, token, passing_grade, status, is_published)
  values ($1,$2,$3,'CBT Timeout Test', now() - interval '2 hour', now() + interval '1 day', 5, 4, $4, 'TOK2', 0, 'aktif', true)
  returning id`, [p1, u1, v1, [bank]])).rows[0].id;
// lamaran pelamar 2 (unit A) dinyatakan MS oleh verifikator unit A
await asUser(rec1Id, () => db.query(
  `insert into public.verification_results (application_id, verifier_id, status) values ($1,$2,'menunggu')`, [a2, rec1Id]));
await asUser(rec1Id, () => db.query(
  `update public.verification_results set status='ms' where application_id=$1`, [a2]));
const payload2 = (await asUser(app2Id, () =>
  db.query(`select start_cbt_attempt($1,'TOK2') p`, [sess2]))).rows[0].p;
await db.query(`update public.cbt_attempts set started_at = now() - interval '6 minutes' where id=$1`, [payload2.attempt_id]);
const saveRes = (await asUser(app2Id, () =>
  db.query(`select save_cbt_answer($1,$2,$3,false) p`, [payload2.attempt_id, payload2.questions[0].id, payload2.questions[0].options[0].id]))).rows[0].p;
ok('CBT: waktu habis → ujian diakhiri otomatis (timeout)', saveRes.finished === true && saveRes.status === 'timeout',
  JSON.stringify(saveRes));
{
  const r = await db.query(`select status from public.cbt_attempts where id=$1`, [payload2.attempt_id]);
  ok('CBT: attempt berstatus timeout & dinilai', r.rows[0].status === 'timeout');
  const res = await db.query(`select score from public.cbt_results where attempt_id=$1`, [payload2.attempt_id]);
  ok('CBT: hasil timeout tetap tercatat (skor 0 sebelum jawab)', res.rows.length === 1);
}

// pelamar tidak dapat membaca sesi/kunci langsung
{
  const r = await asUser(app1Id, () => db.query(`select count(*)::int c from public.cbt_exam_sessions`));
  ok('pelamar tidak dapat membaca tabel sesi CBT (token aman)', r.rows[0].c === 0, `dapat ${r.rows[0].c}`);
  const r2 = await asUser(app1Id, () => db.query(`select count(*)::int c from public.cbt_options where is_correct`));
  ok('pelamar tidak dapat membaca kunci jawaban', r2.rows[0].c === 0);
}

// ---------- 10. Tes skill & wawancara ----------
const instr = (await db.query(`insert into public.skill_instruments (name, profession_id, indicators)
  values ('Instrumen Asuhan Keperawatan', $1, '[{"desc":"Persiapan alat","max_score":20},{"desc":"Ketepatan prosedur","max_score":50},{"desc":"Keselamatan pasien","max_score":30}]'::jsonb)
  returning id`, [prof])).rows[0].id;
const skAssess = (await db.query(`insert into public.skill_assessments (period_id, unit_id, instrument_id, title, location, scheduled_at, status, is_published)
  values ($1,$2,$3,'Tes Skill Perawat','Ruang Simulasi Puskesmas A', now() + interval '3 days','aktif', true) returning id`, [p1, u1, instr])).rows[0].id;
await asUser(rec1Id, () => db.query(
  `insert into public.skill_scores (assessment_id, application_id, instrument_id, assessor_id, scores, total_score, notes, finalized)
   values ($1,$2,$3,$4,$5,80,'Baik',true)`, [skAssess, a1, instr, rec1Id, JSON.stringify([{indicator_idx:0,score:18},{indicator_idx:1,score:40},{indicator_idx:2,score:22}])]));
await expectError('penilai lintas unit ditolak RLS', () =>
  asUser(rec2Id, () =>
    db.query(`insert into public.skill_scores (assessment_id, application_id, instrument_id, assessor_id, scores, total_score)
      values ($1,$2,$3,$4,'[]'::jsonb,90)`, [skAssess, a1, instr, rec2Id])), 'row-level security');
await expectError('nilai finalisasi tidak dapat diubah tanpa otorisasi', () =>
  asUser(rec1Id, () => db.query(`update public.skill_scores set total_score=100 where assessment_id=$1`, [skAssess])), 'difinalisasi');

const ivAssess = (await db.query(`insert into public.interview_assessments (period_id, unit_id, title, location, scheduled_at, panel_size, status, is_published)
  values ($1,$2,'Wawancara Perawat','Ruang Rapat Puskesmas A', now() + interval '5 days', 2, 'aktif', true) returning id`, [p1, u1])).rows[0].id;
await asUser(rec1Id, () => db.query(
  `insert into public.interview_scores (assessment_id, application_id, interviewer_id, scores, total_score, recommendation, internal_notes, finalized)
   values ($1,$2,$3,'[{"indicator":"Integritas","score":80}]'::jsonb,70,'rekomendasi','Catatan internal panel',true)`, [ivAssess, a1, rec1Id]));
{
  const r = await asUser(app1Id, () => db.query(`select count(*)::int c from public.interview_scores where internal_notes is not null`));
  ok('catatan internal wawancara tidak terbaca pelamar', r.rows[0].c === 0);
}

// ---------- 11. Tes kesehatan (gate + privasi) ----------
const medExam = (await db.query(`insert into public.medical_examinations (period_id, unit_id, facility, scheduled_at, officer_name, status, is_published)
  values ($1,$2,'Puskesmas Sejahtera A', now() + interval '7 days','dr. Pemeriksa','aktif', true) returning id`, [p1, u1])).rows[0].id;
await asUser(rec1Id, () => db.query(
  `insert into public.medical_results (examination_id, application_id, examiner_id, status, findings, notes_restricted)
   values ($1,$2,$3,'ms','{"tensi":"120/80"}'::jsonb,'Sehat jasmani')`, [medExam, a1, rec1Id]));
{
  const r = await asUser(rec2Id, () => db.query(`select count(*)::int c from public.medical_results`));
  ok('tim rekrutmen unit lain tidak melihat data kesehatan', r.rows[0].c === 0, `dapat ${r.rows[0].c}`);
  const own = await asUser(app1Id, () => db.query(`select status from public.medical_results limit 1`));
  ok('pelamar melihat hasil tes kesehatannya sendiri', own.rows[0]?.status === 'ms');
}

// ---------- 12. Bobot & rekapitulasi ----------
await asUser(adminId, () => db.query(
  `insert into public.assessment_weights (period_id, cbt_weight, skill_weight, interview_weight, passing_grade)
   values ($1, 40, 35, 25, 0)`, [p1]));
await expectError('total bobot wajib 100%', () =>
  asUser(adminId, () => db.query(
    `insert into public.assessment_weights (period_id, cbt_weight, skill_weight, interview_weight)
     values ($1, 30, 30, 30) on conflict (period_id) do update set cbt_weight=30, skill_weight=30, interview_weight=30`, [p1])), 'check');

// applicant2: skill & interview tapi tanpa CBT (tidak hadir) → belum_dinilai
await asUser(rec1Id, () => db.query(
  `insert into public.skill_scores (assessment_id, application_id, instrument_id, assessor_id, scores, total_score, finalized)
   values ((select id from public.skill_assessments limit 1), $1, $2, $3, '[]'::jsonb, 60, true)`, [a2, instr, rec1Id]));

const recCount = Number((await asUser(adminId, () =>
  db.query(`select recompute_final_scores($1) c`, [p1]))).rows[0].c);
ok('rekapitulasi berjalan (baris terhitung)', recCount >= 2, `rows=${recCount}`);
{
  const r = await db.query(`select application_id, cbt_score, skill_score, interview_score, final_score, rank, recommendation, status
    from public.final_rankings where period_id=$1 order by rank nulls last`, [p1]);
  const row1 = r.rows.find(x => x.application_id === a1);
  ok('nilai akhir = 40%CBT + 35%Skill + 25%Wawancara (75.5)', Number(row1.final_score) === 75.5,
    `got ${row1.final_score}`);
  ok('ranking 1 & rekomendasi lulus', row1.rank === 1 && row1.recommendation === 'lulus', JSON.stringify(row1));
  const row2 = r.rows.find(x => x.application_id === a2);
  ok('tanpa nilai CBT wajib → belum_dinilai', row2 && row2.status === 'belum_dinilai' && row2.final_score === null,
    JSON.stringify(row2));
}

// ---------- 13. Finalisasi & penetapan ----------
const locked = Number((await asUser(adminId, () =>
  db.query(`select finalize_period_results($1) c`, [p1]))).rows[0].c);
ok('finalisasi mengunci ranking', locked >= 1, `locked=${locked}`);
await expectError('rekapitulasi terkunci tidak dapat dihitung ulang', () =>
  asUser(adminId, () => db.query(`select recompute_final_scores($1)`, [p1])), 'dikunci');

const applied = Number((await asUser(adminId, () =>
  db.query(`select apply_period_recommendations($1) c`, [p1]))).rows[0].c);
ok('penetapan hasil akhir dari rekomendasi', applied >= 1, `applied=${applied}`);
{
  const d = await db.query(`select decision, published, locked from public.final_decisions where period_id=$1`, [p1]);
  ok('keputusan resmi terkunci & belum terbit', d.rows[0]?.locked === true && d.rows[0]?.published === false);
}
const published = Number((await asUser(adminId, () =>
  db.query(`select publish_period_decisions($1) c`, [p1]))).rows[0].c);
ok('pengumuman hasil akhir', published >= 1, `published=${published}`);
{
  const vis = await asUser(app1Id, () =>
    db.query(`select decision from public.final_decisions where application_id=$1`, [a1]));
  ok('pelamar melihat keputusan setelah terbit', vis.rows[0]?.decision === 'lulus');
  const rk = await asUser(app1Id, () =>
    db.query(`select rank, final_score from public.final_rankings where application_id=$1`, [a1]));
  ok('pelamar melihat ranking setelah terbit', rk.rows[0]?.rank === 1);
  const notif = await asUser(app1Id, () =>
    db.query(`select count(*)::int c from public.notifications where kind='hasil_akhir'`));
  ok('notifikasi hasil akhir terkirim', notif.rows[0].c === 1);
  const hidden = await asUser(app3Id, () =>
    db.query(`select count(*)::int c from public.final_rankings`));
  ok('pelamar tanpa keputusan terbit tidak melihat ranking', hidden.rows[0].c === 0, `dapat ${hidden.rows[0].c}`);
}

// ---------- 14. Audit log ----------
{
  const r = await db.query(`select count(*)::int c from public.audit_logs`);
  ok('audit log terisi otomatis oleh trigger', r.rows[0].c >= 10, `rows=${r.rows[0].c}`);
  const st = await db.query(
    `select before_data, after_data from public.audit_logs
     where entity='applications' and after_data->>'status'='verifikasi_ms' limit 1`);
  ok('audit menyimpan nilai lama & baru', st.rows[0]?.before_data?.status === 'submitted' && st.rows[0]?.after_data?.status === 'verifikasi_ms');
  const ro = await asUser(app1Id, () => db.query(`select count(*)::int c from public.audit_logs`));
  ok('pelamar tidak dapat membaca audit log', ro.rows[0].c === 0);
  const upd = await asUser(adminId, () => db.query(`update public.audit_logs set action='HACKED'`));
  const hacked = await db.query(`select count(*)::int c from public.audit_logs where action='HACKED'`);
  ok('audit log tidak dapat diubah (0 baris & data utuh)', upd.rowCount === 0 && hacked.rows[0].c === 0);
  const total = await db.query(`select count(*)::int c from public.audit_logs`);
  const del = await asUser(adminId, () => db.query(`delete from public.audit_logs`));
  const after = await db.query(`select count(*)::int c from public.audit_logs`);
  ok('audit log tidak dapat dihapus (jumlah tetap)', del.rowCount === 0 && after.rows[0].c === total.rows[0].c);
}

// ---------- 15. Sanggahan & pengaturan ----------
{
  const ap = await asUser(app1Id, () => db.query(
    `insert into public.selection_appeals (application_id, stage_code, reason)
     values ($1,'administrasi','Saya merasa berkas sudah lengkap') returning id`, [a1]));
  ok('pelamar dapat mengajukan sanggahan', ap.rowCount === 1);
  await asUser(adminId, () => db.query(
    `update public.selection_appeals set status='ditolak', response='Sesuai ketentuan berkas X wajib', responded_by=$2, responded_at=now()
     where id=$1`, [ap.rows[0].id, adminId]));
  const set = await asAnon(() => db.query(`select value from public.system_settings where key='platform'`));
  ok('pengaturan publik terbaca tanpa login', set.rows[0]?.value?.name === 'SIREK');
  const sec = await asAnon(() => db.query(`select count(*)::int c from public.system_settings where key='cbt'`));
  ok('pengaturan non-publik tersembunyi', sec.rows[0].c === 0);
}

// ---------- 16. Aktivitas & notifikasi ----------
{
  await asUser(app1Id, () => db.query(`select log_activity('lihat_dashboard','dashboard',null)`));
  const al = await asUser(adminId, () =>
    db.query(`select count(*)::int c from public.activity_logs where action='lihat_dashboard'`));
  ok('log aktivitas terekam', al.rows[0].c === 1);
  const ownAl = await asUser(app1Id, () => db.query(`select count(*)::int c from public.activity_logs`));
  ok('pengguna biasa tidak membaca log aktivitas', ownAl.rows[0].c === 0);
  const n = await asUser(app1Id, () => db.query(`select count(*)::int c from public.notifications`));
  ok('pelamar menerima >1 notifikasi', n.rows[0].c >= 3, `dapat ${n.rows[0].c}`);
  const nr = await asUser(app1Id, () =>
    db.query(`update public.notifications set is_read=true where kind='verifikasi' returning id`));
  ok('pelamar menandai notifikasi terbaca', nr.rowCount >= 1);
  await expectError('pelamar tidak dapat mengubah isi notifikasi', () =>
    asUser(app1Id, () => db.query(`update public.notifications set title='HACKED' where kind='hasil_akhir'`)), 'terbaca');
}

// ---------- Selesai ----------
const summary = { passed, failed, failures, total: passed + failed };
writeFileSync(path.join(here, 'test-results.json'), JSON.stringify({ summary, failures }, null, 2));
writeFileSync(path.join(here, 'test-results.txt'), log.join('\n') + '\n');
console.log('\n================ RINGKASAN ================');
console.log(`PASSED: ${passed}  FAILED: ${failed}`);
if (failures.length) { console.log('Gagal:'); failures.forEach(f => console.log(' -', f.name, '→', f.detail)); }
process.exit(failed ? 1 : 0);
