// ============================================================
// SIREK v2 — skill-test.js: uji kompetensi praktik / tes skill
// (sesi, instrumen, penilaian per penguji, finalisasi).
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const Sk = {};

  Sk.list = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, assessments, instruments] = await Promise.all([
      DB.listPeriodsAll(), DB.listSkillAssessments(null), DB.listInstruments(),
    ]);
    c.innerHTML = `
      ${UI.breadcrumb(['Penilaian', 'Tes Skill'])}
      <div class="card"><h2>Sesi Tes Skill</h2>
      ${assessments.length ? UI.table([
        { label: 'Judul', render: r => `<b>${U.esc(r.title)}</b><br><small class="muted">${U.esc(r.location || '')} · ${U.fmtDateTime(r.scheduled_at)}</small>` },
        { label: 'Status', render: r => U.esc(r.status) },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small primary" href="#/rec/penilaian-skill/${U.esc(r.id)}">Nilai Peserta</a>` },
      ], assessments) : UI.empty('Belum ada sesi tes skill')}
      <h3>Buat Sesi</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('sk-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Instrumen', UI.select('sk-instr', [{ value: '', label: '- pilih instrumen -' }, ...instruments.map(i => ({ value: i.id, label: i.name }))]))}
        ${UI.field('Judul', UI.input('sk-title'))}
        ${UI.field('Lokasi', UI.input('sk-loc'))}
        ${UI.field('Waktu', UI.input('sk-time', '', 'datetime-local'))}
      </div>
      <button class="btn primary small" id="btn-add-sk" style="margin-top:.5rem">Simpan Sesi</button></div>`;
    document.getElementById('btn-add-sk').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.saveSkillAssessment(null, {
          period_id: E('sk-period').value, instrument_id: E('sk-instr').value || null,
          title: E('sk-title').value.trim(), location: E('sk-loc').value.trim(),
          scheduled_at: E('sk-time').value ? new Date(E('sk-time').value).toISOString() : new Date().toISOString(),
          status: 'aktif', is_published: true,
        });
        UI.toast('Sesi tes skill dibuat.'); Sk.list(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  Sk.scoring = async function (c, params) {
    c.innerHTML = UI.loading();
    const assessments = await DB.listSkillAssessments(null);
    const assessment = assessments.find(a => a.id === params.id);
    if (!assessment) { c.innerHTML = `<div class="card">${UI.errorBox('Sesi tidak ditemukan.')}</div>`; return; }
    const instruments = await DB.listInstruments();
    const instrument = instruments.find(i => i.id === assessment.instrument_id);
    const indicators = (instrument && instrument.indicators) || [];
    const scores = await DB.listSkillScores(params.id).catch(() => []);
    const apps = [];
    for (let p = 1; p <= 3; p++) {
      const r = await DB.listApplications({ periodId: assessment.period_id }, p);
      apps.push(...r.rows);
      if (apps.length >= r.count) break;
    }
    c.innerHTML = `
      ${UI.breadcrumb(['Penilaian', 'Tes Skill', U.esc(assessment.title)])}
      <div class="card"><h2>Penilaian Peserta</h2>
      ${indicators.length ? `<p class="muted">Instrumen: ${U.esc(instrument.name)} — ${indicators.map(i => U.esc(i.desc) + ' (maks ' + i.max_score + ')').join(', ')}. Nilai total 0–100.</p>` : ''}
      ${apps.length ? apps.map(a => {
        const mine = scores.find(s => s.application_id === a.id && s.assessor_id === DB.user.uid);
        const any = scores.filter(s => s.application_id === a.id);
        return `<div class="doc-item"><div class="d-info">
          <b>${U.esc(a.applicants?.full_name || '-')}</b> <small class="muted">${U.esc(a.job_vacancies?.formation_name || '')}</small>
          ${any.length ? `<div class="muted" style="font-size:.8rem">Nilai tersimpan: ${any.map(s => U.fmtNum(s.total_score)).join(', ')} ${any.every(s => s.finalized) ? '· FINAL' : ''}</div>` : ''}
        </div>
        <div class="d-actions" style="align-items:center">
          <input type="number" min="0" max="100" step="0.1" value="${mine ? mine.total_score : ''}" placeholder="0-100" data-score="${U.esc(a.id)}" style="width:110px">
          <button class="btn small teal" data-save="${U.esc(a.id)}">Simpan</button>
          <button class="btn small primary" data-fin="${U.esc(a.id)}">Finalisasi</button>
        </div></div>`;
      }).join('') : UI.empty('Tidak ada lamaran pada periode ini')}
      </div>`;
    c.querySelectorAll('[data-save]').forEach(b => b.addEventListener('click', async () => {
      const appId = b.dataset.save;
      const val = parseFloat(c.querySelector(`[data-score="${appId}"]`).value);
      if (isNaN(val) || val < 0 || val > 100) return UI.err('Nilai harus 0–100.');
      try {
        await DB.saveSkillScore({
          assessment_id: params.id, application_id: appId, assessor_id: DB.user.uid,
          instrument_id: assessment.instrument_id, scores: [], total_score: val, finalized: false,
        });
        UI.toast('Nilai tersimpan (belum final).'); Sk.scoring(c, params);
      } catch (e) { UI.err(U.friendlyError(e)); }
    }));
    c.querySelectorAll('[data-fin]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Finalisasi nilai? Nilai final tidak dapat diubah tanpa otorisasi superadmin.', async () => {
        const appId = b.dataset.fin;
        const val = parseFloat(c.querySelector(`[data-score="${appId}"]`).value);
        if (isNaN(val) || val < 0 || val > 100) return UI.err('Isi nilai sebelum finalisasi.');
        try {
          await DB.saveSkillScore({
            assessment_id: params.id, application_id: appId, assessor_id: DB.user.uid,
            instrument_id: assessment.instrument_id, scores: [], total_score: val, finalized: true,
          });
          await DB.logActivity('finalisasi_nilai_skill', 'skill_scores', appId);
          UI.toast('Nilai difinalisasi.'); Sk.scoring(c, params);
        } catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Finalisasi')));
  };

  Sk.register = function (R) {
    R.add('rec/penilaian-skill', Sk.list);
    R.add('rec/penilaian-skill/:id', Sk.scoring);
    R.add('admin/penilaian-skill', Sk.list);
    R.add('admin/penilaian-skill/:id', Sk.scoring);
  };

  window.Views = window.Views || {};
  window.Views.SkillTest = Sk;
})();
