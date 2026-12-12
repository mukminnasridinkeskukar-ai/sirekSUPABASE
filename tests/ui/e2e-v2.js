// ============================================================
// SIREK v2 — E2E harness uji (dijalankan pada halaman ?e2e=1 via
// agent-browser eval). Alur: pelamar → rekrutmen → CBT → hasil.
// Ini FIXTURE UJI, bukan bagian dari aplikasi produksi.
// ============================================================
window.__E2E = (async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const log = [];
  const step = (s) => { log.push(s); try {
    localStorage.setItem('sirek-e2e-log', log.join('\n'));
    document.title = 'E2E[' + log.length + '] ' + s.slice(0, 60);
    fetch('/e2e-log', { method: 'POST', body: log.join('\n') }).catch(() => {});
  } catch (e) { /* diabaikan */ } };

  try {
  await Auth.logout().catch(() => {});

  // ---- PELAMAR ----
  await DB.signIn('pelamar.demo@sirek.local', 'demo');
  await Auth.restore();
  step('login pelamar: ' + DB.user.email + ' roles=' + DB.user.roles.join(','));

  await DB.saveMyApplicant({ nik: '6402010101800001', full_name: 'Dewi Ananda', birth_place: 'Tenggarong', birth_date: '1996-03-14', gender: 'P', phone: '081200000001', address: 'Jl. Kutai No. 5' });
  const applicant = await DB.getMyApplicant();
  step('identitas tersimpan: ' + applicant.full_name + ' (NIK ' + applicant.nik + ')');

  const vacancies = await DB.listVacancies('p-1');
  step('lowongan publik terlihat: ' + vacancies.length + ' formasi');
  const vac = vacancies.find(v => v.formation_name === 'Perawat Pelaksana');
  const app = await DB.createApplication(vac.id);
  step('lamaran dibuat: ' + app.id + ' status=' + app.status);

  const docTypes = await DB.listDocumentTypes();
  const mand = docTypes.filter(t => t.is_mandatory_default);
  let mimeBlocked = 0;
  for (const t of mand) {
    const mime = (t.allowed_mime || []).includes('application/pdf') ? 'application/pdf' : 'image/png';
    try {
      await DB.uploadDocument(app.id, t.id, new File(['%PDF-1.4 fixture'], 'f.' + mime.split('/')[1], { type: mime }));
    } catch (e) { mimeBlocked++; step('unggah ditolak (harusnya validasi): ' + t.name + ' → ' + e.message.slice(0, 40)); }
  }
  const docs = await DB.listDocuments(app.id);
  step('dokumen terunggah: ' + docs.length + '/' + mand.length + (mimeBlocked ? ' (terblokir: ' + mimeBlocked + ')' : ''));

  try {
    await DB.submitApplication(app.id);
  } catch (e) { step('ERR-submit: ' + e.message); }
  step('lamaran dikirim: ' + (await DB.myApplications()).find(a => a.id === app.id).status);

  // ---- REKRUTMEN ----
  await Auth.logout();
  await DB.signIn('verifikator.demo@sirek.local', 'demo');
  await Auth.restore();
  step('login rekrutmen: ' + DB.user.email);
  step('detail:mulai');
  const detail = await DB.getApplicationDetail(app.id);
  step('detail:selesai dokumen=' + detail.documents.length + ' pendidikan=' + detail.educations.length);

  // operator tanpa penugasan unit lain: simulasi cek daftar hanya unit sendiri
  step('daftar:mulai');
  const listRec = await DB.listApplications({}, 1);
  step('daftar verifikasi operator: ' + listRec.count + ' lamaran');

  step('verif:mulai');
  await DB.saveVerification({ application_id: app.id, status: 'ms', notes: 'Berkas lengkap (uji E2E v2)' });
  step('verifikasi MS → status lamaran: ' + window.E2EMock.peek.appStatus(app.id));

  // notifikasi pelamar muncul? (simulasi trigger verifikasi di harness)
  await Auth.logout();
  await DB.signIn('pelamar.demo@sirek.local', 'demo');
  await Auth.restore();
  const apps2 = (await DB.myApplications()).filter(a => ['verifikasi_ms', 'diproses'].includes(a.status));
  step('pelamar melihat lamaran MS: ' + apps2.length);

  // ---- CBT ----
  step('cbt:carisesi');
  const session = await DB.findMyCbtSession(apps2[0]);
  step('sesi CBT ditemukan: ' + (session ? session.title : 'TIDAK ADA'));
  step('cbt:start');
  const payload = await DB.backend.rpc('start_cbt_attempt', { p_session_id: session.id, p_token: 'UJI2026' });
  step('cbt:payload-ok');
  step('CBT mulai: ' + payload.questions.length + ' soal; kunci bocor? ' + JSON.stringify(payload).includes('is_correct'));
  const keyOf = (qid) => window.E2EMock.peek.table('cbt_options').find(o => o.question_id === qid && o.is_correct).id;
  const wrongOf = (qid) => window.E2EMock.peek.table('cbt_options').find(o => o.question_id === qid && !o.is_correct).id;
  for (let i = 0; i < payload.questions.length; i++) {
    const q = payload.questions[i];
    const opt = i < 3 ? keyOf(q.id) : i === 3 ? wrongOf(q.id) : null;
    if (opt) await DB.backend.rpc('save_cbt_answer', { p_attempt_id: payload.attempt_id, p_question_id: q.id, p_option_id: opt, p_flagged: i === 1 });
  }
  await DB.backend.rpc('save_cbt_answer', { p_attempt_id: payload.attempt_id, p_question_id: payload.questions[0].id, p_option_id: keyOf(payload.questions[0].id), p_flagged: false });
  step('jawaban tersimpan (tanpa duplikat): ' + window.E2EMock.peek.answers(payload.attempt_id));
  const fin = await DB.backend.rpc('finish_cbt_attempt', { p_attempt_id: payload.attempt_id });
  step('CBT selesai: skor=' + fin.score + ' benar=' + fin.correct_count + ' salah=' + fin.wrong_count + ' kosong=' + fin.blank_count);
  let tokenErr = '';
  try { await DB.backend.rpc('start_cbt_attempt', { p_session_id: session.id, p_token: 'SALAH' }); } catch (e) { tokenErr = e.message; }
  step('token salah ditolak: ' + tokenErr.slice(0, 40));
  let finErr = '';
  try { await DB.backend.rpc('start_cbt_attempt', { p_session_id: session.id, p_token: 'UJI2026' }); } catch (e) { finErr = e.message; }
  step('ujian selesai tak dapat diulang: ' + finErr.slice(0, 40));

  } catch (fatal) {
    step('FATAL: ' + ((fatal && (fatal.stack || fatal.message)) || String(fatal)).split('\n').slice(0, 3).join(' | '));
    fetch('/e2e-log', { method: 'POST', body: log.join('\n') }).catch(() => {});
  }
  try { localStorage.setItem('sirek-e2e-log', 'SELESAI\n' + log.join('\n')); } catch (e) { /* diabaikan */ }
  return log;
})();
