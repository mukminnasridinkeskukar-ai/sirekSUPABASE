/* ==================================================================
   js/sync.js — LAPISAN DATA SIREK v2 (Supabase)
   ------------------------------------------------------------------
   PENGGANTI LANGSUNG js/09-db-sync.js (backend Vercel/Neon).
   Seluruh API publik window.SirekSync DIPERTAHANKAN — file view
   (app.js, views-*.js, boot.js) TIDAK diubah satu pun, sehingga
   tampilan, alur kerja, dan fitur SIREK tetap persis seperti versi
   sebelumnya. Yang berubah hanya infrastruktur:

     Vercel + /api/* serverless + Neon  →  GitHub Pages + Supabase
       /api/sql, /api/sync    → Supabase PostgREST (select/upsert/delete) + RLS
       /api/login/register/…  → Supabase Auth (auth.users) + RPC admin
       /api/file, /api/template → Supabase Storage (private bucket +
                                  signed URL, dataURL on-demand)
       /api/cbt               → RPC sirek_cbt_start / sirek_cbt_submit
       /api/soal-import       → parser CSV klien (verbatim port) + RPC atomik
       /api/pelamar|profil-pelamar?export=xlsx → generator .xlsx klien
       /api/doc-audit         → pemindaian metadata + Storage + recycle
       /api/health            → RPC sirek_health

   Prinsip yang DIPERTAHANKAN dari versi asli:
   - DB model in-memory adalah cermin; sumber kebenaran = Supabase.
   - Push diff per-baris (debounce 0,5 dtk) + pull berkala (30 dtk,
     di-gating sidik jari server RPC sirek_sync_fp) + pull saat fokus/tab.
   - localStorage HANYA untuk sesi auth & preferensi tema — BUKAN data.
   - Kunci jawaban CBT tidak pernah turun ke browser pelamar.
   - NIK/email pelamar lain tidak pernah turun ke browser yang salah role
     (users_view / profiles_view + RLS menggantikan rewriteUsersPull).
   - Shield penghapusan massal + alert penurunan data tetap aktif.
   ================================================================== */
(function () {
'use strict';

/* ================= UTIL ================= */
function jstr(x){ return JSON.stringify(x === undefined ? null : x); }
function jparse(x, dflt){ if (x === null || x === undefined) return dflt; if (typeof x === 'object') return x; try { return JSON.parse(x); } catch (e) { return dflt; } }
function jparseArr(x){
  if (x === null || x === undefined) return [];
  if (Array.isArray(x)) return x;
  if (typeof x === 'object') { try { return [x]; } catch (e) { return []; } }
  try {
    var v = JSON.parse(x);
    if (Array.isArray(v)) return v;
    if (v === null || v === undefined) return [];
    if (typeof v === 'object') return [v];
    return [];
  } catch (e) { return []; }
}
function iso(x){ return x ? new Date(x).toISOString() : null; }
function ts(x){ var n = x ? Date.parse(x) : NaN; return isNaN(n) ? Date.now() : n; }
function tsOrNull(x){ var n = x ? Date.parse(x) : NaN; return isNaN(n) ? null : n; }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function uid2(p){ return (p || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function bytesToB64(buf){ var bytes = new Uint8Array(buf), bin = '', chunk = 0x8000; for (var i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)); return btoa(bin); }
function b64ToBlob(b64, mime){
  var bin = atob(b64), len = bin.length, buf = new Uint8Array(len);
  for (var i = 0; i < len; i++) buf[i] = bin.charCodeAt(i);
  return new Blob([buf], { type: mime || 'application/octet-stream' });
}
function dataUrlParts(d){
  if (typeof d !== 'string' || d.indexOf('data:') !== 0) return null;
  var m = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(d);
  if (!m) return null;
  return { mime: (m[1] || 'application/octet-stream').toLowerCase(), base64: m[2] ? m[3] : null, raw: m[2] ? null : decodeURIComponent(m[3]) };
}
function extOf(name, mime){
  var m = /\.([A-Za-z0-9]{1,5})$/.exec(String(name || ''));
  if (m) return m[1].toLowerCase();
  var mm = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'application/msword': 'doc' };
  return mm[mime] || 'bin';
}
function errMsg(e){ return String((e && (e.message || e.error_description || e.details)) || e || 'Kesalahan tak terduga.'); }
/* Kode mesin dari pesan penolakan server (trigger/RLS/RPC) — format:
   "CODE: pesan untuk pengguna". Tanpa kode → klasifikasi dari pesan PG. */
function codeOf(e){
  var s = errMsg(e);
  var m = /^(LAMARAN_LIMIT|LAMARAN_WINDOW|LAMARAN_CLOSED|LAMARAN_NOLO|IPK_MINIMUM|PROFILE_VALIDATION|USERS_WRITE_FORBIDDEN|ROLES_INVALID|ROLES_FORBIDDEN|UNITS_FORBIDDEN|FILE_VALIDATION|FOTO_VALIDATION|NOTIF_VALIDATION|AUDIT_VALIDATION|COUNTER_VALIDATION|LOWONGAN_KODE_DUPLICATE|SOAL_PROF_KODE_INVALID|SOAL_TINGKAT_INVALID|FORBIDDEN_FORMASI|FORBIDDEN_STATEMENT|EXAM_LOCKED|NO_ACTIVE_EXAM|BANK_SOAL_KURANG|NO_ALLOCATION|BAD_REQUEST|OTP_INVALID|OTP_RATE|OTP_REPLAY|REAUTH|NEED_2FA|READONLY|NO_USER|INACTIVE|BAD_TOKEN|EXPIRED_TOKEN)\b\s*[:\-]?\s*/i.exec(s);
  if (m) return { code: m[1].toUpperCase(), message: s.slice(m[0].length) || s };
  var raw = String((e && e.code) || '');
  if (raw === '23505' || /duplicate key|unique constraint/i.test(s)) return { code: 'UNIQUE', message: s };
  if (raw === '23503' || /violates foreign key/i.test(s)) return { code: 'FK', message: s };
  if (raw === '23514' || /violates check|check constraint/i.test(s)) return { code: 'CHECK', message: s };
  if (raw === '42501' || /row-level security/i.test(s)) return { code: 'RLS', message: 'Anda tidak memiliki kewenangan untuk operasi ini.' };
  return { code: raw && /^[0-9A-Z_]+$/.test(raw) ? raw : 'SQL', message: s };
}

/* ================= KLIEN SUPABASE ================= */
var SB = (window.SirekSupabase && window.SirekSupabase.client()) || null;
var sb = SB;

var PULL_MS = 30000;       /* interval pull berkala */
var HEALTH_MS = 60000;
var PUSH_DELAY = 500;
var HARD_PULL_MS = 5 * 60e3;
var SIGNED_TTL = 3600;     /* TTL signed URL (detik) */

var ST = { status: 'off', lastSync: null, lastError: '', pending: 0, remoteHasData: false };
var MIRROR = null, REMOTE_IDS = null, PENDING = {};
var pushTimer = null, pushBusy = false, pullBusy = false, warnedError = false;
var pushedSettingsJson = null, pushedCountersJson = null;

/* ---------- Auth state ---------- */
var AUTH = { ready: false, authUid: null, session: null, appUser: null, role: 'guest', roles: [], exp: 0 };
function isGuest(){ return !AUTH.authUid; }
function myAppId(){ return AUTH.appUser ? AUTH.appUser.id : null; }
function myRoles(){ return AUTH.roles; }
function hasStaffRole(){ return myRoles().some(function (r) { return r === 'operator' || r === 'penguji' || r === 'wawancara' || r === 'kapdus'; }); }
function isSuper(){ return myRoles().indexOf('superadmin') !== -1; }
function isUnitScopedRole(){ return myRoles().some(function (r) { return r === 'operator' || r === 'penguji' || r === 'wawancara'; }); }

function enabled(){ return !!sb; }

/* Sintesis "token" untuk kompatibilitas 100% dengan me() fallback di app.js
   dan header Bearer di panggilan fetch view (diabaikan shim — auth via cookie
   JWT Supabase otomatis pada setiap permintaan klien). */
function tokenPayload(){
  if (!AUTH.ready) return null;
  if (isGuest()) {
    var g = { uid: 'guest-' + Date.now().toString(36), role: 'guest', roles: ['guest'], exp: Date.now() + 5.5 * 3600e3 };
    try { return { t: btoa(unescape(encodeURIComponent(JSON.stringify(g)))) + '.x', role: 'guest', exp: g.exp }; } catch (e) { return null; }
  }
  var pl = { uid: myAppId(), role: AUTH.role, roles: myRoles(), exp: AUTH.exp || (Date.now() + 3600e3) };
  try { return { t: btoa(unescape(encodeURIComponent(JSON.stringify(pl)))) + '.x', role: AUTH.role, exp: pl.exp }; } catch (e) { return null; }
}
function tokenRoles(){ return isGuest() ? ['guest'] : myRoles().slice(); }
function tokenRole(){ return isGuest() ? 'guest' : AUTH.role; }
function tokenUid(){ return myAppId(); }

/* ---------- Muat sesi Supabase + baris pengguna aplikasi ---------- */
function loadAuth(){
  if (!sb) { AUTH.ready = true; return Promise.resolve(false); }
  return sb.auth.getSession().then(function (res) {
    var sess = res && res.data && res.data.session;
    if (!sess || !sess.user) { AUTH.ready = true; AUTH.authUid = null; AUTH.appUser = null; AUTH.role = 'guest'; AUTH.roles = []; return false; }
    AUTH.session = sess; AUTH.authUid = sess.user.id;
    AUTH.exp = (sess.expires_at ? sess.expires_at * 1000 : Date.now() + 3600e3);
    return fetchAppUser();
  }).then(function (found) {
    AUTH.ready = true;
    reconcileSession();
    return found;
  }).catch(function () { AUTH.ready = true; return false; });
}
function fetchAppUser(){
  if (!AUTH.authUid) { AUTH.appUser = null; AUTH.role = 'guest'; AUTH.roles = []; return Promise.resolve(false); }
  return sb.from('users_view').select('*').eq('auth_uid', AUTH.authUid).maybeSingle().then(function (r) {
    /* v2.1.1: pembedaan JUJUR antara (a) query GAGAL (galat server: permission
       denied/403, limit, dsb.) dan (b) query BERHASIL tetapi baris tidak ada
       (akun memang belum tertaut). Keduanya punya penanganan dan pesan berbeda
       pada serverLogin — jangan digabung lagi. */
    AUTH.userLookupErr = r.error ? { message: r.error.message || String(r.error), code: r.error.code || null } : null;
    if (r.error || !r.data) { AUTH.appUser = null; AUTH.role = 'guest'; AUTH.roles = []; return false; }
    var u = fromUserRow(r.data);
    AUTH.appUser = u;
    var rs = Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role];
    AUTH.roles = rs.filter(function (x) { return typeof x === 'string' && x; });
    AUTH.role = rs[0] || u.role;
    /* baris pengguna dipasang ke model agar me() langsung menemukan akun
       bahkan sebelum pull penuh selesai (jangan menimpa baris penuh yang
       sudah ada — merge field, pola finishLogin di app.js). */
    applyUserRow(u);
    return true;
  });
}
/* Pasang/perbarui baris pengguna di DB.users tanpa menandai pending. */
function applyUserRow(u){
  if (!window.DB) return;
  var i = DB.users.findIndex(function (x) { return x.id === u.id; });
  if (i >= 0) { ['name', 'email', 'role', 'roles', 'units', 'active', 'foto', 'createdAt'].forEach(function (k) { if (u[k] !== undefined) DB.users[i][k] = u[k]; }); }
  else DB.users.push(u);
}
function fromUserRow(r){
  var roles = jparseArr(r.roles).filter(function (x) { return typeof x === 'string' && x; });
  if (!roles.length && r.role) roles = [r.role];
  var units = jparseArr(r.units).filter(function (x) { return typeof x === 'string' && x; });
  return {
    id: r.id, authUid: r.auth_uid || null, name: r.name || '', email: r.email || '',
    role: r.role, roles: roles, units: units, active: !!r.active,
    pass: r.pass !== undefined ? r.pass : '',   /* superadmin via view; selain itu undefined → guard push */
    foto: null, fotoPath: r.foto || null,
    createdAt: ts(r.created_at), lastLoginAt: r.last_login_at ? ts(r.last_login_at) : null
  };
}
/* DB.session selaras dengan sesi Supabase (auth state, bukan data). */
function reconcileSession(){
  if (!DB) return;
  var appId = myAppId();
  if (appId) {
    if (!DB.session || DB.session.userId !== appId) {
      DB.session = { userId: appId, at: Date.now(), activeRole: AUTH.role };
      try { localStorage.setItem('sirek_session_v1', JSON.stringify(DB.session)); } catch (e) {}
    }
  } else if (DB.session) {
    DB.session = null;
    try { localStorage.removeItem('sirek_session_v1'); } catch (e) {}
  }
}

/* ================= PEMETAAN TABEL (model aplikasi <-> Supabase) ================= */
var LAM_DEF = { berkas: { status: 'menunggu', docs: {} }, sanggah: { status: 'none' }, kompetensi: { status: 'belum' }, wawancara: { status: 'belum' }, kesehatan: { status: 'belum' }, hasil: { status: null } };

var TABLES = {
  users: {
    pk: 'id', delOrder: 7, pullFrom: 'users_view',
    list: function () { return DB.users; },
    idOf: function (u) { return u.id; },
    fromRow: fromUserRow,
    /* toRow — sebagian besar penulisan users dinai ke RPC/RLS khusus
       (lihat pushUsersJob). Foto berbentuk path storage sudah di-hydrate. */
    toRow: function (u) {
      var roles = (Array.isArray(u.roles) && u.roles.length) ? u.roles : [u.role];
      return { id: u.id, name: u.name, email: u.email, role: u.role, active: !!u.active,
        foto: u.fotoPath || null, created_at: iso(u.createdAt),
        roles: JSON.stringify(roles), units: JSON.stringify(Array.isArray(u.units) ? u.units.filter(function (x) { return typeof x === 'string'; }) : []) };
    },
    apply: function (u) { var i = DB.users.findIndex(function (x) { return x.id === u.id; }); if (i >= 0) DB.users[i] = u; else DB.users.push(u); hydrateAvatars(); },
    remove: function (id) { DB.users = DB.users.filter(function (x) { return x.id !== id; }); },
    rows: function (b) { return b.rows || []; }
  },
  profiles: {
    pk: 'user_id', delOrder: 2, pullFrom: 'profiles_view',
    list: function () { return Object.keys(DB.profiles).map(function (uid) { return { user_id: uid, p: DB.profiles[uid] || {} }; }); },
    idOf: function (r) { return r.user_id; },
    toRow: function (r) { var p = r.p || {};
      return {
        user_id: r.user_id,
        nik: p.nik || null, tempat_lahir: p.tempatLahir || null, tgl_lahir: p.tglLahir || null,
        gender: p.gender || null, agama: p.agama || null, status_nikah: p.statusNikah || null,
        tinggi: p.tinggi === undefined ? null : p.tinggi, berat: p.berat === undefined ? null : p.berat,
        alamat: p.alamat || null, domisili: p.domisili || null, phone: p.phone || null,
        pendidikan: JSON.stringify(Array.isArray(p.pendidikan) ? p.pendidikan : []),
        pengalaman: JSON.stringify(Array.isArray(p.pengalaman) ? p.pengalaman : []),
        org: JSON.stringify(Array.isArray(p.org) ? p.org : []),
        provinsi: p.provinsi || null, kabupaten: p.kabupaten || null, kecamatan: p.kecamatan || null,
        kelurahan: p.kelurahan || null, profesi: p.profesi || null, str_no: p.strNo || null,
        str_expired: p.strExpired || null
      }; },
    fromRow: function (r) { return { user_id: r.user_id, p: {
      nik: r.nik || '', tempatLahir: r.tempat_lahir || '', tglLahir: r.tgl_lahir || '',
      gender: r.gender || '', agama: r.agama || '', statusNikah: r.status_nikah || '',
      tinggi: r.tinggi === null || r.tinggi === undefined ? null : r.tinggi,
      berat: r.berat === null || r.berat === undefined ? null : r.berat,
      alamat: r.alamat || '', domisili: r.domisili || '', phone: r.phone || '',
      pendidikan: jparseArr(r.pendidikan), pengalaman: jparseArr(r.pengalaman), org: jparseArr(r.org),
      provinsi: r.provinsi || '', kabupaten: r.kabupaten || '', kecamatan: r.kecamatan || '',
      kelurahan: r.kelurahan || '', profesi: r.profesi || '', strNo: r.str_no || '',
      strExpired: r.str_expired || '', updatedAt: r.updated_at ? ts(r.updated_at) : null } }; },
    apply: function (o) { DB.profiles[o.user_id] = o.p; },
    remove: function (id) { delete DB.profiles[id]; },
    rows: function (b) { return b.rows || []; }
  },
  periode: {
    pk: 'id', delOrder: 7,
    list: function () { return DB.periode; },
    idOf: function (p) { return p.id; },
    toRow: function (p) { return { id: p.id, nama: p.nama || '', mulai: p.mulai || null, selesai: p.selesai || null, aktif: !!p.aktif, created_at: iso(p.createdAt) }; },
    fromRow: function (r) { return { id: r.id, nama: r.nama || '', mulai: r.mulai || null, selesai: r.selesai || null, aktif: !!r.aktif, createdAt: ts(r.created_at) }; },
    apply: function (p) { var i = DB.periode.findIndex(function (x) { return x.id === p.id; }); if (i >= 0) DB.periode[i] = p; else DB.periode.push(p); },
    remove: function (id) { DB.periode = DB.periode.filter(function (x) { return x.id !== id; }); },
    rows: function (b) { return b.rows || []; }
  },
  formasi_master: {
    pk: 'id', delOrder: 6,
    list: function () { return DB.formasi_master || []; },
    idOf: function (f) { return f.id; },
    toRow: function (f) { return { id: f.id, nama: f.nama || '', kode: String(f.kode || '').trim().toUpperCase(), aktif: !!f.aktif, created_by: f.createdBy || null, created_at: iso(f.createdAt) }; },
    fromRow: function (r) { return { id: r.id, nama: r.nama || '', kode: r.kode ? String(r.kode).trim().toUpperCase() : '', aktif: !!r.aktif, createdBy: r.created_by || null, createdAt: ts(r.created_at), updatedAt: r.updated_at ? ts(r.updated_at) : null }; },
    apply: function (f) { if (!DB.formasi_master) DB.formasi_master = []; var i = DB.formasi_master.findIndex(function (x) { return x.id === f.id; }); if (i >= 0) DB.formasi_master[i] = f; else DB.formasi_master.push(f); },
    remove: function (id) { if (!DB.formasi_master) DB.formasi_master = []; DB.formasi_master = DB.formasi_master.filter(function (x) { return x.id !== id; }); },
    rows: function (b) { return b.rows || []; }
  },
  lowongan: {
    pk: 'id', delOrder: 5,
    list: function () { return DB.lowongan; },
    idOf: function (l) { return l.id; },
    toRow: function (l) { return {
      id: l.id, kode: l.kode, jabatan: l.jabatan, jalur: l.jalur, unit: l.unit || null,
      kuota: l.kuota, kualifikasi: l.kualifikasi || null, deskripsi: l.deskripsi || null,
      syarat: l.syarat || null, nakes: !!l.nakes, deadline: iso(l.deadline || null),
      status: l.status || 'aktif', created_at: iso(l.createdAt),
      certs: JSON.stringify(l.certs || []), buka: iso(l.buka || null),
      periode_id: l.periodeId || null,
      prof_kode: l.profKode ? String(l.profKode).trim().toUpperCase() : null }; },
    fromRow: function (r) { return { id: r.id, kode: r.kode, jabatan: r.jabatan, jalur: r.jalur, unit: r.unit || '',
      kuota: r.kuota, kualifikasi: r.kualifikasi || '', deskripsi: r.deskripsi || '', syarat: r.syarat || '',
      nakes: !!r.nakes, certs: jparse(r.certs || '[]', []), deadline: tsOrNull(r.deadline), buka: tsOrNull(r.buka),
      periodeId: r.periode_id || null, status: r.status || 'aktif',
      profKode: r.prof_kode ? String(r.prof_kode).trim().toUpperCase() : null, createdAt: ts(r.created_at) }; },
    apply: function (l) { var i = DB.lowongan.findIndex(function (x) { return x.id === l.id; }); if (i >= 0) DB.lowongan[i] = l; else DB.lowongan.push(l); },
    remove: function (id) { DB.lowongan = DB.lowongan.filter(function (x) { return x.id !== id; }); },
    rows: function (b) { return b.rows || []; }
  },
  questions: {
    pk: 'id', delOrder: 4, pullFrom: 'questions',   /* pelamar: kolom terbatas via column-grant */
    list: function () { return DB.questions; },
    idOf: function (q) { return q.id; },
    fromRow: function (r) { var o = { id: r.id, lowonganId: r.lowongan_id || null,
      profKode: r.prof_kode ? String(r.prof_kode).trim().toUpperCase() : null,
      tingkat: ([1, 2, 3].indexOf(Number(r.tingkat)) !== -1 ? Number(r.tingkat) : null),
      text: r.text, options: jparse(r.options, []), createdAt: ts(r.created_at), nonaktif: r.nonaktif === true };
      if (r.answer !== undefined) o.answer = r.answer;
      return o; },
    apply: function (q) { var i = DB.questions.findIndex(function (x) { return x.id === q.id; }); if (i >= 0) DB.questions[i] = q; else DB.questions.push(q); },
    remove: function (id) { DB.questions = DB.questions.filter(function (x) { return x.id !== id; }); },
    rows: function (b) { return b.rows || []; }
  },
  lamaran: {
    pk: 'id', delOrder: 3,
    list: function () { return DB.lamaran; },
    idOf: function (l) { return l.id; },
    /* periode_id TIDAK ikut payload update — trigger server menurunkannya
       saat insert (identik dengan trigger Neon asli). */
    toRow: function (l) { return {
      id: l.id, pelamar_id: l.pelamarId, lowongan_id: l.lowonganId, stage: l.stage || 'berkas',
      created_at: iso(l.createdAt),
      berkas: JSON.stringify(l.berkas || {}), sanggah: JSON.stringify(l.sanggah || {}),
      kompetensi: JSON.stringify(l.kompetensi || {}), wawancara: JSON.stringify(l.wawancara || {}),
      kesehatan: JSON.stringify(l.kesehatan || {}), hasil: JSON.stringify(l.hasil === undefined ? null : l.hasil),
      submitted_at: iso(l.submittedAt || null), snapshot: l.snapshot === undefined ? null : JSON.stringify(l.snapshot) }; },
    fromRow: function (r) { var o = { id: r.id, pelamarId: r.pelamar_id, lowonganId: r.lowongan_id,
      periodeId: r.periode_id || null, stage: r.stage || 'berkas', createdAt: ts(r.created_at) };
      if (r.submitted_at) o.submittedAt = ts(r.submitted_at);
      if (r.snapshot) o.snapshot = jparse(r.snapshot, null);
      for (var k in LAM_DEF) o[k] = jparse(r[k], clone(LAM_DEF[k]));
      return o; },
    apply: function (l) { var i = DB.lamaran.findIndex(function (x) { return x.id === l.id; }); if (i >= 0) DB.lamaran[i] = l; else DB.lamaran.push(l); },
    remove: function (id) { DB.lamaran = DB.lamaran.filter(function (x) { return x.id !== id; }); },
    rows: function (b) { return b.rows || []; }
  },
  files: {
    pk: 'user_id|key', delOrder: 1,
    list: function () { var out = [];
      Object.keys(DB.files).forEach(function (uid) {
        Object.keys(DB.files[uid] || {}).forEach(function (k) { out.push({ user_id: uid, key: k, f: DB.files[uid][k] || {} }); });
      }); return out; },
    idOf: function (r) { return r.user_id + '|' + r.key; },
    fromRow: function (r) { return { user_id: r.user_id, key: r.key,
      f: { id: (r.id === undefined || r.id === null) ? null : String(r.id), name: r.name || '',
        type: r.mime || '', size: r.size || 0, data: '', storagePath: r.storage_path || null,
        bucket: r.bucket || 'dokumen-pelamar', uploadedAt: ts(r.uploaded_at) } }; },
    apply: function (o) {
      if (!DB.files[o.user_id]) DB.files[o.user_id] = {};
      var cur = DB.files[o.user_id][o.key];
      var incHas = !!(o.f && typeof o.f.data === 'string' && o.f.data.indexOf('data:') === 0);
      var curHas = !!(cur && typeof cur.data === 'string' && cur.data.indexOf('data:') === 0);
      if (!incHas && curHas) {
        var tInc = Number(o.f && o.f.uploadedAt) || 0, tCur = Number(cur.uploadedAt) || 0;
        if (tCur >= tInc) {
          cur.id = (o.f && o.f.id != null) ? o.f.id : cur.id;
          cur.name = (o.f && o.f.name) || cur.name;
          cur.type = (o.f && o.f.type) || cur.type;
          cur.size = (o.f && o.f.size) || cur.size;
          cur.storagePath = (o.f && o.f.storagePath) || cur.storagePath;
          cur.uploadedAt = (o.f && o.f.uploadedAt) || cur.uploadedAt;
          return true;
        }
      }
      DB.files[o.user_id][o.key] = o.f; return false;
    },
    remove: function (id) { var parts = id.split('|'); var uid = parts[0], k = parts.slice(1).join('|');
      if (DB.files[uid]) delete DB.files[uid][k]; },
    rows: function (b) { return b.rows || []; }
  },
  templates: {
    pk: 'key', delOrder: 8,
    list: function () { return Object.keys(DB.templates || {}).map(function (k) {
      var t = DB.templates[k] || {};
      return { key: k, name: t.name || '', mime: t.mime || '', size: t.size || 0, data: t.data || '', uploadedAt: t.uploadedAt || now() }; }); },
    idOf: function (r) { return r.key; },
    fromRow: function (r) { return { key: r.key, name: r.name || '', mime: r.mime || '', size: r.size || 0,
      data: r.data || '', storagePath: r.storage_path || null,
      hasFile: (r.has_file === null || r.has_file === undefined) ? null : (Number(r.has_file) > 0),
      uploadedAt: ts(r.uploaded_at) }; },
    apply: function (o) {
      DB.templates = DB.templates || {};
      var cur = DB.templates[o.key];
      var incHas = !!(o.data && typeof o.data === 'string' && o.data.indexOf('data:') === 0);
      var curHas = !!(cur && cur.data && typeof cur.data === 'string' && cur.data.indexOf('data:') === 0);
      if (!incHas && curHas && (Number(cur.uploadedAt) || 0) >= (Number(o.uploadedAt) || 0)) {
        cur.name = o.name || cur.name; cur.mime = o.mime || cur.mime; cur.size = o.size || cur.size;
        cur.storagePath = o.storagePath || cur.storagePath;
        cur.hasFile = (o.hasFile === undefined) ? cur.hasFile : o.hasFile;
        return true;
      }
      DB.templates[o.key] = { name: o.name, mime: o.mime, size: o.size, data: o.data || '',
        storagePath: o.storagePath || null, hasFile: (o.hasFile === undefined) ? null : o.hasFile, uploadedAt: o.uploadedAt };
      return false;
    },
    remove: function (id) { if (DB.templates) delete DB.templates[id]; },
    rows: function (b) { return b.rows || []; }
  },
  notifs: {
    pk: 'id', delOrder: 0,
    list: function () { return DB.notifs; },
    idOf: function (n) { return n.id; },
    toRow: function (n) { return { id: n.id, user_id: n.userId, title: n.title, body: n.body || null, ts: iso(n.ts), read: !!n.read, type: n.type || 'info', link: n.link || null }; },
    fromRow: function (r) { return { id: r.id, userId: r.user_id, title: r.title, body: r.body || '', ts: ts(r.ts), read: !!r.read, type: r.type || 'info', link: r.link || null }; },
    apply: function (n) { var i = DB.notifs.findIndex(function (x) { return x.id === n.id; }); if (i >= 0) DB.notifs[i] = n; else DB.notifs.push(n); },
    remove: function (id) { DB.notifs = DB.notifs.filter(function (x) { return x.id !== id; }); },
    rows: function (b) { return b.rows || []; }
  },
  audit: {
    pk: 'id', delOrder: 6,
    list: function () { return DB.audit; },
    idOf: function (a) { return a.id; },
    toRow: function (a) { return { id: a.id, ts: iso(a.ts), user_id: a.userId || null, user_name: a.userName || null, role: a.role || null, action: a.action, target: a.target || null, detail: a.detail || null }; },
    fromRow: function (r) { return { id: r.id, ts: ts(r.ts), userId: r.user_id || null, userName: r.user_name || null, role: r.role || null, action: r.action, target: r.target || null, detail: r.detail || '' }; },
    apply: function (a) { var i = DB.audit.findIndex(function (x) { return x.id === a.id; }); if (i >= 0) DB.audit[i] = a; else DB.audit.push(a); },
    remove: function (id) { DB.audit = DB.audit.filter(function (x) { return x.id !== id; }); },
    rows: function (b) { return b.rows || []; }
  }
};

var PUSH_ORDER = ['users', 'profiles', 'periode', 'formasi_master', 'lowongan', 'questions', 'lamaran', 'files', 'notifs', 'audit', 'templates'];
var DEL_ORDER = ['files', 'notifs', 'lamaran', 'profiles', 'questions', 'lowongan', 'formasi_master', 'periode', 'users', 'audit', 'templates'];

function settingsToRow(){ return { data: jstr(DB.settings) }; }
function countersRows(){
  return Object.keys(DB.counters).map(function (k) { return { key: k, value: Number(DB.counters[k] || 0) }; });
}

function canBankSoal(){ return tokenRoles().indexOf('superadmin') !== -1; }
function canPullQuestions(){ return canBankSoal() || tokenRoles().indexOf('pelamar') !== -1; }
function purgeLocalQuestions(){
  if (canPullQuestions()) return;
  if (DB.questions.length) DB.questions.length = 0;
  PENDING.questions = {};
  if (MIRROR && MIRROR.questions && Object.keys(MIRROR.questions).length) MIRROR.questions = {};
}
function pullTableNames(){
  if (!sb) return [];
  var role = tokenRole();
  if (!role || role === 'guest') return ['lowongan'];
  var names = Object.keys(TABLES);
  if (!canPullQuestions()) names = names.filter(function (t) { return t !== 'questions'; });
  return names;
}

function ownRowForPush(t, r){
  var trs = tokenRoles();
  if (trs.indexOf('superadmin') !== -1) return true;
  if (t === 'periode') return false;
  if (t === 'formasi_master') return false;
  var uid0 = tokenUid();
  var hasStaffRole2 = trs.some(function (x) { return ['operator', 'penguji', 'wawancara', 'kapdus', 'superadmin'].indexOf(x) !== -1; });
  if (hasStaffRole2) {
    if (t === 'users') return r.id === uid0;
    if (t === 'profiles') return r.user_id === uid0;
    if (t === 'files') return r.user_id === uid0;
    return true;
  }
  if (tokenRole() !== 'pelamar') return true;
  var uid = tokenUid();
  if (!uid) return false;
  if (t === 'users') return r.id === uid;
  if (t === 'profiles') return r.user_id === uid;
  if (t === 'files') return r.user_id === uid;
  if (t === 'lamaran') return r.pelamarId === uid || r.pelamar_id === uid;
  if (t === 'notifs') return r.userId === uid || r.user_id === uid;
  if (t === 'audit') return r.userId === uid || r.user_id === uid;
  if (t === 'lowongan' || t === 'questions' || t === 'templates' || t === 'settings' || t === 'counters') return false;
  return false;
}

/* ---------- Snapshot & diff ---------- */
function stateOf(){
  var s = {};
  for (var t in TABLES) {
    var m = {};
    TABLES[t].list().forEach(function (r) { m[TABLES[t].idOf(r)] = JSON.stringify(r); });
    s[t] = m;
  }
  return s;
}
function diffIntoPending(){
  if (!MIRROR) return;
  purgeLocalQuestions();
  var cur = stateOf();
  for (var t in TABLES) {
    var c = cur[t], m = MIRROR[t] || {};
    PENDING[t] = PENDING[t] || {};
    var isSA = tokenRoles().indexOf('superadmin') !== -1;
    var spec = TABLES[t];
    Object.keys(c).forEach(function (id) {
      if (m[id] === c[id]) return;
      if (!isSA) {
        var row = spec.list().find(function (r) { return spec.idOf(r) === id; });
        if (row && !ownRowForPush(t, row)) return;
      }
      PENDING[t][id] = 1;
    });
    Object.keys(m).forEach(function (id) { if (!(id in c)) PENDING[t][id] = 1; });
  }
  var n = 0; for (var t2 in PENDING) n += Object.keys(PENDING[t2]).length;
  ST.pending = n;
}

/* ================= STORAGE ================= */
var BUCKETS = {
  dokumen: 'dokumen-pelamar',
  template: 'template-dokumen',
  arsip: 'arsip-sirek'
};
function bucketOfPath(p){ if (!p) return null; if (p.indexOf('templates/') === 0) return BUCKETS.template; if (p.indexOf('avatar/') === 0 || p.indexOf('recycle/') === 0) return BUCKETS.arsip; return BUCKETS.dokumen; }

/* ==================================================================
   v2.4.0 REBUILD BACKEND DOKUMEN — GOOGLE DRIVE via Edge Functions
   ------------------------------------------------------------------
   Google Drive = SATU-SATUNYA penyimpanan dokumen. Supabase hanya
   menyimpan metadata + identitas file/folder Drive (tabel drive_files,
   drive_folders — service-role only, tidak turun ke browser).

   Mode ditentukan window.SIREK_CONFIG.docsBackend:
     'storage' → perilaku lama (Supabase Storage) — dipakai sampai
                 migrasi Drive selesai & tervalidasi (cutover bertahap).
     'drive'   → unggahan fisik via Edge Function drive-upload;
                 pratinjau via drive-preview (validasi role/unit/owner
                 server-side; tanpa URL publik Drive; tanpa Drive File
                 ID di payload klien).
   Kredensial (service account Drive + service_role) HIDUP HANYA di
   secrets Edge Functions — tidak pernah di frontend.
   ================================================================== */
var DOCS_BACKEND = (function () {
  var c = (window.SIREK_CONFIG || {});
  var v = String(c.docsBackend || 'storage').toLowerCase();
  return v === 'drive' ? 'drive' : 'storage';
})();
function driveMode(){ return DOCS_BACKEND === 'drive'; }

function efBase(){
  var url = (window.SirekSupabase && window.SirekSupabase.config().url) || '';
  return url ? url.replace(/\/+$/, '') + '/functions/v1' : null;
}
function efHeaders(asJson){
  var h = { 'apikey': (window.SirekSupabase && window.SirekSupabase.config().key) || '' };
  if (AUTH.session && AUTH.session.access_token) h['Authorization'] = 'Bearer ' + AUTH.session.access_token;
  if (asJson) h['Content-Type'] = 'application/json';
  return h;
}
/* Panggilan Edge Function: pastikan sesi segar dulu, ulang 1x saat 401. */
function efFetch(name, init, retried){
  var base = efBase();
  if (!base) return Promise.reject(Object.assign(new Error('Konfigurasi Supabase belum terisi — layanan dokumen tidak tersedia.'), { code: 'NO_CONFIG', status: 503 }));
  var url = base + '/' + name;
  var prep = (sb && sb.auth && sb.auth.getSession) ? sb.auth.getSession().catch(function () { return null; }) : Promise.resolve(null);
  return prep.then(function (res) {
    if (res && res.data && res.data.session) AUTH.session = res.data.session;
    return fetch(url, Object.assign({}, init || {}, { headers: efHeaders(!!(init && init.body)) }));
  }).then(function (r) {
    if (r.status === 401 && !retried && !isGuest() && sb && sb.auth && sb.auth.refreshSession) {
      return sb.auth.refreshSession().then(function (rr) {
        if (rr && rr.data && rr.data.session) AUTH.session = rr.data.session;
        return efFetch(name, init, true);
      });
    }
    return r;
  }).catch(function (e) {
    if (e && e.status !== undefined) throw e;
    throw Object.assign(new Error('Layanan dokumen (Google Drive) tidak dapat dijangkau — periksa jaringan Anda, lalu coba lagi.'), { code: 'EF_NETWORK', status: 0 });
  });
}
function efJson(r){
  return r.json().catch(function () { return null; }).then(function (j) {
    if (!r.ok || !j || j.ok === false) {
      var e = new Error((j && j.message) || ('Layanan dokumen menolak permintaan (' + r.status + ').'));
      e.status = r.status;
      e.code = (j && j.code) || 'EF_ERROR';
      throw e;
    }
    return j;
  });
}
function blobToB64(blob){
  return blob.arrayBuffer().then(function (buf) { return bytesToB64(buf); });
}
function blobToDataUrl(blob, mime){
  return blob.arrayBuffer().then(function (buf) {
    return 'data:' + (mime || blob.type || 'application/octet-stream') + ';base64,' + bytesToB64(buf);
  });
}
/* Fallback baca dari Storage — HANYA untuk pembacaan (window migrasi /
   gangguan EF). Penulisan TIDAK pernah fallback ke Storage saat mode
   drive demi menegakkan "Drive satu-satunya penyimpanan dokumen". */
function efFallbackRead(e, storageThunk){
  var code = e && e.code;
  if (code === 'NO_DRIVE_CONFIG' || code === 'EF_NETWORK' || code === 'NO_CONFIG' || code === 'EMPTY_FILE' || code === 'NO_FILE') {
    return storageThunk().catch(function (e2) {
      /* pertahankan pesan EF yang lebih spesifik bila Storage ikut gagal */
      if (code === 'EMPTY_FILE' || code === 'NO_FILE') throw e;
      throw e2;
    });
  }
  throw e;
}

/* ---------- Panggilan Drive per kebutuhan ---------- */
function driveUploadDokumen(r, blob, mime){
  return blobToB64(blob).then(function (b64) {
    return efFetch('drive-upload', { method: 'POST', body: JSON.stringify({
      kind: 'dokumen', key: r.key, name: r.f.name || '', mime: mime, dataB64: b64,
      uploadedAt: Number(r.f.uploadedAt) || Date.now(), lowonganId: r.lowonganId || null
    }) });
  }).then(efJson);
}
function driveBindDokumen(userKey, key){
  /* bind baris files → drive_files; best-effort + 1 ulang (baris files
     baru dibuat klien tepat setelah unggahan). */
  var attempt = function () {
    return efFetch('drive-bind', { method: 'POST', body: JSON.stringify({ userKey: userKey, key: key }) })
      .then(function (r) { return r.ok; }).catch(function () { return false; });
  };
  return attempt().then(function (ok) {
    if (ok) return;
    return new Promise(function (res) { setTimeout(res, 1500); }).then(attempt).then(function () {});
  });
}
function driveReparent(lowonganId){
  return efFetch('drive-reparent', { method: 'POST', body: JSON.stringify({ lowonganId: lowonganId }) })
    .then(function () {}).catch(function () {});
}
function driveUploadTemplate(t, blob, mime){
  return blobToB64(blob).then(function (b64) {
    return efFetch('drive-upload', { method: 'POST', body: JSON.stringify({
      kind: 'template', key: t.key, name: t.name || '', mime: mime, dataB64: b64,
      uploadedAt: Number(t.uploadedAt) || Date.now()
    }) });
  }).then(efJson);
}
function driveUploadAvatar(u, blob, mime){
  return blobToB64(blob).then(function (b64) {
    return efFetch('drive-upload', { method: 'POST', body: JSON.stringify({
      kind: 'avatar', name: 'avatar.jpg', mime: mime, dataB64: b64
    }) });
  }).then(efJson);
}
function drivePreviewBlob(kind, params){
  var qs = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
  return efFetch('drive-preview?kind=' + kind + '&' + qs).then(function (r) {
    if (!r.ok) {
      return r.json().catch(function () { return null; }).then(function (j) {
        var e = new Error((j && j.message) || ('Pratinjau ditolak layanan dokumen (' + r.status + ').'));
        e.status = r.status; e.code = (j && j.code) || 'EF_ERROR';
        throw e;
      });
    }
    return r.blob();
  });
}
function driveRecycleFile(payload){
  return efFetch('drive-recycle', { method: 'POST', body: JSON.stringify(payload) }).then(efJson);
}

function storageUpload(bucket, path, blob, contentType){
  return sb.storage.from(bucket).upload(path, blob, { contentType: contentType || 'application/octet-stream', upsert: true, cacheControl: '3600' });
}
/* v2.1.0 STANDAR NAMA BERKAS (ketentuan E.3) — pemetaan document_type ke nama
   berkas standar; jenis di luar daftar (arsip historis) disanitasi. */
var DOC_STORAGE_NAMES = {
  'surat_lamaran': 'surat-lamaran',
  'identitas_ktp_npwp_kk': 'identitas-ktp-npwp-kk',
  'pendidikan_ijazah_transkrip_str': 'pendidikan-ijazah-transkrip-str',
  'cv_sertifikat_pengalaman': 'cv-sertifikat-pengalaman',
  'pasfoto': 'pasfoto'
};
function docStorageName(k){
  return DOC_STORAGE_NAMES[k] || String(k).replace(/[^a-z0-9-]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'dokumen';
}
function storageSigned(bucket, path, ttl){
  return sb.storage.from(bucket).createSignedUrl(path, ttl || SIGNED_TTL);
}
function storageDownload(bucket, path){
  return sb.storage.from(bucket).download(path);
}
function storageRemove(bucket, paths){
  return sb.storage.from(bucket).remove(paths);
}
function storageList(bucket, prefix){
  return sb.storage.from(bucket).list(prefix, { limit: 10000 });
}

/* Ambil isi berkas sebagai dataURL (kompatibilitas penuh pratinjau/unduh
   lama: pdfPageCountOf & "Buka di Tab Baru" membutuhkan dataURL). */
function downloadAsDataUrl(bucket, path, mime){
  return storageDownload(bucket, path).then(function (blob) {
    if (!blob) throw new Error('Berkas tidak ditemukan di penyimpanan.');
    return blob.arrayBuffer().then(function (buf) {
      return 'data:' + (mime || blob.type || 'application/octet-stream') + ';base64,' + bytesToB64(buf);
    });
  });
}

var FILE_CACHE = {}, FILE_INFLIGHT = {};
var FILE_CACHE_MAX = 40;
function fileCachePut(id, at, url){
  try {
    if (FILE_CACHE[id] === undefined) {
      var keys = Object.keys(FILE_CACHE);
      if (keys.length >= FILE_CACHE_MAX) delete FILE_CACHE[keys[0]];
    }
    FILE_CACHE[id] = { at: at, url: url };
  } catch (e) {}
}
function fileDataPeek(f){
  var id = f && f.id != null ? String(f.id) : '';
  if (!id) return null;
  var hit = FILE_CACHE[id];
  return (hit && hit.at === String(f.uploadedAt || '')) ? hit.url : null;
}
function fetchFileData(f, retried){
  var id = f && f.id != null ? String(f.id) : '';
  var at = String(f.uploadedAt || '');
  if (f && typeof f.data === 'string' && f.data.indexOf('data:') === 0) return Promise.resolve(f.data);
  if (!id || !f.storagePath) {
    return Promise.reject(Object.assign(new Error('Berkas belum terunggah di penyimpanan pusat — metadata tercatat tanpa berkas fisik.'), { code: 'EMPTY_FILE', status: 404 }));
  }
  var hit = FILE_CACHE[id];
  if (hit && hit.at === at) return Promise.resolve(hit.url);
  if (FILE_INFLIGHT[id]) return FILE_INFLIGHT[id];
  var bucket = f.bucket || bucketOfPath(f.storagePath);
  var p;
  /* v2.4.0 mode Drive: isi berkas diambil dari Edge Function drive-preview
     (validasi role/unit/kepemilikan di server, sumber Google Drive — tanpa
     URL publik Drive / Drive File ID). Fallback baca Storage bila baris
     lama belum dimigrasikan / EF sedang tidak terjangkau. */
  if (driveMode() && id) {
    p = drivePreviewBlob('dokumen', { id: id }).then(function (blob) {
      return blobToDataUrl(blob, f.type);
    }).then(function (url) {
      fileCachePut(id, at, url);
      return url;
    }).catch(function (e) {
      return efFallbackRead(e, function () {
        return downloadAsDataUrl(bucket, f.storagePath, f.type);
      });
    }).catch(function (e) {
      var err = new Error(errMsg(e) || 'Berkas tidak dapat diambil.');
      err.code = (e && e.code) ? e.code : 'STORAGE';
      err.status = (e && e.status) ? e.status : 502;
      throw err;
    });
  } else {
    p = downloadAsDataUrl(bucket, f.storagePath, f.type).then(function (url) {
      fileCachePut(id, at, url);
      return url;
    }).catch(function (e) {
      var err = new Error(errMsg(e) || 'Berkas tidak dapat diambil.');
      err.code = 'STORAGE'; err.status = 502;
      throw err;
    });
  }
  FILE_INFLIGHT[id] = p;
  var done = function () { delete FILE_INFLIGHT[id]; };
  p.then(done, done);
  return p;
}

/* ---------- Avatar profil: hydrate async dari storage ---------- */
var AV_CACHE = {}, AV_INFLIGHT = {};
function resolveAvatar(u){
  if (!u || !u.fotoPath || u.foto) return;
  var key = u.fotoPath;
  if (AV_CACHE[key]) { u.foto = AV_CACHE[key]; return; }
  if (AV_INFLIGHT[key]) return;
  AV_INFLIGHT[key] = true;
  var bucket = bucketOfPath(key);
  /* v2.4.0 mode Drive: foto profil via drive-preview (pemilik/superadmin
     saja — parity kebijakan arsip-sirek pasca FIX AUDIT) + fallback Storage. */
  var p = driveMode()
    ? drivePreviewBlob('avatar', { path: key }).then(function (blob) {
        return blobToDataUrl(blob, 'image/jpeg');
      }).catch(function (e) {
        return efFallbackRead(e, function () { return downloadAsDataUrl(bucket, key, 'image/jpeg'); });
      })
    : downloadAsDataUrl(bucket, key, 'image/jpeg');
  p.then(function (url) {
    AV_CACHE[key] = url;
    if (DB) {
      var row = DB.users.find(function (x) { return x.fotoPath === key; });
      if (row) { row.foto = url; if (typeof dataFingerprint === 'function') { try { maybeRenderOnDataChange(); } catch (e) {} } }
    }
  }).catch(function () { /* avatar tetap inisial */ })
  .then(function () { delete AV_INFLIGHT[key]; });
}
function hydrateAvatars(){
  try { (DB.users || []).forEach(resolveAvatar); } catch (e) {}
}

/* ================= PUSH ================= */
function queuePush(delay){
  if (!enabled()) return;
  diffIntoPending();
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(function () { pushTimer = null; runPush(); }, typeof delay === 'number' ? delay : PUSH_DELAY);
  setStatus(ST.pending > 0 ? (tokenRole() === 'guest' ? 'guest' : 'dirty') : ST.status);
}

/* Unggah dataURL berkas pelamar → Storage + metadata row. */
function pushFilesJob(r){
  var f = r.f;
  var d = f.data;
  var del = sb.from('files').delete()
    .eq('user_id', r.user_id).eq('key', r.key).is('lamaran_id', null);
  if (!(typeof d === 'string' && d.indexOf('data:') === 0)) {
    /* baris tanpa isi (hasil pull metadata) — jangan pernah menimpa isi
       (anti-wipe v1.9.5). Hanya bersihkan duplikat tanpa objek fisik. */
    return del.then(function () { return { ok: true, skipped: true }; });
  }
  var parts = dataUrlParts(d);
  if (!parts || !parts.base64) return Promise.reject(new Error('FILE_VALIDATION: Berkas tidak terbaca — unggah ulang berkas yang sah.'));
  var mime = parts.mime;
  var blob = b64ToBlob(parts.base64, mime);
  /* v2.1.0 STANDAR NAMA & LOKASI STORAGE (ketentuan E): satu bucket privat
     dokumen-pelamar, folder per user_id (BUKAN NIK), nama berkas standar yang
     konsisten dan mudah ditelusuri, stempel waktu mencegah benturan nama:
       pelamar/<user_id>/umum/<nama-standar>-<stempel>.<ext>
     Dokumen diunggah sebelum pengajuan ada, sehingga pengikatan ke pengajuan
     dilakukan pada metadata verifikasi (lamaran.berkas.docs) — tanpa
     menduplikasi berkas per pengajuan. */
  var path = 'pelamar/' + r.user_id + '/umum/' + docStorageName(r.key) + '-' + Date.now().toString(36) + '.' + extOf(f.name, mime);
  /* Checksum SHA-256 isi byte nyata (parity validateFileWrite v1.10.2) */
  var checksumP = blob.arrayBuffer().then(function (buf) {
    return crypto.subtle.digest('SHA-256', buf).then(function (hash) {
      return Array.from(new Uint8Array(hash)).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }).catch(function () { return null; });
  /* v2.4.0 mode Drive: isi fisik → Google Drive via Edge Function
     drive-upload (validasi MIME/ukuran/kunci ulang di server), BARU baris
     metadata di Supabase (tanpa isi). storage_path tetap berformat logis
     pelamar/<uid>/... — parity guard sirek_guard_files_write. lowonganId
     untuk penempatan folder pengajuan — server verifikasi ulang dari
     lamaran milik pelamar (klien tidak dipercaya). Bind baris files →
     drive_files dilakukan setelah upsert metadata sukses. */
  if (driveMode()) {
    var lowonganId = null;
    try {
      var lams2 = myLamaran();
      var lam2 = lams2.find(function (l) { return l.lowonganId && l.submittedAt; }) || lams2.find(function (l) { return l.lowonganId; });
      lowonganId = lam2 ? lam2.lowonganId : null;
    } catch (e2) {}
    return checksumP
      .then(function (checksum) {
        return driveUploadDokumen({ key: r.key, f: f, lowonganId: lowonganId }, blob, mime).then(function (j) {
          return { checksum: checksum, storagePath: (j && j.storagePath) || path };
        });
      })
      .then(function (x) {
        var row = {
          user_id: r.user_id, key: r.key, name: f.name || null, mime: mime, size: blob.size,
          bucket: BUCKETS.dokumen, storage_path: x.storagePath, uploaded_at: iso(f.uploadedAt), lamaran_id: null
        };
        if (x.checksum) row.checksum = x.checksum;
        return sb.from('files').upsert(row, { onConflict: 'user_id,lamaran_id,key' }).then(function (res) {
          if (res && res.error) throw res.error;
          driveBindDokumen(r.user_id, r.key); /* fire-and-forget (best-effort) */
          return { ok: true };
        });
      });
  }
  return checksumP
    .then(function (checksum) { return storageUpload(BUCKETS.dokumen, path, blob, mime).then(function (up) { return { up: up, checksum: checksum }; }); })
    .then(function (x) {
      var up = x.up;
      if (up && up.error) throw up.error;
      var row = {
        user_id: r.user_id, key: r.key, name: f.name || null, mime: mime, size: blob.size,
        bucket: BUCKETS.dokumen, storage_path: path, uploaded_at: iso(f.uploadedAt), lamaran_id: null
      };
      if (x.checksum) row.checksum = x.checksum;
      return sb.from('files').upsert(row, { onConflict: 'user_id,lamaran_id,key' });
    })
    .then(function (res) {
      if (res && res.error) throw res.error;
      return { ok: true };
    });
}

/* Unggah template (superadmin) → Drive/Storage + metadata. */
function pushTemplateJob(t){
  var d = t.data;
  if (!(typeof d === 'string' && d.indexOf('data:') === 0 && d.indexOf(',') > 0)) {
    return Promise.resolve({ ok: true, skipped: true }); /* metadata-only — anti-wipe v1.10.0 */
  }
  var parts = dataUrlParts(d);
  if (!parts || !parts.base64) return Promise.reject(new Error('FILE_VALIDATION: Template tidak terbaca — unggah ulang.'));
  var mime = parts.mime;
  var blob = b64ToBlob(parts.base64, mime);
  var path = 'templates/' + t.key + '-' + Date.now().toString(36) + '.' + extOf(t.name, mime);
  /* v2.4.0 mode Drive: fisik template → TEMPLATE_DOKUMEN_SIREK via EF. */
  var upP = driveMode()
    ? driveUploadTemplate(t, blob, mime).then(function (j) { return { storagePath: (j && j.storagePath) || path }; })
    : storageUpload(BUCKETS.template, path, blob, mime).then(function (up) {
        if (up && up.error) throw up.error;
        return { storagePath: path };
      });
  return upP.then(function (x) {
    return sb.from('templates').upsert({
      key: t.key, name: t.name || null, mime: mime, size: blob.size,
      bucket: BUCKETS.template, storage_path: x.storagePath, uploaded_at: iso(t.uploadedAt)
    }, { onConflict: 'key' });
  }).then(function (res) { if (res && res.error) throw res.error; return { ok: true }; });
}

/* Foto profil: dataURL (canvas klien) → Storage arsip/avatar + users.foto
   = path fisik (database hanya menyimpan metadata/path). */
function pushUserJob(r){
  var u = r;
  var isSelf = u.id === tokenUid();
  if (isSuper()) {
    return maybeUploadAvatar(u).then(function () {
      return sb.rpc('sirek_user_admin_upsert', {
        p_row: {
          id: u.id, name: u.name, email: u.email, role: u.role,
          active: !!u.active, foto: u.fotoPath || null, created_at: iso(u.createdAt),
          roles: Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role],
          units: Array.isArray(u.units) ? u.units.filter(function (x) { return typeof x === 'string'; }) : []
        }
      }).then(function (res) {
        if (res.error) throw res.error;
        return { ok: true };
      });
    });
  }
  /* Non-superadmin: hanya perubahan foto milik sendiri (parity
     USERS_WRITE_FORBIDDEN/fotoUpdate asli). */
  if (!isSelf) return Promise.reject(new Error('USERS_WRITE_FORBIDDEN: Perubahan akun hanya dapat dilakukan melalui menu Profil dan Registrasi resmi.'));
  return maybeUploadAvatar(u).then(function () {
    if (u.fotoPath === undefined) return { ok: true, skipped: true };
    return sb.from('users').update({ foto: u.fotoPath }).eq('id', u.id).then(function (res) {
      if (res && res.error) throw res.error;
      return { ok: true };
    });
  });
}
/* u.foto dataURL (hasil pickFoto) → unggah ke storage; u.foto null → fotoPath
   ikut dinolkan (hapus foto). Bila dataURL identik dengan hasil hydrate cache
   (bukan unggahan baru), lewati unggah agar tidak berulang tiap siklus pull. */
function maybeUploadAvatar(u){
  if (typeof u.foto === 'string' && u.foto.indexOf('data:') === 0) {
    if (u.fotoPath && AV_CACHE[u.fotoPath] === u.foto) return Promise.resolve(); /* hasil hydrate — bukan unggahan baru */
    var parts = dataUrlParts(u.foto);
    if (!parts || !parts.base64) return Promise.resolve();
    var blob = b64ToBlob(parts.base64, parts.mime);
    var path = 'avatar/' + u.id + '/' + Date.now().toString(36) + '.jpg';
    /* v2.4.0 mode Drive: fisik avatar → ARSIP_SIREK/avatar/<uid> via EF. */
    var upP = driveMode()
      ? driveUploadAvatar(u, blob, parts.mime).then(function (j) { return { fotoPath: (j && j.storagePath) || path }; })
      : storageUpload(BUCKETS.arsip, path, blob, parts.mime).then(function (up) {
          if (up && up.error) throw up.error;
          return { fotoPath: path };
        });
    return upP.then(function (x) { u.fotoPath = x.fotoPath; });
  }
  if (u.foto === null && u.fotoPath) { u.fotoPath = null; }
  return Promise.resolve();
}

function pushLamaranRow(l, retried){
  var row = TABLES.lamaran.toRow(l);
  return sb.from('lamaran').upsert(row, { onConflict: 'id' }).then(function (res) {
    if (res && res.error) throw res.error;
    /* v2.4.0 mode Drive: susun folder pengajuan (Nama Formasi — Unit
       Tujuan) & pindahkan dokumen pelamar dari penampung sementara.
       Idempoten + fire-and-forget — tidak memengaruhi alur lamaran. */
    if (driveMode() && row.lowongan_id) {
      driveReparent(row.lowongan_id);
    }
    return { ok: true };
  }).catch(function (err) {
    /* FIX AUDIT 14 Des 2026 (race nomor lamaran): nomor L-xxxx dialokasikan
       dari counter lokal; dua perangkat bisa mengklaim nomor sama dan yang
       kedua menabrak UNIQUE (lamaran_pkey). Sebelumnya baris dibuang
       diam-diam oleh klasifikasi valRej → lamaran tampak "terkirim" padahal
       tidak ada di server. Kini: naikkan counter, alokasikan nomor baru,
       coba ulang (maks 3×) — lamaran tidak pernah hilang karena race.
       Pembaruan baris lama (sudah punya submittedAt) tidak pernah dinomori
       ulang agar riwayat tetap konsisten. */
    var cls = codeOf(err);
    if (cls.code === 'UNIQUE' && (retried || 0) < 3 && row.id && /^L-\d+$/.test(row.id) && !l.submittedAt) {
      DB.counters.lam = Math.max(Number(DB.counters.lam || 0), parseInt(row.id.slice(2), 10)) + 1 + (retried || 0);
      l.id = 'L-' + String(DB.counters.lam).padStart(4, '0');
      return pushLamaranRow(l, (retried || 0) + 1);
    }
    throw err;
  });
}

function runPush(){
  if (!enabled() || pushBusy) return;
  if (tokenRole() === 'guest') { setStatus(ST.pending > 0 ? 'guest' : ST.status); return; }
  if (!MIRROR) diffIntoPending();
  var jobs = [];
  /* v1.12.0 SHIELD MASS-DELETE — pertahankan persis seperti versi asli */
  var MASS_SHIELD = ['users', 'profiles', 'lamaran', 'questions', 'lowongan', 'files', 'formasi_master'];
  var delCount = {}, holdDel = {};
  DEL_ORDER.forEach(function (t) {
    if (t === 'questions' && !canBankSoal()) { PENDING[t] = {}; return; }
    Object.keys(PENDING[t] || {}).forEach(function (id) {
      if (tokenRoles().indexOf('superadmin') === -1) {
        var spec = TABLES[t];
        var exists = spec.list().some(function (r) { return spec.idOf(r) === id; });
        if (exists) {
          var row = spec.list().find(function (r) { return spec.idOf(r) === id; });
          if (!ownRowForPush(t, row)) { delete PENDING[t][id]; return; }
        }
      }
      if (!TABLES[t].list().some(function (r) { return TABLES[t].idOf(r) === id; }))
        jobs.push({ t: t, id: id, del: true });
    });
  });
  jobs.forEach(function (j) { if (j.del) delCount[j.t] = (delCount[j.t] || 0) + 1; });
  var shieldTripped = false;
  Object.keys(delCount).forEach(function (t) {
    if (MASS_SHIELD.indexOf(t) === -1) return;
    if (delCount[t] > 5) {
      shieldTripped = true;
      holdDel[t] = [];
      jobs = jobs.filter(function (j) {
        if (j.del && j.t === t) { holdDel[t].push(j.id); return false; }
        return true;
      });
    }
  });
  if (shieldTripped) {
    ST.massHold = ST.massHold || {};
    Object.keys(holdDel).forEach(function (t) {
      ST.massHold[t] = Array.from(new Set((ST.massHold[t] || []).concat(holdDel[t])));
    });
    try {
      var tbls = Object.keys(holdDel).join(', ');
      toast('SHIELD: ' + Object.keys(holdDel).map(function (t) { return delCount[t] + ' baris ' + t; }).join(', ') + ' akan DIHAPUS dari server — melebihi ambang aman. Penghapusan DITAHAN. Tinjau di Profil → Keamanan Data.', 'err');
      audit(me() ? me().id : 'system', 'MASS_DELETE_SHIELD', tbls, 'Penghapusan massal ditahan (karantina); menunggu konfirmasi eksplisit.');
    } catch (e) {}
    saveDB();
  }
  PUSH_ORDER.forEach(function (t) {
    if (t === 'questions' && !canBankSoal()) return;
    TABLES[t].list().forEach(function (r) {
      var id = TABLES[t].idOf(r);
      if (PENDING[t] && PENDING[t][id]) {
        if (!ownRowForPush(t, r)) { delete PENDING[t][id]; return; }
        /* Guard baris users tanpa hash pass (serverLogin/register/owner) —
           hanya jalur foto milik sendiri yang boleh terkirim (parity v1.3.18
           fotoUpdate + USERS_WRITE_FORBIDDEN). */
        if (t === 'users' && !r.pass && !isSuper()) {
          jobs.push({ t: t, id: id, row: r, fotoOnly: true });
          return;
        }
        jobs.push({ t: t, id: id, row: r });
      }
    });
  });
  var sj = jstr(DB.settings), cj = JSON.stringify(DB.counters || {});
  if (pushedSettingsJson !== null && sj !== pushedSettingsJson) jobs.push({ t: 'settings', id: '1', row: settingsToRow() });
  if (pushedCountersJson !== null && cj !== pushedCountersJson) countersRows().forEach(function (cr) { jobs.push({ t: 'counters', id: 'c' + cr.key, row: cr }); });

  if (!jobs.length) { ST.pending = 0; return; }
  /* periode: nonaktif dahulu (uniq_periode_aktif) */
  jobs.sort(function (a, b) {
    if (a.t === 'periode' && b.t === 'periode' && a.row && b.row) return (a.row.aktif ? 1 : 0) - (b.row.aktif ? 1 : 0);
    return 0;
  });
  pushBusy = true; setStatus('pushing');
  var chain = Promise.resolve();
  var doneRows = {}, failRows = 0;
  jobs.forEach(function (j) {
    chain = chain.then(function () {
      var run;
      if (j.del) run = execDelete(j.t, j.id);
      else if (j.t === 'files') run = pushFilesJob(j.row);
      else if (j.t === 'templates') run = pushTemplateJob(j.row);
      else if (j.t === 'users') run = pushUserJob(j.row);
      else if (j.t === 'questions') run = pushQuestionsRow(j.row);
      else if (j.t === 'lamaran') run = pushLamaranRow(j.row);
      else if (j.t === 'settings') run = sb.from('settings').upsert({ id: 1, data: j.row.data }).then(function (res) { if (res.error) throw res.error; return { ok: true }; });
      else if (j.t === 'counters') run = sb.from('counters').upsert(j.row, { onConflict: 'key' }).then(function (res) { if (res.error) throw res.error; return { ok: true }; });
      else {
        var row = TABLES[j.t].toRow(j.row);
        run = sb.from(j.t).upsert(row, { onConflict: TABLES[j.t].pk === 'user_id' ? 'user_id' : TABLES[j.t].pk })
          .then(function (res) { if (res && res.error) throw res.error; return { ok: true }; });
      }
      return run.then(function () {
        doneRows[j.t] = doneRows[j.t] || {};
        doneRows[j.t][j.id] = 1;
      }).catch(function (err) {
        var cls = codeOf(err);
        var code = cls.code;
        var msg = cls.message || errMsg(err);
        var lamRej = code === 'LAMARAN_LIMIT' || code === 'LAMARAN_WINDOW' || code === 'LAMARAN_CLOSED' || code === 'LAMARAN_NOLO' || code === 'IPK_MINIMUM';
        var valRej = code === 'PROFILE_VALIDATION' || code === 'USERS_WRITE_FORBIDDEN' || code === 'ROLES_INVALID' || code === 'ROLES_FORBIDDEN' ||
          code === 'UNITS_FORBIDDEN' || code === 'FILE_VALIDATION' || code === 'FOTO_VALIDATION' || code === 'NOTIF_VALIDATION' ||
          code === 'AUDIT_VALIDATION' || code === 'COUNTER_VALIDATION' || code === 'FORBIDDEN_FORMASI' ||
          code === 'LOWONGAN_KODE_DUPLICATE' || code === 'SOAL_PROF_KODE_INVALID' || code === 'SOAL_TINGKAT_INVALID' ||
          code === 'RLS' || code === 'UNIQUE' && j.t === 'lamaran';
        if (lamRej && j.t === 'lamaran') {
          try { TABLES.lamaran.remove(j.id); } catch (e2) {}
          doneRows[j.t] = doneRows[j.t] || {};
          doneRows[j.t][j.id] = 1;
          failRows++;
          if (failRows === 1) {
            ST.lastError = msg;
            try { toast(msg, 'warn'); } catch (e3) {}
            try { maybeRenderOnDataChange(); } catch (e4) {}
            /* v2.1.1: alasan sudah ditampilkan ke pengguna — cegah toast ganda
               dari notifyError() pada akhir batch yang sama. */
            warnedError = true;
          }
        } else if (code === 'FK' && j.row && TABLES[j.t] && TABLES[j.t].remove) {
          try { TABLES[j.t].remove(j.id); } catch (e) {}
          doneRows[j.t] = doneRows[j.t] || {};
          doneRows[j.t][j.id] = 1;
        } else if (valRej && PENDING[j.t] && PENDING[j.t][j.id]) {
          delete PENDING[j.t][j.id];
          failRows++;
          if (failRows === 1) ST.lastError = j.t + (j.id ? '[' + j.id + ']' : '') + ': ' + msg;
        } else {
          failRows++;
          if (failRows === 1) ST.lastError = j.t + (j.id ? '[' + j.id + ']' : '') + ': ' + msg;
        }
      });
    });
  });
  return chain.then(function () {
    pushedSettingsJson = jstr(DB.settings);
    pushedCountersJson = JSON.stringify(DB.counters || {});
    var cur = stateOf();
    for (var t in doneRows) {
      if (!TABLES[t]) continue;
      Object.keys(doneRows[t]).forEach(function (id) {
        if (PENDING[t]) delete PENDING[t][id];
        if (cur[t][id]) MIRROR[t][id] = cur[t][id]; else delete MIRROR[t][id];
      });
    }
    var n = 0; for (var t2 in PENDING) n += Object.keys(PENDING[t2]).length;
    ST.pending = n;
    ST.lastSync = Date.now();
    pushBusy = false;
    if (failRows) { setStatus('error'); notifyError(); }
    else { ST.lastError = ''; warnedError = false; setStatus(ST.pending > 0 ? 'dirty' : 'ok'); }
  });
}

/* Delete satu baris + kompensasi Storage (files/templates) + RPC bank soal. */
function execDelete(t, id){
  if (t === 'questions') {
    return sb.rpc('sirek_soal_delete', { p_ids: [id] }).then(function (res) {
      if (res && res.error) throw res.error;
      return { ok: true };
    });
  }
  if (t === 'files') {
    var parts = id.split('|');
    var uid = parts[0], k = parts.slice(1).join('|');
    var cur = (DB.files[uid] || {})[k];
    var rowPromise;
    if (cur && cur.storagePath) {
      rowPromise = sb.from('files').select('id,storage_path,bucket').eq('user_id', uid).eq('key', k).is('lamaran_id', null).then(function (res) {
        var rows = (res.data || []);
        var bucket = rows.length ? (rows[0].bucket || BUCKETS.dokumen) : BUCKETS.dokumen;
        var recycleThenDelete = function (row) {
        var p = sb.from('files').delete().eq('user_id', uid).eq('key', k).is('lamaran_id', null);
        if (!row || !row.storage_path) {
          return p.then(function (res2) { if (res2.error) throw res2.error; return { ok: true }; });
        }
        /* v2.4.0 mode Drive: fisik dipindahkan ke ARSIP_SIREK/recycle/<id>/
           oleh Edge Function (TIDAK dihapus — jaring pengaman recycle),
           baris metadata dihapus (trigger files_recycle menyelamatkan
           metadata). Berkas lama tidak pernah hilang sebelum pengganti
           aman — parity mekanisme recycle versi Storage di bawah. */
        if (driveMode()) {
          return driveRecycleFile({ kind: 'dokumen', id: row.id }).catch(function () { return null; })
            .then(function () {
              return p.then(function (res2) {
                if (res2.error) throw res2.error;
                return { ok: true };
              });
            });
        }
        /* Jaring pengaman recycle: download fisik → arsip-sirek/recycle/<id>/ → hapus asal */
        return storageDownload(bucket, row.storage_path).catch(function () { return null; }).then(function (blob) {
          if (!blob) {
            return p.then(function (res2) { if (res2.error) throw res2.error; return { ok: true }; });
          }
          var arcPath = 'recycle/' + row.id + '/' + (cur.name || row.key);
          return storageUpload(BUCKETS.arsip, arcPath, blob, cur.type || 'application/octet-stream').catch(function () { return null; })
            .then(function () {
              return p.then(function (res2) {
                if (res2.error) throw res2.error;
                storageRemove(bucket, [row.storage_path]).catch(function () {});
                return { ok: true };
              });
            });
        });
      };
        var row = rows[0] || null;
        if (rows.length > 1) {
          /* hapus duplikat metadata lama (tanpa fisik) lalu lanjut recycle baris utama */
          var dupIds = rows.slice(1).map(function (x) { return x.id; });
          return sb.from('files').delete().in('id', dupIds).then(function () { return recycleThenDelete(row); });
        }
        return recycleThenDelete(row);
      });
    } else {
      rowPromise = sb.from('files').delete().eq('user_id', uid).eq('key', k).is('lamaran_id', null).then(function (res) {
        if (res.error) throw res.error;
        return { ok: true };
      });
    }
    return rowPromise;
  }
  if (t === 'templates') {
    var curT = (DB.templates || {})[id];
    var delTemplate = function () {
      return sb.from('templates').delete().eq('key', id).then(function (res) {
        if (res.error) throw res.error;
        return { ok: true };
      });
    };
    /* v2.4.0 mode Drive: fisik template dipindah ke folder recycle Drive
       oleh EF (superadmin-only), lalu baris metadata dihapus klien. */
    if (driveMode()) {
      return driveRecycleFile({ kind: 'template', key: id }).catch(function () { return null; }).then(delTemplate);
    }
    return delTemplate().then(function (res) {
      if (curT && curT.storagePath) storageRemove(BUCKETS.template, [curT.storagePath]).catch(function () {});
      return res;
    });
  }
  if (t === 'users') {
    /* FIX AUDIT 14 Des 2026: DELETE pada tabel users dicabut dari
       authenticated dan penghapusan akun wajib ikut membersihkan akun
       Supabase Auth (auth.users + identities + sesi) serta objek fisik
       dokumen di Storage. Lakukan via RPC sirek_admin_delete_user
       (supabase/14-perbaikan-integritas.sql). Bila patch belum dijalankan
       (RPC tidak ditemukan), fallback ke delete langsung — bila privilege
       ditolak, error tampil jelas alih-alih diam-diam. */
    return sb.rpc('sirek_admin_delete_user', { p_uid: id }).then(function (res) {
      if (res && res.error) {
        if (/PGRST202|Could not find the function|signature/i.test(errMsg(res.error))) {
          return sb.from('users').delete().eq('id', id).then(function (res2) {
            if (res2 && res2.error) throw res2.error;
            return { ok: true, legacy: true };
          });
        }
        throw res.error;
      }
      return { ok: true };
    });
  }
  var col = t === 'profiles' ? 'user_id' : (t === 'counters' || t === 'templates') ? 'key' : 'id';
  return sb.from(t).delete().eq(col, id).then(function (res) {
    if (res && res.error) throw res.error;
    return { ok: true };
  });
}

/* Bank soal tulis (superadmin) — via RPC SECURITY DEFINER. */
function pushQuestionsRow(q){
  var payload = [{
    id: q.id, lowongan_id: q.lowonganId || null,
    prof_kode: q.profKode ? String(q.profKode).trim().toUpperCase() : null,
    text: q.text, options: q.options || [],
    answer: (q.answer === undefined ? 0 : q.answer),
    tingkat: ([1, 2, 3].indexOf(Number(q.tingkat)) !== -1 ? Number(q.tingkat) : null),
    nonaktif: q.nonaktif === true,
    created_at: iso(q.createdAt)
  }];
  return sb.rpc('sirek_soal_upsert', { p_rows: payload }).then(function (res) {
    if (res && res.error) throw res.error;
    return { ok: true };
  });
}

/* ================= PULL ================= */
var pullChain = Promise.resolve();
/* v2.0.4 PULL PAGINASI — sumber batas "1000" ============================
   PostgREST (Supabase) memotong hasil setiap SELECT pada db-max-rows
   (default 1000 baris). Selama ini pull memakai select('*') polos, sehingga
   tabel besar (users/users_view, lamaran, files, audit, notifs, dst.)
   DIAM-DIAM TERPOTONG di 1000 baris — data tidak lengkap tanpa pesan
   kesalahan apa pun. Sekarang seluruh pull memakai halaman .range()
   (Range header) sampai habis. Guard anti-loop: maksimal PULL_MAX_PAGES
   halaman. */
var PULL_PAGE = 1000;
var PULL_MAX_PAGES = 500; /* 500 × 1000 = 500.000 baris — batas pengaman */
function qAll(table, sel){
  var selQ = sel || '*';
  function loop(start, acc){
    return sb.from(table).select(selQ).range(start, start + PULL_PAGE - 1).then(function (r) {
      if (r.error) throw r.error;
      var rows = r.data || [];
      acc = acc.concat(rows);
      if (rows.length < PULL_PAGE || acc.length >= PULL_PAGE * PULL_MAX_PAGES) return acc;
      return loop(start + PULL_PAGE, acc);
    });
  }
  return loop(0, []);
}
/* Bank soal superadmin via RPC setof json — PostgREST juga menerapkan
   db-max-rows pada hasil fungsi. sirek_bank_soal (patch
   supabase/12-paginasi-bank-soal.sql) kini menerima p_limit/p_off agar
   >1000 soal ikut termuat. Bila RPC lama (tanpa parameter) masih terpasang,
   fallback sekali ke pemanggilan tanpa parameter + peringatan jelas. */
function fetchBankSoal(){
  function loop(off, acc){
    return sb.rpc('sirek_bank_soal', { p_limit: PULL_PAGE, p_off: off }).then(function (r) {
      if (r.error) {
        if (off === 0 && /PGRST202|Could not find the function|signature/i.test(errMsg(r.error))) {
          return sb.rpc('sirek_bank_soal').then(function (r2) {
            if (r2.error) throw r2.error;
            ST.lastError = 'Bank soal: RPC belum mendukung paginasi — jalankan supabase/12-paginasi-bank-soal.sql di SQL Editor agar bank soal di atas 1000 soal ikut termuat utuh.';
            return r2.data || [];
          });
        }
        throw r.error;
      }
      var rows = r.data || [];
      acc = acc.concat(rows);
      if (rows.length < PULL_PAGE) return acc;
      return loop(off + PULL_PAGE, acc);
    });
  }
  return loop(0, []);
}

function pullNow(opts){
  if (!enabled()) return Promise.resolve(false);
  if (pullBusy) return pullChain.then(function () { return pullNow(opts); });
  pullBusy = true;
  if (!opts || !opts.silent) setStatus('pulling');
  var names = pullTableNames().concat(['settings', 'counters']);
  var pulled = {};
  names.forEach(function (t) { pulled[t] = 1; });
  var remote = {};
  function q(table, sel){ return sb.from(table).select(sel || '*'); }
  var chain = Promise.resolve();
  names.forEach(function (t) {
    chain = chain.then(function () {
      var p;
      if (t === 'settings') p = q('settings').then(function (r) { if (r.error) throw r.error; remote[t] = r.data || []; });
      else if (t === 'counters') p = q('counters').then(function (r) { if (r.error) throw r.error; remote[t] = r.data || []; });
      else if (t === 'questions') {
        if (isSuper()) {
          /* v2.0.4: RPC berpaginasi (p_limit/p_off) — bank soal >1000 soal
             tidak lagi terpotong; fallback otomatis ke RPC lama bila patch
             SQL belum dijalankan. */
          p = fetchBankSoal().then(function (rows) { remote[t] = rows || []; });
        } else {
          /* pelamar: kolom yang di-grant saja (tanpa answer — parity
             rewriteQuestionsPull); RLS membatasi baris. */
          p = qAll('questions', 'id,lowongan_id,prof_kode,tingkat,text,options,created_at,nonaktif')
            .then(function (rows) { remote[t] = rows || []; });
        }
      } else {
        var src = TABLES[t].pullFrom || t;
        /* v2.0.4: qAll — pull utuh berpaginasi (bukan select polos yang
           terpotong 1000 baris oleh PostgREST). */
        p = qAll(src).then(function (rows) { remote[t] = rows || []; });
      }
      return p.catch(function (e) {
        /* tabel belum ada/policy belum terpasang → perlakukan kosong agar
           aplikasi tetap hidup; error dicatat di status internal. */
        var cls = codeOf(e);
        if (cls.code === 'SQL' || cls.code === '42501') { ST.lastError = errMsg(e); remote[t] = []; }
        else { ST.lastError = errMsg(e); remote[t] = []; }
      });
    });
  });
  var p2 = chain.then(function () {
    purgeLocalQuestions();
    var merged = {};
    Object.keys(TABLES).forEach(function (t) {
      if (!pulled[t]) return;
      merged[t] = remote[t].map(TABLES[t].fromRow);
    });
    ST.remoteHasData = !!((remote.users && remote.users.length) || (remote.lowongan && remote.lowongan.length) || (remote.settings && remote.settings.length));
    /* PULL-SHRINK GUARD (v1.12.0 parity) */
    var SHRINK_TABLES = ['questions', 'lamaran', 'users', 'profiles', 'files', 'formasi_master', 'lowongan'];
    SHRINK_TABLES.forEach(function (t) {
      if (!pulled[t]) return;
      var prevN = (DB[t] && DB[t].length) || 0;
      var newN = (merged[t] && merged[t].length) || 0;
      if (prevN >= 8 && newN < Math.ceil(prevN * 0.6)) {
        ST.dataAlert = ST.dataAlert || {};
        if (!ST.dataAlert[t] || ST.dataAlert[t].count !== newN) {
          ST.dataAlert[t] = { prev: prevN, count: newN, at: Date.now() };
          try {
            toast('PERINGATAN DATA: jumlah ' + t + ' di server turun dari ' + prevN + ' menjadi ' + newN + '. Kemungkinan salah koneksi database/branch atau penghapusan tak sah — data lokal DIPERTAHANKAN. Tinjau di Profil → Keamanan Data.', 'err');
            audit(me() ? me().id : 'system', 'ALERT_DATA_TURUN', t, prevN + ' → ' + newN + ' baris dari server (pull ditahan).');
          } catch (e) {}
        }
        merged[t] = (DB[t] || []).slice();
      } else if (ST.dataAlert && ST.dataAlert[t] && newN >= prevN) {
        delete ST.dataAlert[t];
      }
    });
    var mergedFileIds = {};
    Object.keys(TABLES).forEach(function (t) {
      if (!pulled[t]) return;
      var spec = TABLES[t];
      var seen = {};
      merged[t].forEach(function (o) {
        var id = spec.pk === 'user_id|key' ? o.user_id + '|' + o.key : o[spec.pk];
        seen[id] = 1;
        if (PENDING[t] && PENDING[t][id]) return;
        var keptLocal = spec.apply(o);
        if ((spec.pk === 'user_id|key' || spec.pk === 'key') && keptLocal) mergedFileIds[id] = o;
      });
      if (REMOTE_IDS && REMOTE_IDS[t]) {
        Object.keys(REMOTE_IDS[t]).forEach(function (id) {
          if (seen[id]) return;
          if (PENDING[t] && PENDING[t][id]) return;
          spec.remove(id);
        });
      }
    });
    if (remote.settings && remote.settings.length && !ST.pending && !pushBusy) {
      var s = jparse(remote.settings[0].data, null);
      if (s) { DB.settings = s; pushedSettingsJson = jstr(s); }
    }
    if (remote.counters && !ST.pending && !pushBusy) {
      remote.counters.forEach(function (r) { DB.counters[r.key] = Number(r.value) || 0; });
      pushedCountersJson = JSON.stringify(DB.counters || {});
    }
    var newRemoteIds = {};
    names.forEach(function (t) {
      newRemoteIds[t] = {};
      if (t === 'settings') { newRemoteIds[t]['1'] = 1; return; }
      (remote[t] || []).forEach(function (r) {
        newRemoteIds[t][t === 'counters' ? r.key : TABLES[t].idOf(TABLES[t].fromRow(r))] = 1;
      });
    });
    var oldMirror = MIRROR || {};
    var cur = stateOf();
    MIRROR = {};
    for (var t2 in TABLES) {
      MIRROR[t2] = {};
      Object.keys(cur[t2]).forEach(function (id) {
        if (newRemoteIds[t2] && newRemoteIds[t2][id] && !(PENDING[t2] && PENDING[t2][id])) {
          if (t2 === 'files' && mergedFileIds[id]) {
            var mf = mergedFileIds[id];
            MIRROR[t2][id] = JSON.stringify({ user_id: mf.user_id, key: mf.key, f: { id: mf.f.id, name: mf.f.name || '', type: mf.f.type || '', size: mf.f.size || 0, data: '', uploadedAt: mf.f.uploadedAt } });
          } else if (t2 === 'templates' && mergedFileIds[id]) {
            var mt = mergedFileIds[id];
            MIRROR[t2][id] = JSON.stringify({ key: mt.key, name: mt.name || '', mime: mt.mime || '', size: mt.size || 0, data: '', uploadedAt: mt.uploadedAt });
          } else {
            MIRROR[t2][id] = cur[t2][id];
          }
        } else if (PENDING[t2] && PENDING[t2][id] && oldMirror[t2] && oldMirror[t2][id]) {
          MIRROR[t2][id] = oldMirror[t2][id];
        }
      });
    }
    REMOTE_IDS = newRemoteIds;
    ST.lastSync = Date.now();
    LAST_FP = null; lastFullAt = Date.now();
    hydrateAvatars();
    setStatus(tokenRole() === 'guest' && ST.pending ? 'guest' : (ST.pending > 0 ? 'dirty' : 'ok'));
    maybeRenderOnDataChange();
    if (!(opts && opts.silent)) maybeRender();
    return true;
  }).catch(function (err) {
    ST.lastError = errMsg(err);
    if (!/terlalu banyak|429/i.test(ST.lastError)) setStatus('error');
    notifyError();
    return false;
  }).then(function (res) {
    pullBusy = false;
    return res;
  });
  pullChain = p2.then(function () {}, function () {});
  return p2;
}

/* ---------- Render & UI (parity 09-db-sync asli) ---------- */
function modalOpen(){ return !!document.querySelector('.modal-overlay'); }
function maybeRender(){
  try {
    if (modalOpen()) return;
    if (typeof DB === 'undefined' || !DB) return;
    if (DB.session && location.hash.indexOf('/ujian') >= 0) return;
    if (typeof render === 'function') render();
  } catch (e) {}
}
var _dataFp = '';
function dataFingerprint(){
  return JSON.stringify([
    DB.lowongan.map(function (x) { return x.id + ':' + x.status + ':' + x.kuota + ':' + (x.jabatan || '') + ':' + (x.syarat || '').length; }),
    DB.lamaran.map(function (x) { return x.id + ':' + x.stage + ':' + (x.berkas && x.berkas.status); }),
    DB.notifs.length + ':' + DB.notifs.filter(function (n) { return !n.read; }).length,
    DB.users.length, DB.questions.length,
    Object.keys(DB.templates || {}).sort().map(function (k) {
      var t = DB.templates[k] || {};
      return k + ':' + (t.uploadedAt || 0) + ':' + (t.size || 0) + ':' + (t.name || '').length;
    }).join('|')
  ]);
}
function maybeRenderOnDataChange(){
  try {
    var f = dataFingerprint();
    if (f === _dataFp) return;
    var first = (_dataFp === '');
    _dataFp = f;
    if (first) return;
    var a = null;
    try { a = document.activeElement; } catch (e) {}
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
    maybeRender();
  } catch (e) {}
}
function notifyError(){
  if (warnedError) return;
  warnedError = true;
  /* v2.1.1 AUDIT (ketentuan D & stabilitas): sebelumnya fungsi ini STUB —
     kegagalan push (Storage/RLS/jaringan pada files, notifs, users, dll.)
     tidak pernah terlihat pengguna; data tertahan diulang senyap dan bisa
     hilang saat reload. Kini satu toast jelas per episode kegagalan
     (warnedError direset ketika push kembali sukses). */
  try {
    toast('Sebagian perubahan BELUM tersimpan di server: ' + (ST.lastError || 'galat tidak diketahui') +
      '. Sistem mengulang otomatis — periksa koneksi dan pantau Profil → Keamanan Data.', 'err', 'Sinkronisasi');
  } catch (e) {}
}
function pill(){
  var el = document.getElementById('sync-pill');
  if (!el) { el = document.createElement('div'); el.id = 'sync-pill'; el.style.cssText = 'display:none'; document.body.appendChild(el); }
  return el;
}
function banner(){
  var el = document.getElementById('sync-banner');
  if (!el) { el = document.createElement('div'); el.id = 'sync-banner'; el.style.cssText = 'display:none'; document.body.appendChild(el); }
  el.style.display = 'none';
  return el;
}
function setStatus(s){ ST.status = s; }

function autoTick(){
  if (!enabled()) return;
  if (document.hidden) return;
  if (AUTH.ready && isGuest() && ST.pending) { /* tamu tidak menulis */ }
  if (ST.pending && !isGuest()) runPush();
  else maybePull();
}

/* ---------- Health (RPC sirek_health) ---------- */
var HEALTH = null;
function probeHealth(force){
  if (!sb) { HEALTH = null; return Promise.resolve(null); }
  return sb.rpc('sirek_health').then(function (r) {
    if (r.error) { HEALTH = null; return { ok: false, db: { configured: true, reachable: false } }; }
    HEALTH = r.data;
    return HEALTH;
  }).catch(function () { HEALTH = null; return null; });
}
function healthTick(){
  if (!enabled()) return;
  probeHealth(true).then(function (h) {
    if (!AUTH.ready) return;
    if (!h || !h.db || !h.db.reachable) { setStatus('off'); return; }
    if (!inited) { init(); return; }
    if (!document.hidden) maybePull();
  });
}

/* ---------- Fingerprint gating (RPC sirek_sync_fp) ---------- */
var LAST_FP = null, lastFullAt = 0;
function fetchMeta(){
  if (!sb) return Promise.resolve(null);
  var kind = isGuest() ? 'guest' : (isSuper() ? 'superadmin' : 'staff');
  return sb.rpc('sirek_sync_fp', { p_kind: kind }).then(function (r) {
    if (r.error) return null;
    return (r.data && typeof r.data === 'string') ? r.data : null;
  }).catch(function () { return null; });
}
function maybePull(){
  if (!enabled() || !inited || !AUTH.ready) return Promise.resolve(false);
  return fetchMeta().then(function (fp) {
    if (!fp) return false;
    if (LAST_FP === null) { LAST_FP = fp; return false; }
    var n = Date.now();
    if (fp !== LAST_FP || n - lastFullAt >= HARD_PULL_MS) return pullNow({ silent: true });
    return false;
  });
}

/* ---------- Timers & init ---------- */
var inited = false;
var timersBound = false;
function bindTimers(){
  if (timersBound) return;
  timersBound = true;
  setInterval(autoTick, PULL_MS);
  setInterval(healthTick, HEALTH_MS);
  window.addEventListener('focus', onVis);
  document.addEventListener('visibilitychange', onVis);
  var lastNavPull = 0;
  window.addEventListener('hashchange', function () {
    if (!enabled() || !inited || document.hidden) return;
    var t = Date.now();
    if (t - lastNavPull < 3000) return;
    lastNavPull = t;
    pullNow({ silent: true });
  });
  window.addEventListener('beforeunload', function () { if (ST.pending && !isGuest()) runPush(); });
}
function onVis(){ if (!document.hidden && enabled() && inited && !ST.pending && AUTH.ready) pullNow({ silent: true }); }
function reconnect(){
  diffIntoPending();
  MIRROR = null; REMOTE_IDS = null; ST.remoteHasData = false; inited = false;
  init();
}
function init(){
  if (!sb) { setStatus('off'); return; }
  bindTimers();
  loadAuth().then(function () {
    if (inited) { pullNow().then(maybeRender); return; }
    inited = true;
    if (!MIRROR) MIRROR = stateOf();
    REMOTE_IDS = {};
    setStatus('connecting');
    pullNow().then(function () {
      window.__sirekFreshSeed = false;
      maybeRender();
      if (!isGuest()) queuePush();
    });
  });
  if (!sb.auth.__sirekBounded) {
    sb.auth.__sirekBounded = true;
    sb.auth.onAuthStateChange(function (evt, sess) {
      if (evt === 'SIGNED_OUT') {
        AUTH.authUid = null; AUTH.appUser = null; AUTH.role = 'guest'; AUTH.roles = [];
        reconcileSession();
      } else if (sess && sess.user && evt !== 'INITIAL_SESSION') {
        AUTH.session = sess; AUTH.authUid = sess.user.id;
        AUTH.exp = (sess.expires_at ? sess.expires_at * 1000 : Date.now() + 3600e3);
        fetchAppUser().then(function () { reconcileSession(); });
      }
    });
  }
}

/* ---------- flush — tunggu seluruh baris pending ter-push ---------- */
function flushNow(){
  if (!enabled()) return Promise.reject(new Error('Konfigurasi Supabase belum terisi — data belum dapat disimpan. Isi window.SIREK_CONFIG di index.html.'));
  if (!inited) return Promise.reject(new Error('Sinkronisasi belum siap — muat ulang halaman, lalu simpan lagi.'));
  if (isGuest()) return Promise.reject(new Error('Sesi tidak aktif — masuk kembali, lalu simpan lagi.'));
  if (!ST.pending) return Promise.resolve(true);
  return new Promise(function (resolve) {
    var t0 = Date.now(), err0 = ST.lastError;
    queuePush(0);
    (function check() {
      if (!ST.pending) { resolve(ST.lastError === err0); return; }
      if (Date.now() - t0 > 15000) { resolve(false); return; }
      setTimeout(check, 250);
    })();
  });
}
function resetTok(){ /* sesi dikelola Supabase Auth — tidak ada token manual */ }

/* ---------- Test koneksi (kartu Status Sistem) ---------- */
function testConnection(){
  return probeHealth(true).then(function (h) {
    if (h && h.db && h.db.configured && h.db.reachable) return { ok: true, users: h.db.users };
    return { ok: false, error: (h && h.db && h.db.error) || 'Belum dapat terhubung ke Supabase. Periksa konfigurasi (window.SIREK_CONFIG) dan kebijakan RLS, lalu muat ulang.' };
  });
}

/* ---------- hydrate thumbnail dokumen (parity 08-boot setInterval) ---------- */
function hydrateDocThumbs(){
  var imgs;
  try { imgs = document.querySelectorAll('img.doc-thumb[data-fid]'); } catch (e) { return; }
  Array.prototype.forEach.call(imgs, function (el) {
    if (el.getAttribute('data-hy')) return;
    el.setAttribute('data-hy', '1');
    var fid = el.getAttribute('data-fid') || '';
    if (!fid) return;
    var at = el.getAttribute('data-at') || '';
    var f = null;
    Object.keys(DB.files || {}).some(function (uid) {
      return Object.keys(DB.files[uid] || {}).some(function (k) {
        if (String((DB.files[uid][k] || {}).id) === fid) { f = DB.files[uid][k]; return true; }
        return false;
      });
    });
    var target = f || { id: fid, uploadedAt: at };
    fetchFileData(target).then(function (url) { if (url && el.isConnected) el.src = url; })
      .catch(function () { /* ikon latar tetap */ });
  });
}

/* ---------- fetchAuthed — tetap disediakan (shim internal memakai fetch) ---------- */
function fetchAuthed(url, opts, retried){
  var o = opts || {};
  var tp = tokenPayload() || {};
  var h = Object.assign({}, o.headers || {}, tp.t ? { 'Authorization': 'Bearer ' + tp.t } : {});
  return fetch(url, Object.assign({}, o, { headers: h })).then(function (r) {
    if (r.status === 401 && !retried && !isGuest()) return fetchAuthed(url, opts, true);
    return r;
  });
}

/* ==================================================================
   AUTH — Supabase Auth (pesan & bentuk respons identik dengan api/_auth.js)
   ================================================================== */
function userFullOf(u){
  var roles = (Array.isArray(u.roles) && u.roles.length) ? u.roles : (u.role ? [u.role] : []);
  return { id: u.id, name: u.name, email: u.email, role: u.role, roles: roles,
    active: u.active !== false, foto: u.foto || null, createdAt: u.createdAt || Date.now() };
}
function serverLogin(email, pass, otp){
  if (!sb) return Promise.resolve({ ok: false, off: true, err: 'Konfigurasi Supabase belum terisi — hubungi administrator.' });
  return probeHealth().then(function (h) {
    if (!h || !h.db || !h.db.reachable) return { ok: false, off: true, err: 'Layanan tidak dapat diakses saat ini. Silakan coba beberapa saat lagi.' };
    return sb.auth.signInWithPassword({ email: email, password: pass }).then(function (res) {
      if (res.error) {
        var m = errMsg(res.error).toLowerCase();
        /* v2.0.1 FIX: GoTrue mengembalikan SATU pesan yang sama ("Invalid login
           credentials") untuk email tak dikenal maupun sandi salah — tidak
           mungkin dibedakan dari sisi klien. Sebelumnya keliru dipetakan ke
           "Email tidak terdaftar." (EMAIL_NOT_FOUND), yang memicu jalur
           daftar-ulang pelamar → 409 → loop "Email sudah terdaftar" tanpa
           henti. Sekarang: pesan jujur + kode WRONG_PASS. */
        if (m.indexOf('invalid login credentials') >= 0) return { ok: false, status: 401, err: 'Email atau kata sandi salah.', code: 'WRONG_PASS' };
        if (m.indexOf('email not confirmed') >= 0) return { ok: false, status: 403, err: 'Email belum dikonfirmasi. Hubungi Superadmin bila Anda baru saja dibuatkan akun staf.' };
        if (m.indexOf('too many') >= 0 || res.error.status === 429) return { ok: false, status: 429, err: 'Terlalu banyak percobaan — coba lagi sebentar.' };
        return { ok: false, status: res.error.status || 401, err: 'Email atau kata sandi salah.', code: 'WRONG_PASS' };
      }
      var sess = res.data && res.data.session;
      if (!sess) return { ok: false, off: true, err: 'Sesi tidak dapat dibuat — coba lagi.' };
      AUTH.session = sess; AUTH.authUid = sess.user.id;
      AUTH.exp = (sess.expires_at ? sess.expires_at * 1000 : Date.now() + 3600e3);
      return fetchAppUser().then(function (found) {
        /* v2.1.1: pemeriksaan pengguna dipecah menjadi rantai dua tahap.
           Tahap 1 (blok ini) hanya menyelesaikan kendala akses/penautan dan
           mengembalikan null (lanjut) ATAU objek respons gagal (berhenti).
           Tahap 2 (.then berikutnya) menjalankan alur login utama sehingga
           keberhasilan penautan mandiri benar-benar MELANJUTKAN login —
           tidak berhenti di tengah rantai seperti versi pertama. */
        if (found && AUTH.appUser) return null;
        /* Bedakan TIGA kondisi — jangan menyalahkan "auth_uid kosong"
           untuk galat server yang berbeda:
           (1) QUERY DITOLAK (permission denied/403, dll.) — insiden nyata
               15 Des 2026: grant users_view tercabut patch 14 → SEMUA login
               gagal 403. Pesan jujur + arahkan patch 16.
           (2) Baris memang belum tertaut → coba PENAUTAN MANDIRI yang aman
               (RPC sirek_tautkan_akun_saya: email cocok, tunggal, non-
               superadmin, auth_uid masih NULL) — bila berhasil, lanjut login
               TANPA menutup sesi.
           (3) Penautan mandiri tidak memungkinkan → signOut + pesan jujur
               (skrip 13 oleh panitia). */
        var lookErr = AUTH.userLookupErr;
        if (lookErr) {
          var denied = (lookErr.code === '42501') || /permission denied/i.test(lookErr.message || '') || /40[13]/.test(String(lookErr.status || ''));
          var msgErr = denied
            ? 'Login terhenti: server menolak akses data pengguna (403 Permission denied pada users_view). Penyebab: grant view belum dipulihkan — Superadmin perlu menjalankan supabase/16-perbaikan-login.sql (idempotent, ±2 detik).'
            : 'Login terhenti: server gagal membaca data pengguna. Pesan teknis: ' + (lookErr.message || 'tidak diketahui') + '.';
          return sb.auth.signOut().then(function () {
            AUTH.authUid = null; AUTH.appUser = null;
            return { ok: false, status: denied ? 403 : 500, err: msgErr, code: 'LOOKUP_DENIED' };
          });
        }
        return sb.rpc('sirek_tautkan_akun_saya').then(function (tl) {
          if (tl.data === true) {
            /* penautan berhasil — baris users kini memuat auth_uid pemanggil */
            return fetchAppUser().then(function (found2) {
              if (found2 && AUTH.appUser) return null; /* lanjut ke tahap 2 */
              return sb.auth.signOut().then(function () {
                AUTH.authUid = null; AUTH.appUser = null;
                return { ok: false, status: 404, err: 'Penautan mandiri sempat dilakukan tetapi data pengguna masih belum terbaca — coba login lagi; bila tetap gagal hubungi Superadmin.', code: 'EMAIL_NOT_FOUND' };
              });
            });
          }
          return sb.auth.signOut().then(function () {
            AUTH.authUid = null; AUTH.appUser = null;
            return { ok: false, status: 404, err: 'Sesi autentikasi terbuka, tetapi akun belum tertaut dengan data pengguna SIREK. Bila akun ini dari impor data lama: akun dengan email yang sama kini dapat menautkan sendiri saat login (pastikan Superadmin sudah menjalankan supabase/16-perbaikan-login.sql), atau hubungi Superadmin untuk penautan massal (supabase/13-tautkan-akun-auth.sql). Belum punya akun? Gunakan pendaftaran pelamar.', code: 'EMAIL_NOT_FOUND' };
          });
        }).catch(function () {
          /* RPC tidak tersedia (patch 16 belum dijalankan) → signOut + pesan jujur */
          return sb.auth.signOut().then(function () {
            AUTH.authUid = null; AUTH.appUser = null;
            return { ok: false, status: 404, err: 'Sesi autentikasi terbuka, tetapi akun belum tertaut dengan data pengguna SIREK (auth_uid kosong — akun berasal dari impor data lama). Hubungi Superadmin agar menjalankan supabase/16-perbaikan-login.sql (perbaikan akses + penautan mandiri) atau supabase/13-tautkan-akun-auth.sql (penautan massal).', code: 'EMAIL_NOT_FOUND' };
          });
        });
      }).then(function (stop) {
        if (stop) return stop;
        var u = AUTH.appUser;
        if (!u.active) {
          return sb.auth.signOut().then(function () {
            return { ok: false, status: 403, err: 'Akun Anda dinonaktifkan. Hubungi Superadmin.' };
          });
        }
        var roles = myRoles();
        var NEEDS_2FA = ['superadmin', 'operator'];
        var twoFaNeeded = roles.some(function (r) { return NEEDS_2FA.indexOf(r) !== -1; });
        var enabled2fa = !!AUTH.appUser._totpEnabled;
        if (twoFaNeeded && enabled2fa) {
          var otpv = String(otp || '').trim();
          if (!otpv) {
            return sb.auth.signOut().then(function () {
              return { need2fa: true, err: 'Kode verifikasi dua langkah (OTP) diperlukan.' };
            });
          }
          return sb.rpc('sirek_2fa_login_verify', { p_otp: otpv }).then(function (r) {
            if (r.error) {
              var cls = codeOf(r.error);
              var st = cls.code === 'OTP_RATE' ? 429 : 401;
              var msg = cls.code === 'OTP_RATE' ? 'Terlalu banyak percobaan OTP — tunggu satu menit.'
                : (cls.code === 'OTP_INVALID' ? 'Kode OTP salah atau kedaluwarsa — gunakan kode terbaru.' : errMsg(r.error));
              return sb.auth.signOut().then(function () { return { ok: false, status: st, err: msg, code: cls.code }; });
            }
            return sb.rpc('sirek_after_login').then(function () { return null; }).catch(function () { return null; })
              .then(function () { return loginDone(u); });
          });
        }
        return sb.rpc('sirek_after_login').then(function () { return null; }).catch(function () { return null; })
          .then(function () { return loginDone(u); });

        function loginDone(u2) {
          return { ok: true, token: 'supabase-session', role: u2.role, roles: myRoles().slice(), user: userFullOf(u2), twoFaNeeded: twoFaNeeded && !enabled2fa };
        }
      });
    }).catch(function (e) {
      return { ok: false, off: true, err: errMsg(e) };
    });
  });
}

function serverRegister(payload){
  if (!sb) return Promise.resolve({ ok: false, off: true, err: 'Konfigurasi Supabase belum terisi — hubungi administrator.' });
  var email = String(payload.email || '').trim().toLowerCase();
  var pass = String(payload.pass || '');
  var name = String(payload.name || '').trim();
  var phone = String(payload.phone || '').trim();
  /* v2 REGISTRASI ATOMIK — ketentuan brief registrasi pelamar:
     SATU RPC (sirek_daftar_pelamar) membuat auth.users (LANGSUNG
     terkonfirmasi — tanpa verifikasi email) + auth.identities + users
     (role dipaksa 'pelamar' di server) + profiles dalam SATU transaksi.
     Gagal di langkah mana pun = rollback utuh → tidak ada akun Auth aktif
     tanpa profil. Tidak bergantung persetujuan superadmin.
     Setelah sukses: langsung login (signInWithPassword) → dashboard. */
  return sb.rpc('sirek_daftar_pelamar', { p_name: name, p_email: email, p_pass: pass, p_phone: phone }).then(function (r) {
    if (r.error) {
      var m = errMsg(r.error);
      var ml = m.toLowerCase();
      if (m.indexOf('409:') === 0 || ml.indexOf('sudah terdaftar') >= 0 || ml.indexOf('already registered') >= 0 || ml.indexOf('already been registered') >= 0)
        return { ok: false, status: 409, err: 'Email sudah terdaftar — silakan masuk dengan akun tersebut.' };
      if (ml.indexOf('minimal 8') >= 0) return { ok: false, status: 400, err: 'Kata sandi minimal 8 karakter.' };
      if (m.indexOf('VALIDASI:') === 0) return { ok: false, status: 400, err: m.replace(/^VALIDASI:\s*/, '') };
      return { ok: false, status: 400, err: m };
    }
    /* Akun langsung aktif → langsung buka sesi (tanpa menunggu apa pun) */
    return sb.auth.signInWithPassword({ email: email, password: pass }).then(function (res) {
      if (res.error || !(res.data && res.data.session)) {
        /* Praktis tidak terjadi (akun terkonfirmasi); akun tetap ada & profil utuh —
           pengguna cukup login manual. BUKAN akun yatim. */
        return { ok: false, status: 401, err: 'Akun berhasil dibuat. Sesi gagal dibuka otomatis (' + errMsg(res.error || {}) + ') — silakan masuk dengan email & sandi Anda.' };
      }
      var sess = res.data.session;
      AUTH.session = sess; AUTH.authUid = sess.user.id;
      AUTH.exp = (sess.expires_at ? sess.expires_at * 1000 : Date.now() + 3600e3);
      return fetchAppUser().then(function () {
        return { ok: true, token: 'supabase-session', role: 'pelamar', roles: ['pelamar'], user: userFullOf(AUTH.appUser || { id: myAppId(), name: name, email: email, role: 'pelamar', roles: ['pelamar'], active: true, createdAt: Date.now() }) };
      });
    });
  }).catch(function (e) {
    return { ok: false, off: true, err: errMsg(e) };
  });
}

function serverPass(pass, old, targetUid){
  if (!sb) return Promise.resolve({ ok: false, off: true, err: 'Konfigurasi Supabase belum terisi.' });
  if (pass && String(pass).length < 8) return Promise.resolve({ ok: false, status: 400, err: 'Kata sandi minimal 8 karakter.' });
  if (targetUid && targetUid !== tokenUid()) {
    if (!isSuper()) return Promise.resolve({ ok: false, status: 403, err: 'Anda tidak memiliki akses ke akun tersebut.', code: 'FORBIDDEN_USER' });
    return sb.rpc('sirek_admin_reset_pass', { p_uid: targetUid, p_pass: String(pass) }).then(function (r) {
      if (r.error) { var cls = codeOf(r.error); return { ok: false, status: 400, err: cls.message || errMsg(r.error) }; }
      return { ok: true, revoked: true };
    });
  }
  /* Ubah sandi sendiri: verifikasi sandi lama di server (RPC) lalu updateUser. */
  return sb.rpc('sirek_verify_pass', { p_pass: String(old == null ? '' : old) }).then(function (r) {
    if (r.error || r.data !== true) return { ok: false, status: 400, err: 'Kata sandi lama salah.', code: 'OLD_PASS' };
    return sb.auth.updateUser({ password: String(pass) }).then(function (res) {
      if (res.error) return { ok: false, status: res.error.status || 400, err: errMsg(res.error) };
      return { ok: true };
    });
  }).catch(function (e) { return { ok: false, off: true, err: errMsg(e) }; });
}

function serverLogout(){
  if (!sb) return Promise.resolve(false);
  try {
    return sb.auth.signOut({ scope: 'global' }).then(function () { return true; }).catch(function () { return false; });
  } catch (e) { return Promise.resolve(false); }
}

function serverCreateUser(payload){
  if (!sb) return Promise.resolve({ ok: false, off: true, err: 'Konfigurasi Supabase belum terisi.' });
  if (!isSuper()) return Promise.resolve({ ok: false, status: 403, err: 'Pembuatan akun hanya dapat dilakukan oleh Superadmin.', code: 'FORBIDDEN' });
  return sb.rpc('sirek_admin_create_user', {
    p_id: String(payload.id || ''), p_name: String(payload.name || ''),
    p_email: String(payload.email || '').trim().toLowerCase(), p_pass: String(payload.pass || ''),
    p_active: payload.active === undefined ? true : !!payload.active,
    p_roles: Array.isArray(payload.roles) ? payload.roles : ['pelamar'],
    p_phone: String(payload.phone || '')
  }).then(function (r) {
    if (r.error) { var cls = codeOf(r.error); return { ok: false, status: 400, err: cls.message || errMsg(r.error), code: cls.code }; }
    var u = r.data;
    return { ok: true, user: { id: u.id, name: u.name, email: u.email, role: u.role, roles: u.roles, active: u.active, createdAt: ts(u.created_at) } };
  }).catch(function (e) { return { ok: false, off: true, err: errMsg(e) }; });
}

function forgotRequest(email){
  if (!sb) return Promise.resolve({ ok: false, err: 'Konfigurasi Supabase belum terisi.' });
  return fetchAuthed('api/forgot-request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email }) })
    .then(function (r) { return r.json().then(function (b) { return Object.assign({ _status: r.status }, b); }); })
    .then(function (b) {
      return { ok: b.ok === true, status: b._status, email: b.email, ttlMinutes: b.ttlMinutes, token: b.token, err: b.message };
    })
    .catch(function () { return { ok: false, err: 'Layanan tidak dapat dihubungi.' }; });
}

/* ==================================================================
   SHIM fetch('api/…') — seluruh endpoint /api/* versi lama dipetakan
   ke Supabase. View tidak mengenal perbedaan apa pun (bentuk respons
   identik: status, ok, json(), blob(), headers.get()).
   ================================================================== */
var _origFetch = window.fetch.bind(window);
window.fetch = function (input, init) {
  var url = (typeof input === 'string') ? input : (input && input.url) || '';
  if (typeof url === 'string' && /^api\//.test(url.replace(/^https?:\/\/[^/]+\//, '')) ) {
    if (/^https?:/i.test(url)) {
      var u2 = url.replace(/^https?:\/\/[^/]+\//, '');
      if (/^api\//.test(u2)) url = u2;
    }
  }
  if (typeof url === 'string' && /^api\//.test(url)) return apiRoute(url, init || {});
  return _origFetch(input, init);
};
function jsonResp(status, obj, headers){
  return new Response(JSON.stringify(obj), { status: status, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers || {}) });
}
function errResp(status, msg, code){ return jsonResp(status, Object.assign({ message: msg }, code ? { code: code } : {})); }

function apiRoute(path, init){
  var u = new URL(path, 'http://sirek.local');
  var p = u.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
  var method = (init.method || 'GET').toUpperCase();
  if (!sb) return Promise.resolve(errResp(503, 'Konfigurasi Supabase belum terisi. Isi window.SIREK_CONFIG di index.html (URL + Anon Key), lalu muat ulang halaman.', 'NO_CONFIG'));
  if (AUTH.ready && !isGuest() && AUTH.session) {
    /* refresh token bila mendekati kedaluwarsa — transparan bagi pemanggil */
  }
  switch (true) {
    case (p === 'health'): return apiHealth();
    case (p === 'reset'): return apiReset(init);
    case (p === 'cbt'): return apiCbt(init);
    case (p === 'template'): return apiTemplate(u);
    case (p === 'file'): return apiFile(u);
    case (p === 'soal-import'): return apiSoalImport(init);
    case (p === 'soal-ekspor'): return apiSoalEkspor(init, method);
    case (p === 'pelamar'): return apiExportPelamar();
    case (p === 'profil-pelamar'): return apiExportProfilPelamar();
    case (p === 'doc-audit'): return apiDocAudit(u);
    case (p === '2fa' || p.indexOf('2fa/') === 0): return api2fa(p, init);
    case (p === 'forgot-request'): return apiForgot(init);
    case (p === 'guest'): return Promise.resolve(jsonResp(200, { ok: true, token: 'anon', role: 'guest' }));
    default: return Promise.resolve(errResp(404, 'Endpoint tidak tersedia pada versi Supabase: ' + p));
  }
}

function apiHealth(){
  return probeHealth(true).then(function (h) {
    if (!h) return jsonResp(200, { ok: false, service: 'sirek-api', time: new Date().toISOString(), db: { configured: false, reachable: false, error: 'Konfigurasi Supabase belum terisi' }, version: window.SIREK_VERSION });
    var out = { ok: !!h.ok, service: 'sirek-api', time: h.time || new Date().toISOString(), db: h.db || {}, version: h.version || window.SIREK_VERSION };
    return jsonResp(200, out);
  });
}

function apiForgot(init){
  if (!isSuper()) return Promise.resolve(errResp(403, 'Hanya Superadmin yang dapat menerbitkan token pemulihan sandi.', 'FORBIDDEN'));
  return readBody(init).then(function (b) {
    var email = String((b && b.email) || '').trim().toLowerCase();
    if (!email || email.length > 200) return errResp(400, 'Email tidak valid.', 'BAD_EMAIL');
    return sb.rpc('sirek_admin_issue_reset', { p_email: email }).then(function (r) {
      if (r.error) { var cls = codeOf(r.error); return errResp(cls.code === 'NO_USER' ? 404 : 400, cls.message || errMsg(r.error), cls.code); }
      return jsonResp(200, r.data);
    });
  });
}

function apiReset(init){
  return readBody(init).then(function (b) {
    var token = String((b && b.token) || '').trim();
    var pass = String((b && b.pass) || '');
    if (!/^[0-9a-f]{64}$/.test(token) || pass.length < 8 || pass.length > 72)
      return errResp(400, 'Tautan pemulihan tidak valid atau kata sandi baru tidak memenuhi syarat (minimal 8 karakter).', 'BAD_REQUEST');
    return sb.rpc('sirek_reset_pass', { p_token: token, p_pass: pass }).then(function (r) {
      if (r.error) { var cls = codeOf(r.error); return errResp(400, cls.message || errMsg(r.error), cls.code); }
      return jsonResp(200, r.data);
    });
  });
}

function readBody(init){
  try {
    if (init && typeof init.body === 'string') return Promise.resolve(JSON.parse(init.body));
    if (init && init.body && typeof init.body === 'object') return Promise.resolve(init.body);
  } catch (e) { return Promise.resolve({}); }
  return Promise.resolve({});
}

function apiCbt(init){
  if (isGuest()) return Promise.resolve(errResp(401, 'Sesi Anda telah berakhir — muat ulang halaman.'));
  if (myRoles().indexOf('pelamar') === -1) return Promise.resolve(errResp(403, 'Layanan ujian hanya untuk akun pelamar.', 'FORBIDDEN'));
  return readBody(init).then(function (b) {
    var action = b && typeof b.action === 'string' ? b.action : '';
    if (action !== 'start' && action !== 'submit') return errResp(400, 'Aksi tidak dikenal — gunakan action=start atau action=submit.', 'BAD_ACTION');
    var rpcName = action === 'start' ? 'sirek_cbt_start' : 'sirek_cbt_submit';
    return sb.rpc(rpcName, action === 'submit' ? { p_answers: (b.answers && typeof b.answers === 'object') ? b.answers : {} } : {})
      .then(function (r) {
        if (r.error) {
          var cls = codeOf(r.error);
          var st = { EXAM_LOCKED: 403, NO_ACTIVE_EXAM: 404, BANK_SOAL_KURANG: 400, NO_ALLOCATION: 400, BAD_REQUEST: 400 }[cls.code] || 502;
          return jsonResp(st, Object.assign({ message: cls.message || errMsg(r.error) }, cls.code ? { code: cls.code } : {}));
        }
        return jsonResp(200, r.data);
      });
  });
}

/* ---------- Unduh template dari Storage ---------- */
function tplRecord(key){
  return sb.from('templates').select('key,name,mime,size,storage_path,bucket,uploaded_at').eq('key', key).maybeSingle();
}
function apiTemplate(u){
  if (isGuest()) return Promise.resolve(errResp(403, 'Masuk dengan akun pelamar untuk mengunduh template dokumen.', 'READONLY'));
  var key = String(u.searchParams.get('key') || '').trim();
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/i.test(key)) return Promise.resolve(errResp(400, 'Kunci template tidak valid.'));
  /* v2.4.0 mode Drive: isi template via drive-preview (blob) — bentuk
     Response tidak berubah bagi pemanggil; fallback Storage bila baris
     lama belum dimigrasikan / EF tidak terjangkau. */
  if (driveMode()) {
    return drivePreviewBlob('template', { key: key }).then(function (blob) {
      sb.rpc('sirek_log_event', { p_action: 'UNDUH_TEMPLATE', p_target: key, p_detail: 'Unduh template ' + key + ' via layanan dokumen (Google Drive)' }).then(function () {}, function () {});
      return new Response(blob, { status: 200, headers: {
        'Content-Type': blob.type || 'application/octet-stream',
        'Cache-Control': 'private, no-store'
      } });
    }).catch(function (e) {
      if (e && e.code === 'EMPTY_FILE') return errResp(404, 'Berkas template tidak tersedia — minta panitia mengunggah ulang.');
      return errResp(502, errMsg(e) || 'Berkas template tidak dapat diambil.');
    });
  }
  return tplRecord(key).then(function (r) {
    if (r.error) return errResp(502, errMsg(r.error));
    if (!r.data) return errResp(404, 'Template belum diunggah panitia.');
    var row = r.data;
    if (!row.storage_path) return errResp(404, 'Berkas template tidak tersedia — minta panitia mengunggah ulang.');
    var bucket = row.bucket || BUCKETS.template;
    return storageDownload(bucket, row.storage_path).then(function (blob) {
      var nm = String(row.name || (key + '-template')).replace(/[\r\n\t"\\]/g, ' ').trim() || (key + '-template');
      var ascii = nm.replace(/[^\x20-\x7E]/g, '_');
      sb.rpc('sirek_log_event', { p_action: 'UNDUH_TEMPLATE', p_target: key, p_detail: 'Unduh template ' + key + ' (' + nm + ', ' + blob.size + ' byte) via Storage' }).then(function () {}, function () {});
      return new Response(blob, { status: 200, headers: {
        'Content-Type': row.mime || blob.type || 'application/octet-stream',
        'Content-Disposition': 'attachment; filename="' + ascii.replace(/"/g, '') + '"; filename*=UTF-8\'\'' + encodeURIComponent(nm),
        'Cache-Control': 'no-store'
      } });
    }).catch(function (e) {
      return errResp(404, 'Berkas template tidak tersedia di penyimpanan — minta panitia mengunggah ulang.');
    });
  });
}

/* ---------- Pratinjau/unduh dokumen pelamar (JSON dataURL, parity api/file) ---------- */
function apiFile(u){
  if (isGuest()) return Promise.resolve(errResp(403, 'Mode publik tidak memiliki akses ke dokumen.', 'READONLY'));
  var id = u.searchParams.get('id');
  if (!/^\d{1,12}$/.test(String(id || ''))) return Promise.resolve(errResp(400, 'ID berkas tidak valid.', 'BAD_ID'));
  /* v2.4.0: kolom eksplisit — identitas fisik Drive (drive_files, drive_folders)
     tidak pernah turun ke browser; kolom legacy data/data_b diambil lazim
     hanya oleh Edge Function saat benar-benar dibutuhkan. */
  var selCols = 'id,user_id,key,name,mime,size,bucket,storage_path,checksum,uploaded_at';
  /* v2.4.0 mode Drive: isi berkas via drive-preview mode=dataurl — validasi
     role/unit/kepemilikan dilakukan server-side (parity RLS), sumber Google
     Drive (fallback Storage/legacy di dalam EF). */
  if (driveMode()) {
    return drivePreviewBlob('dokumen', { id: id, mode: 'dataurl' }).then(function (blob) {
      return blob.json();
    }).then(function (j) {
      if (!j || !j.ok) throw new Error('Pratinjau tidak valid.');
      if (isSuper() || hasStaffRole()) {
        sb.rpc('sirek_log_event', { p_action: 'AKSES_FILE', p_target: String(id), p_detail: 'Pratinjau/unduh on-demand via layanan dokumen (Google Drive)' }).then(function () {}, function () {});
      }
      return jsonResp(200, { ok: true, id: j.id, key: j.key, name: j.name, mime: j.mime, size: j.size,
        checksum: j.checksum || null, integrity: 'ok', source: j.source || 'drive', recycled: false,
        uploadedAt: j.uploadedAt, dataUrl: j.dataUrl });
    }).catch(function (e) {
      if (e && (e.code === 'FORBIDDEN_FILE')) return errResp(403, 'Anda tidak memiliki akses ke berkas tersebut.', 'FORBIDDEN_FILE');
      if (e && (e.code === 'UNIT_FORBIDDEN')) return errResp(403, 'Akses ditolak — berkas berada di luar kewenangan unit Anda.', 'UNIT_FORBIDDEN');
      if (e && (e.code === 'NO_FILE')) return errResp(404, 'Berkas tidak ditemukan.', 'NO_FILE');
      if (e && (e.code === 'BAD_ID')) return errResp(400, 'ID berkas tidak valid.', 'BAD_ID');
      if (e && (e.code === 'EMPTY_FILE')) return errResp(404, 'Isi berkas tidak tersedia di penyimpanan — metadata tercatat tetapi dokumen hilang. Cek Monitor Dokumen (Superadmin).', 'EMPTY_FILE');
      return efFallbackRead(e, function () {
        return sb.from('files').select(selCols).eq('id', id).maybeSingle().then(function (r) {
          if (r.error) return errResp(502, errMsg(r.error));
          if (!r.data) return errResp(404, 'Berkas tidak ditemukan.', 'NO_FILE');
          var f = r.data;
          var staff = isSuper() || hasStaffRole();
          if (!staff && f.user_id !== tokenUid()) return errResp(403, 'Anda tidak memiliki akses ke berkas tersebut.', 'FORBIDDEN_FILE');
          var bucket = f.bucket || BUCKETS.dokumen;
          return downloadAsDataUrl(bucket, f.storage_path, f.mime).then(function (dataUrl) {
            return jsonResp(200, { ok: true, id: Number(f.id), key: f.key, name: f.name, mime: f.mime, size: f.size,
              checksum: f.checksum || null, integrity: 'ok', source: 'storage', recycled: false,
              uploadedAt: f.uploaded_at, dataUrl: dataUrl });
          }).catch(function () {
            return errResp(404, 'Isi berkas tidak tersedia di penyimpanan — metadata tercatat tetapi dokumen hilang.', 'EMPTY_FILE');
          });
        });
      });
    });
  }
  return sb.from('files').select(selCols).eq('id', id).maybeSingle().then(function (r) {
    if (r.error) return errResp(502, errMsg(r.error));
    if (!r.data) return errResp(404, 'Berkas tidak ditemukan.', 'NO_FILE');
    var f = r.data;
    var staff = isSuper() || hasStaffRole();
    if (!staff && f.user_id !== tokenUid()) return errResp(403, 'Anda tidak memiliki akses ke berkas tersebut.', 'FORBIDDEN_FILE');
    if (!f.storage_path) return errResp(404, 'Isi berkas tidak tersedia di penyimpanan — metadata tercatat tetapi dokumen hilang. Cek Monitor Dokumen (Superadmin).', 'EMPTY_FILE');
    var bucket = f.bucket || BUCKETS.dokumen;
    if (staff) sb.rpc('sirek_log_event', { p_action: 'AKSES_FILE', p_target: String(id), p_detail: 'Pratinjau/unduh on-demand berkas milik ' + f.user_id + ' (' + (f.key || '-') + ')' }).then(function () {}, function () {});
    return downloadAsDataUrl(bucket, f.storage_path, f.mime).then(function (dataUrl) {
      return jsonResp(200, { ok: true, id: Number(f.id), key: f.key, name: f.name, mime: f.mime, size: f.size,
        checksum: f.checksum || null, integrity: 'ok', source: 'storage', recycled: false,
        uploadedAt: f.uploaded_at, dataUrl: dataUrl });
    }).catch(function () {
      return errResp(404, 'Isi berkas tidak tersedia di penyimpanan — metadata tercatat tetapi dokumen hilang.', 'EMPTY_FILE');
    });
  });
}

/* ---------- Ekspor bank soal (JSON) & restore ---------- */
function apiSoalEkspor(init, method){
  if (!canBankSoal()) return Promise.resolve(errResp(403, 'Ekspor/restore bank soal eksklusif Superadmin.', 'FORBIDDEN_BANK_SOAL'));
  if (method === 'GET') {
    return sb.rpc('sirek_bank_soal').then(function (r) {
      if (r.error) return errResp(502, errMsg(r.error));
      var rows = (r.data || []).map(function (q) {
        return { id: q.id, lowonganId: q.lowongan_id || null, profKode: q.prof_kode ? String(q.prof_kode).toUpperCase() : null,
          tingkat: q.tingkat || null, text: q.text, options: jparse(q.options, []), answer: Number(q.answer),
          nonaktif: q.nonaktif === true, createdAt: ts(q.created_at) };
      });
      return jsonResp(200, { ok: true, exportedAt: new Date().toISOString(), jumlah: rows.length, soal: rows });
    });
  }
  return readBody(init).then(function (data) {
    var soal = Array.isArray(data && data.soal) ? data.soal : (Array.isArray(data && data.data) ? data.data : null);
    if (!soal) return jsonResp(200, { ok: false, message: 'Struktur bukan hasil ekspor SIREK.' });
    return sb.rpc('sirek_soal_restore', { p_rows: soal }).then(function (r) {
      if (r.error) return errResp(502, errMsg(r.error));
      return jsonResp(200, r.data);
    });
  });
}

/* ---------- Impor CSV soal (parser port verbatim dari api/soal-import.js) ---------- */
var IMPORT_HEADER = ['lowongan', 'pertanyaan', 'opsi_a', 'opsi_b', 'opsi_c', 'opsi_d', 'opsi_e', 'kunci', 'tingkat'];
var IMPORT_HEADER_MIN = 8;
var IMPORT_MAX_ROWS = 200;
var IMPORT_MAX_CSV = 512 * 1024;
var IMPORT_TINGKAT_MAP = { 'mudah': 1, 'sedang': 2, 'sulit': 3, '1': 1, '2': 2, '3': 3 };
var IMPORT_LETTERS = ['A', 'B', 'C', 'D', 'E'];
function normText(s){ return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
function parseCSV(text, delim){
  var rows = [], rowNums = [];
  var field = '', row = [], inQ = false;
  var phys = 1, i = 0;
  var pushField = function () { row.push(field); field = ''; };
  var pushRow = function () { pushField(); rows.push(row); rowNums.push(phys); row = []; };
  while (i < text.length) {
    var c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i += 2; continue; } inQ = false; i++; continue; }
      if (c === '\n') { field += '\n'; phys++; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"' && field === '') { inQ = true; i++; continue; }
    if (c === delim) { pushField(); i++; continue; }
    if (c === '\r') { i++; continue; }
    if (c === '\n') { pushRow(); phys++; i++; continue; }
    field += c; i++;
  }
  if (inQ) return { error: 'Ada tanda kutip yang tidak ditutup di dalam berkas.' };
  if (field !== '' || row.length) pushRow();
  return { rows: rows, rowNums: rowNums };
}
function apiSoalImport(init){
  if (!canBankSoal()) return Promise.resolve(errResp(403, 'Hanya Superadmin yang dapat mengunggah soal massal via CSV.', 'FORBIDDEN'));
  return readBody(init).then(function (b) {
    var csv = b && typeof b.csv === 'string' ? b.csv : null;
    if (!csv || !csv.trim()) return errResp(400, 'Berkas CSV kosong atau tidak terkirim.');
    if (csv.length > IMPORT_MAX_CSV) return errResp(413, 'Berkas CSV terlalu besar (maksimal 512 KB).');
    var clean = csv.charCodeAt(0) === 0xFEFF ? csv.slice(1) : csv;
    var idxN = clean.indexOf('\n');
    var headText = clean.slice(0, idxN < 0 ? clean.length : idxN).replace(/\r$/, '');
    var delim = null;
    for (var di = 0; di < [';', ',', '\t'].length; di++) {
      var d0 = [';', ',', '\t'][di];
      var n0 = headText.split(d0).length;
      if (n0 === IMPORT_HEADER.length || n0 === IMPORT_HEADER_MIN) { delim = d0; break; }
    }
    if (!delim) return jsonResp(200, { ok: false, parsed: 0, errors: [{ row: 1, reason: 'Header CSV tidak dikenali. Gunakan template resmi: ' + IMPORT_HEADER.join(';') }] });
    var parsed = parseCSV(clean, delim);
    if (parsed.error) return jsonResp(200, { ok: false, parsed: 0, errors: [{ row: 1, reason: parsed.error }] });
    var all = parsed.rows;
    if (!all.length) return jsonResp(200, { ok: false, parsed: 0, errors: [{ row: 1, reason: 'Berkas CSV kosong.' }] });
    var head = all[0].map(function (h) { return normText(h).replace(/\s+/g, '_'); });
    var headShort = head.length === IMPORT_HEADER_MIN && IMPORT_HEADER.slice(0, IMPORT_HEADER_MIN).every(function (h, i) { return head[i] === h; });
    var headFull = head.length === IMPORT_HEADER.length && IMPORT_HEADER.every(function (h, i) { return head[i] === h; });
    if (!headShort && !headFull) return jsonResp(200, { ok: false, parsed: 0, errors: [{ row: 1, reason: 'Header CSV tidak sesuai template. Harus persis: ' + IMPORT_HEADER.join(delim) + ' (diterima: ' + all[0].join(delim).slice(0, 160) + ')' }] });
    var dataRows = all.slice(1);
    var rowNums = parsed.rowNums.slice(1);
    if (!dataRows.length) return jsonResp(200, { ok: false, parsed: 0, errors: [{ row: 1, reason: 'Tidak ada baris soal di dalam berkas (hanya header).' }] });
    if (dataRows.length > IMPORT_MAX_ROWS) return jsonResp(200, { ok: false, parsed: dataRows.length, errors: [{ row: rowNums[IMPORT_MAX_ROWS], reason: 'Jumlah baris melebihi batas ' + IMPORT_MAX_ROWS + ' soal per impor.' }] });
    /* Referensi database: kode lowongan, kode profesi master, duplikat existing */
    return Promise.all([
      sb.from('lowongan').select('id,kode'),
      sb.rpc('sirek_bank_soal')
    ]).then(function (rs) {
      if (rs[0].error) throw rs[0].error;
      if (rs[1].error) throw rs[1].error;
      var kodeMap = new Map((rs[0].data || []).map(function (r) { return [normText(r.kode), r.id]; }));
      var profSet = new Set(((typeof PROFESI === 'undefined' ? [] : PROFESI)).map(function (p) { return normText(p.kode).toUpperCase(); }));
      (DB.formasi_master || []).forEach(function (f) { profSet.add(normText(f.kode).toUpperCase()); });
      var dupBase = new Set((rs[1].data || []).map(function (r) {
        return normText(r.text) + '|' + (r.prof_kode ? 'P:' + String(r.prof_kode).trim().toUpperCase() : 'L:' + (r.lowongan_id || '*'));
      }));
      var errors = [];
      var addErr = function (idx, reason) { errors.push({ row: rowNums[idx], reason: reason }); };
      var prepared = [], seenFile = new Set();
      for (var i = 0; i < dataRows.length; i++) {
        var cells = dataRows[i];
        var isBlank = !cells.some(function (c) { return String(c || '').trim() !== ''; });
        if (isBlank) continue;
        if (cells.length !== IMPORT_HEADER.length && cells.length !== IMPORT_HEADER_MIN) { addErr(i, 'Jumlah kolom ' + cells.length + ' — harus ' + IMPORT_HEADER_MIN + ' atau ' + IMPORT_HEADER.length + ' kolom sesuai template.'); continue; }
        var flat = cells.map(function (x) { return String(x == null ? '' : x).trim(); });
        var loCell = flat[0], text = flat[1], a = flat[2], bb = flat[3], c = flat[4], d = flat[5], e = flat[6], keyCell = flat[7];
        var tingCell = flat.length >= 9 ? flat[8] : '';
        if (/^\[contoh/i.test(normText(text))) { addErr(i, 'Baris contoh template belum dihapus — ganti/hapus sebelum mengunggah.'); continue; }
        if (!text) { addErr(i, 'Pertanyaan wajib diisi.'); continue; }
        if (text.length > 2000) { addErr(i, 'Pertanyaan melebihi 2000 karakter.'); continue; }
        var rawOpts = [a, bb, c, d, e];
        if (rawOpts.slice(0, 4).some(function (o) { return !o; })) { addErr(i, 'Opsi A–D wajib diisi.'); continue; }
        if (rawOpts.some(function (o) { return o.length > 300; })) { addErr(i, 'Setiap opsi maksimal 300 karakter.'); continue; }
        var options = e ? rawOpts : rawOpts.slice(0, 4);
        var key = normText(keyCell).toUpperCase();
        var kIdx = IMPORT_LETTERS.indexOf(key);
        if (kIdx < 0 || key.length !== 1) { addErr(i, 'Kunci jawaban harus satu huruf A–E.'); continue; }
        if (kIdx >= options.length) { addErr(i, 'Kunci jawaban ' + key + ' tidak ada dalam daftar opsi (opsi ' + key + ' kosong).'); continue; }
        var tingkat = null;
        if (tingCell) {
          var tv = IMPORT_TINGKAT_MAP[String(tingCell).toLowerCase()];
          if (!tv) { addErr(i, 'Tingkat "' + tingCell.slice(0, 20) + '" tidak dikenal — gunakan mudah, sedang, atau sulit (atau 1/2/3).'); continue; }
          tingkat = tv;
        }
        var loId = null, profKode = null;
        if (loCell && normText(loCell) !== 'umum') {
          var cellUp = normText(loCell).toUpperCase();
          if (profSet.has(cellUp)) profKode = cellUp;
          else {
            loId = kodeMap.get(normText(loCell)) || null;
            if (!loId) { addErr(i, 'Kode "' + loCell.slice(0, 60) + '" tidak dikenal — isi KODE PROFESI (mis. PRW-P, GIZ), kode lowongan persis, atau kosongkan untuk soal umum.'); continue; }
          }
        }
        var scopeKey = profKode ? 'P:' + profKode : 'L:' + (loId || '*');
        var dupKey = normText(text) + '|' + scopeKey;
        if (seenFile.has(dupKey)) { addErr(i, 'Duplikat di dalam berkas: pertanyaan sama sudah muncul pada baris lain dengan lingkup sama.'); continue; }
        if (dupBase.has(dupKey)) { addErr(i, 'Soal dengan pertanyaan dan lingkup yang sama sudah ada di bank soal.'); continue; }
        seenFile.add(dupKey);
        prepared.push({ id: 'q-' + (Date.now().toString(36)) + Math.random().toString(36).slice(2, 8),
          lowongan_id: loId, prof_kode: profKode, text: text, options: options, answer: kIdx, tingkat: tingkat, nonaktif: false });
      }
      if (errors.length) {
        var nonBlank = dataRows.filter(function (r) { return r.some(function (c) { return String(c || '').trim() !== ''; }); }).length;
        return jsonResp(200, { ok: false, parsed: nonBlank, errors: errors.slice(0, 50), truncated: errors.length > 50 });
      }
      if (!prepared.length) return jsonResp(200, { ok: false, parsed: 0, errors: [{ row: 1, reason: 'Tidak ada baris soal yang dapat dibaca dari berkas.' }] });
      return sb.rpc('sirek_soal_import', { p_rows: prepared }).then(function (r) {
        if (r.error) return errResp(502, 'Impor gagal di tingkat database — tidak ada soal yang tersimpan. ' + errMsg(r.error));
        return jsonResp(200, { ok: true, inserted: prepared.length, parsed: prepared.length });
      });
    }).catch(function (e) { return errResp(502, errMsg(e)); });
  });
}


/* ---------- Ekspor Excel pelamar & profil pelamar (generator klien) ---------- */
function pendRowsOf(p){
  try {
    var v = typeof p.pendidikan === 'string' ? JSON.parse(p.pendidikan) : p.pendidikan;
    return Array.isArray(v) ? v : [];
  } catch (e) { return []; }
}
function lastPend(p){ var arr = pendRowsOf(p); return arr.length ? arr[arr.length - 1] : null; }
function witaStamp(ts2){
  try {
    return new Date(ts2).toLocaleString('id-ID', { timeZone: 'Asia/Makassar', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WITA';
  } catch (e) { return '-'; }
}
function safeCell(v){
  if (typeof v !== 'string') return v;
  if (/^[=+@]|^-[0-9=@]|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)) return "'" + v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ');
  if (/^-/.test(v)) return "'" + v;
  return v;
}
function berkasStatusOf(l){
  try { var b = typeof l.berkas === 'string' ? JSON.parse(l.berkas) : (l.berkas || {}); return b.status || 'menunggu'; } catch (e) { return 'menunggu'; }
}
function biodataOkOf(p){
  if (!p) return false;
  var REQ = ['nik', 'tempatLahir', 'tglLahir', 'gender', 'agama', 'statusNikah', 'tinggi', 'berat', 'alamat', 'domisili', 'phone'];
  for (var i = 0; i < REQ.length; i++) {
    var v = p[REQ[i]];
    if (v === null || v === undefined || v === '') return false;
  }
  return pendRowsOf(p).some(function (r) { return r && r.institusi; });
}
function requireSuperExport(){
  if (!isSuper()) return jsonResp(403, { message: 'Ekspor data pelamar hanya dapat dilakukan oleh Superadmin.', code: 'FORBIDDEN' });
  return null;
}
function apiExportPelamar(){
  var deny = requireSuperExport();
  if (deny) return Promise.resolve(deny);
  var users = DB.users.filter(function (u) { return u.role === 'pelamar' || (Array.isArray(u.roles) && u.roles.indexOf('pelamar') !== -1); })
    .slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  var perNama = {};
  (DB.periode || []).forEach(function (p) { perNama[p.id] = p.nama; });
  var header = ['No', 'Nama Lengkap', 'NIK', 'Tempat Lahir', 'Tanggal Lahir', 'Jenis Kelamin', 'Alamat KTP', 'Alamat Domisili', 'No. HP/WhatsApp', 'Email', 'Pendidikan Terakhir', 'Program Studi/Jurusan', 'Perguruan Tinggi/Sekolah', 'IPK', 'Tanggal Registrasi Akun', 'Status Kelengkapan Biodata', 'Status Pengajuan Lamaran', 'Periode Rekrutmen', 'Formasi/Lowongan Dipilih', 'Status Berkas', 'Foto Profil'];
  var rows = [header];
  users.forEach(function (u, i) {
    var p = DB.profiles[u.id] || {};
    var pend = lastPend(p);
    var lams = DB.lamaran.filter(function (l) { return l.pelamarId === u.id; });
    var lUtama = lams[0] || null;
    var lo = lUtama ? lowonganOf(lUtama) : null;
    var genderLabel = p.gender === 'L' ? 'Laki-laki' : p.gender === 'P' ? 'Perempuan' : '';
    var ttl = p.tglLahir ? String(p.tglLahir).slice(0, 10) : '';
    rows.push([
      i + 1, safeCell(u.name || ''), safeCell(p.nik || ''), safeCell(p.tempatLahir || ''), safeCell(ttl),
      genderLabel, safeCell(p.alamat || ''), safeCell(p.domisili || ''), safeCell(p.phone || ''), safeCell(u.email || ''),
      safeCell(pend ? (pend.jenjang || '') : ''), safeCell(pend ? (pend.jurusan || '') : ''), safeCell(pend ? (pend.institusi || '') : ''),
      pend && pend.ipk != null ? (Math.round(Number(pend.ipk) * 100) / 100).toFixed(2).replace('.', ',') : '',
      safeCell(u.createdAt ? witaStamp(u.createdAt) : ''),
      biodataOkOf(p) ? 'Lengkap' : 'Belum Lengkap',
      safeCell(lUtama ? ('Mengajukan — ' + (lo ? lo.jabatan : '-') + ' (' + (lUtama.id || '-') + ', tahap ' + (lUtama.stage || 'berkas') + ')') : 'Belum Mengajukan'),
      safeCell(lo && lo.periodeId ? (perNama[lo.periodeId] || lo.periodeId) : (lUtama ? '-' : '')),
      safeCell(lUtama && lo ? (lo.kode || '') : ''),
      safeCell(lUtama ? berkasStatusOf(lUtama) : ''),
      (u.fotoPath || u.foto) ? 'Ada' : 'Tidak ada'
    ]);
  });
  var widths = [5, 26, 20, 14, 13, 13, 36, 36, 16, 26, 12, 22, 30, 16, 18, 14, 34, 14, 30, 12, 10];
  return xlsxResponse([{ name: 'Data Pelamar', rows: rows, widths: widths }], 'kelola-data-pelamar');
}
function apiExportProfilPelamar(){
  var deny = requireSuperExport();
  if (deny) return Promise.resolve(deny);
  function isPelamarAccount(u) { return u.role === 'pelamar' || (Array.isArray(u.roles) && u.roles.indexOf('pelamar') !== -1); }
  var users = DB.users.filter(isPelamarAccount);
  var header = ['No', 'Nama Lengkap', 'NIK', 'Tempat Lahir', 'Tanggal Lahir', 'Jenis Kelamin', 'Agama', 'Status Pernikahan', 'Tinggi (cm)', 'Berat (kg)', 'Alamat KTP', 'Alamat Domisili', 'No. HP/WhatsApp', 'Email Aktif', 'Pendidikan Terakhir (Jenjang)', 'IPK', 'Perguruan Tinggi/Sekolah', 'Program Studi/Jurusan', 'Tahun', 'Pengalaman Terakhir', 'Organisasi Terakhir', 'Jumlah Dokumen Terunggah', 'Daftar Dokumen', 'Foto Profil', 'ID Akun', 'Status Akun', 'Tanggal Pendaftaran', 'Pembaruan Profil Terakhir'];
  var rows = [header];
  var headerPend = ['No', 'Nama Pelamar', 'ID Akun', 'Jenjang', 'Institusi/Sekolah', 'Program Studi/Jurusan', 'Tahun', 'IPK'];
  var rowsPend = [headerPend];
  var noP = 0;
  users.forEach(function (u, i) {
    var p = DB.profiles[u.id] || {};
    var pend = pendRowsOf(p);
    var pendLast = pend.length ? pend[pend.length - 1] : null;
    var peng = Array.isArray(p.pengalaman) ? p.pengalaman : [];
    var org = Array.isArray(p.org) ? p.org : [];
    var docs = DB.files[u.id] || {};
    var docKeys = DOC_TYPES.filter(function (t) { return docs[t.key]; }).map(function (t) { return t.key; });
    var genderLabel = p.gender === 'L' ? 'Laki-laki' : p.gender === 'P' ? 'Perempuan' : '';
    var pengLast = peng.length ? peng[peng.length - 1] : null;
    var orgLast = org.length ? org[org.length - 1] : null;
    rows.push([
      i + 1, safeCell(u.name || ''), safeCell(p.nik || ''), safeCell(p.tempatLahir || ''),
      safeCell(p.tglLahir ? String(p.tglLahir).slice(0, 10) : ''), genderLabel, safeCell(p.agama || ''),
      safeCell(p.statusNikah || ''), p.tinggi == null ? '' : p.tinggi, p.berat == null ? '' : p.berat,
      safeCell(p.alamat || ''), safeCell(p.domisili || ''), safeCell(p.phone || ''), safeCell(u.email || ''),
      safeCell(pendLast ? (pendLast.jenjang || '') : ''),
      pendLast && pendLast.ipk != null ? (Math.round(Number(pendLast.ipk) * 100) / 100).toFixed(2).replace('.', ',') : '',
      safeCell(pendLast ? (pendLast.institusi || '') : ''), safeCell(pendLast ? (pendLast.jurusan || '') : ''),
      pendLast && pendLast.tahun ? pendLast.tahun : '',
      safeCell(pengLast ? (pengLast.pos + ' — ' + pengLast.inst) : ''),
      safeCell(orgLast ? (orgLast.nama + ' — ' + orgLast.pos) : ''),
      docKeys.length, safeCell(docKeys.join(', ')),
      (u.fotoPath || u.foto) ? 'Ada' : 'Tidak ada',
      safeCell(u.id), u.active ? 'Aktif' : 'Nonaktif',
      safeCell(u.createdAt ? witaStamp(u.createdAt) : ''),
      safeCell(p.updatedAt ? witaStamp(p.updatedAt) : 'Belum pernah diperbarui')
    ]);
    pend.forEach(function (r) {
      noP++;
      rowsPend.push([noP, safeCell(u.name || ''), safeCell(u.id),
        safeCell(r.jenjang || ''), safeCell(r.institusi || ''), safeCell(r.jurusan || ''),
        r.tahun || '',
        r.ipk != null ? (Math.round(Number(r.ipk) * 100) / 100).toFixed(2).replace('.', ',') : '']);
    });
  });
  return xlsxResponse([
    { name: 'Profil Pelamar', rows: rows, widths: [5, 26, 20, 14, 13, 13, 12, 15, 10, 10, 36, 36, 16, 26, 14, 16, 30, 22, 8, 32, 28, 12, 34, 10, 14, 10, 18, 20] },
    { name: 'Riwayat Pendidikan', rows: rowsPend, widths: [5, 26, 14, 10, 32, 24, 8, 22] }
  ], 'profil-pelamar');
}
function xlsxResponse(sheets, base){
  try {
    var buf = (window.SirekXlsx && window.SirekXlsx.build) ? window.SirekXlsx.build(sheets) : null;
    if (!buf) return jsonResp(502, { message: 'Generator Excel belum siap — muat ulang halaman.' });
    var blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    return new Response(blob, { status: 200, headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="' + base + '-' + new Date().toISOString().slice(0, 10) + '.xlsx"',
      'Cache-Control': 'no-store'
    } });
  } catch (e) { return Promise.resolve(jsonResp(500, { message: 'Ekspor gagal: ' + errMsg(e) })); }
}

/* ==================================================================
   MONITOR DOKUMEN (api/doc-audit) — pemindaian metadata + Storage + recycle
   ================================================================== */
function storageMapOf(bucket, prefixes){
  var map = {};
  return Promise.all(prefixes.map(function (pre) {
    return storageList(bucket, pre).then(function (r) {
      ((r.data) || []).forEach(function (o) { if (o.name) map[pre + o.name] = o; });
      return null;
    }).catch(function () { return null; });
  })).then(function () {
    /* v2.4.0 mode Drive: overlay pemetaan fisik Google Drive (path logis →
       metadata) — Monitor Dokumen tetap membandingkan baris metadata vs
       berkas fisik, kini dengan sumber Drive. Gagal audit → pakai Storage. */
    if (!driveMode() || !isSuper()) return map;
    return efFetch('drive-audit').then(efJson).then(function (j) {
      Object.keys((j && j.mapByPath) || {}).forEach(function (p) {
        var v = j.mapByPath[p] || {};
        map[p] = { name: p.split('/').pop(), metadata: { size: v.size || 0 }, driveFileId: v.driveFileId || null };
      });
      return map;
    }).catch(function () { return map; });
  });
}
function apiDocAudit(u){
  if (!isSuper()) return Promise.resolve(errResp(403, 'Monitor dokumen hanya dapat diakses oleh Superadmin.', 'FORBIDDEN'));
  var action = u.searchParams.get('action') || '';
  var idP = u.searchParams.get('id');
  if (action === 'recheck' && idP) return docMonRecheck(idP);
  if (action === 'fix-size' && idP) return docMonFixSize(idP);
  if (action === 'dedupe') return docMonDedupe(u.searchParams.get('user_id'), u.searchParams.get('key'));
  if (action === 'restore' && idP) return docMonRestore(idP);
  if (action === 'unlock-pengajuan') return docMonUnlock(u.searchParams.get('user_id'));
  if (action === 'backfill-bytea') return Promise.resolve(jsonResp(200, { ok: true, processed: 0, skipped: 0, remaining: 0, note: 'Aksi backfill-bytea spesifik Neon — pada Supabase isi dokumen sudah tersimpan di Storage.' }));
  if (action === 'verify') return docMonVerify();
  return docMonScan();
}
function docMonScan(){
  /* v2.0.4: qAll — monitor dokumen juga harus memeriksa SELURUH baris
     files/files_recycle/templates (sebelumnya terpotong 1000 oleh PostgREST). */
  return Promise.all([
    qAll('files'),
    qAll('files_recycle'),
    qAll('templates'),
    storageMapOf(BUCKETS.dokumen, ['pelamar/']),
    storageMapOf(BUCKETS.template, ['templates/']),
    storageMapOf(BUCKETS.arsip, ['recycle/'])
  ]).then(function (rs) {
    var files = rs[0] || [], recycle = rs[1] || [], tpls = rs[2] || [];
    var objMap = rs[3], tplMap = rs[4], arcMap = rs[5];
    var items = [];
    var summary = { total: files.length, normal: 0, perluPeriksa: 0, fileTidakAda: 0, gagalDiakses: 0, metadataBermasalah: 0, dapatDipulihkan: 0 };
    var summary7 = { AVAILABLE: 0, CORRUPTED: 0, PENDING: 0, UPLOAD_FAILED: 0, RECOVERY_REQUIRED: 0, MISSING: 0, RECOVERED: 0 };
    var nowT = Date.now();
    var lamaranIds = {};
    (DB.lamaran || []).forEach(function (l) { lamaranIds[l.pelamarId] = l.id; });
    files.forEach(function (f) {
      var issues = [];
      var obj = f.storage_path ? objMap[f.storage_path] : null;
      var hasData = !!(obj && (obj.metadata ? obj.metadata.size : obj.size) > 0);
      var bytes = hasData ? ((obj.metadata && obj.metadata.size) || obj.size || 0) : 0;
      if (!f.user_id || !f.key) { summary.metadataBermasalah++; issues.push('Referensi rusak (key/user_id kosong)'); }
      var cat = hasData ? (bytes && f.size && Math.abs(bytes - f.size) > 256 ? 'PERLU_PERIKSA' : 'NORMAL') : 'FILE_TIDAK_ADA';
      if (cat === 'NORMAL') summary.normal++;
      if (cat === 'PERLU_PERIKSA') { summary.perluPeriksa++; issues.push('Ukuran metadata tidak cocok dengan berkas fisik'); }
      if (cat === 'FILE_TIDAK_ADA') summary.fileTidakAda++;
      var age = nowT - ts(f.uploaded_at);
      var rcCandidates = recycle.filter(function (r) { return r.user_id === f.user_id && r.key === f.key; });
      if (!hasData) {
        if (age <= 3600e3) summary7.PENDING++;
        else if (age <= 86400e3) summary7.UPLOAD_FAILED++;
        else if (rcCandidates.length) { summary7.RECOVERY_REQUIRED++; summary.dapatDipulihkan++; }
        else summary7.MISSING++;
      } else {
        summary7.AVAILABLE++;
        if (f.checksum) summary7.AVAILABLE = summary7.AVAILABLE; /* checksum terverifikasi via aksi verify */
      }
      var status = hasData ? 'AVAILABLE' : (age <= 3600e3 ? 'PENDING' : age <= 86400e3 ? 'UPLOAD_FAILED' : (rcCandidates.length ? 'RECOVERY_REQUIRED' : 'MISSING'));
      if (f.restored_at) { status = 'RECOVERED'; summary7.RECOVERED++; }
      items.push({ id: f.id, userId: f.user_id, nomorRegistrasi: lamaranIds[f.user_id] || '-', key: f.key,
        name: f.name || '-', mime: f.mime || '-', bytes: bytes, size: f.size, hasData: hasData,
        category: cat, status: status, checksum: f.checksum || null, checksumOk: null,
        uploadedAt: f.uploaded_at, issues: issues, dupe: false });
    });
    var tplItems = [];
    var tplSummary = { total: tpls.length, normal: 0, fileTidakAda: 0, perluPeriksa: 0 };
    tpls.forEach(function (t) {
      var obj = t.storage_path ? tplMap[t.storage_path] : null;
      var hasData = !!obj && ((obj.metadata && obj.metadata.size) || obj.size || 0) > 0;
      if (hasData) tplSummary.normal++; else tplSummary.fileTidakAda++;
      tplItems.push({ key: t.key, name: t.name || '-', mime: t.mime || '-', bytes: hasData ? ((obj.metadata && obj.metadata.size) || obj.size || 0) : 0,
        hasData: hasData, uploadedAt: t.uploaded_at, issues: hasData ? [] : ['Berkas fisik tidak ditemukan di Storage'] });
    });
    var recItems = recycle.map(function (r) {
      return { id: r.id, userId: r.user_id, key: r.key, name: r.name || '-', recycledAt: r.recycled_at,
        storagePath: r.recycled_path || null };
    });
    return jsonResp(200, { ok: true, scannedAt: new Date().toISOString(), summary: summary, summary7: summary7,
      items: items, templates: { summary: tplSummary, items: tplItems }, recycle: recItems });
  }).catch(function (e) { return errResp(502, errMsg(e)); });
}
function docMonRecheck(idP){
  return sb.from('files').select('*').eq('id', idP).maybeSingle().then(function (r) {
    if (r.error) throw r.error;
    if (!r.data) return jsonResp(200, { ok: true, found: false });
    var f = r.data;
    return sb.storage.from(f.bucket || BUCKETS.dokumen).list(pathDir(f.storage_path), { limit: 1000, search: pathBase(f.storage_path) }).then(function (lr) {
      var obj = ((lr.data) || []).find(function (o) { return o.name === pathBase(f.storage_path); });
      var hasData = !!obj;
      var issues = [];
      var cat = hasData ? 'NORMAL' : 'FILE_TIDAK_ADA';
      if (cat === 'FILE_TIDAK_ADA') issues.push('Berkas fisik tidak ditemukan di Storage');
      return jsonResp(200, { ok: true, found: true, id: Number(f.id), userId: f.user_id, key: f.key,
        name: f.name, mime: f.mime, bytes: hasData ? ((obj.metadata && obj.metadata.size) || obj.size || 0) : 0,
        size: f.size, hasData: hasData, category: cat, issues: issues });
    });
  }).catch(function (e) { return errResp(502, errMsg(e)); });
}
function pathDir(p){ var i = String(p || '').lastIndexOf('/'); return i >= 0 ? p.slice(0, i) : ''; }
function pathBase(p){ var i = String(p || '').lastIndexOf('/'); return i >= 0 ? p.slice(i + 1) : p; }
function docMonFixSize(idP){
  return sb.from('files').select('*').eq('id', idP).maybeSingle().then(function (r) {
    if (r.error) throw r.error;
    if (!r.data || !r.data.storage_path) return errResp(404, 'Baris tanpa berkas fisik — ukuran tidak dapat diperbaiki.');
    var f = r.data;
    return sb.storage.from(f.bucket || BUCKETS.dokumen).list(pathDir(f.storage_path), { limit: 1000, search: pathBase(f.storage_path) }).then(function (lr) {
      var obj = ((lr.data) || []).find(function (o) { return o.name === pathBase(f.storage_path); });
      if (!obj) return errResp(404, 'Berkas fisik tidak ditemukan di Storage.');
      var bytes = (obj.metadata && obj.metadata.size) || obj.size || 0;
      return sb.from('files').update({ size: bytes }).eq('id', idP).then(function (u2) {
        if (u2.error) throw u2.error;
        return jsonResp(200, { ok: true, id: Number(f.id), sizeBefore: Number(f.size) || 0, sizeAfter: bytes });
      });
    });
  }).catch(function (e) { return errResp(502, errMsg(e)); });
}
function docMonDedupe(uid2v, keyV){
  if (!uid2v || !keyV) return Promise.resolve(errResp(400, 'user_id & key wajib diisi.'));
  return Promise.all([
    sb.from('files').select('*').eq('user_id', uid2v).eq('key', keyV),
    storageMapOf(BUCKETS.dokumen, ['pelamar/' + uid2v + '/umum/'])
  ]).then(function (rs) {
    if (rs[0].error) throw rs[0].error;
    var rows = rs[0].data || [], objMap = rs[1];
    var del = rows.filter(function (r) { return !r.storage_path || !objMap[r.storage_path]; });
    if (!del.length) return jsonResp(200, { ok: true, removed: 0 });
    var ids = del.map(function (r) { return r.id; });
    return sb.from('files').delete().in('id', ids).then(function (d) {
      if (d.error) throw d.error;
      return jsonResp(200, { ok: true, removed: del.length });
    });
  }).catch(function (e) { return errResp(502, errMsg(e)); });
}
function docMonRestore(idP){
  return sb.from('files_recycle').select('*').eq('id', idP).maybeSingle().then(function (r) {
    if (r.error) throw r.error;
    if (!r.data) return errResp(404, 'Baris arsip tidak ditemukan.', 'NO_FILE');
    var rc = r.data;
    return sb.from('files').select('*').eq('user_id', rc.user_id).eq('key', rc.key).is('lamaran_id', null).then(function (fr) {
      var cur = fr.data || [];
      if (cur.length && cur.some(function (c) { return c.storage_path; })) return jsonResp(200, { ok: true, restored: false, reason: 'Baris aktif sudah memuat berkas fisik — pemulihan tidak diperlukan.' });
      var srcPath = rc.recycled_path || null;
      var srcBucket = BUCKETS.arsip;
      var restore = srcPath
        ? sb.storage.from(srcBucket).download(srcPath).then(function (blob) {
            if (!blob) throw new Error('Berkas arsip tidak dapat dibaca.');
            var newPath = 'pelamar/' + rc.user_id + '/umum/' + rc.key + '-' + Date.now().toString(36) + '.' + extOf(rc.name, rc.mime);
            return storageUpload(BUCKETS.dokumen, newPath, blob, rc.mime || 'application/octet-stream').then(function () { return newPath; });
          })
        : Promise.reject(new Error('Baris arsip tanpa path fisik (metadata lama tanpa berkas).'));
      return restore.then(function (newPath) {
        var row = { user_id: rc.user_id, lamaran_id: rc.lamaran_id || null, key: rc.key, name: rc.name,
          mime: rc.mime, size: rc.size, bucket: BUCKETS.dokumen, storage_path: newPath,
          uploaded_at: rc.uploaded_at || iso(Date.now()), restored_at: iso(Date.now()) };
        return sb.from('files').insert(row).then(function (ins) {
          if (ins.error) throw ins.error;
          return jsonResp(200, { ok: true, restored: true, user_id: rc.user_id, key: rc.key });
        });
      }).catch(function (e) { return errResp(502, errMsg(e)); });
    });
  }).catch(function (e) { return errResp(502, errMsg(e)); });
}
function docMonUnlock(uid2v){
  if (!uid2v) return Promise.resolve(errResp(400, 'user_id wajib diisi.'));
  return sb.from('lamaran').update({ submitted_at: null }).eq('pelamar_id', uid2v).then(function (r) {
    if (r.error) return errResp(502, errMsg(r.error));
    return jsonResp(200, { ok: true, unlocked: String(uid2v), note: 'Kunci pasca-pengajuan dibuka oleh Superadmin; tindakan ter-audit.' });
  });
}
function docMonVerify(){
  /* v2.0.4: qAll — verifikasi checksum mencakup SELURUH berkas (>1000). */
  return qAll('files').then(function (allRows) {
    var rows = (allRows || []).filter(function (f) { return f.storage_path; });
    var checked = 0, backfilled = 0, available = 0, corrupted = 0, missing = rows.filter(function (f) { return !f.storage_path; }).length, mismatches = [];
    var chain = Promise.resolve();
    rows.forEach(function (f) {
      chain = chain.then(function () {
        return downloadAsDataUrl(f.bucket || BUCKETS.dokumen, f.storage_path, f.mime).then(function (dataUrl) {
          var b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
          var bin = atob(b64);
          var buf = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
          return crypto.subtle.digest('SHA-256', buf).then(function (hash) {
            var hex = Array.from(new Uint8Array(hash)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
            checked++;
            if (!f.checksum) {
              backfilled++;
              return sb.from('files').update({ checksum: hex }).eq('id', f.id).then(function () { available++; });
            }
            if (hex !== f.checksum) { corrupted++; mismatches.push({ id: f.id, key: f.key, name: f.name }); }
            else available++;
          });
        }).catch(function () { missing++; });
      });
    });
    return chain.then(function () {
      sb.rpc('sirek_log_event', { p_action: 'VERIFIKASI_DOKUMEN', p_target: 'monitor-dokumen', p_detail: checked + ' berkas diperiksa — ' + available + ' AVAILABLE, ' + corrupted + ' CORRUPTED' }).then(function () {}, function () {});
      return jsonResp(200, { ok: true, action: 'verify', total: rows.length, checked: checked, backfilled: backfilled,
        available: available, corrupted: corrupted, missing: missing, mismatches: mismatches, checkedAt: new Date().toISOString() });
    });
  }).catch(function (e) { return errResp(502, errMsg(e)); });
}

/* ---------- 2FA (api/2fa/*) ---------- */
function api2fa(p, init){
  if (isGuest()) return Promise.resolve(errResp(401, 'Masuk untuk mengelola 2FA.', 'AUTH'));
  var sub = p.indexOf('/') === 0 || p.indexOf('/') > 0 ? (p.split('/')[1] || 'status') : 'status';
  return readBody(init).then(function (b) {
    b = b || {};
    var map = {
      status: ['sirek_2fa_status', {}],
      setup: ['sirek_2fa_setup', { p_pass: String(b.pass || '') }],
      activate: ['sirek_2fa_activate', { p_pass: String(b.pass || ''), p_otp: String(b.otp || '') }],
      disable: ['sirek_2fa_disable', { p_pass: String(b.pass || ''), p_otp: String(b.otp || '') }]
    };
    var m = map[sub];
    if (!m) return errResp(404, 'Aksi 2FA tidak dikenal.', 'NOT_FOUND');
    return sb.rpc(m[0], m[1]).then(function (r) {
      if (r.error) {
        var cls = codeOf(r.error);
        var st = { REAUTH: 401, OTP_INVALID: 401, OTP_REPLAY: 409, ALREADY_ENABLED: 409, NO_SETUP: 409, FORBIDDEN_2FA: 403, OTP_RATE: 429 }[cls.code] || 400;
        return errResp(st, cls.message || errMsg(r.error), cls.code);
      }
      return jsonResp(200, r.data);
    });
  });
}

/* ---------- log_event RPC helper ---------- */
function logEvent(action, target, detail){
  if (!sb || isGuest()) return Promise.resolve();
  return sb.rpc('sirek_log_event', { p_action: action, p_target: target, p_detail: detail || null }).then(function () {}, function () {});
}

/* ==================================================================
   ANTREAN PUBLIK window.SirekSync — API identik dengan versi asli
   ================================================================== */
window.SirekSync = {
  _resetTok: resetTok,
  enabled: function () { return !!sb; },
  getUrl: function () { return (window.SirekSupabase && window.SirekSupabase.config().url) || ''; },
  setUrl: function () { /* konfigurasi di index.html / localStorage */ },
  getHealth: function () { return HEALTH; },
  probeHealth: probeHealth,
  serverLogin: serverLogin, serverRegister: serverRegister, serverPass: serverPass,
  serverLogout: serverLogout, serverCreateUser: serverCreateUser, queueOfflineRegister: function () {},
  forgotRequest: forgotRequest,
  queuePush: queuePush, pullNow: pullNow, init: init, reconnect: reconnect, flush: flushNow,
  massHoldState: function () { return ST.massHold || null; },
  applyMassHold: function () {
    if (!ST.massHold) return;
    Object.keys(ST.massHold).forEach(function (t) {
      (ST.massHold[t] || []).forEach(function (id) { if (!PENDING[t]) PENDING[t] = {}; PENDING[t][id] = 1; });
    });
    ST.massHold = null; queuePush(0);
  },
  discardMassHold: function () { ST.massHold = null; saveDB(); },
  dataAlertState: function () { return ST.dataAlert || null; },
  clearDataAlert: function () { ST.dataAlert = null; saveDB(); },
  fetchAuthed: fetchAuthed,
  fileData: fetchFileData, fileDataPeek: fileDataPeek, hydrateDocThumbs: hydrateDocThumbs,
  testConnection: testConnection, status: ST,
  tokenPayload: tokenPayload,
  buckets: BUCKETS
};

})();
