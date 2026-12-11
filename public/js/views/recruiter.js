// ============================================================
// SIREK — Modul tim rekrutmen: dashboard unit, verifikasi MS/TMS,
// jadwal, penilaian skill/wawancara, tes kesehatan, rekap & laporan
// ============================================================
(function () {
  const U = window.U, UI = window.UI;
  const CFG = window.SIREK_CONFIG;
  const App = () => window.App;
  const STAGE_LABEL = { administrasi: 'Administrasi', cbt: 'CBT', skill: 'Tes Skill', wawancara: 'Wawancara', kesehatan: 'Tes Kesehatan' };
  const Rec = {};

  // ---------- filter bar umum ----------
  Rec.filterBar = async function (c, prefix = 'f') {
    const [periods, units] = await Promise.all([DB.listPeriodsAll(), DB.listUnits()]);
    return `<div class="filters">
      ${UI.field('Periode', UI.select(prefix + '-period', [{ value: '', label: 'Semua periode' }, ...periods.map(p => ({ value: p.id, label: p.name + ' ' + p.year }))]))}
      ${UI.field('Unit', UI.select(prefix + '-unit', [{ value: '', label: 'Semua unit' }, ...units.map(u => ({ value: u.id, label: u.name }))]))}
      ${UI.field('Cari (nama/NIK)', UI.input(prefix + '-search', '', 'text'))}
    </div>`;
  };

  // ---------- Dashboard unit ----------
  Rec.dashboard = async function (c) {
    c.innerHTML = UI.loading();
    const { rows: apps, count } = await DB.listApplications({}, 1);
    const countBy = (st) => apps.filter(a => a.status === st).length;
    const pending = countBy('submitted') + countBy('need_fix');
    const ms = countBy('verifikasi_ms'), tms = countBy('verifikasi_tms');
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Dashboard'])}
      <div class="grid cols-4">
        ${UI.statCard('Lamaran Terlihat', count, 'sesuai penugasan Anda', 'accent-teal')}
        ${UI.statCard('Menunggu Verifikasi', pending, '', 'accent-warn')}
        ${UI.statCard('MS', ms, '', 'accent-ok')}
        ${UI.statCard('TMS', tms, '', 'accent-navy')}
      </div>
      <div class="card"><h3>Tugas Verifikasi Terbaru</h3>
      ${apps.length ? UI.table([
        { label: 'Pelamar', render: r => `<b>${U.esc(r.applicants?.full_name || '-')}</b><br><small class="muted">NIK ${U.esc(r.applicants?.nik || '-')}</small>` },
        { label: 'Formasi', render: r => U.esc(r.job_vacancies?.formation_name || '-') },
        { label: 'Unit', render: r => U.esc(r.job_vacancies?.healthcare_units?.name || '-') },
        { label: 'Status', render: r => U.st(r.status) },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small primary" href="#/rec/verifikasi/${U.esc(r.id)}">Verifikasi</a>` },
      ], apps.slice(0, 6)) : UI.empty('Belum ada lamaran sesuai penugasan')}
      </div>`;
  };

  // ---------- Daftar verifikasi ----------
  Rec.verifikasiList = async function (c, params, page = 1) {
    c.innerHTML = UI.loading();
    const filters = {
      periodId: sessionStorage.getItem('rec-f-period') || '',
      unitId: sessionStorage.getItem('rec-f-unit') || '',
      search: sessionStorage.getItem('rec-f-search') || '',
      status: sessionStorage.getItem('rec-f-status') || '',
    };
    const barHtml = await Rec.filterBar(c, 'f');
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Verifikasi Berkas'])}
      <div class="card">${barHtml}
        <div class="btn-row" style="margin-bottom:.6rem">
          ${UI.select('f-status', [{ value: '', label: 'Semua status' }, ...Object.entries({ submitted: 'Menunggu Verifikasi', need_fix: 'Perlu Perbaikan', verifikasi_ms: 'MS', verifikasi_tms: 'TMS' }).map(([v, l]) => ({ value: v, label: l }))], filters.status)}
          <button class="btn small ghost" id="btn-export">Ekspor CSV</button>
          <button class="btn small ghost" id="btn-ba">Cetak Berita Acara</button>
        </div>
        <div id="verif-table">${UI.loading()}</div>
        <div id="verif-page"></div>
      </div>`;
    const bindFilters = () => {
      ['f-period', 'f-unit', 'f-status'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', () => {
          sessionStorage.setItem('rec-f-' + id.replace('f-', ''), el.value);
          Rec.verifikasiList(c, params, 1);
        });
      });
      const s = document.getElementById('f-search');
      if (s) s.addEventListener('input', U.debounce(() => {
        sessionStorage.setItem('rec-f-search', s.value);
        Rec.verifikasiList(c, params, 1);
      }, 400));
    };
    bindFilters();

    const load = async (page) => {
      const rows = (await DB.listApplications({
        periodId: filters.periodId, unitId: filters.unitId, search: filters.search, status: filters.status,
      }, page)).rows;
      document.getElementById('verif-table').innerHTML = rows.length ? UI.table([
        { label: 'Pelamar', render: r => `<b>${U.esc(r.applicants?.full_name || '-')}</b><br><small class="muted">NIK ${U.esc(r.applicants?.nik || '-')}</small>` },
        { label: 'Formasi / Unit', render: r => `${U.esc(r.job_vacancies?.formation_name || '-')}<br><small class="muted">${U.esc(r.job_vacancies?.healthcare_units?.name || '')}</small>` },
        { label: 'Diajukan', render: r => U.fmtDateTime(r.submitted_at) },
        { label: 'Verifikasi', render: r => U.st(r.verification_results?.status || r.status === 'submitted' ? (r.verification_results?.status || 'menunggu') : r.status) },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small primary" href="#/rec/verifikasi/${U.esc(r.id)}">Periksa</a>` },
      ], rows) : UI.empty('Tidak ada data sesuai filter');
      document.getElementById('verif-page').innerHTML = UI.pagination(filters ? 0 : 0, page, rows.length || 1, () => {});
    };
    await load(page);

    document.getElementById('btn-export').addEventListener('click', async () => {
      const all = [];
      for (let p = 1; p <= 20; p++) {
        const r = await DB.listApplications({
          periodId: filters.periodId, unitId: filters.unitId, search: filters.search, status: filters.status,
        }, p);
        all.push(...r.rows);
        if ((p - 1) * 10 + r.rows.length >= r.count) break;
      }
      U.exportCSV('verifikasi-berkas', all.map(r => ({
        nama: r.applicants?.full_name, nik: r.applicants?.nik, formasi: r.job_vacancies?.formation_name,
        unit: r.job_vacancies?.healthcare_units?.name, status: r.status,
      })), [
        { key: 'nama', label: 'Nama' }, { key: 'nik', label: 'NIK' }, { key: 'formasi', label: 'Formasi' },
        { key: 'unit', label: 'Unit' }, { key: 'status', label: 'Status' },
      ]);
    });
    document.getElementById('btn-ba').addEventListener('click', () => Rec.printBA(c));
  };

  // ---------- Detail verifikasi ----------
  Rec.verifikasiDetail = async function (c, params) {
    c.innerHTML = UI.loading();
    let d;
    try { d = await DB.getApplicationDetail(params.id); }
    catch (e) { c.innerHTML = `<div class="card">${UI.errorBox(e.message)}</div>`; return; }
    const a = d.application;
    const vf = d.verification || { status: 'menunggu', checklist: {}, notes: '' };
    const editable = !['verifikasi_ms', 'verifikasi_tms'].includes(a.status) || vf.status === 'perlu_perbaikan';
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Verifikasi', U.esc(a.applicants?.full_name || '')])}
      <div class="card"><h2>Identitas Pelamar</h2>
        <div class="grid cols-3">
          ${UI.statCard('Nama', U.esc(a.applicants?.full_name || '-'), 'NIK ' + U.esc(a.applicants?.nik || '-'))}
          ${UI.statCard('Formasi', U.esc(a.job_vacancies?.formation_name || '-'), U.esc(a.job_vacancies?.healthcare_units?.name || ''))}
          ${UI.statCard('Status Lamaran', U.esc(U.STATUS[a.status]?.label || a.status), 'Diajukan ' + U.fmtDateTime(a.submitted_at))}
        </div>
        <h3>Pendidikan</h3>${d.educations.length ? d.educations.map(e => `<p class="muted">• ${U.esc(e.level.toUpperCase())} ${U.esc(e.institution)} — ${U.esc(e.major || '')} (${e.start_year}–${e.end_year}, IPK ${U.fmtNum(e.gpa)})</p>`).join('') : '<p class="muted">Tidak ada.</p>'}
        <h3>Pengalaman</h3>${d.experiences.length ? d.experiences.map(e => `<p class="muted">• ${U.esc(e.position)} di ${U.esc(e.employer)} (${U.fmtDate(e.start_date)}–${e.end_date ? U.fmtDate(e.end_date) : 'sekarang'})</p>`).join('') : '<p class="muted">Tidak ada.</p>'}
        <h3>STR / Sertifikasi</h3>${d.certifications.length ? d.certifications.map(e => `<p class="muted">• ${U.esc(e.kind)} ${U.esc(e.number || '')} — ${U.esc(e.issuer || '')} ${e.expires_date ? '(s.d. ' + U.fmtDate(e.expires_date) + ')' : ''}</p>`).join('') : '<p class="muted">Tidak ada.</p>'}
      </div>
      <div class="card"><h2>Dokumen &amp; Checklist</h2>
        ${d.documents.length ? d.documents.map(doc => `<div class="doc-item">
          <div class="d-info"><b>${U.esc(doc.document_types?.name || doc.document_type_id)}</b>
            <div class="muted" style="font-size:.8rem">${U.esc(doc.file_name)} · ${U.fmtBytes(doc.size_bytes)} · v${doc.version || 1}</div></div>
          <div class="d-actions">
            ${U.st(doc.status)}
            <button class="btn small ghost" data-doc="${U.esc(doc.id)}">Pratinjau</button>
            <button class="btn small warn" data-bad="${U.esc(doc.id)}">Perlu Perbaikan</button>
            <button class="btn small teal" data-good="${U.esc(doc.id)}">Valid</button>
          </div></div>`).join('') : UI.empty('Belum ada dokumen diunggah')}
      </div>
      <div class="card"><h2>Penetapan Hasil Verifikasi</h2>
        <div class="form-grid">
          ${UI.field('Status', UI.select('v-status', [
            { value: 'sedang_diverifikasi', label: 'Sedang Diverifikasi' },
            { value: 'perlu_perbaikan', label: 'Perlu Perbaikan (TMS sementara)' },
            { value: 'ms', label: 'Memenuhi Syarat (MS)' },
            { value: 'tms', label: 'Tidak Memenuhi Syarat (TMS)' },
          ], vf.status === 'menunggu' ? 'sedang_diverifikasi' : vf.status))}
          ${UI.field('Catatan verifikator', UI.textarea('v-notes', vf.notes || ''))}
        </div>
        <div class="btn-row" style="margin-top:.8rem">
          <button class="btn primary" id="btn-save-verif">Simpan Penetapan</button>
        </div>
        <h3>Riwayat Verifikasi</h3>
        ${d.verification_logs.length ? UI.table([
          { label: 'Waktu', render: r => U.fmtDateTime(r.created_at) },
          { label: 'Aksi', render: r => U.esc(r.action) },
          { label: 'Dari → Ke', render: r => `${U.esc(r.from_status || '-')} → ${U.esc(r.to_status || '-')}` },
          { label: 'Catatan', render: r => U.esc(r.note || '-') },
        ], d.verification_logs) : '<p class="muted">Belum ada riwayat.</p>'}
      </div>`;

    c.querySelectorAll('[data-doc]').forEach(b => b.addEventListener('click', async () => {
      try { const url = await DB.docPreviewUrl(b.dataset.doc); if (url) window.open(url, '_blank'); else UI.err('Pratinjau tidak tersedia.'); }
      catch (e) { UI.err(e.message); }
    }));
    c.querySelectorAll('[data-good]').forEach(b => b.addEventListener('click', async () => {
      try { await DB.backend.update('application_documents', b.dataset.good, { status: 'valid' }); UI.toast('Dokumen valid.'); Rec.verifikasiDetail(c, params); }
      catch (e) { UI.err(e.message); }
    }));
    c.querySelectorAll('[data-bad]').forEach(b => b.addEventListener('click', async () => {
      const note = prompt('Catatan perbaikan untuk dokumen ini:');
      if (note === null) return;
      try { await DB.backend.update('application_documents', b.dataset.bad, { status: 'perlu_perbaikan', notes: note }); UI.toast('Dokumen ditandai perlu perbaikan.'); Rec.verifikasiDetail(c, params); }
      catch (e) { UI.err(e.message); }
    }));
    document.getElementById('btn-save-verif').addEventListener('click', () => {
      const status = document.getElementById('v-status').value;
      const notes = document.getElementById('v-notes').value.trim();
      UI.confirm(`Tetapkan status verifikasi: ${U.STATUS[status]?.label || status}? Tindakan ini terekam audit.`,
        async () => {
          try {
            await DB.saveVerification({ application_id: a.id, status, notes });
            await DB.logActivity('verifikasi', 'verification_results', a.id, { status });
            UI.toast('Penetapan tersimpan & peserta dinotifikasi.');
            Rec.verifikasiDetail(c, params);
          } catch (e) { UI.err(e.message); }
        }, 'Tetapkan');
    });
  };

  // ---------- Berita acara verifikasi (print) ----------
  Rec.printBA = function (c) {
    const today = U.fmtDate(new Date());
    U.printArea('berita-acara-verifikasi', `
      <div class="print-head">
        <div class="ph-org">${U.esc(CFG.ORG)}</div>
        <div>BERITA ACARASELEKSI ADMINISTRASI</div>
        <div class="print-title">BERITA ACARA VERIFIKASI BERKAS</div>
        <div>Nomor: BA/VER/…/…/2026 (diisi panitia)</div>
      </div>
      <p>Pada hari ini, ${today}, kami yang bertanda tangan di bawah ini menerangkan bahwa verifikasi
      berkas pendaftaran seleksi tenaga kesehatan telah dilaksanakan melalui sistem SIREK dengan hasil
      penetapan MS/TMS yang masing-masing terekam pada sistem beserta catatan verifikatornya.</p>
      <p>Daftar hasil verifikasi dilampirkan dan berita acara ini merupakan bagian tidak terpisahkan
      dari proses seleksi administrasi.</p>
      <div class="sign-block">
        <div><div class="s-role">Ketua Panitia</div><div>____________________</div></div>
        <div><div class="s-role">Sekretaris</div><div>____________________</div></div>
      </div>`);
    UI.toast('Gunakan dialog cetak untuk menyimpan sebagai PDF.');
  };

  // ---------- Jadwal ----------
  Rec.jadwal = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, scheds] = await Promise.all([DB.listPeriodsAll(), DB.listSchedules(null)]);
    const stageOpts = await DB.backend.list('selection_stages', {}).then(r => r.rows).catch(() => [{ id: 1, code: 'administrasi', name: 'Administrasi' }, { id: 2, code: 'cbt', name: 'CBT' }, { id: 3, code: 'skill', name: 'Tes Skill' }, { id: 4, code: 'wawancara', name: 'Wawancara' }, { id: 5, code: 'kesehatan', name: 'Tes Kesehatan' }]);
    const stageMap = Object.fromEntries(stageOpts.map(s => [s.id, s]));
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Jadwal Seleksi'])}
      <div class="card"><h2>Jadwal Seleksi</h2>
      ${UI.table([
        { label: 'Tahap', render: r => `<span class="badge info">${U.esc(stageMap[r.stage_id]?.name || r.stage_id)}</span>` },
        { label: 'Kegiatan', render: r => `<b>${U.esc(r.title)}</b><br><small class="muted">${U.esc(r.location || '')}</small>` },
        { label: 'Waktu', render: r => `${U.fmtDateTime(r.start_at)}<br><small>s.d. ${U.fmtDateTime(r.end_at)}</small>` },
        { label: 'Terbit', render: r => r.is_published ? '<span class="badge ok">Diterbitkan</span>' : '<span class="badge gray">Draft</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `
          ${r.is_published ? '' : `<button class="btn small teal" data-pub="${U.esc(r.id)}">Terbitkan</button>`}
          <button class="btn small ghost" data-invite="${U.esc(r.id)}">Undang Peserta</button>` },
      ], scheds)}
      <h3>Buat Jadwal Baru</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('s-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Tahap', UI.select('s-stage', stageOpts.map(s => ({ value: s.id, label: s.name }))))}
        ${UI.field('Judul', UI.input('s-title'))}
        ${UI.field('Lokasi', UI.input('s-loc'))}
        ${UI.field('Mulai', UI.input('s-start', '', 'datetime-local'))}
        ${UI.field('Selesai', UI.input('s-end', '', 'datetime-local'))}
      </div>
      <button class="btn primary" id="btn-add-sched" style="margin-top:.6rem">Simpan Jadwal</button></div>`;

    const rel = () => Rec.jadwal(c);
    c.querySelectorAll('[data-pub]').forEach(b => b.addEventListener('click', async () => {
      try { await DB.updateSchedule(b.dataset.pub, { is_published: true }); UI.toast('Jadwal diterbitkan; peserta dinotifikasi.'); rel(); }
      catch (e) { UI.err(e.message); }
    }));
    c.querySelectorAll('[data-invite]').forEach(b => b.addEventListener('click', async () => {
      const ids = (prompt('ID lamaran (application_id) yang diundang, pisahkan dengan koma:') || '').split(',').map(s => s.trim()).filter(Boolean);
      if (!ids.length) return;
      try { await DB.inviteToSchedule(b.dataset.invite, ids); UI.toast(ids.length + ' peserta diundang.'); }
      catch (e) { UI.err(e.message); }
    }));
    document.getElementById('btn-add-sched').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.createSchedule({
          period_id: E('s-period').value, stage_id: +E('s-stage').value,
          title: E('s-title').value.trim(), location: E('s-loc').value.trim(),
          start_at: E('s-start').value ? new Date(E('s-start').value).toISOString() : null,
          end_at: E('s-end').value ? new Date(E('s-end').value).toISOString() : null,
          is_published: false,
        });
        UI.toast('Jadwal tersimpan (draft).'); rel();
      } catch (e) { UI.err(e.message); }
    });
  };

  // ---------- Penilaian skill ----------
  Rec.skill = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, assessments, instruments] = await Promise.all([
      DB.listPeriodsAll(), DB.listSkillAssessments(null), DB.listInstruments(),
    ]);
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Tes Skill'])}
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
        UI.toast('Sesi tes skill dibuat.'); Rec.skill(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  Rec.skillScore = async function (c, params) {
    c.innerHTML = UI.loading();
    const [assessments, participants, instruments] = await Promise.all([
      DB.backend.list('skill_assessments', {}).then(r => r.rows).catch(() => []),
      DB.listParticipants({}).catch(() => []),
      DB.listInstruments(),
    ]);
    const assessment = assessments.find(a => a.id === params.id);
    if (!assessment) { c.innerHTML = `<div class="card">${UI.errorBox('Sesi tidak ditemukan.')}</div>`; return; }
    const instrument = instruments.find(i => i.id === assessment.instrument_id);
    const indicators = (instrument && instrument.indicators) || [];
    const scores = await DB.listSkillScores(params.id).catch(() => []);
    const apps = (await DB.listApplications({ periodId: assessment.period_id }, 1)).rows
      .concat(await DB.listApplications({ periodId: assessment.period_id }, 2).then(r => r.rows).catch(() => []));
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Tes Skill', U.esc(assessment.title)])}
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
      if (isNaN(val) || val < 0 || val > 100) return UI.err('Nilai 0–100.');
      try {
        await DB.saveSkillScore({
          assessment_id: params.id, application_id: appId, assessor_id: DB.user.uid,
          instrument_id: assessment.instrument_id, scores: [], total_score: val, finalized: false,
        });
        UI.toast('Nilai tersimpan (belum final).'); Rec.skillScore(c, params);
      } catch (e) { UI.err(e.message); }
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
          UI.toast('Nilai difinalisasi.'); Rec.skillScore(c, params);
        } catch (e) { UI.err(e.message); }
      }, 'Finalisasi')));
  };

  // ---------- Wawancara ----------
  Rec.wawancara = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, assessments] = await Promise.all([DB.listPeriodsAll(), DB.listInterviewAssessments(null)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Wawancara'])}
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
        UI.toast('Sesi wawancara dibuat.'); Rec.wawancara(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  Rec.wawancaraScore = async function (c, params) {
    c.innerHTML = UI.loading();
    const assessments = (await DB.backend.list('interview_assessments', {})).rows;
    const assessment = assessments.find(a => a.id === params.id);
    if (!assessment) { c.innerHTML = `<div class="card">${UI.errorBox('Sesi tidak ditemukan.')}</div>`; return; }
    const scores = await DB.listInterviewScores(params.id).catch(() => []);
    const apps = (await DB.listApplications({ periodId: assessment.period_id }, 1)).rows;
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Wawancara', U.esc(assessment.title)])}
      <div class="card"><h2>Penilaian Wawancara</h2>
      <p class="muted">Indikator contoh: integritas &amp; etika, komunikasi, motivasi &amp; komitmen, pemahaman profesi, adaptasi &amp; kerja sama. Catatan internal hanya terlihat oleh panel dan admin — tidak pernah ditampilkan ke peserta.</p>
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
      if (isNaN(val) || val < 0 || val > 100) return UI.err('Nilai 0–100.');
      try {
        await DB.saveInterviewScore({
          assessment_id: params.id, application_id: appId, interviewer_id: DB.user.uid,
          scores: [], total_score: val, recommendation: c.querySelector(`[data-rec="${appId}"]`).value,
          internal_notes: '', finalized: false,
        });
        UI.toast('Nilai tersimpan.'); Rec.wawancaraScore(c, params);
      } catch (e) { UI.err(e.message); }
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
          UI.toast('Nilai difinalisasi.'); Rec.wawancaraScore(c, params);
        } catch (e) { UI.err(e.message); }
      }, 'Finalisasi')));
  };

  // ---------- Tes kesehatan ----------
  Rec.kesehatan = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, exams] = await Promise.all([DB.listPeriodsAll(), DB.listMedicalExams(null)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Tes Kesehatan'])}
      <div class="card"><h2>Sesi Pemeriksaan Kesehatan</h2>
      <p class="muted">Data hasil pemeriksaan bersifat pribadi spesifik — hanya petugas pemeriksa dan superadmin yang dapat membaca detail. Tim lain hanya melihat status kelayakan.</p>
      ${exams.length ? UI.table([
        { label: 'Fasilitas', render: r => `<b>${U.esc(r.facility)}</b><br><small class="muted">${U.fmtDateTime(r.scheduled_at)}</small>` },
        { label: 'Petugas', render: r => U.esc(r.officer_name || '-') },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small primary" href="#/rec/tes-kesehatan/${U.esc(r.id)}">Input Hasil</a>` },
      ], exams) : UI.empty('Belum ada sesi pemeriksaan')}
      <h3>Buat Sesi</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('md-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Fasilitas', UI.input('md-fac'))}
        ${UI.field('Petugas', UI.input('md-off'))}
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
        UI.toast('Sesi pemeriksaan dibuat.'); Rec.kesehatan(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  Rec.kesehatanInput = async function (c, params) {
    c.innerHTML = UI.loading();
    const exams = (await DB.backend.list('medical_examinations', {})).rows;
    const exam = exams.find(x => x.id === params.id);
    if (!exam) { c.innerHTML = `<div class="card">${UI.errorBox('Sesi tidak ditemukan.')}</div>`; return; }
    const results = await DB.listMedicalResults(params.id).catch(() => []);
    const apps = (await DB.listApplications({ periodId: exam.period_id }, 1)).rows;
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Tes Kesehatan', U.esc(exam.facility)])}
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
      }).join('') || UI.empty('Tidak ada lamaran pada periode ini')}</div>`;
    c.querySelectorAll('[data-mdsave]').forEach(b => b.addEventListener('click', async () => {
      const appId = b.dataset.mdsave;
      const status = c.querySelector(`[data-md="${appId}"]`).value;
      try {
        await DB.saveMedicalResult({ examination_id: params.id, application_id: appId, examiner_id: DB.user.uid, status });
        await DB.logActivity('input_hasil_kesehatan', 'medical_results', appId, { status });
        UI.toast('Hasil tersimpan.'); Rec.kesehatanInput(c, params);
      } catch (e) { UI.err(e.message); }
    }));
  };

  // ---------- Rekap unit ----------
  Rec.rekap = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsAll();
    const p = periods[0];
    let rows = [];
    if (p) {
      for (let pg = 1; pg <= 5; pg++) {
        const r = await DB.listApplications({ periodId: p.id }, pg);
        rows.push(...r.rows);
        if (rows.length >= r.count) break;
      }
    }
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Rekap Hasil Unit'])}
      <div class="card"><h2>Rekapitulasi ${U.esc(p?.name || '')}</h2>
      ${rows.length ? UI.table([
        { label: 'Pelamar', render: r => U.esc(r.applicants?.full_name || '-') },
        { label: 'Formasi', render: r => U.esc(r.job_vacancies?.formation_name || '-') },
        { label: 'Status', render: r => U.st(r.status) },
        { label: 'Verifikasi', render: r => U.st(r.verification_results?.status || '-') },
        { label: 'Diajukan', render: r => U.fmtDateTime(r.submitted_at) },
      ], rows) : UI.empty('Tidak ada data')}
      <div class="btn-row">
        <button class="btn small ghost" id="btn-x">Ekspor Excel</button>
        <button class="btn small ghost" id="btn-c">Ekspor CSV</button>
        <button class="btn small ghost" id="btn-p">Cetak PDF</button>
      </div></div>`;
    const cols = [
      { key: 'nama', label: 'Nama' }, { key: 'nik', label: 'NIK' }, { key: 'formasi', label: 'Formasi' },
      { key: 'unit', label: 'Unit' }, { key: 'status', label: 'Status' }, { key: 'verif', label: 'Verifikasi' },
    ];
    const flat = rows.map(r => ({
      nama: r.applicants?.full_name, nik: r.applicants?.nik, formasi: r.job_vacancies?.formation_name,
      unit: r.job_vacancies?.healthcare_units?.name, status: r.status,
      verif: r.verification_results?.status || '-',
    }));
    document.getElementById('btn-x').addEventListener('click', () => U.exportXLS('rekap-unit', flat, cols, 'Rekap Unit'));
    document.getElementById('btn-c').addEventListener('click', () => U.exportCSV('rekap-unit', flat, cols));
    document.getElementById('btn-p').addEventListener('click', () => {
      U.printArea('rekap-unit', `<div class="print-head"><div class="ph-org">${U.esc(CFG.ORG)}</div>
        <div class="print-title">REKAPITULASI LAMARAN — ${U.esc(p?.name || '')}</div></div>
        <table class="data"><thead><tr>${cols.map(cc => `<th>${cc.label}</th>`).join('')}</tr></thead>
        <tbody>${flat.map(r => `<tr>${cols.map(cc => `<td>${U.esc(r[cc.key])}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    });
  };

  Rec.laporan = function (c) {
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Laporan Unit'])}
      <div class="card"><h2>Laporan & Ekspor</h2>
        <p>Laporan unit dapat diunduh pada menu Rekap Hasil Unit (CSV/Excel/PDF). Laporan menyeluruh lintas unit
        dikelola superadmin pada menu Laporan &amp; Ekspor.</p>
        <a class="btn primary" href="#/rec/rekap">Buka Rekap Hasil Unit</a>
      </div>`;
  };

  Rec.register = function (R) {
    R.add('rec/dashboard', Rec.dashboard);
    R.add('rec/verifikasi', Rec.verifikasiList);
    R.add('rec/verifikasi/:id', Rec.verifikasiDetail);
    R.add('rec/jadwal', Rec.jadwal);
    R.add('rec/penilaian-skill', Rec.skill);
    R.add('rec/penilaian-skill/:id', Rec.skillScore);
    R.add('rec/penilaian-wawancara', Rec.wawancara);
    R.add('rec/penilaian-wawancara/:id', Rec.wawancaraScore);
    R.add('rec/tes-kesehatan', Rec.kesehatan);
    R.add('rec/tes-kesehatan/:id', Rec.kesehatanInput);
    R.add('rec/rekap', Rec.rekap);
    R.add('rec/laporan', Rec.laporan);
  };

  window.Views = window.Views || {};
  window.Views.Recruiter = Rec;
})();
