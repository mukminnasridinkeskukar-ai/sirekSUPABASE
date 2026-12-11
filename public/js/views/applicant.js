// ============================================================
// SIREK — Modul pelamar: dashboard, profil, lamaran, dokumen,
//          jadwal, hasil, sanggahan, notifikasi
// ============================================================
(function () {
  const U = window.U, UI = window.UI;
  const App = () => window.App;
  const STAGES = [
    { code: 'administrasi', label: 'Verifikasi Administrasi' },
    { code: 'cbt', label: 'Uji Kompetensi (CBT)' },
    { code: 'skill', label: 'Tes Skill' },
    { code: 'wawancara', label: 'Wawancara' },
    { code: 'kesehatan', label: 'Tes Kesehatan' },
    { code: 'hasil', label: 'Hasil Akhir' },
  ];

  const App2 = {};

  // ---------- Dashboard pelamar ----------
  App2.dashboard = async function (c) {
    c.innerHTML = UI.loading();
    const [apps, applicant] = await Promise.all([DB.myApplications(), DB.getMyApplicant()]);
    if (!applicant) { Router.go('app/profil'); return; }
    const active = apps.filter(a => a.status !== 'dibatalkan');
    const c1 = active[0];
    let timelineHtml = UI.empty('Belum ada pengajuan lamaran', 'Pilih lowongan pada menu Lowongan & Daftar');
    if (c1) {
      const vf = c1.status;
      const map = { draft: 0, submitted: 0, need_fix: 0, verifikasi_ms: 1, verifikasi_tms: -1 };
      const stageIdx = c1.status.startsWith('final') ? 5 : (map[c1.status] === 1 ? 2 : map[c1.status] === -1 ? -1 : map[c1.status] ?? 0);
      timelineHtml = UI.timeline(STAGES.map((s, i) => {
        let state = 'wait';
        if (stageIdx === -1 && i <= 0) state = 'fail';
        else if (i < stageIdx) state = 'done';
        else if (i === stageIdx) state = 'active';
        if (i === 5 && c1.status.startsWith('final')) state = c1.status === 'final_lulus' ? 'done' : 'fail';
        return { label: s.label, state };
      }));
    }
    const notifs = (await DB.listMyNotifications()).slice(0, 4);
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Dashboard'])}
      <div class="grid cols-4">
        ${UI.statCard('Lamaran Aktif', active.length, apps.length + ' total pengajuan', 'accent-teal')}
        ${UI.statCard('Status Terkini', c1 ? U.esc(c1.job_vacancies?.formation_name || '-') : '-', c1 ? U.esc(c1.job_vacancies?.healthcare_units?.name || '') : '', 'accent-navy')}
        ${UI.statCard('Kelengkapan Identitas', applicant.nik ? 'Lengkap' : 'Belum', applicant.nik ? 'NIK terisi' : 'Lengkapi NIK di profil', applicant.nik ? 'accent-ok' : 'accent-warn')}
        ${UI.statCard('Notifikasi Baru', (await DB.listMyNotifications()).filter(n => !n.is_read).length, '', 'accent-warn')}
      </div>
      <div class="grid cols-2">
        <div class="card"><h3>Progres Seleksi</h3>${timelineHtml}</div>
        <div class="card"><h3>Notifikasi Terbaru</h3>
          ${notifs.length ? notifs.map(n => `<div class="doc-item"><div class="d-info">
            <b style="font-size:.9rem">${U.esc(n.title)}</b>
            <div class="muted" style="font-size:.82rem">${U.esc((n.body || '').slice(0, 120))}</div>
            <div class="muted" style="font-size:.72rem">${U.fmtDateTime(n.created_at)}</div></div></div>`).join('') :
          UI.empty('Belum ada notifikasi')}
          <a href="#/app/notifikasi">Semua notifikasi →</a></div>
      </div>
      <div class="card"><h3>Lamaran Saya</h3>
        ${active.length ? UI.table([
          { label: 'Formasi', render: r => `<b>${U.esc(r.job_vacancies?.formation_name || '-')}</b><br><small class="muted">${U.esc(r.job_vacancies?.healthcare_units?.name || '')}</small>` },
          { label: 'Diajukan', render: r => U.fmtDateTime(r.submitted_at) },
          { label: 'Status', render: r => U.st(r.status) },
          { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small ghost" href="#/app/lamaran/${U.esc(r.id)}">Detail</a>` },
        ], active) : UI.empty('Belum ada lamaran', 'Kunjungi menu Lowongan & Daftar untuk memulai')}
      </div>`;
  };

  // ---------- Profil & identitas ----------
  App2.profil = async function (c) {
    c.innerHTML = UI.loading();
    let applicant = await DB.getMyApplicant();
    const subs = applicant ? await DB.listApplicantSub(applicant.id) : { applicant_educations: [], applicant_experiences: [], applicant_certifications: [] };
    const E = (id, opts) => document.getElementById(id);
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
        <div class="btn-row" style="margin-top:.8rem"><button class="btn primary" id="btn-save-id">Simpan Identitas</button></div>
      </div>

      <div class="card"><h2>Riwayat Pendidikan</h2><div id="edu-list">
        ${subs.applicant_educations.map(e => `<div class="doc-item"><div class="d-info">
          <b>${U.esc(e.level.toUpperCase())} — ${U.esc(e.institution)}</b>
          <div class="muted">${U.esc(e.major || '')} · ${e.start_year || '?'}–${e.end_year || '?'} · IPK ${U.fmtNum(e.gpa)}</div></div>
          <div class="d-actions"><button class="btn small danger" data-del-edu="${U.esc(e.id)}">Hapus</button></div></div>`).join('') ||
        '<p class="muted">Belum ada data pendidikan.</p>'}</div>
        <h3>Tambah Pendidikan</h3>
        <div class="form-grid">
          ${UI.field('Jenjang', UI.select('e-level', ['sma_smk','d1','d2','d3','d4','s1','s2','s3'].map(v => ({ value: v, label: v.toUpperCase() }))))}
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
      } catch (e) { UI.err(e.message); }
    });

    const del = (tbl, attr, list) => {
      c.querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener('click', () =>
        UI.confirm('Hapus data ini?', async () => {
          await DB.removeApplicantSub(tbl, b.dataset[attr]);
          App2.profil(c);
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
      } catch (e) { UI.err(e.message); }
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
      } catch (e) { UI.err(e.message); }
    });
    E('btn-add-cert').addEventListener('click', async () => {
      if (!applicant) return UI.err('Simpan identitas terlebih dahulu.');
      try {
        await DB.createApplicantSub('applicant_certifications', {
          applicant_id: applicant.id, kind: E('c-kind').value, number: E('c-number').value.trim(),
          issuer: E('c-issuer').value.trim(), issued_date: E('c-issued').value || null, expires_date: E('c-expires').value || null,
        });
        UI.toast('Sertifikasi ditambahkan.'); App2.profil(c);
      } catch (e) { UI.err(e.message); }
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
        catch (e) { UI.err(e.message); }
      }, 'Batalkan')));
  };

  // ---------- Detail lamaran: dokumen + submit + status ----------
  App2.lamaranDetail = async function (c, params) {
    c.innerHTML = UI.loading();
    const apps = await DB.myApplications();
    const app = apps.find(a => a.id === params.id);
    if (!app) { c.innerHTML = `<div class="card">${UI.errorBox('Lamaran tidak ditemukan.')}</div>`; return; }
    const [docs, docTypes, requirements] = await Promise.all([
      DB.listDocuments(app.id),
      DB.listDocumentTypes(),
      DB.getRequirements(app.vacancy_id).catch(() => []),
    ]);
    const vName = app.job_vacancies?.formation_name || '';
    const editable = ['draft', 'need_fix'].includes(app.status);
    const needTypes = docTypes.filter(t => t.is_mandatory_default);
    const missing = needTypes.filter(t => !docs.some(d => d.document_type_id === t.id));

    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Lamaran Saya', vName])}
      <div class="grid cols-3">
        ${UI.statCard('Status', U.esc(app.status.replace('_', ' ')), U.esc(app.recruitment_periods?.name || ''), 'accent-teal')}
        ${UI.statCard('Dokumen Terunggah', docs.length, missing.length ? missing.length + ' dokumen wajib belum ada' : 'Dokumen wajib lengkap', missing.length ? 'accent-warn' : 'accent-ok')}
        ${UI.statCard('Dikirim', app.submitted_at ? U.fmtDateTime(app.submitted_at) : 'Belum dikirim', '', 'accent-navy')}
      </div>
      ${app.status === 'need_fix' ? `<div class="error-box">Verifikator meminta perbaikan: <b>${U.esc((docs.find(d => d.status === 'perlu_perbaikan') || {}).notes || 'periksa catatan pada dokumen')}</b>. Unggah ulang dokumen yang ditandai.</div>` : ''}
      ${app.status === 'draft' ? `<div class="error-box" style="background:var(--info-soft);color:var(--deep-2)">Lamaran masih draft — lengkapi dokumen lalu <b>kirim</b> sebelum periode ditutup.</div>` : ''}

      <div class="card"><h2>Dokumen Persyaratan</h2>
        ${docTypes.map(t => {
          const d = docs.find(x => x.document_type_id === t.id);
          const isReq = t.is_mandatory_default || requirements.some(r => r.requirement_type === 'dokumen' && (r.config || {}).doc_type_code === t.code);
          const isStr = t.code === 'str';
          const required = isReq || (isStr && (requirements.some(r => r.requirement_type === 'str')));
          return `<div class="doc-item">
            <div class="d-info">
              <b>${U.esc(t.name)}</b> ${required ? '<span class="badge danger">Wajib</span>' : '<span class="badge gray">Opsional</span>'}
              ${d ? `<div class="muted" style="font-size:.8rem">${U.esc(d.file_name)} · ${U.fmtBytes(d.size_bytes)} · v${d.version || 1}</div>` : '<div class="muted" style="font-size:.8rem">Belum diunggah</div>'}
            </div>
            <div class="d-actions">
              ${d ? U.st(d.status) + (d.notes ? `<div class="muted" style="font-size:.76rem">Catatan: ${U.esc(d.notes)}</div>` : '') : ''}
              ${editable ? `<input type="file" id="file-${U.esc(t.id)}" accept=".pdf,.jpg,.jpeg,.png" style="max-width:220px">
                <button class="btn small teal" data-up="${U.esc(t.id)}">${d ? 'Unggah Ulang' : 'Unggah'}</button>
                ${d ? `<button class="btn small ghost" data-prev="${U.esc(d.id)}">Pratinjau</button>
                       <button class="btn small danger" data-rm="${U.esc(d.id)}">Hapus</button>` : ''}` :
                d ? `<button class="btn small ghost" data-prev="${U.esc(d.id)}">Pratinjau</button>` : ''}
            </div></div>`;
        }).join('')}
      </div>

      ${editable ? `<div class="card"><h2>Kirim Lamaran</h2>
        <p>Pastikan seluruh dokumen wajib telah diunggah dan identitas lengkap. Setelah dikirim, berkas masuk antrean verifikasi
        dan hanya dapat diunggah ulang bila diminta perbaikan.</p>
        ${UI.field('Catatan untuk panitia (opsional)', UI.textarea('f-notes', app.notes_applicant || ''))}
        <div class="btn-row"><button class="btn teal" id="btn-submit">Kirim Lamaran</button>
        <button class="btn danger" id="btn-cancel">Batalkan Lamaran</button></div></div>` : ''}

      ${app.status !== 'draft' ? `<div class="card"><h2>Riwayat Status</h2>
        ${UI.timeline(STAGES.slice(0, 5).map((s, i) => {
          let state = 'wait', note = '';
          const st = app.status;
          if (i === 0) { state = st === 'submitted' ? 'active' : ['verifikasi_ms', 'verifikasi_tms', 'need_fix', 'diproses'].includes(st) || st.startsWith('final') ? (st === 'verifikasi_tms' ? 'fail' : 'done') : 'wait'; note = st === 'verifikasi_ms' ? 'MS' : st === 'verifikasi_tms' ? 'TMS' : st === 'need_fix' ? 'Perlu perbaikan' : ''; }
          else if (i >= 1) { state = st === 'verifikasi_ms' && i === 1 ? 'active' : ['diproses'].includes(st) && i === 1 ? 'done' : st.startsWith('final') ? 'done' : 'wait'; }
          if (i === 1) note = st === 'verifikasi_ms' ? 'Lanjut ke CBT' : '';
          return { label: s.label, state, note };
        }))}</div>` : ''}`;

    // bindings
    c.querySelectorAll('[data-up]').forEach(b => b.addEventListener('click', async () => {
      const tId = b.dataset.up;
      const file = document.getElementById('file-' + tId).files[0];
      if (!file) return UI.err('Pilih berkas terlebih dahulu.');
      const t = docTypes.find(x => x.id === tId);
      if (file.size > (t.max_size_mb || 5) * 1048576) return UI.err('Ukuran file melebihi ' + (t.max_size_mb || 5) + ' MB.');
      if (!(t.allowed_mime || []).includes(file.type)) return UI.err('Format file tidak diizinkan untuk ' + t.name + '.');
      try {
        const existing = docs.find(x => x.document_type_id === tId);
        if (existing) await DB.replaceDocument(existing.id, app.id, tId, file);
        else await DB.uploadDocument(app.id, tId, file);
        UI.toast('Dokumen terunggah.');
        await DB.logActivity('upload_dokumen', 'application_documents', tId);
        App2.lamaranDetail(c, params);
      } catch (e) { UI.err(e.message); }
    }));
    c.querySelectorAll('[data-prev]').forEach(b => b.addEventListener('click', async () => {
      try {
        const url = await DB.docPreviewUrl(b.dataset.prev);
        if (!url) return UI.err('Pratinjau tidak tersedia.');
        window.open(url, '_blank');
      } catch (e) { UI.err(e.message); }
    }));
    c.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Hapus dokumen ini?', async () => {
        try { await DB.deleteDocument(b.dataset.rm); UI.toast('Dokumen dihapus.'); App2.lamaranDetail(c, params); }
        catch (e) { UI.err(e.message); }
      }, 'Hapus')));
    const submitBtn = document.getElementById('btn-submit');
    if (submitBtn) submitBtn.addEventListener('click', () => {
      if (missing.length) return UI.err('Masih ada ' + missing.length + ' dokumen wajib belum diunggah: ' + missing.map(m => m.name).join(', '));
      UI.confirm('Kirim lamaran sekarang?', async () => {
        try {
          const notes = document.getElementById('f-notes');
          if (notes && notes.value) await DB.updateApplicationNotes(app.id, notes.value);
          await DB.submitApplication(app.id);
          await DB.logActivity('kirim_lamaran', 'applications', app.id);
          UI.toast('Lamaran terkirim. Pantau status di dashboard.');
          App2.lamaranDetail(c, params);
        } catch (e) { UI.err(e.message); }
      }, 'Kirim');
    });
    const cancelBtn = document.getElementById('btn-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', () =>
      UI.confirm('Batalkan lamaran ini?', async () => { await DB.cancelApplication(app.id); Router.go('app/lamaran'); }, 'Batalkan'));
  };

  // ---------- Lowongan & Daftar (untuk pelamar) ----------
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
      } catch (e) { UI.err(e.message); }
    }));
  };

  // ---------- Jadwal saya ----------
  App2.jadwal = async function (c) {
    c.innerHTML = UI.loading();
    const apps = (await DB.myApplications()).filter(a => a.status !== 'draft' && a.status !== 'dibatalkan');
    const scheds = await DB.listSchedulesPublic().catch(() => []);
    const stageLabel = { administrasi: 'Verifikasi Administrasi', cbt: 'Uji Kompetensi (CBT)', skill: 'Tes Skill', wawancara: 'Wawancara', kesehatan: 'Tes Kesehatan' };
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Jadwal Seleksi'])}
      <div class="card"><h2>Jadwal Seleksi</h2>
      <p class="muted">Jadwal umum periode Anda. Undangan spesifik dikirim melalui notifikasi.</p>
      ${scheds.length ? UI.table([
        { label: 'Tahap', render: r => `<span class="badge info">${U.esc(stageLabel[r.selection_stages?.code || r.stage] || r.stage)}</span>` },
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

  // ---------- Hasil ----------
  App2.hasil = async function (c) {
    c.innerHTML = UI.loading();
    const apps = (await DB.myApplications()).filter(a => !['draft', 'dibatalkan'].includes(a.status));
    const app = apps[0];
    let cbtHtml = UI.empty('Belum ada hasil CBT'), medHtml = '', decHtml = '', rankHtml = '';
    if (app) {
      const [cbtRes, medRes] = await Promise.all([
        DB.myCbtResults(app.id).catch(() => []),
        DB.myMedicalStatus(app.id).catch(() => []),
      ]);
      if (cbtRes.length) {
        const r = cbtRes[cbtRes.length - 1];
        cbtHtml = `<div class="grid cols-4">
          ${UI.statCard('Skor CBT', U.fmtNum(r.score), r.published_at ? 'Telah diumumkan' : 'Menunggu pengumuman resmi', 'accent-teal')}
          ${UI.statCard('Benar', r.correct_count, 'dari ' + r.question_count + ' soal', 'accent-ok')}
          ${UI.statCard('Salah', r.wrong_count, '', 'accent-warn')}
          ${UI.statCard('Kosong', r.blank_count, '', 'accent-navy')}</div>
          ${r.is_passed === null ? '' : r.is_passed ? '<span class="badge ok">Melewati passing grade</span>' : '<span class="badge danger">Di bawah passing grade</span>'}`;
      }
      medHtml = medRes.length ? `<span class="badge ${medRes[0].status === 'ms' ? 'ok' : medRes[0].status === 'tms' ? 'danger' : 'warn'}">${U.esc(U.STATUS[medRes[0].status]?.label || medRes[0].status)}</span>` : '<span class="muted">Belum diperiksa</span>';
      // keputusan akhir (bila terbit)
      if (DB.mode === 'demo') {
        const dec = (DB.backend.d.decisions || []).find(x => x.application_id === app.id);
        if (dec) decHtml = `<span class="badge ${dec.decision === 'lulus' ? 'ok' : dec.decision === 'cadangan' ? 'warn' : 'danger'}">${U.esc(dec.decision.toUpperCase())}</span> <span class="muted">${U.esc(dec.reason || '')}</span>`;
      } else {
        const decs = await DB.backend.list('final_decisions', { eq: { application_id: app.id } }).catch(() => ({ rows: [] }));
        if (decs.rows[0]) decHtml = `<span class="badge ${decs.rows[0].decision === 'lulus' ? 'ok' : decs.rows[0].decision === 'cadangan' ? 'warn' : 'danger'}">${U.esc(decs.rows[0].decision.toUpperCase())}</span> <span class="muted">${U.esc(decs.rows[0].reason || '')}</span>`;
      }
      // sanggahan
      let appeals = [];
      if (DB.mode === 'demo') appeals = (DB.backend.d.appeals || []).filter(x => x.application_id === app.id);
      else appeals = (await DB.backend.list('selection_appeals', { eq: { application_id: app.id } })).rows;
      c.innerHTML = `
        ${UI.breadcrumb(['Pelamar', 'Hasil Seleksi'])}
        <div class="card"><h2>Hasil CBT</h2>${cbtHtml}</div>
        <div class="card"><h2>Status Tes Kesehatan</h2>${medHtml}</div>
        <div class="card"><h2>Hasil Akhir</h2>${decHtml || UI.empty('Belum ada pengumuman hasil akhir untuk lamaran Anda')}</div>
        <div class="card"><h2>Sanggahan / Keberatan</h2>
          <p class="muted">Ajukan sanggahan jika Anda meyakini terdapat kesalahan penilaian pada tahap tertentu. Keputusan panitia bersifat final dan terekam audit.</p>
          ${UI.field('Tahap', UI.select('sp-stage', STAGES.slice(0, 5).map(s => ({ value: s.code, label: s.label }))))}
          ${UI.field('Alasan sanggahan', UI.textarea('sp-reason'))}
          <button class="btn warn small" id="btn-appeal">Kirim Sanggahan</button>
          ${appeals.length ? UI.table([
            { label: 'Tahap', render: r => U.esc(r.stage_code) },
            { label: 'Status', render: r => U.st(r.status) },
            { label: 'Respons', render: r => U.esc(r.response || '-') },
          ], appeals) : ''}
        </div>`;
      document.getElementById('btn-appeal').addEventListener('click', async () => {
        const reason = document.getElementById('sp-reason').value.trim();
        if (!reason) return UI.err('Tuliskan alasan sanggahan.');
        try {
          await DB.submitAppeal(app.id, document.getElementById('sp-stage').value, reason);
          UI.toast('Sanggahan terkirim, akan ditinjau panitia.');
          App2.hasil(c);
        } catch (e) { UI.err(e.message); }
      });
      return;
    }
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Hasil Seleksi'])}
      <div class="card">${UI.empty('Belum ada pengajuan untuk dipantau', 'Hasil seleksi akan tampil di sini setelah Anda mengajukan lamaran')}</div>`;
  };

  // ---------- Notifikasi (halaman) ----------
  App2.notifikasi = async function (c) {
    c.innerHTML = UI.loading();
    const list = await DB.listMyNotifications();
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Notifikasi'])}
      <div class="card"><h2>Notifikasi</h2>
      <div class="btn-row" style="margin-bottom:.8rem"><button class="btn small ghost" id="btn-readall">Tandai semua dibaca</button></div>
      ${list.length ? list.map(n => `<div class="doc-item" style="opacity:${n.is_read ? .65 : 1}">
        <div class="d-info"><b>${U.esc(n.title)}</b>
          <div class="muted" style="font-size:.85rem">${U.esc(n.body || '')}</div>
          <div class="muted" style="font-size:.72rem">${U.fmtDateTime(n.created_at)} · ${U.esc(n.kind)}</div></div>
        ${n.is_read ? '' : `<button class="btn small teal" data-read="${U.esc(n.id)}">Dibaca</button>`}
      </div>`).join('') : UI.empty('Belum ada notifikasi')}</div>`;
    c.querySelectorAll('[data-read]').forEach(b => b.addEventListener('click', async () => {
      await DB.markNotificationRead(b.dataset.read);
      App2.notifikasi(c); App().renderNotifications();
    }));
    document.getElementById('btn-readall').addEventListener('click', async () => {
      await DB.markAllNotificationsRead(); App2.notifikasi(c); App().renderNotifications();
    });
  };

  App2.register = function (R) {
    R.add('app/dashboard', App2.dashboard);
    R.add('app/profil', App2.profil);
    R.add('app/lamaran', App2.lamaran);
    R.add('app/lamaran/:id', App2.lamaranDetail);
    R.add('app/lamaran-detail/:id', App2.lamaranDetail);
    R.add('app/lowongan', App2.lowongan);
    R.add('app/jadwal', App2.jadwal);
    R.add('app/hasil', App2.hasil);
    R.add('app/notifikasi', App2.notifikasi);
  };

  window.Views = window.Views || {};
  window.Views.Applicant = App2;
})();
