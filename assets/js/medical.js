// ============================================================
// SIREK v2 — medical.js: pemeriksaan kesehatan (sesi, hasil,
// status kelayakan, tindak lanjut). Data medis bersifat sensitif:
// akses rincian dibatasi RLS hanya pemeriksa/peserta/admin;
// tim umum hanya melihat status kelayakan.
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const Md = {};

  Md.list = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, exams] = await Promise.all([DB.listPeriodsAll(), DB.listMedicalExams(null)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Penilaian', 'Tes Kesehatan'])}
      <div class="card"><h2>Sesi Pemeriksaan Kesehatan</h2>
      <p class="muted">Data hasil pemeriksaan bersifat pribadi spesifik — hanya petugas pemeriksa dan superadmin yang dapat membaca detail. Tim rekrutmen umum hanya melihat status kelayakan.</p>
      ${exams.length ? UI.table([
        { label: 'Fasilitas', render: r => `<b>${U.esc(r.facility)}</b><br><small class="muted">${U.fmtDateTime(r.scheduled_at)}</small>` },
        { label: 'Petugas', render: r => U.esc(r.officer_name || '-') },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small primary" href="#/rec/tes-kesehatan/${U.esc(r.id)}">Input Hasil</a>` },
      ], exams) : UI.empty('Belum ada sesi pemeriksaan')}
      <h3>Buat Sesi</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('md-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Fasilitas', UI.input('md-fac'))}
        ${UI.field('Petugas Pemeriksa', UI.input('md-off'))}
        ${UI.field('Waktu', UI.input('md-time', '', 'datetime-local'))}
      </div>
      <button class="btn primary small" id="btn-add-md" style="margin-top:.5rem">Simpan Sesi</button></div>`;
    document.getElementById('btn-add-md').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.saveMedicalExam(null, {
          period_id: E('md-period').value, facility: E('md-fac').value.trim(),
          officer_name: E('md-off').value.trim(), scheduled_at: E('md-time').value ? new Date(E('md-time').value).toISOString() : new Date().toISOString(),
          status: 'aktif', is_published: true,
        });
        UI.toast('Sesi pemeriksaan dibuat.'); Md.list(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  Md.input = async function (c, params) {
    c.innerHTML = UI.loading();
    const exams = await DB.listMedicalExams(null);
    const exam = exams.find(x => x.id === params.id);
    if (!exam) { c.innerHTML = `<div class="card">${UI.errorBox('Sesi tidak ditemukan.')}</div>`; return; }
    const results = await DB.listMedicalResults(params.id).catch(() => []);
    const apps = (await DB.listApplications({ periodId: exam.period_id }, 1)).rows;
    c.innerHTML = `
      ${UI.breadcrumb(['Penilaian', 'Tes Kesehatan', U.esc(exam.facility)])}
      <div class="card"><h2>Hasil Pemeriksaan</h2>
      ${apps.map(a => {
        const r = results.find(x => x.application_id === a.id);
        return `<div class="doc-item"><div class="d-info">
          <b>${U.esc(a.applicants?.full_name || '-')}</b>
          ${r ? `<div class="muted" style="font-size:.8rem">Status: ${U.esc(U.STATUS[r.status]?.label || r.status)} ${r.verified_at ? '· diverifikasi ' + U.fmtDateTime(r.verified_at) : ''}</div>` : ''}
        </div>
        <div class="d-actions" style="align-items:center">
          <select data-md="${U.esc(a.id)}">
            ${['belum_diperiksa', 'menunggu_hasil', 'ms', 'tms', 'perlu_lanjutan'].map(s =>
              `<option value="${s}" ${r && r.status === s ? 'selected' : ''}>${U.esc(U.STATUS[s]?.label || s)}</option>`).join('')}
          </select>
          <button class="btn small teal" data-mdsave="${U.esc(a.id)}">Simpan</button>
        </div></div>`;
      }).join('') || UI.empty('Tidak ada lamaran pada periode ini')}
      </div>`;
    c.querySelectorAll('[data-mdsave]').forEach(b => b.addEventListener('click', async () => {
      const appId = b.dataset.mdsave;
      const status = c.querySelector(`[data-md="${appId}"]`).value;
      try {
        await DB.saveMedicalResult({ examination_id: params.id, application_id: appId, examiner_id: DB.user.uid, status });
        await DB.logActivity('input_hasil_kesehatan', 'medical_results', appId, { status });
        UI.toast('Hasil tersimpan.'); Md.input(c, params);
      } catch (e) { UI.err(U.friendlyError(e)); }
    }));
  };

  Md.register = function (R) {
    R.add('rec/tes-kesehatan', Md.list);
    R.add('rec/tes-kesehatan/:id', Md.input);
    R.add('admin/kesehatan', Md.list);
    R.add('admin/kesehatan/:id', Md.input);
  };

  window.Views = window.Views || {};
  window.Views.Medical = Md;
})();
