// E2E satu sesi (tanpa reload): pelamar daftar → kirim; rekrutmen MS; pelamar CBT selesai.
window.__E2E = (async () => {
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const log = [];
  const step = (s) => { log.push(s); };

  // ---- PELAMAR: daftar & kirim ----
  await Auth.logout().catch(() => {});
  await DB.signIn('pelamar.demo@sirek.local', 'demo');
  await Auth.restore();
  step('login pelamar: ' + DB.user.email);
  // identitas
  await DB.saveMyApplicant({ nik: '6402010101809999', full_name: 'Dewi Ananda Uji', birth_place: 'Tenggarong', birth_date: '1996-03-14', gender: 'P', phone: '081234567890', address: 'Jl. Kutai No. 5' });
  const applicant = await DB.getMyApplicant();
  step('identitas: ' + applicant.full_name);
  // buat lamaran
  const vacancies = await DB.listVacancies('p-demo-1');
  const vac = vacancies.find(v => v.formation_name === 'Perawat Pelaksana');
  const app = await DB.createApplication(vac.id);
  step('lamaran dibuat: ' + app.id + ' status=' + app.status);
  // unggah 5 dokumen wajib
  const docTypes = await DB.listDocumentTypes();
  const mand = docTypes.filter(t => t.is_mandatory_default);
  const fakeFile = (type) => new File(['%PDF-1.4 e2e'], 'e2e.pdf', { type });
  for (const t of mand) {
    await DB.uploadDocument(app.id, t.id, fakeFile((t.allowed_mime || []).includes('application/pdf') ? 'application/pdf' : 'image/png'));
  }
  step('dokumen terunggah: ' + (await DB.listDocuments(app.id)).length);
  // kirim
  await DB.submitApplication(app.id);
  step('lamaran dikirim: ' + (await DB.myApplications()).find(a => a.id === app.id).status);

  // ---- REKRUTMEN: verifikasi MS ----
  await Auth.logout();
  await DB.signIn('verifikator.demo@sirek.local', 'demo');
  await Auth.restore();
  step('login rekrutmen: ' + DB.user.email);
  const detail = await DB.getApplicationDetail(app.id);
  step('detail lamaran terlihat rekrutmen, dokumen=' + detail.documents.length);
  await DB.saveVerification({ application_id: app.id, status: 'ms', notes: 'Berkas lengkap (E2E)' });
  step('verifikasi MS → status lamaran: ' + DB.backend.d.applications.find(a => a.id === app.id).status);

  // ---- PELAMAR: CBT ----
  await Auth.logout();
  await DB.signIn('pelamar.demo@sirek.local', 'demo');
  await Auth.restore();
  const apps2 = (await DB.myApplications()).filter(a => ['verifikasi_ms', 'diproses'].includes(a.status));
  step('pelamar lihat lamaran MS: ' + apps2.length);
  const session = await DB.findMyCbtSession(apps2[0]);
  step('sesi CBT: ' + (session ? session.title : 'TIDAK ADA'));
  const payload = await DB.backend.rpc('start_cbt_attempt', { p_session_id: session.id, p_token: 'DEMO2026' });
  step('CBT mulai: ' + payload.questions.length + ' soal; kunci bocor? ' + JSON.stringify(payload).includes('is_correct'));
  // jawab: 3 benar (pakai kunci dari demo-data — hanya untuk pengujian), 1 salah, sisanya kosong
  const keyOf = (qid) => {
    const q = window.DEMO_DATA.questions.find(x => x.id === qid);
    return q.options.find(o => o.is_correct).id;
  };
  const wrongOf = (qid) => {
    const q = window.DEMO_DATA.questions.find(x => x.id === qid);
    return q.options.find(o => !o.is_correct).id;
  };
  for (let i = 0; i < payload.questions.length; i++) {
    const q = payload.questions[i];
    const opt = i < 3 ? keyOf(q.id) : i === 3 ? wrongOf(q.id) : null;
    if (opt) await DB.backend.rpc('save_cbt_answer', { p_attempt_id: payload.attempt_id, p_question_id: q.id, p_option_id: opt, p_flagged: false });
  }
  // autosave idempoten: jawab ulang soal 0
  await DB.backend.rpc('save_cbt_answer', { p_attempt_id: payload.attempt_id, p_question_id: payload.questions[0].id, p_option_id: keyOf(payload.questions[0].id), p_flagged: false });
  const ansCount = DB.backend.cbt.answers.filter(a => a.attempt_id === payload.attempt_id).length;
  step('jawaban tersimpan (tanpa duplikat): ' + ansCount);
  const fin = await DB.backend.rpc('finish_cbt_attempt', { p_attempt_id: payload.attempt_id });
  step('CBT selesai: skor=' + fin.score + ' benar=' + fin.correct_count + ' salah=' + fin.wrong_count + ' kosong=' + fin.blank_count + ' lulus=' + fin.is_passed);
  // token salah harus ditolak
  let tokenErr = '';
  try { await DB.backend.rpc('start_cbt_attempt', { p_session_id: session.id, p_token: 'SALAH' }); } catch (e) { tokenErr = e.message; }
  step('token salah ditolak: ' + tokenErr.slice(0, 40));
  // resume sesi selesai → ditolak
  let finErr = '';
  try { await DB.backend.rpc('start_cbt_attempt', { p_session_id: session.id, p_token: 'DEMO2026' }); } catch (e) { finErr = e.message; }
  step('ujian selesai tak bisa diulang: ' + finErr.slice(0, 40));

  return log;
})();
