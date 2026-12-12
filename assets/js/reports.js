// ============================================================
// SIREK v2 — reports.js: laporan & ekspor (CSV/Excel/cetak PDF),
// berita acara, rekap unit operator.
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const Rep = {};

  // ---------- Berita acara (template cetak) ----------
  Rep.printVerificationBA = function () {
    const today = U.fmtDate(new Date());
    U.printArea('berita-acara-verifikasi', `
      <div class="print-head">
        <div class="ph-org">${U.esc(window.SIREK_CONFIG.ORG)}</div>
        <div>BERITA ACARA SELEKSI ADMINISTRASI</div>
        <div class="print-title">BERITA ACARA VERIFIKASI BERKAS</div>
        <div>Nomor: BA/VER/…/…/${new Date().getFullYear()} (diisi panitia)</div>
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

  // ---------- Admin: berita acara ----------
  Rep.beritaAcara = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, ba] = await Promise.all([DB.listPeriodsAll(), DB.listBeritaAcara(null)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Administrasi', 'Berita Acara & Dokumentasi'])}
      <div class="card"><h2>Berita Acara</h2>
      ${ba.length ? UI.table([
        { label: 'Nomor', render: r => `<code>${U.esc(r.code)}</code>` },
        { label: 'Judul', render: r => `<b>${U.esc(r.title)}</b><br><small class="muted">${U.esc(r.stage_code || '')} · ${U.esc(r.kind)}</small>` },
        { label: 'Berkas', render: r => r.object_key ? '<span class="badge teal">di R2</span>' : '<span class="badge gray">metadata</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `<button class="btn small danger" data-rm="${U.esc(r.id)}">Hapus</button>` },
      ], ba) : UI.empty('Belum ada berita acara')}
      <h3>Daftarkan Berita Acara</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('ba-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Tahap', UI.select('ba-stage', [['administrasi', 'Administrasi'], ['cbt', 'CBT'], ['skill', 'Tes skill'], ['wawancara', 'Wawancara'], ['kesehatan', 'Tes kesehatan'], ['rekapitulasi', 'Rekapitulasi'], ['hasil_akhir', 'Hasil akhir']].map(([v, l]) => ({ value: v, label: l }))))}
        ${UI.field('Nomor', UI.input('ba-code', '', 'text', 'placeholder="BA/CBT/001/2026"'))}
        ${UI.field('Judul', UI.input('ba-title'))}
        ${UI.field('Jenis', UI.select('ba-kind', [['berita_acara', 'Berita Acara'], ['daftar_hadir', 'Daftar Hadir'], ['daftar_penguji', 'Daftar Penguji'], ['dokumentasi', 'Dokumentasi']].map(([v, l]) => ({ value: v, label: l }))))}
      </div>
      <div class="btn-row" style="margin-top:.6rem">
        <button class="btn primary" id="btn-add-ba">Daftarkan</button>
        <button class="btn ghost" id="btn-print-ba">Cetak Template Berita Acara</button>
      </div></div>`;
    c.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Hapus metadata berita acara ini?', async () => {
        try { await DB.removeBeritaAcara(b.dataset.rm); Rep.beritaAcara(c); }
        catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Hapus')));
    document.getElementById('btn-add-ba').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.saveBeritaAcara(null, {
          period_id: E('ba-period').value, stage_code: E('ba-stage').value,
          code: E('ba-code').value.trim(), title: E('ba-title').value.trim(), kind: E('ba-kind').value,
        });
        await DB.logActivity('buat_berita_acara', 'berita_acara');
        UI.toast('Berita acara didaftarkan.'); Rep.beritaAcara(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
    document.getElementById('btn-print-ba').addEventListener('click', () => Rep.printVerificationBA());
  };

  // ---------- Admin: laporan & ekspor ----------
  Rep.admin = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, units] = await Promise.all([DB.listPeriodsAll(), DB.listUnits()]);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Laporan & Ekspor'])}
      <div class="card"><h2>Laporan & Ekspor Data</h2>
      <p class="muted">Laporan dapat difilter per periode dan unit; ekspor CSV, Excel, atau cetak PDF.</p>
      <div class="filters">
        ${UI.field('Periode', UI.select('r-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Unit', UI.select('r-unit', [{ value: '', label: 'Semua unit' }, ...units.map(u => ({ value: u.id, label: u.name }))]))}
      </div>
      <h3>Jenis Laporan</h3>
      <div class="grid cols-3">
        ${[
          ['rekap_pendaftaran', 'Rekap Pendaftaran'], ['daftar_pelamar', 'Daftar Pelamar'],
          ['rekap_verifikasi', 'Rekap Verifikasi Berkas'], ['ms_tms', 'Daftar MS/TMS'],
          ['rekap_cbt', 'Rekap Peserta & Hasil CBT'], ['rekap_skill', 'Rekap Tes Skill'],
          ['rekap_wawancara', 'Rekap Wawancara'], ['rekap_kesehatan', 'Rekap Tes Kesehatan'],
          ['nilai_akhir', 'Rekap Nilai Akhir'], ['ranking', 'Ranking Peserta'],
          ['penetapan', 'Penetapan Hasil Akhir'], ['statistik', 'Statistik Rekrutmen'],
        ].map(([k, l]) => `<div class="stat-card"><div class="sc-label">${l}</div>
          <div class="btn-row"><button class="btn small teal" data-rep="${k}">CSV</button>
          <button class="btn small ghost" data-repx="${k}">Excel</button></div></div>`).join('')}
      </div></div>`;
    const buildRows = async (kind) => {
      const periodId = document.getElementById('r-period').value;
      const unitId = document.getElementById('r-unit').value;
      const cols = [{ key: 'nama', label: 'Nama' }, { key: 'nik', label: 'NIK' }, { key: 'formasi', label: 'Formasi' },
        { key: 'unit', label: 'Unit' }, { key: 'status', label: 'Status' }];
      if (['rekap_pendaftaran', 'daftar_pelamar', 'rekap_verifikasi', 'ms_tms'].includes(kind)) {
        const all = [];
        for (let pg = 1; pg <= 30; pg++) {
          const r = await DB.listApplications({ periodId, unitId }, pg);
          all.push(...r.rows);
          if (all.length >= r.count) break;
        }
        const flat = all.map(r => ({
          nama: r.applicants?.full_name, nik: r.applicants?.nik, formasi: r.job_vacancies?.formation_name,
          unit: r.job_vacancies?.healthcare_units?.name, status: r.status,
          verif: r.verification_results?.status || 'menunggu',
        }));
        if (kind === 'rekap_verifikasi') return { cols: [...cols, { key: 'verif', label: 'Verifikasi' }], rows: flat };
        if (kind === 'ms_tms') return { cols: [...cols, { key: 'verif', label: 'Verifikasi' }], rows: flat.filter(x => ['ms', 'tms'].includes(x.verif)) };
        return { cols, rows: flat };
      }
      // statistik & ringkasan tahap lain
      const stats = await DB.adminStats(periodId || null);
      return {
        cols: [{ key: 'k', label: 'Indikator' }, { key: 'v', label: 'Nilai' }],
        rows: [
          { k: 'Total pelamar', v: stats.applicants }, { k: 'Total pengajuan', v: stats.applications },
          ...Object.entries(stats.byStatus).map(([k, v]) => ({ k: 'Status: ' + (U.STATUS[k]?.label || k), v })),
          ...Object.entries(stats.byUnit).map(([k, v]) => ({ k: 'Unit: ' + k, v })),
          ...Object.entries(stats.byProfession).map(([k, v]) => ({ k: 'Profesi: ' + k, v })),
          { k: 'Dokumen diunggah', v: stats.documents }, { k: 'Total ukuran dokumen', v: U.fmtBytes(stats.storageBytes) },
        ],
      };
    };
    const doExport = async (kind, fmt) => {
      try {
        const { cols, rows } = await buildRows(kind);
        if (fmt === 'csv') U.exportCSV('laporan-' + kind, rows, cols);
        else U.exportXLS('laporan-' + kind, rows, cols, kind);
        UI.toast('Laporan diunduh.');
      } catch (e) { UI.err(U.friendlyError(e)); }
    };
    c.querySelectorAll('[data-rep]').forEach(b => b.addEventListener('click', () => doExport(b.dataset.rep, 'csv')));
    c.querySelectorAll('[data-repx]').forEach(b => b.addEventListener('click', () => doExport(b.dataset.repx, 'xls')));
  };

  // ---------- Operator: rekap unit ----------
  Rep.unitRekap = async function (c) {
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
    const cols = [
      { key: 'nama', label: 'Nama' }, { key: 'nik', label: 'NIK' }, { key: 'formasi', label: 'Formasi' },
      { key: 'unit', label: 'Unit' }, { key: 'status', label: 'Status' }, { key: 'verif', label: 'Verifikasi' },
    ];
    const flat = rows.map(r => ({
      nama: r.applicants?.full_name, nik: r.applicants?.nik, formasi: r.job_vacancies?.formation_name,
      unit: r.job_vacancies?.healthcare_units?.name, status: r.status,
      verif: r.verification_results?.status || '-',
    }));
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
        <button class="btn small ghost" id="btn-x">${U.icon('download', 14)} Ekspor Excel</button>
        <button class="btn small ghost" id="btn-c">Ekspor CSV</button>
        <button class="btn small ghost" id="btn-p">Cetak PDF</button>
      </div></div>`;
    document.getElementById('btn-x').addEventListener('click', () => U.exportXLS('rekap-unit', flat, cols, 'Rekap Unit'));
    document.getElementById('btn-c').addEventListener('click', () => U.exportCSV('rekap-unit', flat, cols));
    document.getElementById('btn-p').addEventListener('click', () => {
      U.printArea('rekap-unit', `<div class="print-head"><div class="ph-org">${U.esc(window.SIREK_CONFIG.ORG)}</div>
        <div class="print-title">REKAPITULASI LAMARAN — ${U.esc(p?.name || '')}</div></div>
        <table class="data"><thead><tr>${cols.map(cc => `<th>${cc.label}</th>`).join('')}</tr></thead>
        <tbody>${flat.map(r => `<tr>${cols.map(cc => `<td>${U.esc(r[cc.key])}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    });
  };

  Rep.unitLaporan = function (c) {
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Laporan Unit'])}
      <div class="card"><h2>Laporan & Ekspor</h2>
        <p>Laporan unit dapat diunduh pada menu Rekap Hasil Unit (CSV/Excel/PDF). Laporan menyeluruh lintas unit
        dikelola superadmin pada menu Laporan &amp; Ekspor.</p>
        <a class="btn primary" href="#/rec/rekap">Buka Rekap Hasil Unit</a>
      </div>`;
  };

  Rep.register = function (R) {
    R.add('admin/laporan', Rep.admin);
    R.add('admin/berita-acara', Rep.beritaAcara);
    R.add('rec/rekap', Rep.unitRekap);
    R.add('rec/laporan', Rep.unitLaporan);
  };

  window.Views = window.Views || {};
  window.Views.Reports = Rep;
})();
