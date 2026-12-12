// ============================================================
// SIREK v2 — auth.js: sesi, konteks peran, guard, logout.
// ============================================================
(function () {
  const Auth = { ready: false };

  Auth.restore = async function () {
    try { await DB.refreshContext(); } catch (e) { console.warn('restore sesi gagal:', e.message); }
    Auth.ready = true;
    return DB.user;
  };
  Auth.requireRole = function (roles) {
    if (!DB.user) return 'login';
    if (!roles || roles.length === 0) return true;
    return roles.some(r => DB.hasRole(r)) ? true : 'forbidden';
  };
  Auth.myRoleHome = function () {
    if (DB.isAdmin()) return 'admin/dashboard';
    if (DB.isRecruiter()) return 'rec/dashboard';
    if (DB.isApplicant()) return 'app/dashboard';
    return 'beranda';
  };
  Auth.fullName = function () {
    return DB.user?.profile?.full_name || DB.user?.email || 'Pengguna';
  };
  Auth.logout = async function () {
    try {
      await DB.logActivity('logout', 'auth', DB.user?.uid);
      await DB.signOut();
    } catch (e) { console.warn(e); }
    DB.user = null; DB.roles = [];
    Router.go('beranda');
    App.render();
  };

  window.Auth = Auth;
})();
