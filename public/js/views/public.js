// ============================================================
// SIREK — Modul halaman publik (tanpa login) + Login & Registrasi
// ============================================================
(function () {
  const U = window.U, UI = window.UI;
  const CFG = window.SIREK_CONFIG;

  const Public = {};

  // ---------- Beranda ----------
  Public.beranda = async function (c) {
    if (window.DB.user && (window.DB.isApplicant() || window.DB.isRecruiter() || window.DB.isAdmin())) { window.Router.go(window.Auth.myRoleHome()); return; }
    c.innerHTML = UI.loading();
    const [periods, anns] = await Promise.all([
      DB.listPeriodsPublic().catch(() => []), DB.listAnnouncements().catch(() => []),
    ]);
    const open = periods.find(p => p.status === 'dibuka');
    c.innerHTML = `
      <section class="hero">
        <h1>Platform Rekrutmen Tenaga Kesehatan<br>Kabupaten Kutai Kartanegara</h1>
        <p>SIREK menyatukan seluruh proses seleksi: pengumuman formasi, pendaftaran, verifikasi administrasi,
        uji kompetensi (CBT), tes skill, wawancara, tes kesehatan, hingga pengumuman hasil akhir — transparan dan terekam audit.</p>
        <div class="btn-row">
          ${open ? `<a class="btn teal" href="#/lowongan">Lihat Lowongan Dibuka</a>
            <a class="btn ghost" href="#/panduan" style="color:#fff;border-color:rgba(255,255,255,.4)">Panduan Pendaftaran</a>` :
          `<a class="btn teal" href="#/periode">Lihat Periode Rekrutmen</a>
           <a class="btn ghost" href="#/informasi" style="color:#fff;border-color:rgba(255,255,255,.4)">Informasi Rekrutmen</a>`}
        </div>
      </section>
      <div class="container">
        <div class="grid cols-3">
          ${UI.statCard('Periode Aktif', open ? 'Dibuka' : periods.length ? periods.length + ' periode' : '-', open ? U.esc(open.name) : 'Pantau halaman periode', 'accent-teal')}
          ${UI.statCard('Batas Waktu Pendaftaran', open ? U.fmtDate(open.close_at) : '-', open ? 'Pastikan berkas lengkap sebelum tanggal tersebut' : '', 'accent-navy')}
          ${UI.statCard('Pengumuman Terbaru', (anns[0]?.title || '-').slice(0, 40), anns[0] ? U.fmtDate(anns[0].published_at) : '', 'accent-ok')}
        </div>
        <div class="card">
          <h2>Alur Seleksi SIREK</h2>
          <div class="grid cols-5">
            ${['Pendaftaran & Dokumen', 'Verifikasi Administrasi', 'Uji Kompetensi (CBT)', 'Tes Skill & Wawancara', 'Tes Kesehatan & Hasil Akhir'].map((t, i) =>
              `<div class="stat-card"><div class="sc-label">Tahap ${i + 1}</div><div style="font-weight:700">${t}</div></div>`).join('')}
          </div>
        </div>
        <div class="card">
          <h2>Pengumuman Terbaru</h2>
          ${anns.length ? anns.slice(0, 3).map(a => `
            <div class="doc-item"><div class="d-info">
              <b>${U.esc(a.title)}</b>
              <div class="muted" style="font-size:.85rem">${U.esc((a.body || '').slice(0, 180))}${(a.body || '').length > 180 ? '…' : ''}</div>
              <div class="muted" style="font-size:.74rem">${U.fmtDateTime(a.published_at)}</div>
            </div></div>`).join('') + '<a href="#/pengumuman">Semua pengumuman →</a>' : UI.empty('Belum ada pengumuman')}
        </div>
      </div>`;
  };

  // ---------- Profil SIREK ----------
  Public.profilSirek = function (c) {
    c.innerHTML = `<div class="container">
      ${UI.breadcrumb(['Beranda', 'Profil SIREK'])}
      <div class="card"><h1>Profil SIREK</h1>
        <p><b>SIREK — Sistem Rekrutmen Kesehatan</b> adalah platform digital milik ${U.esc(CFG.ORG)} yang digunakan untuk mengelola
        rekrutmen tenaga medis dan tenaga kesehatan secara komputerisasi dari awal hingga akhir. SIREK menggantikan proses
        manual yang rawan kelalaian menjadi alur kerja digital yang terekam, teraudit, dan dapat dipantau peserta.</p>
        <p>Melalui SIREK, pelamar mendaftar dan mengunggah dokumen persyaratan secara daring, tim rekrutmen memverifikasi
        berkas dengan checklist yang baku, uji kompetensi diselenggarakan melalui Computer Based Test (CBT) dengan
        penilaian otomatis, dan nilai akhir dihitung dengan bobot yang ditetapkan resmi sebelum pengumuman diterbitkan.</p>
        <h3>Prinsip SIREK</h3>
        <p>1. <b>Transparan</b> — pelamar dapat memantau status setiap tahapan dan menerima notifikasi perubahan status.</p>
        <p>2. <b>Terekam audit</b> — setiap perubahan data penting (verifikasi, nilai, keputusan) tercatat dengan pengguna, waktu, serta nilai sebelum dan sesudah perubahan.</p>
        <p>3. <b>Adil</b> — pemeringkatan mengikuti bobot resmi dan aturan tie-break yang sama untuk semua formasi.</p>
        <p>4. <b>Aman</b> — dokumen disimpan pada penyimpanan objek privat, akses data dibatasi per peran dan unit kerja, dan data kesehatan hanya dapat diakses pihak berwenang.</p>
      </div></div>`;
  };

  // ---------- Informasi Rekrutmen ----------
  Public.informasi = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsPublic().catch(() => []);
    c.innerHTML = `<div class="container">
      ${UI.breadcrumb(['Beranda', 'Informasi Rekrutmen'])}
      <div class="card"><h1>Informasi Rekrutmen</h1>
        <p>Rekrutmen tenaga kesehatan di lingkungan ${U.esc(CFG.ORG)} diselenggarakan melalui periode terjadwal.
        Setiap periode memiliki unit kerja tujuan, formasi dan profesi yang dibutuhkan, jumlah kebutuhan,
        persyaratan khusus per formasi, jadwal seleksi per tahap, serta pengumuman hasil yang diterbitkan melalui halaman ini.</p>
        <h3>Periode yang tersedia saat ini</h3>
        ${periods.length ? periods.map(p => `
          <div class="doc-item"><div class="d-info">
            <b>${U.esc(p.name)} — ${p.year}</b> ${U.st(p.status)}
            <div class="muted">Pendaftaran: ${U.fmtDateTime(p.open_at)} s.d. ${U.fmtDateTime(p.close_at)}</div>
          </div><a class="btn small ghost" href="#/lowongan/${U.esc(p.id)}">Lihat lowongan</a></div>`).join('') :
          UI.empty('Belum ada periode yang diterbitkan')}
        <h3>Lingkup tenaga yang direkrut</h3>
        <p>Formasi meliputi tenaga medis (dokter umum, dokter gigi), tenaga keperawatan dan kebidanan, tenaga gizi,
        farmasi, sanitasi, teknologi laboratorium medik, serta tenaga kesehatan masyarakat sesuai kebutuhan unit kerja.
        Ketentuan kualifikasi dan persyaratan dokumen mengikuti halaman detail masing-masing lowongan.</p>
      </div></div>`;
  };

  // ---------- Periode Pendaftaran ----------
  Public.periode = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsPublic().catch(() => []);
    c.innerHTML = `<div class="container">
      ${UI.breadcrumb(['Beranda', 'Periode Pendaftaran'])}
      <div class="card"><h1>Periode Pendaftaran</h1>
      ${periods.length ? UI.table([
        { label: 'Periode', render: r => `<b>${U.esc(r.name)}</b><br><small class="muted">${r.year}</small>` },
        { label: 'Pendaftaran', render: r => `${U.fmtDateTime(r.open_at)}<br><small class="muted">s.d. ${U.fmtDateTime(r.close_at)}</small>` },
        { label: 'Status', render: r => U.st(r.status) },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small teal" href="#/lowongan/${U.esc(r.id)}">Lowongan</a>` },
      ], periods) : UI.empty('Belum ada periode diterbitkan')}</div></div>`;
  };

  // ---------- Lowongan ----------
  Public.lowongan = async function (c, params) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsPublic().catch(() => []);
    const periodId = params.period || (periods.find(p => p.status === 'dibuka') || periods[0] || {}).id;
    const vacancies = await DB.listVacancies(periodId).catch(() => []);
    const period = periods.find(p => p.id === periodId);
    c.innerHTML = `<div class="container">
      ${UI.breadcrumb(['Beranda', 'Lowongan'])}
      <div class="card">
        <h1>Daftar Lowongan ${period ? '— ' + U.esc(period.name) : ''}</h1>
        ${period ? `<p class="muted">Status periode: ${U.st(period.status)} · Pendaftaran ${U.fmtDateTime(period.open_at)} s.d. ${U.fmtDateTime(period.close_at)}</p>` : ''}
        ${vacancies.length ? UI.table([
          { label: 'Formasi', render: r => `<b>${U.esc(r.formation_name)}</b><br><small class="muted">${U.esc(r.healthcare_professions?.name || '')}</small>` },
          { label: 'Unit Kerja', render: r => U.esc(r.healthcare_units?.name || '') },
          { label: 'Kebutuhan', render: r => `<span class="badge teal">${r.quota} kuota${r.reserve_quota ? ' + ' + r.reserve_quota + ' cadangan' : ''}</span>` },
          { label: 'Kualifikasi', render: r => `<small>${U.esc((r.qualification || '').slice(0, 90))}…</small>` },
          { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small ghost" href="#/lowongan-detail/${U.esc(r.id)}">Detail</a>` },
        ], vacancies) : UI.empty('Belum ada lowongan pada periode ini')}
      </div></div>`;
  };

  Public.lowonganDetail = async function (c, params) {
    c.innerHTML = UI.loading();
    const v = await DB.getVacancy(params.id).catch(() => null);
    if (!v) { c.innerHTML = `<div class="container"><div class="card">${UI.errorBox('Lowongan tidak ditemukan.')}</div></div>`; return; }
    const reqs = await DB.getRequirements(params.id).catch(() => []);
    c.innerHTML = `<div class="container">
      ${UI.breadcrumb(['Beranda', 'Lowongan', v.formation_name])}
      <div class="card"><h1>${U.esc(v.formation_name)}</h1>
        <p><span class="badge teal">${U.esc(v.healthcare_professions?.name || '')}</span>
        <span class="badge info">${U.esc(v.healthcare_units?.name || '')}</span>
        <span class="badge gray">${v.quota} kuota${v.reserve_quota ? ' + ' + v.reserve_quota + ' cadangan' : ''}</span>
        ${U.st(v.status)}</p>
        <h3>Deskripsi Tugas</h3><p>${U.esc(v.job_desc || '-')}</p>
        <h3>Kualifikasi</h3><p>${U.esc(v.qualification || '-')}</p>
        <h3>Persyaratan Khusus</h3>
        ${reqs.length ? reqs.map(r => `<div class="doc-item"><div class="d-info">
          <b>${U.esc(r.requirement_type)}</b> ${r.is_mandatory ? '<span class="badge danger">Wajib</span>' : '<span class="badge gray">Tambahan</span>'}
          <div>${U.esc(r.description)}</div></div></div>`).join('') : '<p class="muted">Tidak ada persyaratan khusus tambahan.</p>'}
        ${v.status === 'aktif' && DB.user && DB.isApplicant() ?
          `<div class="btn-row"><button class="btn teal" id="btn-apply">Ajukan Lamaran</button></div>
           <p class="hint muted">Lamaran dibuat sebagai draft — lengkapi dokumen lalu kirim sebelum periode ditutup.</p>` :
          !DB.user ? '<p class="muted">Silakan <a href="#/login">masuk</a> sebagai pelamar untuk mengajukan lamaran.</p>' : ''}
      </div></div>`;
    const btn = document.getElementById('btn-apply');
    if (btn) btn.addEventListener('click', async () => {
      try {
        const app = await DB.createApplication(v.id);
        UI.toast('Lamaran draft dibuat. Lanjutkan melengkapi profil dan dokumen.');
        await DB.logActivity('buat_lamaran', 'job_vacancies', v.id);
        Router.go('app/lamaran/' + app.id);
      } catch (e) { UI.err(e.message); }
    });
  };

  // ---------- Persyaratan ----------
  Public.persyaratan = async function (c) {
    c.innerHTML = UI.loading();
    const docTypes = await DB.listDocumentTypes().catch(() => []);
    c.innerHTML = `<div class="container">
      ${UI.breadcrumb(['Beranda', 'Persyaratan'])}
      <div class="card"><h1>Persyaratan Rekrutmen</h1>
        <p>Seluruh dokumen diunggah melalui sistem dalam format PDF/JPG/PNG sesuai jenis dokumen. Berkas yang tidak jelas,
        terpotong, atau tidak sesuai isi akan dikembalikan dengan catatan perbaikan oleh verifikator.</p>
        <h3>Jenis dokumen yang digunakan SIREK</h3>
        ${UI.table([
          { label: 'Kode', render: r => `<code>${U.esc(r.code)}</code>` },
          { label: 'Dokumen', render: r => U.esc(r.name) },
          { label: 'Batas Ukuran', render: r => U.fmtBytes((r.max_size_mb || 5) * 1048576) },
          { label: 'Wajib Default', render: r => r.is_mandatory_default ? '<span class="badge danger">Wajib</span>' : '<span class="badge gray">Sesuai lowongan</span>' },
        ], docTypes)}
        <h3>Umum untuk semua formasi</h3>
        <p>Identitas diri (NIK aktif sesuai KTP), alamat dan kontak yang dapat dihubungi, pendidikan terakhir beserta ijazah,
        STR/sertifikat kompetensi bila dipersyaratkan profesi, serta pengalaman kerja bila diutamakan oleh formasi.
        Selalu periksa halaman detail lowongan untuk persyaratan khusus formasi.</p>
      </div></div>`;
  };

  // ---------- Jadwal ----------
  Public.jadwal = async function (c) {
    c.innerHTML = UI.loading();
    const scheds = await DB.listSchedulesPublic().catch(() => []);
    const stageLabel = { administrasi: 'Seleksi Administrasi', cbt: 'Uji Kompetensi (CBT)', skill: 'Tes Skill', wawancara: 'Wawancara', kesehatan: 'Tes Kesehatan' };
    c.innerHTML = `<div class="container">
      ${UI.breadcrumb(['Beranda', 'Jadwal Seleksi'])}
      <div class="card"><h1>Jadwal Seleksi</h1>
      ${scheds.length ? UI.table([
        { label: 'Tahap', render: r => `<span class="badge info">${U.esc(stageLabel[r.selection_stages?.code || r.stage] || r.stage)}</span>` },
        { label: 'Kegiatan', render: r => `<b>${U.esc(r.title)}</b>` },
        { label: 'Waktu', render: r => `${U.fmtDateTime(r.start_at)}<br><small class="muted">s.d. ${U.fmtDateTime(r.end_at)}</small>` },
        { label: 'Lokasi', render: r => U.esc(r.location || '-') },
      ], scheds) : UI.empty('Belum ada jadwal yang diterbitkan')}
      <p class="muted">Jadwal spesifik per peserta diberitahukan melalui notifikasi dan dashboard pelamar.</p></div></div>`;
  };

  // ---------- Pengumuman ----------
  Public.pengumuman = async function (c) {
    c.innerHTML = UI.loading();
    const anns = await DB.listAnnouncements().catch(() => []);
    c.innerHTML = `<div class="container">
      ${UI.breadcrumb(['Beranda', 'Pengumuman'])}
      <div class="card"><h1>Pengumuman</h1>
      ${anns.length ? anns.map(a => `<div class="doc-item"><div class="d-info">
        <b>${U.esc(a.title)}</b> <span class="muted" style="font-size:.76rem">${U.fmtDateTime(a.published_at)}</span>
        <div style="margin-top:.3rem">${U.esc(a.body)}</div></div></div>`).join('') :
      UI.empty('Belum ada pengumuman diterbitkan')}</div></div>`;
  };

  // ---------- Panduan ----------
  Public.panduan = function (c) {
    c.innerHTML = `<div class="container">
      ${UI.breadcrumb(['Beranda', 'Panduan'])}
      <div class="card"><h1>Panduan Pendaftaran</h1>
        <h3>Langkah 1 — Membuat akun</h3>
        <p>Pilih menu <a href="#/registrasi">Registrasi</a>, isi email aktif dan kata sandi (minimal 8 karakter),
        lalu konfirmasi. Gunakan satu akun dengan identitas Anda sendiri; satu NIK hanya boleh dimiliki satu akun.</p>
        <h3>Langkah 2 — Melengkapi profil</h3>
        <p>Isi identitas (NIK, tempat/tanggal lahir, jenis kelamin, alamat, kontak), riwayat pendidikan, pengalaman kerja,
        serta STR/sertifikasi kompetensi pada menu <b>Profil &amp; Identitas</b>. Data ini dipakai pada verifikasi berkas.</p>
        <h3>Langkah 3 — Memilih lowongan</h3>
        <p>Pada menu <b>Lowongan &amp; Daftar</b>, pilih formasi sesuai kualifikasi. Sistem membuat lamaran berstatus draft.
        Satu NIK dapat mengajukan lebih dari satu formasi berbeda, namun tidak boleh dua kali pada formasi yang sama.</p>
        <h3>Langkah 4 — Mengunggah dokumen</h3>
        <p>Unggah seluruh dokumen persyaratan sesuai jenisnya (PDF/JPG/PNG, ukuran sesuai ketentuan). Periksa kembali
        setiap berkas, lalu kirim lamaran sebelum periode ditutup. Setelah dikirim, dokumen hanya dapat diunggah ulang
        bila verifikator meminta perbaikan.</p>
        <h3>Langkah 5 — Mengikuti seleksi</h3>
        <p>Pantau dashboard untuk status verifikasi, jadwal CBT, tes skill, wawancara, dan tes kesehatan. Pada CBT,
        masukkan token ujian yang diberikan, jawab sebelum waktu habis — jawaban tersimpan otomatis ke server.
        Hasil setiap tahapan diumumkan melalui notifikasi dan halaman hasil.</p>
        <h3>Hal yang perlu diperhatikan</h3>
        <p>• Jangan berbagi akun — perubahan nilai dan dokumen terekam audit.<br>
        • Unggah dokumen asli yang terbaca jelas.<br>
        • NIK, nama, dan tanggal lahir harus konsisten dengan dokumen resmi.<br>
        • Peserta yang dinyatakan TMS administrasi tidak dapat melanjutkan ke tahap berikutnya kecuali ada
        keputusan pembukaan kembali resmi dari panitia.</p>
      </div></div>`;
  };

  // ---------- Login ----------
  Public.login = function (c) {
    if (DB.user) { Router.go(Auth.myRoleHome()); return; }
    const demo = DB.mode === 'demo';
    c.innerHTML = `<div class="auth-wrap">
      <div class="auth-card">
        <div class="a-logo"><div class="b1">SIREK</div><div class="b2">${U.esc(CFG.ORG)}</div></div>
        <h2>Masuk</h2>
        <div class="form-grid" style="grid-template-columns:1fr">
          ${UI.field('Email', UI.input('lg-email', '', 'email', 'autocomplete="email"'))}
          ${UI.field('Kata Sandi', UI.input('lg-pass', '', 'password', 'autocomplete="current-password"'))}
        </div>
        <div class="btn-row" style="margin-top:1rem">
          <button class="btn primary" id="btn-login" style="flex:1">Masuk</button>
        </div>
        <div class="auth-switch">Belum punya akun? <a href="#/registrasi">Registrasi di sini</a> ·
          <a href="#" id="btn-forgot">Lupa kata sandi?</a></div>
        ${demo ? `<hr><p class="muted" style="font-size:.82rem">Mode demo — pilih salah satu akun contoh:</p>
        <div class="btn-row">
          <button class="btn small teal" data-demo="pelamar.demo@sirek.local">Masuk Pelamar</button>
          <button class="btn small teal" data-demo="verifikator.demo@sirek.local">Masuk Tim Rekrutmen</button>
          <button class="btn small teal" data-demo="superadmin.demo@sirek.local">Masuk Superadmin</button>
        </div>` : ''}
      </div></div>`;
    const doLogin = async (email, pass) => {
      try {
        await DB.signIn(email, pass);
        await Auth.restore();
        await DB.logActivity('login', 'auth', DB.user?.uid);
        App.render();
        Router.go(Auth.myRoleHome());
        UI.toast('Selamat datang, ' + Auth.fullName());
      } catch (e) { UI.err(e.message); }
    };
    document.getElementById('btn-login').addEventListener('click', () =>
      doLogin(document.getElementById('lg-email').value.trim(), document.getElementById('lg-pass').value));
    document.querySelectorAll('[data-demo]').forEach(b =>
      b.addEventListener('click', () => doLogin(b.dataset.demo, 'demo')));
    document.getElementById('btn-forgot').addEventListener('click', async (e) => {
      e.preventDefault();
      const email = document.getElementById('lg-email').value.trim();
      if (!email) return UI.err('Isi email Anda terlebih dahulu pada kolom email.');
      try { await DB.resetPassword(email); UI.toast('Tautan reset kata sandi dikirim ke email Anda.'); }
      catch (err) { UI.err(err.message); }
    });
  };

  // ---------- Registrasi ----------
  Public.registrasi = function (c) {
    if (DB.user) { Router.go(Auth.myRoleHome()); return; }
    if (DB.mode === 'demo') {
      c.innerHTML = `<div class="auth-wrap"><div class="auth-card">
        <h2>Registrasi</h2>
        <p class="muted">Mode demo tidak membuat akun baru. Gunakan tombol akun demo pada halaman <a href="#/login">Masuk</a>,
        atau aktifkan kredensial Supabase (lihat docs/DEPLOYMENT.md) untuk registrasi nyata.</p></div></div>`;
      return;
    }
    c.innerHTML = `<div class="auth-wrap">
      <div class="auth-card">
        <div class="a-logo"><div class="b1">SIREK</div><div class="b2">${U.esc(CFG.ORG)}</div></div>
        <h2>Registrasi Pelamar</h2>
        <div class="form-grid" style="grid-template-columns:1fr">
          ${UI.field('Nama Lengkap', UI.input('rg-name', '', 'text'))}
          ${UI.field('Email Aktif', UI.input('rg-email', '', 'email'))}
          ${UI.field('Kata Sandi', UI.input('rg-pass', '', 'password'), 'Minimal 8 karakter')}
          ${UI.field('Ulangi Kata Sandi', UI.input('rg-pass2', '', 'password'))}
        </div>
        <div class="btn-row" style="margin-top:1rem">
          <button class="btn teal" id="btn-reg" style="flex:1">Buat Akun</button>
        </div>
        <div class="auth-switch">Sudah punya akun? <a href="#/login">Masuk</a></div>
      </div></div>`;
    document.getElementById('btn-reg').addEventListener('click', async () => {
      const name = document.getElementById('rg-name').value.trim();
      const email = document.getElementById('rg-email').value.trim();
      const p1 = document.getElementById('rg-pass').value;
      const p2 = document.getElementById('rg-pass2').value;
      if (!name || !email) return UI.err('Nama dan email wajib diisi.');
      if (p1.length < 8) return UI.err('Kata sandi minimal 8 karakter.');
      if (p1 !== p2) return UI.err('Ulangi kata sandi tidak sama.');
      try {
        await DB.signUp(email, p1, name);
        UI.toast('Registrasi berhasil. Periksa email untuk verifikasi bila diminta, lalu masuk.');
        Router.go('login');
      } catch (e) { UI.err(e.message); }
    });
  };

  Public.register = function (R) {
    R.add('beranda', Public.beranda);
    R.add('informasi', Public.informasi);
    R.add('periode', Public.periode);
    R.add('lowongan', Public.lowongan);
    R.add('lowongan/:period', Public.lowongan);
    R.add('lowongan-detail/:id', Public.lowonganDetail);
    R.add('persyaratan', Public.persyaratan);
    R.add('jadwal', Public.jadwal);
    R.add('pengumuman', Public.pengumuman);
    R.add('panduan', Public.panduan);
    R.add('profil-sirek', Public.profilSirek);
    R.add('login', Public.login);
    R.add('registrasi', Public.registrasi);
  };

  window.Views = window.Views || {};
  window.Views.Public = Public;
})();
