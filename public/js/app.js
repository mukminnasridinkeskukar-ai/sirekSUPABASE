// ============================================================
// SIREK — Shell aplikasi: boot, layout (publik / dashboard), notifikasi
// ============================================================
(function () {
  const U = window.U, UI = window.UI;
  const CFG = window.SIREK_CONFIG;

  const App = {
    async boot() {
      try {
        await DB.init();
      } catch (e) {
        document.getElementById('app').innerHTML =
          `<div class="auth-wrap"><div class="auth-card"><h2>Gagal inisialisasi</h2>
           <p>${U.esc(e.message)}</p></div></div>`;
        return;
      }
      // Registrasi seluruh route modul
      Views.Public.register(Router);
      Views.Applicant.register(Router);
      Views.Cbt.register(Router);
      Views.Recruiter.register(Router);
      Views.Admin.register(Router);
      Router.fallbackRoute(async (c) => {
        if (DB.user && (DB.isApplicant() || DB.isRecruiter() || DB.isAdmin())) {
          Router.go(Auth.myRoleHome()); return;
        }
        Router.go('beranda');
      });
      await Auth.restore();
      App.render();
    },

    /** Render ulang layout utama sesuai konteks sesi */
    render() {
      const root = document.getElementById('app');
      if (DB.user && (DB.isApplicant() || DB.isRecruiter() || DB.isAdmin())) {
        root.innerHTML = App.dashboardLayout();
        App.bindSidebar();
        App.renderNotifications().catch(() => {});
      } else {
        root.innerHTML = App.publicLayout();
        App.bindPublicNav();
      }
      Router.resolve(document.getElementById('view-root'));
      App.markActiveNav();
    },

    // ---------- Layout publik ----------
    publicLayout() {
      const demo = DB.mode === 'demo';
      return `
      ${demo ? '<div class="demo-banner no-print">⚠️ <b>MODE DEMO</b> — data contoh di memori, tidak tersimpan. Untuk operasional nyata, isi konfigurasi Supabase/R2 (lihat docs/DEPLOYMENT.md).</div>' : ''}
      <div class="pub-nav no-print"><div class="inner">
        <a href="#/beranda" style="display:flex;align-items:center;gap:.6rem;font-weight:800;color:var(--navy)">
          <img src="assets/logo.svg" alt="Logo SIREK" width="34" height="34">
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
        <div><h4>SIREK</h4><p>Sistem Rekrutmen Kesehatan — platform digital pengelolaan rekrutmen tenaga medis dan tenaga kesehatan ${U.esc(CFG.ORG)}.</p></div>
        <div><h4>Menu</h4><p><a href="#/informasi" style="color:#B9C7E2">Informasi Rekrutmen</a><br><a href="#/panduan" style="color:#B9C7E2">Panduan Pendaftaran</a><br><a href="#/pengumuman" style="color:#B9C7E2">Pengumuman</a></p></div>
        <div><h4>Kontak</h4><p>Sekretariat Rekrutmen<br>${U.esc(CFG.ORG)}<br>Jl. Gajah Mada, Tenggarong, Kutai Kartanegara</p></div>
      </div></footer>`;
    },

    // ---------- Layout dashboard ----------
    dashboardLayout() {
      const role = DB.isAdmin() ? 'Superadmin' : DB.isRecruiter() ? 'Tim Rekrutmen' : 'Pelamar';
      return `
      <div class="app-layout">
        <div class="sidebar no-print" id="sidebar">
          <div class="brand">
            <img src="assets/logo.svg" alt="SIREK">
            <div><div class="b1">SIREK</div><div class="b2">${U.esc(CFG.ORG)}</div></div>
          </div>
          <nav id="side-nav"></nav>
          <div class="sidebar-footer">
            <div><b>${U.esc(Auth.fullName())}</b></div>
            <div>${U.esc(role)}</div>
            <button class="btn ghost small" id="btn-logout" style="margin-top:.6rem;width:100%">Keluar</button>
          </div>
        </div>
        <div class="main">
          <div class="topbar no-print">
            <button class="hamburger" id="btn-sidebar" aria-label="Menu"><span></span></button>
            <div class="title" id="page-title"></div>
            <div class="actions">
              ${DB.mode === 'demo' ? '<span class="badge warn">MODE DEMO</span>' : ''}
              <button class="btn ghost small" id="btn-notif" aria-label="Notifikasi">🔔 <span id="notif-count" class="badge teal">0</span></button>
            </div>
          </div>
          ${DB.mode === 'demo' ? '<div class="demo-banner">⚠️ Mode demo: seluruh perubahan hilang saat halaman dimuat ulang. Gunakan kredensial Supabase untuk operasional nyata.</div>' : ''}
          <div id="view-root"></div>
        </div>
      </div>
      <div id="notif-panel" style="display:none"></div>`;
    },

    bindSidebar() {
      const nav = document.getElementById('side-nav');
      const sec = (title, links) => `<div class="nav-section">${U.esc(title)}</div>` +
        links.map(l => `<a href="#/${U.esc(l.path)}" data-nav="${U.esc(l.path)}">${U.esc(l.label)}${l.badgeId ? `<span class="nav-badge" id="${U.esc(l.badgeId)}"></span>` : ''}</a>`).join('');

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
            { path: 'admin/penilaian', label: 'Penilaian Skill/Wawancara' },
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
      document.getElementById('btn-notif').addEventListener('click', () => App.toggleNotifPanel());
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
      const path = Router.current().split('/').slice(0, 2).join('/');
      document.querySelectorAll('[data-nav]').forEach(a =>
        a.classList.toggle('active', path.startsWith(a.dataset.nav.split('/').slice(0, 2).join('/')) || a.dataset.nav === path));
    },

    // ---------- Notifikasi ----------
    async renderNotifications() {
      const list = await DB.listMyNotifications();
      const unread = list.filter(n => !n.is_read).length;
      const c = document.getElementById('notif-count');
      if (c) { c.textContent = unread; c.style.display = unread ? '' : 'none'; }
      App._notifs = list;
      const badge = document.getElementById('notif-count');
      if (badge) badge.textContent = unread;
    },
    async toggleNotifPanel() {
      let panel = document.getElementById('notif-panel');
      if (panel.style.display !== 'none') { panel.style.display = 'none'; return; }
      if (!App._notifs) await App.renderNotifications();
      const list = App._notifs || [];
      panel.style.cssText = 'position:fixed;top:64px;right:12px;width:min(92vw,380px);max-height:70vh;overflow:auto;background:#fff;border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow);padding:.8rem;z-index:120;display:block';
      panel.innerHTML = `<h3 style="margin-top:0">Notifikasi</h3>
        ${list.length ? list.map(n => `
          <div class="doc-item" style="opacity:${n.is_read ? .6 : 1}">
            <div class="d-info">
              <b style="font-size:.9rem">${U.esc(n.title)}</b>
              <div class="muted" style="font-size:.8rem">${U.esc(n.body || '')}</div>
              <div class="muted" style="font-size:.72rem">${U.fmtDateTime(n.created_at)}</div>
            </div>
            ${n.is_read ? '' : `<button class="btn small teal" data-read="${U.esc(n.id)}">Tandai dibaca</button>`}
          </div>`).join('') : UI.empty('Tidak ada notifikasi')}
        ${list.some(n => !n.is_read) ? '<button class="btn small ghost" id="btn-read-all">Tandai semua dibaca</button>' : ''}`;
      panel.querySelectorAll('[data-read]').forEach(b => b.addEventListener('click', async () => {
        await DB.markNotificationRead(b.dataset.read);
        await App.renderNotifications(); App.toggleNotifPanel(); App.toggleNotifPanel();
      }));
      const ra = panel.querySelector('#btn-read-all');
      if (ra) ra.addEventListener('click', async () => {
        await DB.markAllNotificationsRead();
        await App.renderNotifications(); App.toggleNotifPanel(); App.toggleNotifPanel();
      });
    },

    bindPublicNav() {
      // tidak ada binding tambahan (link hash)
    },
  };

  window.App = App;
  document.addEventListener('DOMContentLoaded', () => App.boot());
})();
