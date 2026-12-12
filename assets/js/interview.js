// ============================================================
// SIREK v2 — interview.js: wawancara (sesi, panel, nilai per
// pewawancara, catatan internal, rekomendasi, finalisasi).
// Catatan internal tidak pernah tampil ke peserta (RLS).
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const Iv = {};

  Iv.list = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, assessments] = await Promise.all([DB.listPeriodsAll(), DB.listInterviewAssessments(null)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Penilaian', 'Wawancara'])}
      <div class="card"><h2>Sesi Wawancara</h2>
      ${assessments.length ? UI.table([
        { label: 'Judul', render: r => `<b>${U.esc(r.title)}</b><br><small class="muted">${U.esc(r.location || '')} · ${U.fmtDateTime(r.scheduled_at)} · panel ${r.panel_size}</small>` },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small primary" href="#/rec/penilaian-wawancara/${U.esc(r.id)}">Nilai Peserta</a>` },
      ], assessments) : UI.empty('Belum ada sesi wawancara')}
      <h3>Buat Sesi</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('iv-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Judul', UI.input('iv-title'))}
        ${UI.field('Lokasi', UI.input('iv-loc'))}
        ${UI.field('Waktu', UI.input('iv-time', '', 'datetime-local'))}
        ${UI.field('Jumlah Panel', UI.input('iv-panel', '3', 'number', 'min="1" max="10"'))}
      </div>
      <button class="btn primary small" id="btn-add-iv" style="margin-top:.5rem">Simpan Sesi</button></div>`;
    document.getElementById('btn-add-iv').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.saveInterviewAssessment(null, {
          period_id: E('iv-period').value, title: E('iv-title').value.trim(),
          location: E('iv-loc').value.trim(), scheduled_at: E('iv-time').value ? new Date(E('iv-time').value).toISOString() : new Date().toISOString(),
          panel_size: +E('iv-panel').value || 3, status: 'aktif', is_published: true,
        });
        UI.toast('Sesi wawancara dibuat.'); Iv.list(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  Iv.scoring = async function (c, params) {
    c.innerHTML = UI.loading();
    const assessments = await DB.listInterviewAssessments(null);
    const assessment = assessments.find(a => a.id === params.id);
    if (!assessment) { c.innerHTML = `<div class="card">${UI.errorBox('Sesi tidak ditemukan.')}</div>`; return; }
    const scores = await DB.listInterviewScores(params.id).catch(() => []);
    const apps = (await DB.listApplications({ periodId: assessment.period_id }, 1)).rows;
    c.innerHTML = `
      ${UI.breadcrumb(['Penilaian', 'Wawancara', U.esc(assessment.title)])}
      <div class="card"><h2>Penilaian Wawancara</h2>
      <p class="muted">Indikator contoh: integritas &amp; etika, komunikasi, motivasi &amp; komitmen, pemahaman profesi,
      adaptasi &amp; kerja sama. Catatan internal hanya terlihat oleh panel dan admin — tidak pernah ditampilkan ke peserta.</p>
      ${apps.length ? apps.map(a => {
        const mine = scores.find(s => s.application_id === a.id && s.interviewer_id === DB.user.uid);
        return `<div class="doc-item"><div class="d-info">
          <b>${U.esc(a.applicants?.full_name || '-')}</b>
          ${mine ? `<div class="muted" style="font-size:.8rem">Nilai Anda: ${U.fmtNum(mine.total_score)} · ${mine.finalized ? 'FINAL' : 'draft'} · rekomendasi: ${U.esc(mine.recommendation || '-')}</div>` : ''}
        </div>
        <div class="d-actions" style="align-items:center">
          <input type="number" min="0" max="100" step="0.1" value="${mine ? mine.total_score : ''}" data-score="${U.esc(a.id)}" style="width:110px" placeholder="0-100">
          <select data-rec="${U.esc(a.id)}" style="width:190px">
            ${[['sangat_rekomendasi', 'Sangat Rekomendasi'], ['rekomendasi', 'Rekomendasi'], ['dipertimbangkan', 'Dipertimbangkan'], ['tidak_rekomendasi', 'Tidak Rekomendasi']].map(([v, l]) => `<option value="${v}" ${mine && mine.recommendation === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
          <button class="btn small teal" data-save="${U.esc(a.id)}">Simpan</button>
          <button class="btn small primary" data-fin="${U.esc(a.id)}">Finalisasi</button>
        </div></div>`;
      }).join('') : UI.empty('Tidak ada lamaran pada periode ini')}</div>`;
    c.querySelectorAll('[data-save]').forEach(b => b.addEventListener('click', async () => {
      const appId = b.dataset.save;
      const val = parseFloat(c.querySelector(`[data-score="${appId}"]`).value);
      if (isNaN(val) || val < 0 || val > 100) return UI.err('Nilai harus 0–100.');
      try {
        await DB.saveInterviewScore({
          assessment_id: params.id, application_id: appId, interviewer_id: DB.user.uid,
          scores: [], total_score: val, recommendation: c.querySelector(`[data-rec="${appId}"]`).value,
          internal_notes: '', finalized: false,
        });
        UI.toast('Nilai tersimpan.'); Iv.scoring(c, params);
      } catch (e) { UI.err(U.friendlyError(e)); }
    }));
    c.querySelectorAll('[data-fin]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Finalisasi nilai wawancara?', async () => {
        const appId = b.dataset.fin;
        const val = parseFloat(c.querySelector(`[data-score="${appId}"]`).value);
        if (isNaN(val)) return UI.err('Isi nilai.');
        try {
          await DB.saveInterviewScore({
            assessment_id: params.id, application_id: appId, interviewer_id: DB.user.uid,
            scores: [], total_score: val, recommendation: c.querySelector(`[data-rec="${appId}"]`).value,
            internal_notes: '', finalized: true,
          });
          await DB.logActivity('finalisasi_nilai_wawancara', 'interview_scores', appId);
          UI.toast('Nilai difinalisasi.'); Iv.scoring(c, params);
        } catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Finalisasi')));
  };

  Iv.register = function (R) {
    R.add('rec/penilaian-wawancara', Iv.list);
    R.add('rec/penilaian-wawancara/:id', Iv.scoring);
    R.add('admin/penilaian-wawancara', Iv.list);
    R.add('admin/penilaian-wawancara/:id', Iv.scoring);
  };

  window.Views = window.Views || {};
  window.Views.Interview = Iv;
})();
