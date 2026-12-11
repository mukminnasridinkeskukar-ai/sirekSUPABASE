// ============================================================
// SIREK — Router hash sederhana dengan guard peran
// Format URL: #/route/param
// ============================================================
(function () {
  const Router = { routes: [], fallback: null };

  Router.add = function (pattern, handler) {
    // pattern: 'admin/verifikasi/:id' → regex dengan param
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
    // Guard peran berdasarkan prefiks route
    const guard = (roles, route) => {
      if (!window.DB || !window.Auth) return true;
      const chk = window.Auth.requireRole(roles);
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

  window.addEventListener('hashchange', () => {
    const app = document.getElementById('view-root');
    if (app) Router.resolve(app);
  });

  window.Router = Router;
})();
