// ============================================================
// SIREK v2 — app.js: router hash internal (satu index.html),
// shell layout (publik / dashboard per peran), layar penyiapan,
// boot & registrasi seluruh modul.
// ============================================================
(function () {
  const U = window.U, UI = window.UI;
  const CFG = window.SIREK_CONFIG;

  // ---------- Router hash ----------
  const Router = { routes: [], fallback: null };
  Router.add = function (pattern, handler) {
    const keys = [];
    const rx = pattern.split('/').map(seg => {
      if (seg.startsWith(':')) { keys.push(seg.slice(1)); return '([^/]+)'; }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('/');
    Router.routes.push({ rx: new RegExp('^' + rx + '$'), keys, handler });
  };
  Router.fallbackRoute = function (fn) { Router.fallback = fn; };
  Router.current = function () {
    const h = (location.hash || '#/').replace(/^#/, '').replace(/^\/+|\/+$/g, '');
    return h || '';
  };
  Router.go = function (path) { location.hash = '#/' + path.replace(/^\/+/, ''); };
  Router.resolve = async function (container) {
    const path = Router.current();
    // guard peran berdasarkan prefiks route
    const guard = (roles) => {
      const chk = Auth.requireRole(roles);
      if (chk === true) return true;
      container.innerHTML = `<div class="card"><h2>${chk === 'login' ? 'Silakan masuk' : 'Akses ditolak'}</h2>
        <p>${chk === 'login' ? 'Halaman ini memerlukan akun. ' : 'Halaman ini hanya untuk peran tertentu. '}
        <a href="#/login">Masuk</a> atau <a href="#/beranda">kembali ke beranda</a>.</p></div>`;
      return false;
    };
    if (path.startsWith('app/') || path.startsWith('cbt/') || path === 'app' || path === 'cbt') {
      if (!guard(['applicant', 'recruiter', 'superadmin'])) return;
    }
    if (path.startsWith('rec/') || path.startsWith('admin/')) {
      if (!guard(['recruiter', 'superadmin'])) return;
    }
    for (const r of Router.routes) {
      const m = path.match(r.rx);
      if (m) {
        const params = {};
        r.keys.forEach((k, i) => params[k] = decodeURIComponent(m[i + 1]));
        return r.handler(container, params);
      }
    }
    if (Router.fallback) return Router.fallback(container);
    container.innerHTML = '<div class="card">Halaman tidak ditemukan.</div>';
  };

  // Render ulang saat hash berubah (routing internal satu index.html)
  window.addEventListener('hashchange', () => {
    BT('hashchange:'+Router.current());
    const view = document.getElementById('view-root');
    if (view) Router.resolve(view);
    App.markActiveNav();
  });

  const BT=(m)=>{try{window.__BT=window.__BT||[];window.__BT.push(m);localStorage.setItem('sirek-bt',(window.__BT||[]).join('|'))}catch(e){}};
const App = {
    async boot() {
      BT('boot');
      await DB.init(); BT('init-done');
      if (!DB.isConfigured()) return App.renderSetup();
      // Registrasi seluruh route modul
      Views.Public.register(Router);
      Views.Dashboard.register(Router);
      Views.Applicant.register(Router);
      Views.Documents.register(Router);
      Views.Verification.register(Router);
      Views.Cbt.register(Router);
      Views.SkillTest.register(Router);
      Views.Interview.register(Router);
      Views.Medical.register(Router);
      Views.Results.register(Router);
      Views.Reports.register(Router);
      Views.Recruitment.register(Router);
      Views.Notifications.register(Router);
      Router.fallbackRoute(async (c) => {
        if (DB.user && (DB.isApplicant() || DB.isRecruiter() || DB.isAdmin())) {
          Router.go(Auth.myRoleHome()); return;
        }
        Router.go('beranda');
      });
      await Auth.restore(); BT('restore-done');
      App.render(); BT('render-done');
    },

    /** Layar penyiapan — bukan data dummy; memandu operator mengisi konfigurasi. */
    renderSetup() {
      document.getElementById('app').innerHTML = `
        <div class="boot-screen">
          <div class="boot-logo">SIREK</div>
          <div class="boot-sub">${U.esc(CFG.APP_LONG)}<br>${U.esc(CFG.ORG)}</div>
          <div class="setup-card">
            <h2>Penyiapan Konfigurasi</h2>
            <p>${DB.configError ? U.esc(DB.configError) : ''} Aplikasi belum terhubung ke database karena
            konfigurasi di <code>assets/js/config.js</code> masih berupa placeholder.</p>
            <ol>
              <li>Buat project Supabase, jalankan <code>database/schema.sql</code> → <code>policies.sql</code> → <code>seed.sql</code>.</li>
              <li>Salin <strong>Project URL</strong> dan <strong>anon/publishable key</strong> ke konfigurasi.</li>
              <li>Deploy Cloudflare Worker (folder <code>worker/</code>) dan salin URL-nya ke <code>WORKER_URL</code>.</li>
              <li>Untuk produksi: isi Environment Variables di Cloudflare Pages lalu deploy —
                  domain resmi <code>${U.esc(CFG.PROD_URL)}</code>.</li>
            </ol>
            <p class="muted">Panduan lengkap: <code>README.md</code> § Deployment dan <code>docs/DEPLOYMENT.md</code>.
            Aplikasi sengaja tidak menyediakan data contoh — seluruh data nyata hanya berasal dari database Supabase.</p>
          </div>
        </div>`;
    },

    /** Render ulang layout sesuai konteks sesi. */
    render() {
      BT('render');
      const root = document.getElementById('app');
      if (DB.user && (DB.isApplicant() || DB.isRecruiter() || DB.isAdmin())) {
        root.innerHTML = App.dashboardLayout();
        App.bindSidebar();
        Views.Notifications.refreshCount().catch(() => {});
      } else {
        root.innerHTML = App.publicLayout();
      }
      Router.resolve(document.getElementById('view-root')); BT('resolve-done');
      App.markActiveNav(); BT('nav-done');
    },

    publicLayout() {
      return `
      <div class="pub-nav no-print"><div class="inner">
        <a href="#/beranda" style="display:flex;align-items:center;gap:.6rem;font-weight:800;color:var(--navy)">
          <img src="assets/images/logo.svg" alt="Logo SIREK" width="34" height="34">
          <span>SIREK<br><small style="font-weight:400;color:var(--muted)">${U.esc(CFG.ORG)}</small></span>
        </a>
        <div class="links">
          <a href="#/beranda" data-nav="beranda">Beranda</a>
          <a href="#/informasi" data-nav="informasi">Informasi</a>
          <a href="#/periode" data-nav="periode">Periode</a>
          <a href="#/lowongan" data-nav="lowongan">Lowongan</a>
          <a href="#/persyaratan" data-nav="persyaratan">Persyaratan</a>
          <a href="#/jadwal" data-nav="jadwal">Jadwal</a>
          <a href="#/pengumuman" data-nav="pengumuman">Pengumuman</a>
          <a href="#/panduan" data-nav="panduan">Panduan</a>
          <a href="#/profil-sirek" data-nav="profil-sirek">Profil SIREK</a>
        </div>
        <div class="btn-row">
          ${DB.user ? '<a class="btn primary small" href="#/' + U.esc(Auth.myRoleHome()) + '">Dashboard Saya</a>' :
            '<a class="btn ghost small" href="#/login">Masuk</a><a class="btn teal small" href="#/registrasi">Daftar</a>'}
        </div>
      </div></div>
      <main id="view-root"></main>
      <footer class="pub-footer no-print"><div class="cols">
        <div><h4>SIREK</h4><p>${U.esc(CFG.APP_LONG)} — platform digital pengelolaan rekrutmen tenaga medis dan tenaga kesehatan ${U.esc(CFG.ORG)}.</p></div>
        <div><h4>Menu</h4><p><a href="#/informasi" style="color:#B9C7E2">Informasi Rekrutmen</a><br><a href="#/panduan" style="color:#B9C7E2">Panduan Pendaftaran</a><br><a href="#/pengumuman" style="color:#B9C7E2">Pengumuman</a></p></div>
        <div><h4>Kontak</h4><p>Sekretariat Rekrutmen<br>${U.esc(CFG.ORG)}<br>Jl. Gajah Mada, Tenggarong, Kutai Kartanegara<br>${U.esc(CFG.PROD_URL)}</p></div>
      </div></footer>`;
    },

    dashboardLayout() {
      const role = DB.isAdmin() ? 'Superadmin' : DB.isRecruiter() ? 'Tim Rekrutmen' : 'Pelamar';
      return `
      <div class="app-layout">
        <div class="sidebar no-print" id="sidebar">
          <div class="brand">
            <img src="assets/images/logo.svg" alt="SIREK">
            <div><div class="b1">SIREK</div><div class="b2">${U.esc(CFG.ORG)}</div></div>
          </div>
          <nav id="side-nav"></nav>
          <div class="sidebar-footer">
            <div><b>${U.esc(Auth.fullName())}</b></div>
            <div>${U.esc(role)}</div>
            <button class="btn ghost small" id="btn-logout" style="margin-top:.6rem;width:100%">${U.icon('logout', 14)} Keluar</button>
          </div>
        </div>
        <div class="main">
          <div class="topbar no-print">
            <button class="hamburger" id="btn-sidebar" aria-label="Menu"><span></span></button>
            <div class="title" id="page-title"></div>
            <div class="actions">
              <button class="btn ghost small" id="btn-notif" aria-label="Notifikasi">${U.icon('bell', 16)} <span id="notif-count" class="badge teal">0</span></button>
            </div>
          </div>
          <div id="view-root"></div>
        </div>
      </div>
      <div id="notif-panel" style="display:none"></div>`;
    },

    bindSidebar() {
      const nav = document.getElementById('side-nav');
      const sec = (title, links) => `<div class="nav-section">${U.esc(title)}</div>` +
        links.map(l => `<a href="#/${U.esc(l.path)}" data-nav="${U.esc(l.path)}">${U.esc(l.label)}${l.badgeId ? `<span class="nav-badge" id="${U.esc(l.badgeId)}" style="display:none">0</span>` : ''}</a>`).join('');

      let html = '';
      if (DB.isAdmin()) {
        html = sec('Ringkasan', [{ path: 'admin/dashboard', label: 'Dashboard' }, { path: 'admin/laporan', label: 'Laporan & Ekspor' }]) +
          sec('Manajemen Master', [
            { path: 'admin/periode', label: 'Periode Rekrutmen' },
            { path: 'admin/unit', label: 'Unit Kerja' },
            { path: 'admin/profesi', label: 'Profesi' },
            { path: 'admin/lowongan', label: 'Lowongan & Formasi' },
            { path: 'admin/persyaratan', label: 'Persyaratan & Dokumen' },
          ]) +
          sec('Pengguna', [
            { path: 'admin/pengguna', label: 'Pengguna & Peran' },
            { path: 'admin/penugasan', label: 'Penugasan Rekrutmen' },
          ]) +
          sec('Seleksi', [
            { path: 'admin/verifikasi', label: 'Verifikasi Berkas' },
            { path: 'admin/bank-soal', label: 'Bank Soal CBT' },
            { path: 'admin/sesi-cbt', label: 'Sesi Ujian CBT' },
            { path: 'admin/jadwal', label: 'Jadwal Seleksi' },
            { path: 'admin/penilaian-skill', label: 'Tes Skill' },
            { path: 'admin/penilaian-wawancara', label: 'Wawancara' },
            { path: 'admin/kesehatan', label: 'Tes Kesehatan' },
          ]) +
          sec('Hasil Akhir', [
            { path: 'admin/rekapitulasi', label: 'Rekap & Pemeringkatan' },
            { path: 'admin/keputusan', label: 'Penetapan & Pengumuman' },
            { path: 'admin/sanggahan', label: 'Sanggahan' },
          ]) +
          sec('Administrasi', [
            { path: 'admin/berita-acara', label: 'Berita Acara' },
            { path: 'admin/pengumuman', label: 'Kelola Pengumuman' },
            { path: 'admin/dokumen-r2', label: 'Monitoring Dokumen' },
            { path: 'admin/audit', label: 'Audit Log' },
            { path: 'admin/pengaturan', label: 'Pengaturan Sistem' },
          ]);
      } else if (DB.isRecruiter()) {
        html = sec('Tugas Saya', [{ path: 'rec/dashboard', label: 'Dashboard Unit' }, { path: 'rec/verifikasi', label: 'Verifikasi Berkas' }]) +
          sec('Penilaian', [
            { path: 'rec/penilaian-skill', label: 'Tes Skill' },
            { path: 'rec/penilaian-wawancara', label: 'Wawancara' },
            { path: 'rec/tes-kesehatan', label: 'Tes Kesehatan' },
          ]) +
          sec('Data & Laporan', [
            { path: 'rec/jadwal', label: 'Jadwal Seleksi' },
            { path: 'rec/rekap', label: 'Rekap Hasil Unit' },
            { path: 'rec/laporan', label: 'Laporan Unit' },
          ]);
      } else {
        html = sec('Pelamar', [
          { path: 'app/dashboard', label: 'Dashboard' },
          { path: 'app/profil', label: 'Profil & Identitas' },
          { path: 'app/lamaran', label: 'Lamaran Saya' },
          { path: 'app/lowongan', label: 'Lowongan & Daftar' },
          { path: 'app/jadwal', label: 'Jadwal Seleksi' },
          { path: 'app/hasil', label: 'Hasil Seleksi' },
          { path: 'app/notifikasi', label: 'Notifikasi' },
        ]);
      }
      nav.innerHTML = html;
      document.getElementById('btn-logout').addEventListener('click', () => UI.confirm('Keluar dari akun Anda?', () => Auth.logout(), 'Keluar'));
      document.getElementById('btn-sidebar').addEventListener('click', () => App.toggleSidebar());
      document.getElementById('btn-notif').addEventListener('click', () => Notifications.togglePanel());
    },

    toggleSidebar() {
      const sb = document.getElementById('sidebar');
      const bd = document.querySelector('.sidebar-backdrop');
      sb.classList.toggle('open');
      if (sb.classList.contains('open') && !bd) {
        const d = document.createElement('div');
        d.className = 'sidebar-backdrop';
        d.addEventListener('click', () => App.toggleSidebar());
        document.body.appendChild(d);
      } else if (bd) bd.remove();
    },

    markActiveNav() {
      const path = Router.current();
      document.querySelectorAll('[data-nav]').forEach(a => {
        const key = a.dataset.nav;
        a.classList.toggle('active', path === key || path.startsWith(key + '/'));
      });
      const title = document.getElementById('page-title');
      if (title) {
        const act = document.querySelector('#side-nav a.active');
        title.textContent = act ? act.textContent : '';
      }
    },
  };

  window.App = App;
  window.Router = Router;
})();
