// ============================================================
// SIREK v2 — applicant.js: modul pelamar (profil, identitas,
// pendidikan/pengalaman/sertifikasi, lamaran, lowongan & daftar,
// jadwal). Dashboard & hasil ada di dashboard.js / results.js.
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const App2 = {};

  // ---------- Profil & identitas ----------
  App2.profil = async function (c) {
    c.innerHTML = UI.loading();
    const applicant = await DB.getMyApplicant();
    const subs = applicant ? await DB.listApplicantSub(applicant.id) : { applicant_educations: [], applicant_experiences: [], applicant_certifications: [] };
    const E = (id) => document.getElementById(id);
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Profil & Identitas'])}
      <div class="card"><h2>Identitas Diri</h2>
        <p class="muted">Pastikan NIK, nama, dan tanggal lahir konsisten dengan dokumen resmi. Data ini dipakai verifikator.</p>
        <div class="form-grid">
          ${UI.field('NIK (16 digit)', UI.input('f-nik', applicant?.nik || '', 'text', 'maxlength="16" inputmode="numeric"'))}
          ${UI.field('Nama Lengkap', UI.input('f-name', applicant?.full_name || ''))}
          ${UI.field('Tempat Lahir', UI.input('f-bplace', applicant?.birth_place || ''))}
          ${UI.field('Tanggal Lahir', UI.input('f-bdate', applicant?.birth_date || '', 'date'))}
          ${UI.field('Jenis Kelamin', UI.select('f-gender', [{ value: '', label: '- pilih -' }, { value: 'L', label: 'Laki-laki' }, { value: 'P', label: 'Perempuan' }], applicant?.gender || ''))}
          ${UI.field('No. Telepon', UI.input('f-phone', applicant?.phone || ''))}
          ${UI.field('Alamat', UI.textarea('f-address', applicant?.address || ''))}
        </div>
        <div class="btn-row" style="margin-top:.8rem"><button class="btn primary" id="btn-save-id">${U.icon('check', 14)} Simpan Identitas</button></div>
      </div>

      <div class="card"><h2>Riwayat Pendidikan</h2><div id="edu-list">
        ${subs.applicant_educations.map(e => `<div class="doc-item"><div class="d-info">
          <b>${U.esc(e.level.toUpperCase())} — ${U.esc(e.institution)}</b>
          <div class="muted">${U.esc(e.major || '')} · ${e.start_year || '?'}–${e.end_year || '?'} · IPK ${U.fmtNum(e.gpa)}</div></div>
          <div class="d-actions"><button class="btn small danger" data-del-edu="${U.esc(e.id)}">Hapus</button></div></div>`).join('') ||
        '<p class="muted">Belum ada data pendidikan.</p>'}</div>
        <h3>Tambah Pendidikan</h3>
        <div class="form-grid">
          ${UI.field('Jenjang', UI.select('e-level', ['sma_smk', 'd1', 'd2', 'd3', 'd4', 's1', 's2', 's3'].map(v => ({ value: v, label: v.toUpperCase() }))))}
          ${UI.field('Institusi', UI.input('e-inst'))}
          ${UI.field('Jurusan', UI.input('e-major'))}
          ${UI.field('Tahun Mulai', UI.input('e-sy', '', 'number', 'min="1950" max="2100"'))}
          ${UI.field('Tahun Selesai', UI.input('e-ey', '', 'number', 'min="1950" max="2100"'))}
          ${UI.field('IPK / Nilai (0–4)', UI.input('e-gpa', '', 'number', 'step="0.01" min="0" max="4"'))}
        </div>
        <button class="btn teal small" id="btn-add-edu" style="margin-top:.5rem">Tambah Pendidikan</button>
      </div>

      <div class="card"><h2>Pengalaman Kerja</h2><div id="exp-list">
        ${subs.applicant_experiences.map(e => `<div class="doc-item"><div class="d-info">
          <b>${U.esc(e.position)} — ${U.esc(e.employer)}</b>
          <div class="muted">${U.fmtDate(e.start_date)} s.d. ${e.end_date ? U.fmtDate(e.end_date) : 'sekarang'}</div></div>
          <div class="d-actions"><button class="btn small danger" data-del-exp="${U.esc(e.id)}">Hapus</button></div></div>`).join('') ||
        '<p class="muted">Belum ada data pengalaman kerja.</p>'}</div>
        <h3>Tambah Pengalaman</h3>
        <div class="form-grid">
          ${UI.field('Instansi/Perusahaan', UI.input('x-employer'))}
          ${UI.field('Posisi', UI.input('x-position'))}
          ${UI.field('Mulai', UI.input('x-start', '', 'date'))}
          ${UI.field('Selesai (kosong = sekarang)', UI.input('x-end', '', 'date'))}
        </div>
        <button class="btn teal small" id="btn-add-exp" style="margin-top:.5rem">Tambah Pengalaman</button>
      </div>

      <div class="card"><h2>STR & Sertifikasi</h2><div id="cert-list">
        ${subs.applicant_certifications.map(e => `<div class="doc-item"><div class="d-info">
          <b>${U.esc(e.kind.toUpperCase())} ${U.esc(e.number || '')}</b>
          <div class="muted">${U.esc(e.issuer || '')} · ${U.fmtDate(e.issued_date)}${e.expires_date ? ' — berlaku s.d. ' + U.fmtDate(e.expires_date) : ''}</div></div>
          <div class="d-actions"><button class="btn small danger" data-del-cert="${U.esc(e.id)}">Hapus</button></div></div>`).join('') ||
        '<p class="muted">Belum ada data sertifikasi. STR wajib untuk profesi tertentu.</p>'}</div>
        <h3>Tambah STR / Sertifikat</h3>
        <div class="form-grid">
          ${UI.field('Jenis', UI.select('c-kind', [{ value: 'str', label: 'STR' }, { value: 'kompetensi', label: 'Sertifikat Kompetensi' }, { value: 'pelatihan', label: 'Sertifikat Pelatihan' }, { value: 'lainnya', label: 'Lainnya' }]))}
          ${UI.field('Nomor', UI.input('c-number'))}
          ${UI.field('Penerbit', UI.input('c-issuer'))}
          ${UI.field('Tanggal Terbit', UI.input('c-issued', '', 'date'))}
          ${UI.field('Berlaku s.d.', UI.input('c-expires', '', 'date'))}
        </div>
        <button class="btn teal small" id="btn-add-cert" style="margin-top:.5rem">Tambah Sertifikasi</button>
      </div>`;

    E('btn-save-id').addEventListener('click', async () => {
      const nik = E('f-nik').value.trim();
      if (nik && !/^[0-9]{16}$/.test(nik)) return UI.err('NIK harus 16 digit angka.');
      try {
        const data = {
          nik: nik || null, full_name: E('f-name').value.trim(),
          birth_place: E('f-bplace').value.trim(), birth_date: E('f-bdate').value || null,
          gender: E('f-gender').value || null, phone: E('f-phone').value.trim(),
          address: E('f-address').value.trim(),
        };
        if (!data.full_name) return UI.err('Nama lengkap wajib diisi.');
        await DB.saveMyApplicant(data);
        await DB.logActivity('ubah_profil', 'applicants');
        UI.toast('Identitas tersimpan.');
        App2.profil(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });

    const del = (tbl, attr) => {
      c.querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener('click', () =>
        UI.confirm('Hapus data ini?', async () => {
          try { await DB.removeApplicantSub(tbl, b.dataset[attr]); App2.profil(c); }
          catch (e) { UI.err(U.friendlyError(e)); }
        }, 'Hapus')));
    };
    del('applicant_educations', 'delEdu');
    del('applicant_experiences', 'delExp');
    del('applicant_certifications', 'delCert');

    E('btn-add-edu').addEventListener('click', async () => {
      if (!applicant) return UI.err('Simpan identitas terlebih dahulu.');
      try {
        await DB.createApplicantSub('applicant_educations', {
          applicant_id: applicant.id, level: E('e-level').value, institution: E('e-inst').value.trim(),
          major: E('e-major').value.trim(), start_year: +E('e-sy').value || null,
          end_year: +E('e-ey').value || null, gpa: E('e-gpa').value ? +E('e-gpa').value : null,
        });
        UI.toast('Pendidikan ditambahkan.'); App2.profil(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
    E('btn-add-exp').addEventListener('click', async () => {
      if (!applicant) return UI.err('Simpan identitas terlebih dahulu.');
      if (!E('x-employer').value.trim() || !E('x-position').value.trim()) return UI.err('Instansi dan posisi wajib diisi.');
      try {
        await DB.createApplicantSub('applicant_experiences', {
          applicant_id: applicant.id, employer: E('x-employer').value.trim(), position: E('x-position').value.trim(),
          start_date: E('x-start').value || null, end_date: E('x-end').value || null,
        });
        UI.toast('Pengalaman ditambahkan.'); App2.profil(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
    E('btn-add-cert').addEventListener('click', async () => {
      if (!applicant) return UI.err('Simpan identitas terlebih dahulu.');
      try {
        await DB.createApplicantSub('applicant_certifications', {
          applicant_id: applicant.id, kind: E('c-kind').value, number: E('c-number').value.trim(),
          issuer: E('c-issuer').value.trim(), issued_date: E('c-issued').value || null, expires_date: E('c-expires').value || null,
        });
        UI.toast('Sertifikasi ditambahkan.'); App2.profil(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  // ---------- Lamaran Saya ----------
  App2.lamaran = async function (c) {
    c.innerHTML = UI.loading();
    const apps = await DB.myApplications();
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Lamaran Saya'])}
      <div class="card"><h2>Pengajuan Lamaran</h2>
      ${apps.length ? UI.table([
        { label: 'Formasi', render: r => `<b>${U.esc(r.job_vacancies?.formation_name || '-')}</b><br><small class="muted">${U.esc(r.job_vacancies?.healthcare_units?.name || '')}</small>` },
        { label: 'Periode', render: r => U.esc(r.recruitment_periods?.name || '-') },
        { label: 'Diajukan', render: r => U.fmtDateTime(r.submitted_at) },
        { label: 'Status', render: r => U.st(r.status) },
        { label: 'Aksi', cls: 'actions', render: r =>
          `<a class="btn small ghost" href="#/app/lamaran-detail/${U.esc(r.id)}">Kelola</a>` +
          (['draft', 'submitted', 'need_fix'].includes(r.status) ? ` <button class="btn small danger" data-cancel="${U.esc(r.id)}">Batalkan</button>` : '') },
      ], apps) : UI.empty('Belum ada lamaran', 'Pilih lowongan pada menu Lowongan & Daftar')}</div>`;
    c.querySelectorAll('[data-cancel]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Batalkan lamaran ini?', async () => {
        try { await DB.cancelApplication(b.dataset.cancel); UI.toast('Lamaran dibatalkan.'); App2.lamaran(c); }
        catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Batalkan')));
  };

  // ---------- Detail lamaran: dokumen + kirim + status ----------
  App2.lamaranDetail = async function (c, params) {
    c.innerHTML = UI.loading();
    const apps = await DB.myApplications();
    const app = apps.find(a => a.id === params.id);
    if (!app) { c.innerHTML = `<div class="card">${UI.errorBox('Lamaran tidak ditemukan.')}</div>`; return; }
    const [docs, docTypes, requirements] = await Promise.all([
      DB.listDocuments(app.id), DB.listDocumentTypes(), DB.getRequirements(app.vacancy_id).catch(() => []),
    ]);
    const vName = app.job_vacancies?.formation_name || '';
    const editable = ['draft', 'need_fix'].includes(app.status);
    const sum = Views.Documents.summary(docs, docTypes);

    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Lamaran Saya', vName])}
      <div class="grid cols-3">
        ${UI.statCard('Status', U.esc(U.STATUS[app.status]?.label || app.status), U.esc(app.recruitment_periods?.name || ''), 'accent-teal')}
        ${UI.statCard('Dokumen Terunggah', docs.length, sum.missing ? sum.missing + ' dokumen wajib belum ada' : 'Dokumen wajib lengkap', sum.missing ? 'accent-warn' : 'accent-ok')}
        ${UI.statCard('Dikirim', app.submitted_at ? U.fmtDateTime(app.submitted_at) : 'Belum dikirim', '', 'accent-navy')}
      </div>
      ${app.status === 'need_fix' ? `<div class="error-box">Verifikator meminta perbaikan. Periksa catatan pada dokumen yang ditandai, unggah ulang, lalu kirim ulang lamaran.</div>` : ''}
      ${app.status === 'draft' ? `<div class="success-box" style="background:var(--info-soft);color:var(--deep-2)">Lamaran masih draft — lengkapi dokumen lalu <b>kirim</b> sebelum periode ditutup.</div>` : ''}
      <div class="card" id="doc-panel"><h2>Dokumen Persyaratan</h2>
        ${Views.Documents.panel(app, docs, docTypes, requirements, editable)}
      </div>
      ${editable ? `<div class="card"><h2>Kirim Lamaran</h2>
        <p>Pastikan seluruh dokumen wajib telah diunggah dan identitas lengkap. Setelah dikirim, berkas masuk antrean verifikasi
        dan hanya dapat diunggah ulang bila diminta perbaikan.</p>
        ${UI.field('Catatan untuk panitia (opsional)', UI.textarea('f-notes', app.notes_applicant || ''))}
        <div class="btn-row"><button class="btn teal" id="btn-submit">Kirim Lamaran</button>
        <button class="btn danger" id="btn-cancel">Batalkan Lamaran</button></div></div>` : ''}
      ${app.status !== 'draft' ? `<div class="card"><h2>Riwayat Status</h2>
        ${UI.timeline([
          { label: 'Pengajuan & Verifikasi Administrasi', state: ['submitted', 'need_fix'].includes(app.status) ? 'active' : app.status === 'verifikasi_tms' ? 'fail' : ['verifikasi_ms', 'diproses'].includes(app.status) || app.status.startsWith('final') ? 'done' : 'wait', note: app.status === 'verifikasi_ms' ? 'MS — lanjut ke CBT' : app.status === 'verifikasi_tms' ? 'TMS administrasi' : app.status === 'need_fix' ? 'Perlu perbaikan berkas' : '' },
          { label: 'Uji Kompetensi (CBT)', state: ['verifikasi_ms'].includes(app.status) ? 'active' : ['diproses'].includes(app.status) || app.status.startsWith('final') ? 'done' : 'wait' },
          { label: 'Tes Skill & Wawancara', state: app.status.startsWith('final') ? 'done' : 'wait' },
          { label: 'Pemeriksaan Kesehatan', state: app.status.startsWith('final') ? 'done' : 'wait' },
          { label: 'Hasil Akhir', state: app.status === 'final_lulus' ? 'done' : app.status === 'final_tidak_lulus' ? 'fail' : app.status === 'final_cadangan' ? 'active' : 'wait' },
        ])}</div>` : ''}`;

    const panel = document.getElementById('doc-panel');
    const rerender = () => App2.lamaranDetail(c, params);
    Views.Documents.bindOwner(panel, app, docs, docTypes, rerender);

    const submitBtn = document.getElementById('btn-submit');
    if (submitBtn) submitBtn.addEventListener('click', () => {
      if (sum.missing) return UI.err('Masih ada ' + sum.missing + ' dokumen wajib belum diunggah: ' +
        docTypes.filter(t => t.is_mandatory_default && !docs.some(d => d.document_type_id === t.id)).map(m => m.name).join(', '));
      UI.confirm('Kirim lamaran sekarang?', async () => {
        try {
          const notes = document.getElementById('f-notes');
          if (notes && notes.value) await DB.updateApplicationNotes(app.id, notes.value);
          await DB.submitApplication(app.id);
          await DB.logActivity('kirim_lamaran', 'applications', app.id);
          UI.toast('Lamaran terkirim. Pantau status di dashboard.');
          rerender();
        } catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Kirim');
    });
    const cancelBtn = document.getElementById('btn-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', () =>
      UI.confirm('Batalkan lamaran ini?', async () => { await DB.cancelApplication(app.id); Router.go('app/lamaran'); }, 'Batalkan'));
  };

  // ---------- Lowongan & Daftar ----------
  App2.lowongan = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, applicant] = await Promise.all([DB.listPeriodsPublic(), DB.getMyApplicant()]);
    const openPeriods = periods.filter(p => p.status === 'dibuka');
    const apps = applicant ? await DB.myApplications() : [];
    const vacancies = (await Promise.all(openPeriods.map(p => DB.listVacancies(p.id)))).flat();
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Lowongan & Daftar'])}
      ${!applicant ? '<div class="error-box">Lengkapi identitas di menu Profil & Identitas sebelum mengajukan lamaran.</div>' : ''}
      <div class="card"><h2>Lowongan Terbuka</h2>
      ${vacancies.length ? UI.table([
        { label: 'Formasi', render: r => `<b>${U.esc(r.formation_name)}</b><br><small class="muted">${U.esc(r.healthcare_professions?.name || '')}</small>` },
        { label: 'Unit', render: r => U.esc(r.healthcare_units?.name || '') },
        { label: 'Kuota', render: r => `${r.quota}` },
        { label: 'Periode', render: r => U.esc(r.recruitment_periods?.name || '') },
        { label: 'Aksi', cls: 'actions', render: r => {
          const mine = apps.find(a => a.vacancy_id === r.id && a.status !== 'dibatalkan');
          return mine ? U.st(mine.status) : `<button class="btn small teal" data-apply="${U.esc(r.id)}">Daftar</button>`;
        } },
      ], vacancies) : UI.empty('Tidak ada lowongan terbuka saat ini')}</div>`;
    c.querySelectorAll('[data-apply]').forEach(b => b.addEventListener('click', async () => {
      try {
        const app = await DB.createApplication(b.dataset.apply);
        UI.toast('Lamaran draft dibuat.');
        await DB.logActivity('buat_lamaran', 'job_vacancies', b.dataset.apply);
        Router.go('app/lamaran-detail/' + app.id);
      } catch (e) { UI.err(U.friendlyError(e)); }
    }));
  };

  // ---------- Jadwal saya ----------
  App2.jadwal = async function (c) {
    c.innerHTML = UI.loading();
    const apps = (await DB.myApplications()).filter(a => !['draft', 'dibatalkan'].includes(a.status));
    const scheds = await DB.listSchedulesPublic().catch(() => []);
    const stageLabel = { administrasi: 'Verifikasi Administrasi', cbt: 'Uji Kompetensi (CBT)', skill: 'Tes Skill', wawancara: 'Wawancara', kesehatan: 'Tes Kesehatan' };
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Jadwal Seleksi'])}
      <div class="card"><h2>Jadwal Seleksi</h2>
      <p class="muted">Jadwal umum periode Anda. Undangan spesifik dikirim melalui notifikasi.</p>
      ${scheds.length ? UI.table([
        { label: 'Tahap', render: r => `<span class="badge info">${U.esc(stageLabel[r.selection_stages?.code] || r.selection_stages?.code || '-')}</span>` },
        { label: 'Kegiatan', render: r => U.esc(r.title) },
        { label: 'Waktu', render: r => `${U.fmtDateTime(r.start_at)}<br><small>s.d. ${U.fmtDateTime(r.end_at)}</small>` },
        { label: 'Lokasi', render: r => U.esc(r.location || '-') },
      ], scheds) : UI.empty('Belum ada jadwal diterbitkan')}
      </div>
      <div class="card"><h2>Lamaran Dipantau</h2>
      ${apps.length ? UI.table([
        { label: 'Formasi', render: r => U.esc(r.job_vacancies?.formation_name || '-') },
        { label: 'Status', render: r => U.st(r.status) },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small ghost" href="#/app/lamaran-detail/${U.esc(r.id)}">Detail</a>` },
      ], apps) : UI.empty('Tidak ada lamaran aktif')}</div>`;
  };

  App2.register = function (R) {
    R.add('app/profil', App2.profil);
    R.add('app/lamaran', App2.lamaran);
    R.add('app/lamaran/:id', App2.lamaranDetail);
    R.add('app/lamaran-detail/:id', App2.lamaranDetail);
    R.add('app/lowongan', App2.lowongan);
    R.add('app/jadwal', App2.jadwal);
  };

  window.Views = window.Views || {};
  window.Views.Applicant = App2;
})();
