/* ================= SIREK Views: Superadmin ================= */

/* ---------- Admin: Dashboard ---------- */
function adminDashboard(){
  var html = '<div class="hero-card mb-24"><div class="hc-eyebrow">Administrasi Sistem</div>' +
    '<h2>Kontrol penuh atas rekrutmen ' + esc(DB.settings.instansi) + '</h2>' +
    '<p>Kelola pengguna & role, buka/tutup lowongan, atur bobot penilaian, publikasikan hasil akhir, dan pantau audit log.</p>' +
    '<div class="hc-actions"><button class="btn btn-white" data-nav="#/admin/pengguna">' + I('users') + ' Pengguna</button>' +
    '<button class="btn btn-white-out" data-nav="#/admin/lowongan">' + I('brief') + ' Lowongan</button>' +
    '<button class="btn btn-white-out" data-nav="#/admin/pengaturan">' + I('sliders') + ' Pengaturan</button></div></div>';
  html += '<div class="g4 mb-24">' +
    statCard('a1', DB.users.length, 'Total Pengguna', 'users', 'si-teal', '#/admin/pengguna') +
    statCard('a2', DB.lowongan.length, 'Lowongan Terdaftar', 'brief', 'si-info', '#/admin/lowongan') +
    statCard('a3', DB.lamaran.length, 'Lamaran Masuk', 'activity', 'si-purple', '#/admin/hasil') +
    statCard('a4', DB.audit.length, 'Entri Audit Log', 'list', 'si-em', '#/audit') +
  '</div>';
  /* v1.9.0 UBAC: REKAPITULASI MONITORING per unit × tahapan seleksi —
     angka dari data aktual DB.lamaran (bukan simulasi); baris dapat diklik →
     pop-up daftar pelamar unit (profil singkat view-only). */
  var LSA = DB.lamaran;
  function unitRekapRow(unit){
    var ls = LSA.filter(function(l){ var lo = lowonganOf(l); return unit === null ? true : (lo && lo.unit ? String(lo.unit) : '') === unit; });
    var lulusBerkas = ls.filter(function(l){ return l.berkas.status === 'diterima'; }).length;
    var lulusCBT = ls.filter(function(l){ return l.kompetensi.lolos === true; }).length;
    var wawancara = ls.filter(function(l){ return l.wawancara.status === 'selesai'; }).length;
    var lulusAkhir = ls.filter(function(l){ return l.hasil.statusAkhir === 'LULUS'; }).length;
    return '<tr' + (unit !== null ? ' data-pu-unit="' + esc(unit) + '" style="cursor:pointer"' : '') + '>' +
      '<td><b>' + esc(unit === null ? 'TOTAL — Semua Unit' : unit) + '</b></td>' +
      '<td>' + ls.length + '</td><td>' + lulusBerkas + '</td><td>' + lulusCBT + '</td><td>' + wawancara + '</td><td>' + lulusAkhir + '</td></tr>';
  }
  var unitsAll = (function(){ var seen = {}, out = []; LSA.forEach(function(l){ var lo = lowonganOf(l); var u = lo && lo.unit ? String(lo.unit) : ''; if(u && !seen[u]){ seen[u] = 1; out.push(u); } }); return out; }().sort(function(a,b){ return a.localeCompare(b, 'id'); }));
  var rekapRows = unitsAll.map(function(u){ return unitRekapRow(u); }).join('') + unitRekapRow(null);
  html += '<div class="card mb-24"><div class="card-h"><h3 class="h-font">' + I('grid') + ' Monitoring Unit &amp; Tahapan Seleksi</h3><span class="tiny muted">Klik baris unit → daftar pelamar unit · angka dari data aktual</span></div>' +
    '<div class="card-b"><div class="table-wrap"><table class="tbl"><thead><tr><th>Unit/Penempatan</th><th>Pelamar</th><th>Lulus Berkas</th><th>Lulus CBT</th><th>Wawancara Selesai</th><th>Lulus Akhir</th></tr></thead><tbody>' + rekapRows + '</tbody></table></div>' +
    '<div class="tiny muted mt-8">Lulus Berkas = berkas diterima · Lulus CBT = dinyatakan lolos Test Kompetensi · Wawancara = penilaian wawancara selesai · Lulus Akhir = hasil status LULUS.</div></div></div>';
  html += '<div class="g2">' +
  '<div class="card"><div class="card-h"><h3 class="h-font">' + I('send') + ' Broadcast Pengumuman</h3></div><div class="card-b">' +
    '<form data-form="broadcast" novalidate>' +
    '<div class="field"><label>Tujuan</label><select class="select" id="bc-target"><option value="all">Semua pengguna</option><option value="pelamar">Semua pelamar</option><option value="operator">Operator Berkas</option><option value="penguji">Tim Penguji</option><option value="wawancara">Tim Wawancara</option><option value="kapdus">Kepala Dinas</option></select></div>' +
    '<div class="field"><label>Judul</label><input class="input" id="bc-title" placeholder="contoh: Jadwal CBT Perawat Blud"></div>' +
    '<div class="field"><label>Isi Pengumuman</label><textarea class="textarea" id="bc-body" placeholder="Isi pesan yang akan dikirim ke notifikasi seluruh penerima…"></textarea></div>' +
    '<button class="btn btn-pri" type="submit">' + I('send') + ' Kirim Broadcast</button></form></div></div>' +
  '<div class="card"><div class="card-h"><h3 class="h-font">Status Publikasi Hasil</h3></div><div class="card-b">' +
    '<div class="between wrap mb-12"><div><b>' + (DB.settings.resultsPublished ? 'Hasil akhir TELAH DIUMUMKAN' : 'Hasil akhir BELUM diumumkan') + '</b>' +
    '<div class="small muted">' + (DB.settings.publishedAt ? 'Diumumkan ' + fmtDT(DB.settings.publishedAt) : 'Peserta tidak dapat melihat skor hingga diumumkan.') + '</div></div>' +
    (DB.settings.resultsPublished ? '<button class="btn btn-out-dan" data-action="unpublish">' + I('eye') + ' Tarik Pengumuman</button>' : '<button class="btn btn-pri" data-nav="#/admin/hasil">' + I('award') + ' Publikasikan</button>') + '</div>' +
    '<hr class="divider"><div class="small muted">Sinkronisasi data operasional terakhir: ' + fmtDT(now()) + '. Seluruh perubahan konfigurasi tercatat pada audit log.</div>' +
  '</div></div></div>';
  return html;
}

/* ---------- Admin: Pengguna ---------- */
/* v1.4.0: badge seluruh role pengguna (maks 3) — role utama disorot. */
function userRoleBadges(u){
  var rs = userRoles(u);
  if(!rs.length) return '<span class="badge b-gray">—</span>';
  return rs.map(function(r, i){
    return '<span class="badge ' + (r === 'superadmin' ? 'b-em' : (i === 0 ? 'b-teal' : 'b-gray')) + '">' + ROLES[r].label + '</span>';
  }).join(' ');
}
function userUnitBadges(u){
  var us = Array.isArray(u.units) ? u.units : [];
  if(!us.length) return '<span class="badge b-gray" title="Belum ada unit">Belum ditetapkan</span>';
  return us.map(function(x){ return '<span class="badge b-info">' + esc(x) + '</span>'; }).join(' ');
}
function usersView(){
  /* v1.9.0 UBAC: MANAJEMEN AKSES PENGGUNA — Superadmin menetapkan unit/
     penempatan tiap Operator Berkas, Tim Penguji, dan Tim Wawancara.
     Pencarian pengguna + filter role & unit; perubahan berlaku pada request
     berikutnya (server membaca kewenangan dari database per permintaan). */
  var q = (window._usQ || '').trim().toLowerCase();
  var fRole = window._usRole || '';
  var fUnit = window._usUnit || '';
  var rows = DB.users.filter(function(u){
    if(q && ((u.name || '') + ' ' + (u.email || '')).toLowerCase().indexOf(q) === -1) return false;
    if(fRole && userRoles(u).indexOf(fRole) === -1) return false;
    if(fUnit){
      var us = Array.isArray(u.units) ? u.units : [];
      if(us.indexOf(fUnit) === -1) return false;
    }
    return true;
  });
  var STAFF = ['operator', 'penguji', 'wawancara'];
  var staffCount = DB.users.filter(function(u){ return userRoles(u).some(function(r){ return STAFF.indexOf(r) !== -1; }); }).length;
  /* v2.0.4 KINERJA: jumlah lamaran dihitung sekali per render (peta O(n+m)).
     Sebelumnya DB.lamaran.filter() dipanggil untuk TIAP baris pengguna
     (O(n×m)) — terasa berat ketika akun pelamar bertambah ribuan. */
  var lamByUid = {};
  (DB.lamaran || []).forEach(function (l) { lamByUid[l.pelamarId] = (lamByUid[l.pelamarId] || 0) + 1; });
  /* v2.0.4: daftar pengguna kini berpaginasi di sisi tampilan (pageSlice) —
     SELURUH pengguna tetap termuat di data lokal (tidak dibatasi), yang
     dibatasi hanya baris yang dirender per halaman agar UI tetap responsif
     pada ribuan akun. */
  var pg = pageSlice(rows, 'us-list');
  /* v2.2.0: DASHBOARD STATISTIK DATA — kartu + grafik dari data aktual */
  var aktifN = DB.users.filter(function (u) { return u.active; }).length;
  var pelamarN = DB.users.filter(function (u) { return userHasRole(u, 'pelamar'); }).length;
  var roleData = Object.keys(ROLES).map(function (r) {
    return { label: ROLES[r].label, value: DB.users.filter(function (u) { return userRoles(u).indexOf(r) !== -1; }).length };
  });
  var html = pageHead('Pengguna & Role — Manajemen Akses', 'Kelola akun seluruh pengguna sistem: role (maksimal 3) dan <b>kewenangan unit/penempatan</b> untuk Operator Berkas, Tim Penguji, dan Tim Wawancara. Perubahan kewenangan berlaku langsung pada akses berikutnya (tanpa sesi lama).') +
    DT.statsSection(
      [statCard('us-a', DB.users.length, 'Total Akun', 'users', 'si-teal', ''),
       statCard('us-b', aktifN, 'Akun Aktif', 'usercheck', 'si-em', ''),
       statCard('us-c', staffCount, 'Akun Petugas', 'grid', 'si-info', ''),
       statCard('us-d', pelamarN, 'Akun Pelamar', 'brief', 'si-purple', '')],
      [{ title: 'Distribusi Role', sub: 'Jumlah akun per role (multi-role dihitung per role)', html: DT.barChart(roleData) },
       { title: 'Status Akun', html: DT.donut([{ label: 'Aktif', value: aktifN }, { label: 'Nonaktif', value: DB.users.length - aktifN }]) }]) +
    '<div class="between wrap mb-16"><span class="small muted">' + DB.users.length + ' akun terdaftar · ' + staffCount + ' akun petugas (Operator/Penguji/Wawancara)</span>' +
    '<div class="row wrap" style="gap:6px">' + DT.toolbar('users') +
    '<button class="btn btn-pri" data-action="user-add">' + I('userplus') + ' Tambah Pengguna</button></div></div>' +
    '<div class="card mb-16"><div class="card-b"><div class="row wrap" style="gap:8px">' +
    '<input class="input" id="us-search" placeholder="Cari nama / email…" style="flex:1;min-width:200px" value="' + esc(window._usQ || '') + '">' +
    '<select class="select" id="us-role" style="width:auto"><option value="">Semua Role</option>' +
      Object.keys(ROLES).map(function(r){ return '<option value="' + r + '"' + (fRole === r ? ' selected' : '') + '>' + ROLES[r].label + '</option>'; }).join('') + '</select>' +
    '<select class="select" id="us-unit" style="width:auto"><option value="">Semua Unit</option>' +
      distinctUnits().map(function(u){ return '<option value="' + esc(u) + '"' + (fUnit === u ? ' selected' : '') + '>' + esc(u) + '</option>'; }).join('') + '</select>' +
    '<button class="btn btn-ghost" data-action="us-reset" title="Bersihkan filter">' + I('x') + ' Reset</button>' +
    '</div></div></div>' +
    '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>Email</th><th>Role/Jabatan (maks 3)</th><th>Unit/Penempatan Kewenangan</th><th>Status</th><th>Lamaran</th><th>Terdaftar</th><th>Aksi Akses</th><th></th></tr></thead><tbody>' +
    (rows.length ? pg.slice.map(function(u){
      var lamCount = lamByUid[u.id] || 0;
      /* v1.9.0 UBAC: pakai roles MENTAH (bukan userRoles yang meng-expand
         superadmin) — akun dengan superadmin = akses penuh semua unit,
         tidak dikelola lewat penetapan unit; manajemen unit hanya untuk
         petugas (operator/penguji/wawancara). */
      var rawRoles = (Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role]).filter(Boolean);
      var isSAAccount = rawRoles.indexOf('superadmin') !== -1;
      var isStaff = !isSAAccount && rawRoles.some(function(r){ return STAFF.indexOf(r) !== -1; });
      return '<tr><td><b>' + esc(u.name) + '</b>' + (u.id === me().id ? ' <span class="badge b-teal">Anda</span>' : '') + '</td>' +
        '<td class="mono small">' + esc(u.email) + '</td>' +
        '<td>' + userRoleBadges(u) + '</td>' +
        '<td style="max-width:260px"><div class="row wrap" style="gap:4px">' + (isSAAccount ? '<span class="badge b-em">Semua unit — akses penuh</span>' : (isStaff ? userUnitBadges(u) : '<span class="tiny muted">— (bukan petugas unit)</span>')) + '</div></td>' +
        '<td>' + (u.active ? '<span class="badge b-ok">Aktif</span>' : '<span class="badge b-dan">Nonaktif</span>') + '</td>' +
        '<td>' + (userHasRole(u, 'pelamar') ? lamCount : '—') + '</td>' +
        '<td class="small td-nowrap">' + fmtDate(u.createdAt) + '</td>' +
        '<td><div class="td-actions">' +
        (isStaff ? '<button class="btn btn-out btn-sm" data-action="user-unit" data-id="' + u.id + '">' + I('grid') + ' Unit</button>' +
        '<button class="btn btn-ghost btn-sm" data-action="user-unit-hist" data-id="' + u.id + '">' + I('clock') + ' Riwayat</button>' : '<span class="tiny muted">—</span>') +
        '</div></td>' +
        '<td><div class="td-actions">' +
        /* v1.9.1 KEAMANAN: terbitkan token pemulihan sandi (sekali pakai, TTL 15 mnt) */
        '<button class="btn btn-ghost btn-sm" data-action="user-reset" data-id="' + u.id + '" title="Reset Kata Sandi">' + I('lock') + '</button>' +
        '<button class="btn btn-out btn-sm" data-action="user-edit" data-id="' + u.id + '">' + I('edit') + '</button>' +
        '<button class="btn btn-out-dan btn-sm" data-action="user-del" data-id="' + u.id + '">' + I('trash') + '</button></div></td></tr>';
    }).join('') : '<tr><td colspan="9">' + emptyState('search', 'Tidak ada pengguna', 'Tidak ada akun yang cocok dengan pencarian/filter.', '') + '</td></tr>') +
    '</tbody></table></div>' + pagerBar(pg, 'us-list', 'pengguna') + "<div class='card-b small muted'>" + rows.length + ' dari ' + DB.users.length + " pengguna ditampilkan.</div></div>";
  return html;
}
/* ==================================================================
   v1.9.3 DISTRIBUSI BERKAS LAMARAN (Superadmin)
   ==================================================================
   Kendali penugasan verifikasi berkas per unit/penempatan:
     - Sumber data unit = relasi lamaran → lowongan.unit (kanonik, tanpa
       salinan per tahapan) × users.units (kewenangan petugas, diatur SA).
     - Berkas diarahkan OTOMATIS ke Operator Berkas yang ditugaskan pada
       unit tersebut (staffVisibleLamaran + rewrite baca di server) — tidak
       ada distribusi manual berbasis salinan data.
     - Unit TANPA petugas ditandai jelas; berkasnya TIDAK dialihkan otomatis
       ke operator lain yang tidak berwenang (tetap menunggu penetapan).
     - Perubahan penugasan hanya menyentuh users.units — riwayat verifikasi
       yang sudah ada (lamaran.berkas.decidedBy/note) tidak pernah tersentuh.
     - Kewenangan dibaca server dari database per permintaan → pencabutan
       berlaku pada request berikutnya tanpa login ulang. */
function distStaffOf(unit, role){
  return DB.users.filter(function(u){
    var raw = (Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role]).filter(Boolean);
    return raw.indexOf(role) !== -1 && raw.indexOf('superadmin') === -1 &&
      u.active !== false && Array.isArray(u.units) && u.units.indexOf(unit) !== -1;
  });
}
function distBadgeNames(list, emptyText){
  if(!list.length) return '<span class="badge b-dan" title="Belum ada petugas ditugaskan">' + esc(emptyText) + '</span>';
  return list.map(function(u){ return '<span class="badge b-info" title="' + esc(u.email) + '">' + esc(u.name) + '</span>'; }).join(' ');
}
function distribusiView(){
  var units = distinctUnits();
  var lams = DB.lamaran;
  var stageBerkas = lams.filter(function(l){ return l.stage === 'berkas'; });
  var menunggu = stageBerkas.filter(function(l){ return l.berkas && l.berkas.status === 'menunggu'; });
  var selesai = stageBerkas.filter(function(l){ return l.berkas && (l.berkas.status === 'diterima' || l.berkas.status === 'ditolak'); });
  var tanpaPetugas = units.filter(function(u){ return distStaffOf(u, 'operator').length === 0; });
  var opAktif = DB.users.filter(function(u){
    var raw = (Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role]).filter(Boolean);
    return raw.indexOf('operator') !== -1 && raw.indexOf('superadmin') === -1 && u.active !== false;
  }).length;
  var html = pageHead('Distribusi Berkas Lamaran', 'Kendali penugasan verifikasi: berkas lamaran diarahkan otomatis ke Operator Berkas pada unit penempatan pelamar (dari kode lowongan). Atur petugas per unit di sini atau pada menu Pengguna & Role.') +
    '<div class="g4 mb-24">' +
    statCard('ds1', menunggu.length, 'Menunggu Verifikasi', 'clipcheck', 'si-warn', '#/admin/distribusi') +
    statCard('ds2', selesai.length, 'Sudah Diverifikasi', 'checkc', 'si-em', '#/admin/distribusi') +
    statCard('ds3', tanpaPetugas.length, 'Unit Tanpa Petugas', 'alert', 'si-dan', '#/admin/distribusi') +
    statCard('ds4', opAktif, 'Operator Berkas Aktif', 'usercheck', 'si-info', '#/admin/pengguna') +
    '</div>' +
    /* v2.2.0: ekspor matriks penugasan + grafik beban per unit */
    DT.statsSection(null,
      [{ title: 'Berkas per Unit', sub: 'Seluruh lamaran menurut unit penempatan', html: DT.barChart(units.slice(0, 9).map(function (u) {
          return { label: u, value: lams.filter(function (l) { return lowonganUnitOf(l) === u; }).length };
        })) }]) +
    '<div class="between wrap mb-16"><span class="small muted">Ekspor matriks penugasan & beban verifikasi:</span>' + DT.toolbar('distribusi', { import: false }) + '</div>' +
    '<div class="callout info mb-16">' + I('info') + '<div><b>Alur distribusi:</b> pelamar memilih unit & lowongan → sistem mengenali unit dari kode lowongan pada pengajuan → berkas tampil hanya bagi Operator Berkas yang ditugaskan pada unit tersebut → verifikasi → lanjut CBT/wawancara sesuai kewenangan unit masing-masing. Unit tanpa petugas verifikasi <b>tidak menerima distribusi otomatis</b> ke petugas lain — tetap menunggu penetapan Superadmin.</div></div>';
  /* tabel per unit */
  html += '<div class="card mb-16"><div class="card-h"><h3 class="h-font">Penugasan Verifikasi per Unit/Penempatan</h3></div><div class="table-wrap"><table class="tbl"><thead><tr>' +
    '<th>Unit/Penempatan</th><th>Operator Berkas Ditugaskan</th><th>Berkas Masuk</th><th>Terverifikasi</th><th>Menunggu</th><th>Tim Penguji</th><th>Tim Wawancara</th><th></th>' +
    '</tr></thead><tbody>' +
    (units.length ? units.map(function(u){
      var lu = lams.filter(function(l){ return lowonganUnitOf(l) === u; });
      var decide = lu.filter(function(l){ return l.berkas && (l.berkas.status === 'diterima' || l.berkas.status === 'ditolak'); }).length;
      var tunggu = lu.filter(function(l){ return l.berkas && l.berkas.status === 'menunggu'; }).length;
      var ops = distStaffOf(u, 'operator');
      return '<tr>' +
        '<td><b class="semi">' + esc(u) + '</b>' + (ops.length ? '' : ' <span class="badge b-dan">Belum ada petugas verifikasi</span>') + '</td>' +
        '<td style="max-width:280px"><div class="row wrap" style="gap:4px">' + distBadgeNames(ops, '—') + '</div></td>' +
        '<td>' + lu.length + '</td><td>' + decide + '</td><td>' + tunggu + '</td>' +
        '<td>' + distStaffOf(u, 'penguji').length + '</td><td>' + distStaffOf(u, 'wawancara').length + '</td>' +
        '<td><button class="btn btn-out btn-sm" data-action="dist-assign" data-unit="' + esc(u) + '">' + I('users') + ' Atur Operator</button></td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="8">' + emptyState('brief', 'Belum ada unit', 'Unit/penempatan berasal dari data Kelola Lowongan.', '') + '</td></tr>') +
    '</tbody></table></div></div>';
  /* antrian distribusi berkas (kanonik: pelamar → lowongan → unit → petugas) */
  var antrian = lams.filter(function(l){ return l.stage === 'berkas'; });
  antrian.sort(function(a, b){ return (b.submittedAt || b.createdAt || 0) - (a.submittedAt || a.createdAt || 0); });
  var pg = pageSlice(antrian, 'dist');
  html += '<div class="card"><div class="card-h"><h3 class="h-font">Status Distribusi Berkas</h3><span class="small muted">' + antrian.length + ' berkas pada tahap verifikasi</span></div><div class="table-wrap"><table class="tbl"><thead><tr>' +
    '<th>ID</th><th>Pelamar</th><th>Kode & Lowongan</th><th>Unit/Penempatan</th><th>Periode</th><th>Petugas Berwenang</th><th>Status Verifikasi</th>' +
    '</tr></thead><tbody>' +
    (pg.slice.length ? pg.slice.map(function(l){
      var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
      var lo = lowonganOf(l);
      var un = lowonganUnitOf(l);
      var per = (DB.periode || []).find(function(p){ return p.id === l.periodeId; }) || null;
      var ops = un ? distStaffOf(un, 'operator') : [];
      var st = l.berkas && l.berkas.status || 'menunggu';
      var stB = st === 'diterima' ? '<span class="badge b-ok">Diterima</span>' : st === 'ditolak' ? '<span class="badge b-dan">Ditolak</span>' : '<span class="badge b-warn">Menunggu</span>';
      return '<tr>' +
        '<td class="mono tiny">' + esc(l.id) + '</td>' +
        '<td><b class="semi small">' + esc(u2 ? u2.name : l.pelamarId) + '</b></td>' +
        '<td class="small">' + (lo ? '<span class="mono tiny">' + esc(lo.kode || '—') + '</span> ' + esc(lo.jabatan) : '—') + '</td>' +
        '<td>' + (un ? unitBadge(un) : '<span class="tiny muted">Umum (tanpa unit)</span>') + '</td>' +
        '<td class="small">' + esc(per ? per.nama : '—') + '</td>' +
        '<td style="max-width:260px"><div class="row wrap" style="gap:4px">' + (un ? distBadgeNames(ops, 'Belum ada petugas') : '<span class="tiny muted">—</span>') + '</div></td>' +
        '<td>' + stB + '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="7">' + emptyState('clipcheck', 'Belum ada berkas masuk', 'Antrian terisi otomatis saat pelamar mengirim lamaran.', '') + '</td></tr>') +
    '</tbody></table></div>' + pagerBar(pg, 'dist', 'berkas') + '</div>';
  return html;
}
/* Modal penetapan Operator Berkas untuk satu unit — centang/uncheck pada
   daftar operator; simpan menulis users.units tiap operator terlibat
   (UPS10 — server menolak non-SA), audit SET_UNIT per akun, notifikasi ke
   petugas. Riwayat verifikasi lama tidak tersentuh (hanya users.units). */
function distAssignModal(unit){
  var operators = DB.users.filter(function(u){
    var raw = (Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role]).filter(Boolean);
    return raw.indexOf('operator') !== -1 && raw.indexOf('superadmin') === -1;
  });
  openModal({ title: 'Operator Berkas — ' + esc(unit), wide: true,
    body:
      '<div class="callout info">' + I('info') + '<div>Operator yang <b>dicentang</b> memperoleh kewenangan verifikasi pada unit ini; yang tidak dicentang kehilangan kewenangan unit ini (berlaku pada permintaan berikutnya — tanpa login ulang). Unit lain pada masing-masing operator tidak berubah. Riwayat verifikasi yang sudah dilakukan tidak terhapus.</div></div>' +
      '<div class="field"><label>Operator Berkas yang ditugaskan pada unit ini</label><div id="du-list">' +
      (operators.length ? operators.map(function(u){
        var sel = Array.isArray(u.units) ? u.units.indexOf(unit) !== -1 : false;
        return '<label class="check-row du-row"><input type="checkbox" class="du-op" value="' + esc(u.id) + '"' + (sel ? ' checked' : '') + '><span>' + esc(u.name) + ' <span class="tiny muted">(' + esc(u.email) + (u.active ? '' : ' · nonaktif') + ')</span></span></label>';
      }).join('') : '<div class="tiny muted">Belum ada akun Operator Berkas. Buat pada menu Pengguna & Role.</div>') +
      '</div><div class="f-hint">Daftar unit berasal dari Kelola Lowongan (satu sumber data). Operator tanpa unit tidak melihat berkas mana pun.</div></div>',
    okText: 'Simpan Penugasan',
    onOk: function(){
      var chosen = Array.prototype.map.call(document.querySelectorAll('.du-op:checked'), function(x){ return x.value; });
      var changed = 0;
      operators.forEach(function(u){
        var base = Array.isArray(u.units) ? u.units.slice() : [];
        var will = base.slice();
        var has = will.indexOf(unit) !== -1;
        var want = chosen.indexOf(u.id) !== -1;
        if(has === want) return;
        if(want) will.push(unit); else will.splice(will.indexOf(unit), 1);
        u.units = will;
        changed++;
        audit(me().id, 'SET_UNIT', u.email, 'Distribusi: kewenangan unit "' + unit + '" ' + (want ? 'ditambahkan' : 'dicabut') + ' — unit kini: ' + (will.length ? will.join(' | ') : '(kosong)'));
        notify(u.id, 'Penugasan unit diperbarui', 'Superadmin ' + (want ? 'menugaskan Anda pada unit: ' + unit : 'mencabut penugasan Anda dari unit: ' + unit) + '. Berlaku pada akses berikutnya.', want ? 'ok' : 'warn', '#/operator/verifikasi');
      });
      if(!changed){ toast('Tidak ada perubahan penugasan.', 'warn'); return true; }
      saveDB();
      closeModal();
      toast('Penugasan tersimpan — ' + changed + ' akun diperbarui, berlaku segera.', 'ok');
      render();
      return true;
    }});
}
/* ---------- v1.9.0 UBAC: modal penetapan kewenangan unit ----------
   Superadmin menetapkan satu atau beberapa unit sekaligus (checkbox); simpan
   menulis users.units (UPS10 — server menolak penulisan units oleh non-SA) dan
   mencatat riwayat SET_UNIT (audit klien + server). Berlaku pada request
   berikutnya — server membaca units dari database per permintaan. */
function userUnitModal(id){
  var u = DB.users.find(function(x){ return x.id === id; });
  if(!u) return;
  var units = distinctUnits();
  var sel = Array.isArray(u.units) ? u.units.slice() : [];
  openModal({ title: 'Kewenangan Unit — ' + esc(u.name), wide: true,
    body:
      '<div class="callout info">' + I('info') + '<div>Petugas hanya dapat melihat, memverifikasi, menguji, dan menilai pelamar dari unit yang dicentang. <b>Akun tanpa unit tidak melihat pelamar mana pun</b> — akses tidak otomatis diberikan ke seluruh unit. Perubahan berlaku langsung pada permintaan berikutnya (sesi lama/URL tersimpan tidak membawa akses yang dicabut).</div></div>' +
      '<div class="field"><label>Unit/Penempatan yang menjadi tanggung jawab <span class="tiny muted">(' + sel.length + ' unit terpilih)</span></label>' +
      '<div id="uu-list">' +
      units.map(function(x){
        return '<label class="check-row uu-row"><input type="checkbox" class="uu-unit" value="' + esc(x) + '"' + (sel.indexOf(x) !== -1 ? ' checked' : '') + '><span>' + esc(x) + '</span></label>';
      }).join('') +
      '</div>' +
      '<div class="f-hint">Daftar unit berasal dari kolom Unit/Penempatan pada Kelola Lowongan (satu sumber data — tanpa duplikasi). Petugas juga dapat melihat lowongan yang belum memiliki unit (umum).</div></div>',
    okText: 'Simpan Kewenangan',
    onOk: function(){
      var chosen = Array.prototype.map.call(document.querySelectorAll('.uu-unit:checked'), function(x){ return x.value; });
      var uCur = DB.users.find(function(x){ return x.id === id; });
      if(!uCur){ toast('Pengguna sudah tidak ada.', 'err'); return false; }
      var before = Array.isArray(uCur.units) ? uCur.units.slice() : [];
      var same = before.length === chosen.length && chosen.every(function(x){ return before.indexOf(x) !== -1; });
      if(same){ toast('Tidak ada perubahan kewenangan unit.', 'warn'); return true; }
      uCur.units = chosen;
      var label = chosen.length ? chosen.join(' | ') : '(kosong — seluruh kewenangan unit dicabut)';
      audit(me().id, 'SET_UNIT', uCur.email, 'Kewenangan unit diatur Superadmin: ' + label);
      notify(uCur.id, 'Kewenangan unit diperbarui', 'Superadmin memperbarui unit penugasan Anda: ' + (chosen.length ? chosen.join(', ') : 'belum ada unit. Hubungi Superadmin bila dirasa keliru.'), 'info', '#/profil');
      saveDB();
      closeModal();
      toast('Kewenangan unit tersimpan — berlaku pada akses berikutnya.', 'ok');
      render();
      return true;
    }});
}
/* ---------- v1.9.1 KEAMANAN: terbitkan token pemulihan kata sandi ----------
   Server menghasilkan token 32-byte; database menyimpan SHA-256 hash + TTL
   15 menit; token mentah ditampilkan SEKALI di sini untuk disampaikan ke
   pengguna via kanal resmi. Pengguna memakai halaman publik #/reset. */
function userResetModal(id){
  var u = DB.users.find(function(x){ return x.id === id; });
  if(!u) return;
  openModal({ title: 'Reset Kata Sandi — ' + esc(u.name),
    body:
      '<div class="callout warn">' + I('alert') + '<div>Token pemulihan bersifat <b>sekali pakai</b>, berlaku <b>15 menit</b>, dan mencabut seluruh sesi lama pengguna setelah dipakai. Sampaikan token/tautan ini <b>melalui kanal resmi</b> (WhatsApp resmi/telepon/email instansi) — jangan melalui grup publik.</div></div>' +
      '<div class="field"><label>Email akun</label><input class="input" id="rs-email" value="' + esc(u.email) + '"><div class="f-hint">Pastikan email persis akun yang dituju.</div></div>',
    okText: 'Terbitkan Token',
    onOk: function(){
      var email = document.getElementById('rs-email').value.trim();
      if(!email) { toast('Email wajib diisi.', 'err'); return false; }
      if(!window.SirekSync || !SirekSync.forgotRequest){ toast('Modul sinkronisasi belum siap.', 'err'); return false; }
      return SirekSync.forgotRequest(email).then(function(r){
        if(r && r.ok){
          var link = location.origin + location.pathname + '#/reset?token=' + r.token;
          openModal({ title: 'Token Pemulihan Diterbitkan', wide: true,
            body:
              '<div class="callout info">' + I('info') + '<div>Token <b>HANYA ditampilkan sekali ini</b> — salin sekarang. Database tidak menyimpan token mentah (hanya hash SHA-256).</div></div>' +
              '<div class="field"><label>Token (64 karakter hex)</label><textarea class="textarea mono" readonly rows="3">' + esc(r.token || '') + '</textarea></div>' +
              '<div class="field"><label>Tautan untuk pengguna</label><textarea class="textarea mono" readonly rows="3">' + esc(link) + '</textarea></div>' +
              '<div class="tiny muted">Berlaku ' + (r.ttlMinutes || 15) + ' menit · sekali pakai · audit RESET_TOKEN_ISSUED tercatat server.</div>',
            okText: 'Saya Sudah Menyalin', okClass: 'btn-pri',
            onOk: function(){ return true; } });
          return true;
        }
        toast((r && r.err) || 'Gagal menerbitkan token pemulihan.', 'err');
        return false;
      });
    }});
}
/* Riwayat perubahan kewenangan unit satu pengguna (audit SET_UNIT) —
   penilaian/verifikasi lama TIDAK pernah terhapus. */
function userUnitHistModal(id){
  var u = DB.users.find(function(x){ return x.id === id; });
  if(!u) return;
  var hist = DB.audit.filter(function(a){
    return a.action === 'SET_UNIT' && String(a.target || '').toLowerCase() === String(u.email || '').toLowerCase();
  }).slice().sort(function(a, b){ return String(b.ts || '').localeCompare(String(a.ts || '')); });
  openModal({ title: 'Riwayat Kewenangan Unit — ' + esc(u.name), wide: true,
    body: (hist.length ?
      '<div class="table-wrap"><table class="tbl tbl-mini"><thead><tr><th>Waktu</th><th>Oleh</th><th>Kewenangan Unit</th></tr></thead><tbody>' +
      hist.map(function(a){
        return '<tr><td class="small td-nowrap">' + fmtDT(a.ts) + '</td><td class="small">' + esc(a.userName || '-') + '</td><td class="small">' + esc(a.detail || '-') + '</td></tr>';
      }).join('') + '</tbody></table></div>'
      : emptyState('clock', 'Belum ada riwayat', 'Belum ada perubahan kewenangan unit yang tercatat untuk akun ini.', '')),
    okText: 'Tutup', okClass: 'btn-out',
    onOk: function(){ return true; } });
}
/* v1.4.0: pemilihan MULTI-ROLE via checkbox (maksimal 3). Role pertama yang
   dicentang menjadi role utama (default saat login). Batasan 3 role ditegakkan
   di UI (checkbox nonaktif) DAN di server (sanitizeRoles + ROLES_INVALID). */
function userRolesCheckboxes(sel){
  return Object.keys(ROLES).map(function(r){
    var on = sel.indexOf(r) !== -1;
    return '<label class="check-row us-role-row" data-rk="' + r + '"><input type="checkbox" class="us-role" value="' + r + '"' + (on ? ' checked' : '') + '><span>' + I(ROLES[r].icon) + ' <b>' + ROLES[r].label + '</b>' + (r === 'superadmin' ? ' <span class="tiny muted">— otomatis memegang semua role</span>' : '') + '</span></label>';
  }).join('');
}
function userModal(existingId){
  var u = existingId ? DB.users.find(function(x){ return x.id === existingId; }) : null;
  /* v1.4.0: untuk EDIT, pakai role yang TERSIMPAN (bukan userRoles yang
     mengembangkan superadmin menjadi semua role — pengeditan harus mencerminkan
     data nyata agar menyimpan tanpa perubahan tidak mengubah role). */
  var sel = u ? ((Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role]).filter(function(r){ return !!ROLES[r]; }).slice(0, 3)) : ['pelamar'];
  if(!sel.length) sel = [u.role];
  var checkOrder = sel.slice(); /* urutan centang — dibagi antara onOpen & onOk */
  openModal({ title: u ? 'Ubah Pengguna' : 'Tambah Pengguna',
    body:'<div class="field"><label>Nama Lengkap <span class="f-req">*</span></label><input class="input" id="us-name" value="' + esc(u ? u.name : '') + '"></div>' +
      (u ? '' : '<div class="field"><label>Email <span class="f-req">*</span></label><input class="input" id="us-email" type="email" placeholder="nama@sirek.go.id"></div>') +
      '<div class="field"><label>Role <span class="f-req">*</span> <span class="tiny muted">— centang hingga 3 role; urutan centang = urutan prioritas (pertama = role utama)</span></label>' +
      '<div id="us-roles" class="us-roles">' + userRolesCheckboxes(sel) + '</div>' +
      '<div class="f-err" id="us-roles-err"></div><div class="f-hint">Satu pengguna maksimal <b>3 role</b>. Superadmin selalu memegang seluruh role & akses penuh.</div></div>' +
      '<div class="field"><label>' + (u ? 'Kata Sandi Baru (kosongkan bila tidak diubah)' : 'Kata Sandi <span class="f-req">*</span>') + '</label><input class="input" type="password" id="us-pass" placeholder="Min. 6 karakter"></div>' +
      '<label class="check-row"><input type="checkbox" id="us-active"' + (!u || u.active ? ' checked' : '') + '><span>Akun aktif (dapat login)</span></label>',
    onOpen:function(){
      /* Batasi maksimal 3 role langsung di UI: checkbox ke-4 dst dinonaktifkan.
         URUTAN CENTANG dicatat manual — querySelectorAll mengembalikan urutan
         DOM, bukan urutan klik; role pertama yang dicentang = role utama. */
      var box = document.getElementById('us-roles');
      if(!box) return;
      box.addEventListener('change', function(e){
        var c = e.target;
        if(!c || !c.classList.contains('us-role')) return;
        var i = checkOrder.indexOf(c.value);
        if(c.checked){ if(i === -1) checkOrder.push(c.value); }
        else if(i >= 0) checkOrder.splice(i, 1);
        var cbs = Array.prototype.slice.call(box.querySelectorAll('.us-role'));
        var on = cbs.filter(function(x){ return x.checked; });
        cbs.forEach(function(x){ x.disabled = !x.checked && on.length >= 3; });
        var er = document.getElementById('us-roles-err');
        if(er){ er.textContent = on.length >= 3 ? 'Batas maksimal 3 role tercapai.' : ''; er.classList.toggle('show', on.length >= 3); }
      });
      (function sync(){
        var cbs = Array.prototype.slice.call(box.querySelectorAll('.us-role'));
        var on = cbs.filter(function(x){ return x.checked; });
        cbs.forEach(function(x){ x.disabled = !x.checked && on.length >= 3; });
      })();
    },
    okText: u ? 'Simpan Perubahan' : 'Tambah', onOk:function(){
      var name = document.getElementById('us-name').value.trim();
      /* v1.4.0: role diambil dari urutan centang yang dicatat onOpen (role pertama = utama) */
      var roles = checkOrder.slice();
      var pass = document.getElementById('us-pass').value;
      var active = document.getElementById('us-active').checked;
      if(name.length < 3){ toast('Nama minimal 3 karakter.', 'err'); return false; }
      if(!roles.length){ toast('Pilih minimal satu role.', 'err'); return false; }
      if(roles.length > 3){ toast('Satu pengguna maksimal 3 role.', 'err'); return false; }
      var rolesLabel = roles.map(function(r){ return ROLES[r].label; }).join(', ');
      /* Guard anti-lockout: Superadmin tidak boleh mencabut role superadmin
         dari akunnya sendiri (bila itu satu-satunya superadmin aktif). */
      if(u && u.id === me().id && userHasRole(u, 'superadmin') && roles.indexOf('superadmin') === -1){
        toast('Role Superadmin pada akun Anda sendiri tidak dapat dicabut.', 'err'); return false;
      }
      if(u){
        /* v1.3.18: cari-ulang baris SAAT menyimpan (anti objek yatim — pull
           latar belakang dapat mengganti slot array saat modal terbuka). */
        var uCur = null;
        for(var ui = 0; ui < DB.users.length; ui++){ if(DB.users[ui].id === u.id){ uCur = DB.users[ui]; break; } }
        if(!uCur){ toast('Pengguna sudah tidak ada — data diperbarui dari database. Muat ulang halaman lalu ulangi.', 'err'); render(); return false; }
        uCur.name = name;
        uCur.roles = roles;
        uCur.role = roles[0]; /* role utama = role pertama */
        uCur.active = active;
        /* bila sesi pengguna ini kehilangan salah satu role-nya, kembalikan role aktif ke utama */
        if(DB.session && DB.session.userId === uCur.id && DB.session.activeRole && roles.indexOf(DB.session.activeRole) === -1){ DB.session.activeRole = roles[0]; }
        if(pass){
          /* AUDIT v1.3.14: reset sandi via server pusat (PBKDF2 di server);
             response berisi hash baru agar baris users klien tetap sinkron.
             Mode lokal file:// → hash legacy di perangkat. */
          if(window.SirekSync && window.SirekSync.serverPass){
            window.SirekSync.serverPass(pass, null, u.id).then(function(r){
              var uCur2 = DB.users.find(function(x){ return x.id === u.id; });
              if(r && r.ok){ if(uCur2) uCur2.pass = r.hash || ''; }
              else if(r && r.off){ if(uCur2) uCur2.pass = hashPass(pass); }
              else { toast((r && r.err) || 'Gagal mereset kata sandi di server.', 'err'); return; }
              audit(me().id,'UPDATE_USER', u.email, 'Role: ' + rolesLabel + ' · ' + (active ? 'aktif' : 'nonaktif') + ' · sandi direset');
              notify(u.id,'Akun diperbarui','Akun Anda diperbarui oleh Superadmin. Role Anda saat ini: ' + rolesLabel + '.', 'info', '#/profil');
              saveDB(); toast('Pengguna tersimpan.', 'ok'); render();
            });
            closeModal();
            return true; /* penyimpanan async menyusul */
          }
          uCur.pass = hashPass(pass);
        }
        audit(me().id,'UPDATE_USER', u.email, 'Role: ' + rolesLabel + ' · ' + (active ? 'aktif' : 'nonaktif') + (pass ? ' · sandi direset' : ''));
        notify(u.id,'Akun diperbarui','Akun Anda diperbarui oleh Superadmin. Role Anda saat ini: ' + rolesLabel + '.', 'info', '#/profil');
      } else {
        var email = document.getElementById('us-email').value.trim().toLowerCase();
        if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ toast('Email tidak valid.', 'err'); return false; }
        if(DB.users.some(function(x){ return x.email.toLowerCase() === email; })){ toast('Email sudah terdaftar.', 'err'); return false; }
        /* v1.6.0: kebijakan sandi minimal 8 karakter (selaras backend) */
        if(pass.length < 8){ toast('Kata sandi minimal 8 karakter.', 'err'); return false; }
        /* v1.6.0 KEAMANAN: pembuatan akun lewat /api/user — hash PBKDF2 (100k
           iterasi) dihitung DI SERVER; sebelumnya hash legacy DJB2 dihitung di
           browser dan langsung tersimpan sebagai hash akun staf/pelamar baru
           (lemah by design). Mode lokal file:// tetap memakai jalur lama. */
        var nuId = uid('u');
        if(window.SirekSync && window.SirekSync.serverCreateUser){
          window.SirekSync.serverCreateUser({ id:nuId, name:name, email:email, pass:pass, active:active, roles:roles }).then(function(r){
            if(r && r.ok && r.user){
              var nu = { id:r.user.id, name:r.user.name, email:r.user.email, role:r.user.role, roles:r.user.roles, active:r.user.active, createdAt:r.user.createdAt || now(), foto:null };
              DB.users.push(nu); /* TANPA pass — push guard otomatis memakai jalur fotoOnly */
              if(userHasRole(nu, 'pelamar')){ DB.profiles[nu.id] = {nik:'',tempatLahir:'',tglLahir:'',gender:'',agama:'',statusNikah:'',tinggi:null,berat:null,alamat:'',domisili:'',phone:'',pendidikan:[],pengalaman:[],org:[]}; DB.files[nu.id] = {}; }
              audit(me().id,'CREATE_USER', email, 'Role: ' + rolesLabel);
              notify(nu.id,'Akun dibuat','Akun SIREK Anda dibuat oleh Superadmin dengan role: ' + rolesLabel + '.', 'ok', '#/profil');
              saveDB(); toast('Pengguna tersimpan.', 'ok'); render();
            } else if(r && r.off){
              /* backend tidak terjangkau — fallback jalur lokal lama */
              createLocalUser(nuId, name, email, pass, roles, active, rolesLabel);
            } else {
              toast((r && r.err) || 'Gagal membuat akun di server.', 'err');
            }
          });
          closeModal();
          return true; /* penyimpanan async menyusul */
        }
        createLocalUser(nuId, name, email, pass, roles, active, rolesLabel);
      }
      saveDB(); closeModal(); toast('Pengguna tersimpan.', 'ok'); render(); return true;
    }});
}
/* v1.6.0: jalur lokal (hanya mode file:// tanpa server) — hash legacy
   tetap di perangkat; serverLogin menerima format ini. Jangan dipakai di
   produksi: mode server selalu lewat /api/user (PBKDF2 server-side). */
function createLocalUser(nuId, name, email, pass, roles, active, rolesLabel){
  var nu = {id:nuId, name:name, email:email, role:roles[0], roles:roles, active:active, createdAt:now(), pass:hashPass(pass)};
  DB.users.push(nu);
  if(userHasRole(nu, 'pelamar')){ DB.profiles[nu.id] = {nik:'',tempatLahir:'',tglLahir:'',gender:'',agama:'',statusNikah:'',tinggi:null,berat:null,alamat:'',domisili:'',phone:'',pendidikan:[],pengalaman:[],org:[]}; DB.files[nu.id] = {}; }
  audit(me().id,'CREATE_USER', email, 'Role: ' + rolesLabel);
  notify(nu.id,'Akun dibuat','Akun SIREK Anda dibuat oleh Superadmin dengan role: ' + rolesLabel + '.', 'ok', '#/profil');
  saveDB(); toast('Pengguna tersimpan.', 'ok'); render();
}
function userDelete(id){
  if(id === me().id){ toast('Tidak dapat menghapus akun sendiri.', 'err'); return; }
  var u = DB.users.find(function(x){ return x.id === id; });
  var lams = DB.lamaran.filter(function(l){ return l.pelamarId === id; });
  confirmDialog('Hapus pengguna?', 'Akun <b>' + esc(u.name) + '</b> (' + userRoles(u).map(function(r){ return roleLabel(r); }).join(', ') + ')' + (lams.length ? ' memiliki <b>' + lams.length + ' lamaran</b> yang ikut terhapus beserta riwayatnya.' : ' akan dihapus permanen.'), 'Hapus Permanen', function(){
    DB.users = DB.users.filter(function(x){ return x.id !== id; });
    if(lams.length){
      DB.lamaran = DB.lamaran.filter(function(l){ return l.pelamarId !== id; });
      DB.profiles[id] && delete DB.profiles[id];
      DB.files[id] && delete DB.files[id];
    }
    audit(me().id,'DELETE_USER', u.email, 'Pengguna dihapus beserta ' + lams.length + ' lamaran');
    saveDB(); toast('Pengguna dihapus.', 'ok'); render();
  }, true);
}

/* ---------- Admin: Lowongan ---------- */
/* v2.1.0 RESTRUKTURISASI DOKUMEN: unggahan template panitia (handleTplUpload)
   DIHAPUS — standar dokumen 5 kategori tidak memakai template. Baris templates
   historis tetap tersimpan di database sebagai arsip; lapisan sinkronisasi
   tidak diubah. */
/* ---------- v1.5.0: Kelola Periode Rekrutmen (superadmin) ----------
   Sumber kebenaran pembatasan satu lamaran per periode — ditetapkan di sini,
   BUKAN tanggal pembuatan lowongan. Hanya SATU periode aktif (dijaga pula
   oleh uniq_periode_aktif di database). */
function periodeManagerHTML(){
  var list = (DB.periode || []).slice().sort(function(a,b){ return String(b.nama).localeCompare(String(a.nama)); });
  var aktif = list.find(function(p){ return p.aktif; });
  return '<div class="card mb-24"><div class="card-h"><div><h3 class="h-font">' + I('cal') + ' Periode Rekrutmen</h3>' +
    '<div class="ch-desc">Pembatasan “satu pelamar satu formasi” berlaku pada periode AKTIF — seluruh lowongan dalam periode yang sama memakai aturan yang sama.</div></div>' +
    '<button class="btn btn-out btn-sm" data-action="periode-add">' + I('plus') + ' Tambah Periode</button></div><div class="card-b">' +
    (list.length ? list.map(function(p){
      var jumlahLo = DB.lowongan.filter(function(lo){ return lo.periodeId === p.id; }).length;
      return '<div class="between wrap mb-8" style="gap:10px"><div><b>' + esc(p.nama) + '</b>' +
        (p.mulai || p.selesai ? ' <span class="tiny muted">(' + fmtDate(p.mulai ? p.mulai + 'T00:00:00+08:00' : null) + ' — ' + fmtDate(p.selesai ? p.selesai + 'T00:00:00+08:00' : null) + ')</span>' : '') +
        ' <span class="tiny muted">· ' + jumlahLo + ' lowongan</span></div>' +
        '<div class="row">' + (p.aktif ? '<span class="badge b-ok">' + I('checkc') + ' Periode Aktif</span>' : '<button class="btn btn-out btn-sm" data-action="periode-aktif" data-id="' + p.id + '">Jadikan Aktif</button>') +
        (!p.aktif && !jumlahLo ? '<button class="btn btn-out-dan btn-sm" data-action="periode-del" data-id="' + p.id + '">' + I('trash') + '</button>' : '') +
        '</div></div>';
    }).join('') : emptyState('cal','Belum ada periode','Tambahkan periode rekrutmen, lalu jadikan aktif agar pembatasan lamaran berlaku.','')) +
    (!aktif ? '<div class="callout warn mt-8">' + I('alert') + '<div>Belum ada periode aktif — pengajuan lamaran pada lowongan tanpa periode tidak dibatasi. Aktifkan satu periode.</div></div>' : '') +
    '</div></div>';
}
function periodeAddModal(){
  openModal({ title:'Tambah Periode Rekrutmen',
    body:'<div class="field"><label>Nama Periode <span class="f-req">*</span></label><input class="input" id="pd-nama" placeholder="contoh: 2027"><div class="f-hint">Contoh: tahun anggaran — 2026, 2027. Nama tampil di panel pelamar.</div></div>' +
      '<div class="form-grid mt-8"><div class="field"><label>Mulai (opsional)</label><input class="input" type="date" id="pd-mulai"></div>' +
      '<div class="field"><label>Selesai (opsional)</label><input class="input" type="date" id="pd-selesai"></div></div>' +
      '<label class="check-row mt-8"><input type="checkbox" id="pd-aktif" checked><span>Jadikan periode aktif (menonaktifkan periode lain)</span></label>',
    okText:'Simpan Periode', onOk:function(){
      var nama = document.getElementById('pd-nama').value.trim();
      if(!nama){ toast('Nama periode wajib diisi.', 'err'); return false; }
      var aktifkan = document.getElementById('pd-aktif').checked;
      var idBaru = uid('p');
      if(aktifkan){ (DB.periode||[]).forEach(function(p){ p.aktif = false; }); }
      DB.periode.push({ id:idBaru, nama:nama, mulai:document.getElementById('pd-mulai').value || null, selesai:document.getElementById('pd-selesai').value || null, aktif:!!aktifkan, createdAt:now() });
      audit(me().id,'CREATE_PERIODE', nama, aktifkan ? 'Periode baru + diaktifkan' : 'Periode baru (tidak aktif)');
      saveDB(); toast('Periode tersimpan.', 'ok'); render(); return true;
    }});
}
function periodeSetActive(id){
  var p = (DB.periode||[]).find(function(x){ return x.id === id; });
  if(!p) return;
  confirmDialog('Jadikan periode aktif?', 'Pembatasan satu-lamaran-per-periode akan berlaku pada periode <b>' + esc(p.nama) + '</b>. Periode aktif lain otomatis dinonaktifkan.', 'Aktifkan', function(){
    (DB.periode||[]).forEach(function(x){ x.aktif = (x.id === id); });
    audit(me().id,'AKTIFKAN_PERIODE', p.nama, 'Periode rekrutmen aktif diganti');
    saveDB(); toast('Periode ' + p.nama + ' kini aktif.', 'ok'); render();
  });
}
function periodeDelete(id){
  var p = (DB.periode||[]).find(function(x){ return x.id === id; });
  if(!p) return;
  var jumlahLo = DB.lowongan.filter(function(lo){ return lo.periodeId === id; }).length;
  if(jumlahLo){ toast('Tidak dapat menghapus: ' + jumlahLo + ' lowongan masih terikat periode ini.', 'err'); return; }
  confirmDialog('Hapus periode?', 'Periode <b>' + esc(p.nama) + '</b> akan dihapus permanen.', 'Hapus', function(){
    DB.periode = DB.periode.filter(function(x){ return x.id !== id; });
    audit(me().id,'DELETE_PERIODE', p.nama, 'Periode dihapus');
    saveDB(); toast('Periode dihapus.', 'ok'); render();
  }, true);
}

/* ---------- v1.5.0: Kartu Lowongan Superadmin (jadwal + status + hitung mundur) ---------- */
function loScheduleCardBlock(lo){
  var st = loWindow(lo);
  var badgeCls = st.key === 'buka' ? 'b-ok' : st.key === 'belum' ? 'b-info' : 'b-gray';
  var html = '<div class="lo-jadwal">' +
    '<div class="between wrap mb-4"><span class="badge ' + badgeCls + '" data-lo-window="' + lo.id + '" data-lo-key="' + st.key + '">' + I('clock') + ' <span data-lo-status-txt>' + st.label + '</span></span>' +
    (loLastDay(lo) && st.key === 'buka' ? '<span class="badge b-dan">HARI TERAKHIR</span>' : '') + '</div>' +
    '<div class="kv tight">' +
    '<div class="k">Mulai Buka</div><div class="v">' + (lo.buka ? fmtDTWita(lo.buka) : '— (langsung buka)') + '</div>' +
    '<div class="k">Tutup</div><div class="v">' + (lo.deadline ? fmtDTWita(lo.deadline) : '—') + '</div>' +
    '</div>';
  if(st.key === 'belum'){ html += '<div class="cd-chip mt-8" data-lo-window="' + lo.id + '">' + I('timer') + ' Dibuka dalam <b data-cd="' + st.target + '" data-cd-fmt="long" data-cd-label="">' + countdown(st.sisa) + '</b></div>'; }
  else if(st.key === 'buka' && st.target){
    html += '<div class="cd-chip' + (loLastDay(lo) ? ' crit' : '') + ' mt-8" data-lo-window="' + lo.id + '" data-lo-mode="close" data-lo-id="' + lo.id + '">' + I('timer') +
      (loLastDay(lo) ? '<b data-cd="' + st.target + '" data-cd-fmt="long" data-cd-label="Sisa waktu">Sisa waktu: —</b>' : '<span class="tiny">Menutup ' + fmtDTWita(st.target) + (st.sisa ? ' · sisa ' + countdown(st.sisa) : '') + '</span>') + '</div>';
  }
  html += '</div>';
  return html;
}
/* ==================================================================
   v1.11.0 MASTER POSISI/JABATAN (FORMASI) — dikelola Superadmin dari
   menu Kelola Lowongan, tersimpan di Neon (formasi_master). Tidak ada
   lagi ketergantungan pada developer untuk menambah formasi baru.
   ================================================================== */
function formasiMasterHTML(){
  var q = String(window._fmQ || '').trim().toLowerCase();
  /* baris master langsung dari DB.formasi_master (bukan profesiDaftar —
     objek gabungan dropdown tidak membawa id/created_by/tanggal kelola) */
  var daftar = (DB.formasi_master || []).slice();
  var rows = daftar.filter(function(p){
    if(!q) return true;
    /* v2.2.0 FIX: field lokal adalah `nama` (bukan jabatan) — pencarian lama
       melempar TypeError karena p.jabatan undefined */
    return String(p.nama || '').toLowerCase().indexOf(q) !== -1 || String(p.kode || '').toLowerCase().indexOf(q) !== -1;
  });
  var aktifCnt = daftar.filter(function(p){ return p.aktif !== false; }).length;
  return '<div class="card mb-24"><div class="card-h"><div><h3 class="h-font">' + I('brief') + ' Master Posisi/Jabatan (Formasi)</h3>' +
    '<div class="ch-desc">Sumber kebenaran seluruh pilihan formasi — tersimpan permanen di database pusat. Tambahkan posisi baru di sini; langsung tersedia di form lowongan tanpa perlu developer atau redeploy. Formasi <b>Tidak Aktif</b> tidak muncul sebagai pilihan lowongan baru, sedangkan lowongan &amp; data pelamar yang sudah memakainya tetap utuh.</div></div>' +
    '<div class="row wrap" style="gap:6px">' + DT.toolbar('formasi') +
    '<button class="btn btn-pri btn-sm" data-action="fm-add">' + I('plus') + ' Tambah Formasi</button></div><div class="card-b">' +
    '<div class="between wrap mb-12"><input class="input" id="fm-q" style="max-width:300px" placeholder="Cari nama atau kode…" value="' + esc(window._fmQ || '') + '" aria-label="Cari formasi">' +
    '<span class="tiny muted">' + daftar.length + ' posisi · ' + aktifCnt + ' aktif</span></div>' +
    (rows.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Nama Posisi/Jabatan</th><th>Kode</th><th>Status</th><th>Dibuat</th><th>Terakhir Diperbarui</th><th></th></tr></thead><tbody>' +
      rows.map(function(f){
        var cr = (DB.users.find(function(u){ return u.id === f.createdBy; }) || {}).name || (f.createdBy === 'system' ? 'Sistem (seed awal)' : (f.createdBy || '-'));
        return '<tr' + (f.aktif === false ? ' style="opacity:.62"' : '') + '><td><b>' + esc(f.nama) + '</b></td>' +
          '<td><span class="badge b-teal mono">' + esc(f.kode) + '</span></td>' +
          '<td>' + (f.aktif !== false ? '<span class="badge b-ok">Aktif</span>' : '<span class="badge b-gray">Tidak Aktif</span>') + '</td>' +
          '<td class="tiny muted">' + esc(cr) + '<br>' + (f.createdAt ? esc(fmtDate(new Date(f.createdAt).toISOString())) : '-') + '</td>' +
          '<td class="tiny muted">' + (f.updatedAt ? esc(fmtDT(f.updatedAt)) : '—') + '</td>' +
          '<td><div class="td-actions"><button class="btn btn-out btn-sm" data-action="fm-edit" data-id="' + esc(f.id) + '">' + I('edit') + ' Ubah</button>' +
          (f.aktif !== false
            ? '<button class="btn btn-out-dan btn-sm" data-action="fm-status" data-id="' + esc(f.id) + '">Nonaktifkan</button>'
            : '<button class="btn btn-out btn-sm" data-action="fm-status" data-id="' + esc(f.id) + '">Aktifkan</button>') +
          '</div></td></tr>';
      }).join('') + '</tbody></table></div>'
    : '<div class="small muted">' + (q ? 'Tidak ada formasi yang cocok dengan pencarian.' : 'Belum ada formasi di master — tambahkan posisi pertama.') + '</div>') +
    '</div></div>';
}
function formasiModal(id){
  var f = id ? (DB.formasi_master || []).find(function(x){ return x.id === id; }) : null;
  openModal({ title: f ? 'Ubah Posisi/Jabatan' : 'Tambah Posisi/Jabatan (Formasi)',
    body:'<div class="field"><label>Nama Posisi/Jabatan <span class="f-req">*</span></label><input class="input" id="fm-nama" value="' + esc(f ? f.nama : '') + '" placeholder="contoh: Dokter Spesialis Penyakit Dalam">' +
      '<div class="f-hint">Nama lengkap formasi — tampil di form lowongan dan daftar lowongan pelamar.</div></div>' +
      '<div class="form-grid mt-8"><div class="field"><label>Kode Formasi <span class="f-req">*</span></label><input class="input mono" id="fm-kode" value="' + esc(f ? f.kode : '') + '" placeholder="contoh: SPI" style="text-transform:uppercase">' +
      '<div class="f-hint">1-16 karakter huruf/angka/tanda hubung. Dipakai bersama bank soal CBT per profesi; wajib unik.</div></div>' +
      '<div class="field"><label>Status</label><label class="check-row"><input type="checkbox" id="fm-aktif"' + (!f || f.aktif !== false ? ' checked' : '') + '><span>Aktif — dapat dipilih untuk lowongan baru</span></label></div></div>',
    okText: f ? 'Simpan Perubahan' : 'Tambah Formasi',
    onOk:function(){
      var nama = document.getElementById('fm-nama').value.trim();
      var kode = document.getElementById('fm-kode').value.trim().toUpperCase();
      var aktif = document.getElementById('fm-aktif').checked;
      if(nama.length < 2 || nama.length > 120){ toast('Nama posisi/jabatan wajib 2-120 karakter.', 'err'); return false; }
      if(!/^[A-Z0-9][A-Z0-9-]{0,15}$/.test(kode)){ toast('Kode formasi wajib 1-16 karakter huruf/angka/tanda hubung (contoh: SPI, PRW-P).', 'err'); return false; }
      /* anti-duplikat di klien; server menegakkan ulang (validateFormasiWrite + unique index DB) */
      var dupK = (DB.formasi_master || []).find(function(x){ return x.id !== (f ? f.id : null) && String(x.kode).toUpperCase() === kode; });
      if(dupK){ toast('Kode formasi "' + kode + '" sudah dipakai posisi "' + dupK.nama + '".', 'err'); return false; }
      var dupN = (DB.formasi_master || []).find(function(x){ return x.id !== (f ? f.id : null) && String(x.nama).trim().toLowerCase() === nama.toLowerCase(); });
      if(dupN){ toast('Nama posisi/jabatan "' + nama.slice(0,60) + '" sudah tercatat (kode ' + dupN.kode + '). Sunting posisi yang ada bila maksudnya mengubah kode.', 'err'); return false; }
      if(f){
        var fCur = null;
        for(var fi = 0; fi < DB.formasi_master.length; fi++){ if(DB.formasi_master[fi].id === f.id){ fCur = DB.formasi_master[fi]; break; } }
        if(!fCur){ toast('Formasi sudah tidak ada — data diperbarui dari database. Muat ulang halaman lalu ulangi.', 'err'); render(); return false; }
        fCur.nama = nama; fCur.kode = kode; fCur.aktif = aktif;
        audit(me().id,'FORMASI_UBAH', kode, nama + ' — status: ' + (aktif ? 'aktif' : 'tidak aktif'));
        saveDB(); closeModal(); render();
        loFlushReport('Master formasi diperbarui di database pusat — pilihan formasi langsung mengikuti.');
      } else {
        DB.formasi_master.push({ id:uid('fm'), nama:nama, kode:kode, aktif:aktif, createdBy:me().id, createdAt:now() });
        audit(me().id,'FORMASI_TAMBAH', kode, nama + (aktif ? '' : ' — langsung tidak aktif'));
        saveDB(); closeModal(); render();
        loFlushReport('Formasi "' + nama + ' (' + kode + ')" ditambahkan ke database pusat — langsung dapat dipilih di form lowongan.');
      }
      return true;
    }});
}
function formasiToggle(id){
  var f = (DB.formasi_master || []).find(function(x){ return x.id === id; });
  if(!f){ toast('Formasi tidak ditemukan.', 'err'); return; }
  var dipakai = DB.lowongan.filter(function(lo){ return String(lo.profKode || '').toUpperCase() === String(f.kode).toUpperCase(); }).length;
  if(f.aktif !== false){
    confirmDialog('Nonaktifkan formasi?', '"' + esc(f.nama) + ' (' + esc(f.kode) + ')" tidak akan muncul sebagai pilihan untuk <b>lowongan baru</b>. ' +
      (dipakai ? 'Perhatian: <b>' + dipakai + ' lowongan</b> saat ini memakai kode ini — lowongan tersebut, datanya, dan pelamarnya <b>tetap utuh</b> (tidak dihapus, tidak berubah).' : 'Tidak ada lowongan yang memakai kode ini.') , 'Nonaktifkan', function(){
      f.aktif = false; audit(me().id,'FORMASI_STATUS', f.kode, 'Nonaktifkan — ' + f.nama + ' (dipakai ' + dipakai + ' lowongan; tetap utuh)');
      saveDB(); render(); loFlushReport('Formasi dinonaktifkan di database pusat — lowongan lama tidak terpengaruh.');
    });
  } else {
    f.aktif = true; audit(me().id,'FORMASI_STATUS', f.kode, 'Aktifkan — ' + f.nama);
    saveDB(); render(); loFlushReport('Formasi diaktifkan di database pusat — langsung dapat dipilih untuk lowongan baru.');
  }
}

function lowonganAdminView(){
  /* v2.2.0: statistik & grafik lowongan dari data aktual */
  var aktifLo = DB.lowongan.filter(function(l){ return l.status === 'aktif'; }).length;
  var kuotaTotal = DB.lowongan.reduce(function(a, l){ return a + (Number(l.kuota) || 0); }, 0);
  var perJalur = {};
  DB.lowongan.forEach(function(l){ var j = l.jalur || 'Lainnya'; perJalur[j] = (perJalur[j] || 0) + 1; });
  var jalurData = Object.keys(perJalur).map(function(k){ return { label: k, value: perJalur[k] }; });
  var pelamarPerLo = DB.lowongan.map(function(l){
    return { label: (l.jabatan || l.kode || '?') + ' (' + DB.lamaran.filter(function(x){ return x.lowonganId === l.id; }).length + ')',
      value: DB.lamaran.filter(function(x){ return x.lowonganId === l.id; }).length };
  }).sort(function(a, b){ return b.value - a.value; }).slice(0, 8);
  var html = pageHead('Kelola Lowongan', 'Buka, ubah, dan tutup lowongan dengan jadwal pembukaan/penutupan (zona waktu WITA). Status lowongan berubah otomatis mengikuti waktu server.') +
    DT.statsSection(
      [statCard('lo-a', DB.lowongan.length, 'Total Lowongan', 'brief', 'si-teal', ''),
       statCard('lo-b', aktifLo, 'Lowongan Aktif', 'usercheck', 'si-em', ''),
       statCard('lo-c', kuotaTotal, 'Total Kuota', 'grid', 'si-info', ''),
       statCard('lo-d', DB.lamaran.length, 'Lamaran Masuk', 'activity', 'si-purple', '')],
      [{ title: 'Pelamar per Lowongan', sub: '8 lowongan teratas (nama + jumlah pelamar)', html: DT.barChart(pelamarPerLo) },
       { title: 'Distribusi Jalur', html: DT.donut(jalurData) }]) +
    formasiMasterHTML() +
    periodeManagerHTML() +
    '<div class="between wrap mb-16"><span class="small muted">' + DB.lowongan.length + ' lowongan · ' + DB.lamaran.length + ' lamaran masuk</span>' +
    '<div class="row wrap" style="gap:6px">' + DT.toolbar('lowongan') +
    '<button class="btn btn-pri" data-action="lo-add">' + I('plus') + ' Buka Lowongan</button></div></div>' +
    (DB.lowongan.length ? '<div class="grid-auto">' + DB.lowongan.slice().sort(function(a,b){ return (b.createdAt||0) - (a.createdAt||0); }).map(function(lo){
      var cnt = DB.lamaran.filter(function(l){ return l.lowonganId === lo.id; }).length;
      var per = (DB.periode.find(function(p){ return p.id === lo.periodeId; }) || {});
      return '<div class="card lo-card"><div class="card-b">' +
        '<div class="between wrap mb-8"><div><b class="h-font">' + esc(lo.jabatan) + '</b><div class="mono tiny muted">' + esc(lo.kode) + '</div></div>' + jalurBadge(lo.jalur) + '</div>' +
        '<div class="small muted mb-8">' + I('brief') + ' ' + esc(lo.unit || '—') + ' ' + profKodeBadge(lo) + '</div>' +
        '<div class="row wrap mb-8" style="gap:6px">' +
          '<span class="badge b-info">Kuota ' + lo.kuota + '</span>' +
          '<span class="badge b-purple">' + I('users') + ' ' + cnt + ' pelamar</span>' +
          (per.nama ? '<span class="badge b-gray">Periode ' + esc(per.nama) + '</span>' : '<span class="badge b-warn">Tanpa periode</span>') +
          certBadges(lo) + '</div>' +
        loScheduleCardBlock(lo) +
        '<div class="td-actions mt-12"><button class="btn btn-out btn-sm" data-action="lo-edit" data-id="' + lo.id + '">' + I('edit') + ' Ubah</button>' +
        '<button class="btn btn-out-dan btn-sm" data-action="lo-del" data-id="' + lo.id + '">' + I('trash') + ' Hapus</button></div>' +
      '</div></div>';
    }).join('') + '</div>' :
    '<div class="card">' + emptyState('brief','Belum ada lowongan','Buka lowongan pertama untuk memulai rekrutmen.','') + '</div>');
    /* v2.1.0: kartu "Template Dokumen untuk Pelamar" DIHAPUS — standar dokumen
       5 kategori tidak memakai template panitia (slot pkd-sedia/pkd-kontrak/sp
       tidak lagi dipersyaratkan). Baris templates historis tetap tersimpan di
       database sebagai arsip dan tidak ditampilkan di alur aktif. */
  return html;
}
function lowonganModal(existingId){
  var lo = existingId ? DB.lowongan.find(function(x){ return x.id === existingId; }) : null;
  /* v1.5.0: jadwal WITA — nilai input date/time dikonversi ke/dari jam WITA
     (Asia/Makassar, UTC+8) apa pun zona perangkat superadmin. */
  var bukaIn = lo && lo.buka ? toWitaInput(lo.buka) : (lo ? null : (function(){ var p = toWitaInput(now()); return { date:p.date, time:'00:00' }; })());
  var tutupIn = lo && lo.deadline ? toWitaInput(lo.deadline) : (function(){ var p = toWitaInput(now() + 30*86400e3); return { date:p.date, time:'23:59' }; })();
  var periodeOpts = (DB.periode || []).slice().sort(function(a,b){ return String(b.nama).localeCompare(String(a.nama)); });
  var periodeSel = lo ? lo.periodeId : (function(){ var ap = activePeriode(); return ap.id || ''; })();
  /* v1.9.7 KODE PROFESI: jabatan dipilih dari master PROFESI (19 formasi
     kanonik) — kode profesi terisi otomatis dan READONLY. Satu kode profesi
     BOLEH dipakai banyak formasi di unit berbeda (pemeriksaan keunikan hanya
     untuk KODE LOWONGAN). Jabatan legacy di luar daftar tetap dapat diedit
     (opsi tambahan "non-standar", tanpa kode profesi). */
  var jabCur = lo ? lo.jabatan : '';
  /* v1.11.0: pilihan formasi DARI MASTER DATABASE (profesiDaftar) —
     formasi baru yang ditambahkan Superadmin langsung tersedia. Formasi
     TIDAK AKTIF tidak muncul untuk lowongan baru; pada EDIT lowongan lama,
     nilai saat ini SELALU ikut sebagai opsi (diberi label) agar data lama
     tidak pernah kehilangan pilihannya — tanpa mengubah kode formasi lama. */
  var master = profesiDaftar();
  var curRow = master.find(function(p){ return jabCur && p.jabatan.toLowerCase() === jabCur.toLowerCase(); });
  var pilihan = master.filter(function(p){ return p.aktif !== false || (lo && jabCur && p.jabatan.toLowerCase() === jabCur.toLowerCase()); });
  var jabOpts = pilihan.map(function(p){
    var lbl = p.jabatan + ' — ' + p.kode + (p.aktif === false ? ' (tidak aktif)' : '');
    return '<option value="' + esc(p.jabatan) + '"' + (jabCur && p.jabatan.toLowerCase() === jabCur.toLowerCase() ? ' selected' : '') + '>' + esc(lbl) + '</option>';
  }).join('');
  if(jabCur && !curRow) jabOpts = '<option value="' + esc(jabCur) + '" selected>' + esc(jabCur) + ' (non-standar — tanpa kode profesi)</option>' + jabOpts;
  openModal({ title: lo ? 'Ubah Lowongan' : 'Buka Lowongan Baru', wide:true,
    body:'<div class="form-grid">' +
      '<div class="field"><label>Posisi / Jabatan (Formasi) <span class="f-req">*</span></label><select class="select" id="lo-jab">' + jabOpts + '</select>' +
      '<div class="f-hint">Daftar formasi mengikuti master kode profesi resmi.</div></div>' +
      '<div class="field"><label>Kode Profesi (otomatis)</label><input class="input" id="lo-prof" value="' + esc((lo && lo.profKode) || '') + '" readonly style="background:var(--surface);font-weight:700">' +
      '<div class="f-hint">Kode mengikuti jabatan. <b>Satu kode boleh dipakai formasi yang sama di banyak unit</b> — bank soal CBT per kode profesi otomatis dipakai bersama.</div></div>' +
      '<div class="field"><label>Kode Lowongan <span class="f-req">*</span></label><input class="input" id="lo-kode" value="' + esc(lo ? lo.kode : 'DINKES/…/…/' + DB.settings.periode) + '"><div class="f-hint">Nomor formasi — wajib unik (berbeda dari kode profesi).</div></div>' +
      '<div class="field"><label>Jalur <span class="f-req">*</span></label><select class="select" id="lo-jalur">' + JALUR.map(function(j){ return '<option' + (lo && lo.jalur === j ? ' selected' : '') + '>' + j + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>Unit / Penempatan <span class="f-req">*</span></label><input class="input" id="lo-unit" value="' + esc(lo ? lo.unit : '') + '"><div class="f-hint">Formasi yang sama (kode profesi sama) boleh dibuka di banyak unit.</div></div>' +
      '<div class="field"><label>Kuota <span class="f-req">*</span></label><input class="input" type="number" min="1" id="lo-kuota" value="' + (lo ? lo.kuota : 1) + '"></div>' +
      '<div class="field"><label>Periode Rekrutmen</label><select class="select" id="lo-periode">' +
        (periodeOpts.length ? periodeOpts.map(function(p){ return '<option value="' + p.id + '"' + (periodeSel === p.id ? ' selected' : '') + '>' + esc(p.nama) + (p.aktif ? ' (aktif)' : '') + '</option>'; }).join('') : '') +
        '<option value=""' + (!periodeSel ? ' selected' : '') + '>— Tanpa periode (tidak dibatasi) —</option></select>' +
        '<div class="f-hint">Lowongan dalam periode yang sama memakai aturan pembatasan yang sama (satu pelamar satu formasi).</div></div>' +
      '<div class="field"><label>Mulai Buka (WITA)</label><div class="row" style="gap:6px"><input class="input" type="date" id="lo-buka-d" value="' + (bukaIn ? bukaIn.date : '') + '"><input class="input" type="time" id="lo-buka-j" value="' + (bukaIn ? bukaIn.time : '') + '"></div><div class="f-err" id="lo-buka-err"></div></div>' +
      '<div class="field"><label>Tutup (WITA) <span class="f-req">*</span></label><div class="row" style="gap:6px"><input class="input" type="date" id="lo-tutup-d" value="' + tutupIn.date + '"><input class="input" type="time" id="lo-tutup-j" value="' + tutupIn.time + '"></div><div class="f-hint">Wajib diisi — setelah jam ini status lowongan otomatis DITUTUP dan pengajuan ditolak server.</div><div class="f-err" id="lo-tutup-err"></div></div>' +
      '<div class="field span2"><label>Kualifikasi Pendidikan <span class="f-req">*</span></label><input class="input" id="lo-kual" value="' + esc(lo ? lo.kualifikasi : '') + '" placeholder="contoh: D3/S1 Keperawatan, STR aktif"></div>' +
      '<div class="field span2"><label>Deskripsi</label><textarea class="textarea" id="lo-desk" style="min-height:60px">' + esc(lo ? lo.deskripsi : '') + '</textarea></div>' +
      '<div class="field span2"><label>Persyaratan (satu per baris)</label><textarea class="textarea" id="lo-syarat" style="min-height:80px">' + esc(lo ? lo.syarat : '') + '</textarea></div>' +
      '<div class="field"><label>Status</label><select class="select" id="lo-status">' + ['aktif','ditutup','draft'].map(function(s){ return '<option value="' + s + '"' + (lo && lo.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>' +
      '<div class="field span2" style="margin-bottom:14px"><label>Persyaratan Formasi / Sertifikasi</label>' +
        '<label class="check-row"><input type="checkbox" id="lo-nakes"' + (lo && lo.nakes ? ' checked' : '') + '><span>Formasi Named dan Nakes — Wajib STR</span></label>' +
        '<label class="check-row"><input type="checkbox" id="lo-btcls"' + (lo && lo.certs && lo.certs.indexOf('btcls') >= 0 ? ' checked' : '') + '><span>Formasi Perawat — Wajib BTCLS</span></label>' +
        '<label class="check-row"><input type="checkbox" id="lo-kkmn"' + (lo && lo.certs && lo.certs.indexOf('kkmn') >= 0 ? ' checked' : '') + '><span>Formasi Bidan — Wajib KKMN/PPGDON</span></label>' +
      '</div>' +
      '<div class="field span2 callout info">' + I('info') + '<div>Semua jadwal memakai zona waktu <b>WITA (Asia/Makassar)</b>. Status otomatis: sebelum "Mulai Buka" = BELUM DIBUKA · di antara keduanya = DIBUKA · setelah "Tutup" = DITUTUP. Server tetap menolak pengajuan di luar jadwal meski jadwal diubah kapan pun.</div></div>' +
      '</div>',
    okText: lo ? 'Simpan Perubahan' : 'Buka Lowongan',
    onOpen: function(){
      /* v1.9.7: kode profesi ter-update OTOMATIS setiap jabatan diganti
         (derived dari master — bukan input bebas). */
      var sel = document.getElementById('lo-jab');
      var out = document.getElementById('lo-prof');
      if(sel && out){
        var sync = function(){ out.value = profKodeOfJabatan(sel.value) || ''; };
        sel.addEventListener('change', sync);
        sync();
      }
    },
    onOk:function(){
      var jab = document.getElementById('lo-jab').value.trim();
      /* v1.9.7: kode profesi DERIVED dari master (tidak diketik manual);
         jabatan non-standar (legacy) → tanpa kode. */
      var profKode = profKodeOfJabatan(jab);
      var kode = document.getElementById('lo-kode').value.trim();
      var unit = document.getElementById('lo-unit').value.trim();
      var kuota = Number(document.getElementById('lo-kuota').value);
      var kual = document.getElementById('lo-kual').value.trim();
      var bukaD = document.getElementById('lo-buka-d').value, bukaJ = document.getElementById('lo-buka-j').value;
      var tutupD = document.getElementById('lo-tutup-d').value, tutupJ = document.getElementById('lo-tutup-j').value;
      fieldErr('lo-buka', ''); fieldErr('lo-tutup', '');
      if(!jab || !kode || !unit || !kual){ toast('Field bertanda * wajib diisi.', 'err'); return false; }
      if(!kuota || kuota < 1){ toast('Kuota minimal 1.', 'err'); return false; }
      /* v1.8.4: kode LOWONGAN wajib UNIK — nomor formasi per baris.
         v1.9.7: KODE PROFESI sengaja TIDAK dicek unik — formasi yang sama
         (kode profesi sama) boleh dibuka di banyak unit; bank soal khusus
         CBT per kode profesi dipakai bersama. Server menegakkan hal yang
         sama (validateLowonganWrite: kode unik, prof_kode anggota master). */
      var kodeLower = kode.toLowerCase();
      var dupLo = DB.lowongan.find(function(x){ return x.id !== (lo ? lo.id : null) && String(x.kode || '').trim().toLowerCase() === kodeLower; });
      if(dupLo){ toast('Kode lowongan "' + kode + '" sudah dipakai lowongan "' + dupLo.jabatan + '". Setiap jenis lowongan wajib memiliki satu kode unik.', 'err'); return false; }
      /* v1.5.0: jadwal — penutupan WAJIB; pembukaan opsional (kosong = sudah buka).
         Bila pembukaan diisi, jadwal tidak boleh kosong sebagian & tutup > buka. */
      var bukaTs = bukaD ? witaToTs(bukaD, bukaJ) : null;
      if(bukaD && !bukaJ){ fieldErr('lo-buka', 'Jam pembukaan wajib bila tanggal diisi.'); toast('Jam pembukaan wajib diisi.', 'err'); return false; }
      if(!tutupD){ fieldErr('lo-tutup', 'Jadwal penutupan wajib diisi.'); toast('Jadwal penutupan (Tutup) wajib diisi.', 'err'); return false; }
      var tutupTs = witaToTs(tutupD, tutupJ);
      if(!tutupTs || isNaN(tutupTs)){ fieldErr('lo-tutup', 'Format jadwal penutupan tidak valid.'); return false; }
      if(bukaTs && tutupTs <= bukaTs){ fieldErr('lo-tutup', 'Waktu penutupan wajib lebih besar daripada waktu pembukaan.'); toast('Waktu penutupan wajib lebih besar daripada waktu pembukaan.', 'err'); return false; }
      var data = { jabatan:jab, kode:kode, jalur:document.getElementById('lo-jalur').value, unit:unit, kuota:kuota,
        deadline:tutupTs, buka:bukaTs, periodeId:document.getElementById('lo-periode').value || null,
        kualifikasi:kual, deskripsi:document.getElementById('lo-desk').value.trim(),
        syarat:document.getElementById('lo-syarat').value, nakes:document.getElementById('lo-nakes').checked,
        certs:(function(){ var c=[]; if(document.getElementById('lo-btcls').checked) c.push('btcls'); if(document.getElementById('lo-kkmn').checked) c.push('kkmn'); return c; })(),
        status:document.getElementById('lo-status').value, profKode:profKode };
      if(lo){
        /* v1.3.18: cari-ulang baris SAAT menyimpan — referensi yang ditangkap
           saat modal dibuka bisa menjadi OBJEK YATIM (pull latar belakang
           mengganti slot array dengan objek baru), sehingga Object.assign
           memutasi objek mati: toast "Lowongan tersimpan." muncul padahal
           database tidak berubah (silent no-op). */
        var loCur = null;
        for(var li = 0; li < DB.lowongan.length; li++){ if(DB.lowongan[li].id === lo.id){ loCur = DB.lowongan[li]; break; } }
        if(!loCur){ toast('Lowongan sudah tidak ada — data diperbarui dari database. Muat ulang halaman lalu ulangi.', 'err'); render(); return false; }
        Object.assign(loCur, data); audit(me().id,'UPDATE_LOWONGAN', kode, jab + ' — jadwal ' + fmtDTWita(bukaTs || (loCur.createdAt||now())) + ' s.d. ' + fmtDTWita(tutupTs));
      }
      else { data.id = uid('lo'); data.createdAt = now(); DB.lowongan.push(data); audit(me().id,'CREATE_LOWONGAN', kode, jab + ' (' + data.jalur + ') — tutup ' + fmtDTWita(tutupTs)); }
      /* v1.10.1: toast JUJUR — simpan lowongan menunggu konfirmasi database
         pusat (SirekSync.flush). Sebelumnya toast "tersimpan" tampil meski
         server menolak push (403 FORBIDDEN_TABLE / origin tidak terdaftar di
         ALLOWED_HOSTS / 400 kode lowongan duplikat atau prof_kode di luar
         master): baris hanya ada di perangkat ini, pull berikutnya
         menghapusnya dari daftar, dan satu-satunya jejak adalah baris 403 di
         console — akar laporan "kode lowongan belum muncul". */
      saveDB(); closeModal();
      loFlushReport('Lowongan tersimpan di database pusat. Hitung mundur & status mengikuti jadwal terbaru.');
      return true;
    }});
}
/* v1.10.1: lapor hasil sinkron ke database pusat dengan jujur — dipakai
   aksi tulis lowongan (buka/ubah/hapus). flush resolve true = pusat
   mengonfirmasi; false/reject = gagal (pesan server di ST.lastError). */
function loFlushReport(okMsg){
  var failMsg = function(errMsg){
    toast('Perubahan lowongan GAGAL terkirim ke database pusat' + (errMsg ? ' — ' + errMsg : '') + '. Data hanya ada di perangkat ini: cek koneksi/versi server (lihat Runbook), lalu muat ulang halaman dan ulangi.', 'err');
    render();
  };
  if(!(window.SirekSync && window.SirekSync.flush && window.SirekSync.enabled && window.SirekSync.enabled())){
    toast(okMsg, 'ok'); render(); return;
  }
  window.SirekSync.flush().then(function(flushOk){
    if(flushOk) toast(okMsg, 'ok');
    else failMsg(window.SirekSync.status && window.SirekSync.status.lastError);
  }).catch(function(e){ failMsg(e && e.message); });
}
function lowonganDelete(id){
  var lo = DB.lowongan.find(function(x){ return x.id === id; });
  var cnt = DB.lamaran.filter(function(l){ return l.lowonganId === id; }).length;
  if(cnt){
    toast('Tidak dapat menghapus: ada ' + cnt + ' lamaran terkait. Tutup lowongan (status ditutup) sebagai gantinya.', 'err');
    return;
  }
  confirmDialog('Hapus lowongan?', 'Lowongan <b>' + esc(lo.jabatan) + '</b> (' + esc(lo.kode) + ') akan dihapus permanen.', 'Hapus', function(){
    DB.lowongan = DB.lowongan.filter(function(x){ return x.id !== id; });
    DB.questions.forEach(function(q){ if(q.lowonganId === id) q.lowonganId = null; });
    audit(me().id,'DELETE_LOWONGAN', lo.kode, lo.jabatan);
    saveDB(); /* v1.10.1: lapor jujur hasil pengiriman ke pusat */
    loFlushReport('Lowongan dihapus dari database pusat.');
  }, true);
}

/* ---------- Admin: Pengaturan ---------- */
function settingsView(){
  var s = DB.settings;
  return pageHead('Pengaturan Sistem', 'Bobot penilaian wajib berjumlah 100 per kelompok. Perubahan tercatat pada audit log dan berlaku untuk perhitungan berikutnya.') +
  '<form data-form="settings" novalidate>' +
  '<div class="g2">' +
  '<div class="card"><div class="card-h"><h3 class="h-font">' + I('sliders') + ' Bobot Skor Akhir</h3></div><div class="card-b">' +
    '<div class="form-grid">' +
    '<div class="field"><label>Test Kompetensi (%)</label><input class="input" type="number" id="s-k" value="' + s.weights.kompetensi + '"></div>' +
    '<div class="field"><label>Wawancara (%)</label><input class="input" type="number" id="s-w" value="' + s.weights.wawancara + '"></div>' +
    '<div class="field"><label>Test Kesehatan (%)</label><input class="input" type="number" id="s-sh" value="' + s.weights.kesehatan + '"></div>' +
    '<div class="field"><label>Passing Grade</label><input class="input" type="number" id="s-pg" value="' + s.passingGrade + '"></div>' +
    '</div><div class="callout warn">' + I('alert') + '<div>Wajib berjumlah <b>100%</b>. Passing grade menentukan status LULUS/TIDAK LULUS.</div></div>' +
  '</div></div>' +
  '<div class="card"><div class="card-h"><h3 class="h-font">' + I('msg') + ' Bobot Sub-Komponen</h3></div><div class="card-b">' +
    '<div class="form-grid">' +
    '<div class="field"><label>Kepribadian (%)</label><input class="input" type="number" id="s-kep" value="' + s.wWawancara.kepribadian + '"></div>' +
    '<div class="field"><label>Loyalitas (%)</label><input class="input" type="number" id="s-loy" value="' + s.wWawancara.loyalitas + '"></div>' +
    '<div class="field"><label>MMPI (%)</label><input class="input" type="number" id="s-mmpi" value="' + s.wKesehatan.mmpi + '"></div>' +
    '<div class="field"><label>Laboratorium (%)</label><input class="input" type="number" id="s-lab" value="' + s.wKesehatan.lab + '"></div>' +
    '</div><div class="callout warn">' + I('alert') + '<div>Kepribadian + Loyalitas = 100 · MMPI + Lab = 100.</div></div>' +
  '</div></div>' +
  '<div class="card"><div class="card-h"><h3 class="h-font">' + I('info') + ' Identitas & Kebijakan</h3></div><div class="card-b">' +
    '<div class="form-grid">' +
    '<div class="field"><label>Nama Instansi</label><input class="input" id="s-inst" value="' + esc(s.instansi) + '"></div>' +
    '<div class="field"><label>Periode Rekrutmen</label><input class="input" id="s-per" value="' + esc(s.periode) + '"></div>' +
    '<div class="field"><label>Batas Sanggah (hari)</label><input class="input" type="number" id="s-sg" min="1" max="14" value="' + s.sanggahDays + '"><div class="f-hint">Standar kebijakan: 3 hari sejak keputusan penolakan berkas.</div></div>' +
    '</div>' +
  '</div></div>' +
  '<div id="s-db-card">' + dbCardHtml() + '</div>' +
  /* FIX AUDIT 14 Des 2026: "Zona Berbahaya — Reset Seluruh Data" DIHAPUS.
     Tombol ini sisa masa pengembangan: mengganti seluruh database dengan
     seed prototipe (9 akun dummy) dan mengantrikan penghapusan massal data
     produksi (shield hanya menahan bila >5 baris per tabel). Di sistem
     rekrutmen produksi tidak ada kasus sah untuk aksi ini; pemulihan data
     harus lewat backup/PITR Supabase dan dilakukan administrator teknis. */
  '</div>' +
  '<div class="mt-24" style="text-align:right"><button class="btn btn-pri btn-lg" type="submit">' + I('save') + ' Simpan Pengaturan</button></div>' +
  '</form>';
}
/* ---------- Admin: Status Sistem (info internal superadmin) ---------- */
function dbCardHtml(){
  var NS = window.SirekSync || null;
  var st = NS ? NS.status : {status:'off', pending:0, lastSync:null};
  var h = NS && NS.getHealth ? NS.getHealth() : null;
  /* v2.0.5 RAPIKAN: kartu kini menyegarkan dirinya sendiri — sebelumnya,
     bila dirender sebelum probe pertama selesai (HEALTH=null), kartu menampilkan
     "Belum dikonfigurasi" padahal sistem terhubung, dan tetap salah sampai
     tombol Periksa Koneksi diklik. Sekarang probe otomatis dijalankan sekali
     dan HANYA kartu ini yang diperbarui (form pengaturan tidak dirender ulang,
     isian yang belum disimpan tetap utuh). */
  if (NS && !h && !dbCardHtml._probe) {
    dbCardHtml._probe = true;
    NS.probeHealth(true).then(function () {
      dbCardHtml._probe = false;
      var el = document.getElementById('s-db-card');
      if (el && (window.location.hash || '').indexOf('/pengaturan') >= 0) el.innerHTML = dbCardHtml();
    }).catch(function () { dbCardHtml._probe = false; });
  }
  var db = h && h.db ? h.db : null;
  var LABELS = {off:'Tidak terhubung', connecting:'Menyambung…', pulling:'Memuat…', pushing:'Menyimpan…', dirty:'Menyimpan…', ok:'Terhubung', guest:'Terhubung (baca)', error:'Gagal'};
  var okServer = !!(db && db.configured && db.reachable);
  var badgeCls = st.status === 'ok' ? 'b-ok' : okServer ? 'b-info' : 'b-warn';
  var rows = [];
  rows.push(['Status sistem', okServer ? 'Terhubung & berfungsi' : (db && db.configured ? 'Gangguan koneksi' : 'Belum dikonfigurasi')]);
  if(db && db.users !== null && db.users !== undefined){ rows.push(['Pengguna terdaftar di server', String(db.users)]); var nLok = (DB.users || []).length; rows.push(['Salinan lokal perangkat ini', String(nLok) + (nLok < db.users ? ' — belum lengkap, akan melengkapi saat sinkronisasi' : ' (lengkap)')]); }
  rows.push(['Sinkronisasi terakhir', st.lastSync ? new Date(st.lastSync).toLocaleTimeString('id-ID') : '—']);
  rows.push(['Perubahan menunggu simpan', String(st.pending || 0)]);
  /* Jangan tampilkan detail teknis kesalahan ke layar — hanya indikasi ada/gangguan.
     Detail internal tersedia di log server (administrator teknis dapat memeriksa). */
  if(st.lastError) rows.push(['Kesalahan terakhir', 'Terdapat gangguan pada operasi terakhir']);
  return '<div class="card"><div class="card-h"><h3 class="h-font">' + I('lock') + ' Status Sistem</h3>' +
    '<span class="badge ' + badgeCls + '">' + (LABELS[st.status] || st.status) + '</span></div><div class="card-b">' +
    '<p class="small muted mb-8">Seluruh data aplikasi (pengguna, lamaran, dokumen, nilai, pengaturan) tersimpan aman di server pusat dan tersinkron antar-perangkat secara otomatis.</p>' +
    '<div class="card"><div class="card-b">' + rows.map(function(r){
      return '<div class="between mb-8"><span class="small muted">' + esc(r[0]) + '</span><b class="small">' + esc(r[1]) + '</b></div>';
    }).join('') + '</div></div>' +
    '<div class="row mt-8"><button class="btn btn-out btn-sm" type="button" data-action="db-test">' + I('zap') + ' Periksa Koneksi</button></div>' +
    '<div id="s-db-result" class="small mt-8"></div>' +
    '<div class="callout ' + (okServer ? 'ok' : 'warn') + ' mt-8">' + I(okServer ? 'checkc' : 'alert') + '<div>' +
    (okServer
      ? 'Sistem berfungsi normal. Semua data tersimpan aman di server pusat.'
      : 'Sistem belum terhubung ke server pusat. Hubungi administrator teknis untuk memeriksa konfigurasi server.') +
    '</div></div>' +
  '</div></div>';
}
function dbTest(){
  var out = document.getElementById('s-db-result');
  if(!out) return;
  out.textContent = 'Memeriksa koneksi sistem…';
  window.SirekSync.testConnection().then(function(r){
    out.innerHTML = r.ok
      ? '<span style="color:var(--ok)">Sistem terhubung & berfungsi normal — ' + r.users + ' pengguna terdaftar.</span>'
      : '<span style="color:var(--danger)">Sistem belum terhubung. Hubungi administrator teknis.</span>';
    render();
  });
}

function saveSettings(e){
  e.preventDefault();
  var s = DB.settings;
  var k = Number(document.getElementById('s-k').value);
  var w = Number(document.getElementById('s-w').value);
  var sh = Number(document.getElementById('s-sh').value);
  var kep = Number(document.getElementById('s-kep').value);
  var loy = Number(document.getElementById('s-loy').value);
  var mmpi = Number(document.getElementById('s-mmpi').value);
  var lab = Number(document.getElementById('s-lab').value);
  if(k + w + sh !== 100){ toast('Bobot skor akhir harus berjumlah 100 (saat ini ' + (k+w+sh) + ').', 'err'); return; }
  if(kep + loy !== 100){ toast('Kepribadian + Loyalitas harus 100.', 'err'); return; }
  if(mmpi + lab !== 100){ toast('MMPI + Lab harus 100.', 'err'); return; }
  s.weights = {kompetensi:k, wawancara:w, kesehatan:sh};
  s.wWawancara = {kepribadian:kep, loyalitas:loy};
  s.wKesehatan = {mmpi:mmpi, lab:lab};
  s.passingGrade = Number(document.getElementById('s-pg').value) || 70;
  s.sanggahDays = Number(document.getElementById('s-sg').value) || 3;
  s.instansi = document.getElementById('s-inst').value.trim() || s.instansi;
  s.periode = document.getElementById('s-per').value.trim() || s.periode;
  audit(me().id,'UPDATE_PENGATURAN','settings','Bobot K/W/S=' + k + '/' + w + '/' + sh + ' · PG=' + s.passingGrade + ' · Sanggah=' + s.sanggahDays + ' hari');
  saveDB();
  toast('Pengaturan tersimpan.', 'ok');
  render();
}

/* ---------- Admin: Publikasi hasil ---------- */
function adminHasilView(){
  var belum = DB.lamaran.filter(function(l){ return l.stage === 'hasil' && l.hasil.final !== null && !l.hasil.statusAkhir; }).length;
  /* v2.2.0: statistik hasil akhir + ekspor */
  var selesai = DB.lamaran.filter(function(l){ return l.stage === 'hasil' && l.hasil && l.hasil.final !== null; });
  var lulusN = selesai.filter(function(l){ return l.hasil.statusAkhir === 'LULUS'; }).length;
  var avgN = selesai.length ? Math.round(selesai.reduce(function(a, l){ return a + (l.hasil.final || 0); }, 0) / selesai.length * 10) / 10 : 0;
  var html = pageHead('Publikasi Hasil Akhir', 'Menetapkan status kelulusan (vs passing grade ' + DB.settings.passingGrade + '), menghitung peringkat per formasi, dan mengumumkan kepada pelamar.') +
    DT.statsSection(
      [statCard('hs-a', selesai.length, 'Peserta Selesai', 'users', 'si-teal', ''),
       statCard('hs-b', lulusN, 'LULUS', 'usercheck', 'si-em', ''),
       statCard('hs-c', selesai.length - lulusN, 'Tidak Lulus', 'x', 'si-dan', ''),
       statCard('hs-d', avgN, 'Rata-rata Skor', 'activity', 'si-info', '')],
      [{ title: 'Distribusi Status', html: DT.donut([{ label: 'LULUS', value: lulusN }, { label: 'Belum/Tidak Lulus', value: selesai.length - lulusN }]) }]) +
    '<div class="between wrap mb-16"><span class="small muted">Ekspor hasil akhir (mengikuti kewenangan unit superadmin):</span>' + DT.toolbar('hasil', { import: false }) + '</div>' +
    '<div class="card mb-24"><div class="card-h"><h3 class="h-font">' + I('award') + ' Kontrol Pengumuman</h3>' +
    '<span class="badge ' + (DB.settings.resultsPublished ? 'b-ok' : 'b-warn') + '">' + (DB.settings.resultsPublished ? 'Telah diumumkan' : 'Belum diumumkan') + '</span></div>' +
    '<div class="card-b">' +
    '<p class="small muted mb-12">Publikasi akan: (1) menetapkan status akhir setiap peserta berdasar passing grade, (2) menghitung peringkat per lowongan, (3) mengirim notifikasi ke seluruh pelamar yang bersangkutan' + (belum ? ' (' + belum + ' peserta belum berstatus — ikut diproses)' : '') + ', dan (4) tercatat di audit log.</p>' +
    '<div class="row wrap">' +
    '<button class="btn btn-pri btn-lg" data-action="publish-results">' + I('send') + (DB.settings.resultsPublished ? ' Publikasi Ulang / Perbarui' : ' Publikasikan Hasil Sekarang') + '</button>' +
    (DB.settings.resultsPublished ? '<button class="btn btn-out-dan" data-action="unpublish">' + I('eye') + ' Tarik Pengumuman</button>' : '') +
    '</div></div></div>';
  html += rankingCard();
  return html;
}
function publishResults(){
  confirmDialog('Publikasikan hasil akhir?', 'Status kelulusan & peringkat akan <b>ditetapkan permanen</b> dan diumumkan ke pelamar. Lanjutkan?', 'Ya, Publikasikan', function(){
    var w = DB.settings.weights, pg = DB.settings.passingGrade;
    DB.lamaran.forEach(function(l){ if(l.stage === 'hasil'){ l.hasil.final = calcFinal(l); } });
    DB.lowongan.forEach(function(lo){
      var ranked = DB.lamaran.filter(function(l){ return l.lowonganId === lo.id && l.stage === 'hasil' && l.hasil.final !== null; })
        .sort(function(a,b){ return b.hasil.final - a.hasil.final; });
      ranked.forEach(function(l, i){ l.hasil.rank = i+1; l.hasil.statusAkhir = l.hasil.final >= pg ? 'LULUS' : 'TIDAK LULUS'; });
    });
    DB.settings.resultsPublished = true;
    DB.settings.publishedAt = now();
    DB.lamaran.forEach(function(l){
      if(l.stage === 'hasil' && l.hasil.statusAkhir){
        notify(l.pelamarId,'Hasil Akhir Diumumkan','Hasil akhir lamaran ' + l.id + ': <b>' + l.hasil.statusAkhir + '</b> (skor ' + l.hasil.final + ', peringkat ' + l.hasil.rank + '). Lihat rincian di halaman Hasil.', l.hasil.statusAkhir === 'LULUS' ? 'ok' : 'dan', '#/pelamar/hasil');
      }
    });
    audit(me().id,'PUBLISH_HASIL','all','Hasil akhir diumumkan — passing grade ' + pg);
    saveDB();
    toast('Hasil akhir telah diumumkan.', 'ok');
    render();
  });
}
function unpublishResults(){
  confirmDialog('Tarik pengumuman?', 'Pelamar tidak lagi dapat melihat hasil. Data skor tetap tersimpan.', 'Tarik', function(){
    DB.settings.resultsPublished = false;
    DB.lamaran.forEach(function(l){ if(l.hasil){ l.hasil.statusAkhir = null; } });
    audit(me().id,'UNPUBLISH_HASIL','all','Pengumuman hasil ditarik');
    saveDB(); toast('Pengumuman ditarik.', 'warn'); render();
  }, true);
}

/* ---------- Audit log ---------- */
function auditView(){
  var fRole = window._audRole || '';
  var fAct = window._audAct || '';
  var q = (window._audQ || '').toLowerCase();
  var actions = Array.from(new Set(DB.audit.map(function(a){ return a.action; }))).sort();
  var list = DB.audit.slice().reverse().filter(function(a){
    if(fRole && a.role !== fRole) return false;
    if(fAct && a.action !== fAct) return false;
    if(q && ((a.userName||'') + ' ' + (a.target||'') + ' ' + (a.detail||'')).toLowerCase().indexOf(q) === -1) return false;
    return true;
  });
  /* v2.2.0: statistik audit — aksi teratas, distribusi role, tren harian */
  var perAct = {}, perRole = {}, perHari = {};
  DB.audit.forEach(function(a){
    perAct[a.action] = (perAct[a.action] || 0) + 1;
    var rl = a.role || 'system';
    perRole[rl] = (perRole[rl] || 0) + 1;
    var d = new Date(a.ts || 0); var k = isNaN(d.getTime()) ? '-' : d.toISOString().slice(0, 10);
    perHari[k] = (perHari[k] || 0) + 1;
  });
  var actData = Object.keys(perAct).sort(function(a, b){ return perAct[b] - perAct[a]; }).slice(0, 8).map(function(k){ return { label: k, value: perAct[k] }; });
  var roleData = Object.keys(perRole).map(function(k){ return { label: k, value: perRole[k] }; });
  var hariData = Object.keys(perHari).sort().slice(-14).map(function(k){ return { label: k.slice(5), value: perHari[k] }; });
  return pageHead('Audit Log', 'Jejak audit lengkap dan tidak dapat diubah (append-only). Semua keputusan penting — verifikasi berkas, sanggah, nilai, publikasi — tercatat permanen.') +
    DT.statsSection(
      [statCard('aud-a', DB.audit.length, 'Total Entri Log', 'activity', 'si-teal', ''),
       statCard('aud-b', actions.length, 'Jenis Aksi', 'grid', 'si-info', ''),
       statCard('aud-c', Object.keys(perRole).length, 'Role Tercatat', 'users', 'si-purple', '')],
      [{ title: 'Aksi Teratas', sub: '8 aksi terbanyak (seluruh log)', html: DT.barChart(actData) },
       { title: 'Distribusi Role', html: DT.donut(roleData) },
       { title: 'Tren Aktivitas 14 Hari', html: DT.lineChart(hariData) }]) +
    '<div class="between wrap mb-16">' +
    '<div class="row wrap">' +
    '<select class="select" id="aud-role" style="width:auto"><option value="">Semua role</option>' + Object.keys(ROLES).map(function(r){ return '<option value="' + r + '"' + (fRole === r ? ' selected' : '') + '>' + ROLES[r].label + '</option>'; }).join('') + '</select>' +
    '<select class="select" id="aud-act" style="width:auto"><option value="">Semua aksi</option>' + actions.map(function(a){ return '<option value="' + esc(a) + '"' + (fAct === a ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select>' +
    '<input class="input" id="aud-q" placeholder="Cari nama / target / detail…" style="width:220px" value="' + esc(window._audQ||'') + '">' +
    '</div>' +
    '<div class="row"><span class="small muted">' + list.length + ' entri</span>' + DT.toolbar('audit', { import: false }) + '</div>' +
    '</div>' +
    '<div class="card">' + auditTable(list.slice(0,150), true) + (list.length > 150 ? '<div class="card-b center-txt small muted">Menampilkan 150 dari ' + list.length + ' entri — gunakan filter atau ekspor CSV.</div>' : '') + '</div>';
}
function exportAuditCSV(){
  var rows = [['Waktu','Tanggal ISO','Pengguna','Role','Aksi','Target','Detail']];
  DB.audit.forEach(function(a){ rows.push([fmtDT(a.ts), new Date(a.ts).toISOString(), a.userName, a.role, a.action, a.target, a.detail]); });
  downloadCSV('sirek-audit-log-' + new Date().toISOString().slice(0,10) + '.csv', rows);
}

/* ---------- v1.5.0: KELOLA DATA PELAMAR (superadmin-only) ----------
   Tampilan, pencarian, filter, detail, dan ekspor seluruh data pelamar.
   Data disusun dari database pusat (sinkronisasi); ekspor Excel memakai
   endpoint khusus /api/pelamar yang hanya mengizinkan role superadmin. */
function plJoinRows(){
  var ap = activePeriode();
  return DB.users.filter(function(u){ return userHasRole(u, 'pelamar'); }).map(function(u){
    var p = DB.profiles[u.id] || {};
    var b = biodataReq(p);
    var pend = normalizePendidikan(p.pendidikan);
    var pendLast = pend.length ? pend[pend.length - 1] : null;
    var lams = DB.lamaran.filter(function(l){ return l.pelamarId === u.id; });
    var lUtama = lams.length ? lams[lams.length - 1] : null;
    var lo = lUtama ? lowonganOf(lUtama) : null;
    var per = null;
    if(lUtama && lUtama.periodeId) per = (DB.periode.find(function(x){ return x.id === lUtama.periodeId; }) || null);
    if(!per && lo && lo.periodeId) per = (DB.periode.find(function(x){ return x.id === lo.periodeId; }) || null);
    var st = docsStatus(u.id);
    /* v1.9.0 UBAC: unit/penempatan dari relasi lamaran → lowongan (satu sumber) */
    return { u:u, p:p, biodataOk:b.ok, biodataMissing:b.missing, pend:pend, pendLast:pendLast,
      lams:lams, lUtama:lUtama, lo:lo, per:per, periodeAktif:ap,
      unit: lo ? (lo.unit || '') : (lams.length ? '' : null),
      docs:{ have:st.have, total:st.total } };
  });
}
function plApplyFilters(rows){
  var q = (window._plQ || '').trim().toLowerCase();
  var fPend = window._plPend || '', fBio = window._plBio || '', fPer = window._plPeriode || '',
      fLo = window._plLo || '', fStatus = window._plStatus || '', fSort = window._plSort || 'nama-asc';
  /* v1.9.0 UBAC: filter unit/penempatan */
  var fUnit = window._plUnit || '';
  var out = rows.filter(function(r){
    if(q){
      var hay = ((r.u.name||'') + ' ' + (r.p.nik||'') + ' ' + (r.u.email||'') + ' ' + (r.p.phone||'')).toLowerCase();
      if(hay.indexOf(q) === -1) return false;
    }
    if(fUnit && r.unit !== fUnit) return false;
    if(fPend && (!r.pendLast || r.pendLast.jenjang !== fPend)) return false;
    if(fBio === 'lengkap' && !r.biodataOk) return false;
    if(fBio === 'belum' && r.biodataOk) return false;
    if(fPer && (!r.per || r.per.id !== fPer)) return false;
    if(fLo && (!r.lo || r.lo.id !== fLo)) return false;
    if(fStatus){
      if(fStatus === 'belum' && r.lams.length) return false;
      if(fStatus !== 'belum'){
        if(!r.lUtama) return false;
        var bs = r.lUtama.berkas && r.lUtama.berkas.status;
        if(fStatus === 'menunggu' && bs !== 'menunggu') return false;
        if(fStatus === 'diterima' && bs !== 'diterima') return false;
        if(fStatus === 'ditolak' && bs !== 'ditolak') return false;
        if(fStatus === 'lanjut' && (r.lUtama.stage === 'berkas')) return false;
      }
    }
    return true;
  });
  out.sort(function(a, b){
    if(fSort === 'nama-desc') return String(b.u.name||'').localeCompare(String(a.u.name||''), 'id');
    if(fSort === 'reg-asc') return (a.u.createdAt||0) - (b.u.createdAt||0);
    if(fSort === 'reg-desc') return (b.u.createdAt||0) - (a.u.createdAt||0);
    return String(a.u.name||'').localeCompare(String(b.u.name||''), 'id');
  });
  return out;
}
function plStatusBadge(r){
  if(!r.lams.length) return '<span class="badge b-gray">Belum Mengajukan</span>';
  var bs = r.lUtama.berkas && r.lUtama.berkas.status;
  var map = { menunggu:'b-warn', diterima:'b-ok', ditolak:'b-dan' };
  var txt = bs === 'diterima' ? 'Berkas Diterima' : bs === 'ditolak' ? 'Berkas Ditolak' : bs === 'menunggu' ? 'Menunggu Verifikasi' : 'Mengajukan';
  return '<span class="badge ' + (map[bs] || 'b-info') + '">' + txt + '</span>';
}
function pelamarAdminView(){
  var semua = plJoinRows();
  var rows = plApplyFilters(semua);
  var jPend = Array.from(new Set(semua.filter(function(r){ return r.pendLast && r.pendLast.jenjang; }).map(function(r){ return r.pendLast.jenjang; }))).sort();
  var lengkap = semua.filter(function(r){ return r.biodataOk; }).length;
  var mengajukan = semua.filter(function(r){ return r.lams.length; }).length;
  /* v2.2.0: grafik distribusi & tren dari data aktual (unit, status, registrasi) */
  var perUnit = {}, perStatus = {}, perHari = {};
  semua.forEach(function(r){
    var un = r.unit || '(tanpa unit)';
    perUnit[un] = (perUnit[un] || 0) + 1;
    var stKey = !r.lams.length ? 'Belum Mengajukan' : (r.lUtama && r.lUtama.berkas ? (r.lUtama.berkas.status === 'diterima' ? 'Berkas Diterima' : r.lUtama.berkas.status === 'ditolak' ? 'Berkas Ditolak' : 'Menunggu Verifikasi') : 'Mengajukan');
    perStatus[stKey] = (perStatus[stKey] || 0) + 1;
    var d = new Date(r.u.createdAt || 0); var k = isNaN(d.getTime()) ? '-' : d.toISOString().slice(0, 10);
    perHari[k] = (perHari[k] || 0) + 1;
  });
  var unitData = Object.keys(perUnit).sort(function(a, b){ return perUnit[b] - perUnit[a]; }).slice(0, 8).map(function(k){ return { label: k, value: perUnit[k] }; });
  var statusData = Object.keys(perStatus).map(function(k){ return { label: k, value: perStatus[k] }; });
  var hariData = Object.keys(perHari).sort().slice(-14).map(function(k){ return { label: k.slice(5), value: perHari[k] }; });
  var html = pageHead('Kelola Data Pelamar', 'Seluruh data pelamar terdaftar pada platform — dari database pusat. Cari, filter, periksa detail & dokumen, dan ekspor ke Excel.');
  html += DT.statsSection(null,
    [{ title: 'Pelamar per Unit', sub: '8 unit teratas — sumber: lamaran → lowongan.unit', html: DT.barChart(unitData) },
     { title: 'Status Lamaran', html: DT.donut(statusData) },
     { title: 'Tren Registrasi 14 Hari', html: DT.lineChart(hariData) }]);
  html += '<div class="g4 mb-24">' +
    statCard('pl-a', semua.length, 'Total Pelamar', 'users', 'si-teal', '') +
    statCard('pl-b', lengkap, 'Biodata Lengkap', 'usercheck', 'si-em', '') +
    statCard('pl-c', mengajukan, 'Sudah Mengajukan', 'activity', 'si-info', '') +
    statCard('pl-d', semua.reduce(function(a, r){ return a + r.docs.have; }, 0), 'Dokumen Terunggah', 'folder', 'si-purple', '') +
  '</div>';
  html += '<div class="card mb-16"><div class="card-b">' +
    '<div class="row wrap" style="gap:8px">' +
    '<input class="input" id="pl-search" placeholder="Cari nama / NIK / email / No. HP…" style="flex:1;min-width:200px" value="' + esc(window._plQ||'') + '">' +
    '<select class="select" id="pl-f-pend" style="width:auto"><option value="">Semua Pendidikan</option>' + jPend.map(function(j){ return '<option' + ((window._plPend||'') === j ? ' selected' : '') + '>' + esc(j) + '</option>'; }).join('') + '</select>' +
    '<select class="select" id="pl-f-bio" style="width:auto"><option value="">Biodata: Semua</option><option value="lengkap"' + ((window._plBio||'') === 'lengkap' ? ' selected' : '') + '>Lengkap</option><option value="belum"' + ((window._plBio||'') === 'belum' ? ' selected' : '') + '>Belum Lengkap</option></select>' +
    '<select class="select" id="pl-f-per" style="width:auto"><option value="">Semua Periode</option>' + (DB.periode||[]).map(function(p){ return '<option value="' + p.id + '"' + ((window._plPeriode||'') === p.id ? ' selected' : '') + '>' + esc(p.nama) + '</option>'; }).join('') + '</select>' +
    '<select class="select" id="pl-f-lo" style="width:auto"><option value="">Semua Formasi</option>' + lowonganUnikByKode().map(function(lo){ return '<option value="' + lo.id + '"' + ((window._plLo||'') === lo.id ? ' selected' : '') + '>' + esc(lo.jabatan) + (lo.kode ? ' (' + esc(lo.kode) + ')' : '') + '</option>'; }).join('') + '</select>' +
    /* v1.9.0 UBAC: filter unit/penempatan */
    '<select class="select" id="pl-unit" style="width:auto"><option value="">Semua Unit</option>' + distinctUnits().map(function(u){ return '<option value="' + esc(u) + '"' + ((window._plUnit||'') === u ? ' selected' : '') + '>' + esc(u) + '</option>'; }).join('') + '</select>' +
    '<select class="select" id="pl-f-status" style="width:auto"><option value="">Status: Semua</option>' +
      '<option value="belum"' + ((window._plStatus||'') === 'belum' ? ' selected' : '') + '>Belum Mengajukan</option>' +
      '<option value="menunggu"' + ((window._plStatus||'') === 'menunggu' ? ' selected' : '') + '>Menunggu Verifikasi</option>' +
      '<option value="diterima"' + ((window._plStatus||'') === 'diterima' ? ' selected' : '') + '>Berkas Diterima</option>' +
      '<option value="ditolak"' + ((window._plStatus||'') === 'ditolak' ? ' selected' : '') + '>Berkas Ditolak</option>' +
      '<option value="lanjut"' + ((window._plStatus||'') === 'lanjut' ? ' selected' : '') + '>Lolos Seleksi Berkas</option></select>' +
    '<select class="select" id="pl-sort" style="width:auto"><option value="nama-asc"' + ((window._plSort||'nama-asc') === 'nama-asc' ? ' selected' : '') + '>Nama A–Z</option><option value="nama-desc"' + ((window._plSort||'') === 'nama-desc' ? ' selected' : '') + '>Nama Z–A</option><option value="reg-desc"' + ((window._plSort||'') === 'reg-desc' ? ' selected' : '') + '>Registrasi Terbaru</option><option value="reg-asc"' + ((window._plSort||'') === 'reg-asc' ? ' selected' : '') + '>Registrasi Terlama</option></select>' +
    '<div class="row wrap" style="gap:6px">' + DT.toolbar('pelamar') +
    '<button class="btn btn-out btn-sm" data-action="sa-pelamar-add">' + I('userplus') + ' Tambah Pelamar</button>' +
    '<button class="btn btn-pri" data-action="export-pelamar" id="btn-export-pelamar">' + I('download') + ' Ekspor Excel</button>' +
    '<button class="btn btn-ghost" data-action="pl-reset" title="Bersihkan filter">' + I('x') + ' Reset</button>' +
    '</div></div></div>';
  html += '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr>' +
    '<th>Pelamar</th><th>NIK</th><th>Tempat, Tgl Lahir</th><th>L/P</th><th>Alamat</th><th>No. HP/WA</th><th>Email</th>' +
    '<th>Pendidikan</th><th>Jurusan</th><th>Institusi</th><th>IPK</th><th>Registrasi</th><th>Biodata</th><th>Lamaran</th><th>Periode</th><th>Formasi</th><th>Unit/Penempatan</th><th></th>' +
    '</tr></thead><tbody>' +
    (rows.length ? pageSlice(rows, 'adm-pel').slice.map(function(r, i){
      /* v1.7.3: kolom Status Pendidikan diganti IPK (tampilan Indonesia: 2 desimal koma). */
      var pendSt = (r.pendLast && typeof r.pendLast.ipk === 'number') ? (Math.round(r.pendLast.ipk*100)/100).toFixed(2).replace('.', ',') : '—';
      return '<tr>' +
        '<td><div class="row" style="gap:10px">' + avatarHTML(r.u, 'width:36px;height:36px') + '<div><b class="semi">' + esc(r.u.name) + '</b><div class="tiny muted">' + esc(r.u.id) + '</div></div></div></td>' +
        '<td class="mono tiny">' + esc(r.p.nik || '—') + '</td>' +
        '<td class="small">' + esc(r.p.tempatLahir || '—') + ', ' + fmtDate(r.p.tglLahir ? r.p.tglLahir + 'T00:00:00+08:00' : null) + '</td>' +
        '<td class="small">' + esc(r.p.gender === 'L' ? 'L' : r.p.gender === 'P' ? 'P' : '—') + '</td>' +
        '<td class="small" style="max-width:220px">' + esc(r.p.alamat || '—') + '</td>' +
        '<td class="small td-nowrap">' + esc(r.p.phone || '—') + '</td>' +
        '<td class="small">' + esc(r.u.email || '—') + '</td>' +
        '<td class="small">' + esc(r.pendLast ? r.pendLast.jenjang : '—') + '</td>' +
        '<td class="small">' + esc(r.pendLast ? r.pendLast.jurusan || '—' : '—') + '</td>' +
        '<td class="small">' + esc(r.pendLast ? r.pendLast.institusi : '—') + '</td>' +
        '<td class="small">' + pendSt + '</td>' +
        '<td class="small td-nowrap">' + fmtDate(r.u.createdAt) + '</td>' +
        '<td>' + (r.biodataOk ? '<span class="badge b-ok">Lengkap</span>' : '<span class="badge b-warn">Kurang</span>') + '</td>' +
        '<td>' + plStatusBadge(r) + '</td>' +
        '<td class="small">' + esc(r.per ? r.per.nama : '—') + '</td>' +
        '<td class="small">' + esc(r.lo ? r.lo.jabatan : '—') + '</td>' +
        '<td>' + (r.unit === null ? '<span class="tiny muted">—</span>' : unitBadge(r.unit)) + '</td>' +
        '<td><button class="btn btn-out btn-sm" data-action="pl-detail" data-id="' + r.u.id + '">' + I('eye') + ' Detail</button></td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="18">' + emptyState('search','Tidak ada data','Tidak ada pelamar yang cocok dengan pencarian/filter saat ini.','') + '</td></tr>') +
    '</tbody></table></div>' + pagerBar(pageSlice(rows, 'adm-pel'), 'adm-pel', 'pelamar') +
    '<div class="card-b small muted">' + rows.length + ' dari ' + semua.length + ' pelamar ditampilkan.</div></div>';
  return html;
}
/* Detail pelamar — seluruh biodata dalam kelompok + dokumen + riwayat lamaran */
function plKV(rows){
  return '<div class="kv">' + rows.map(function(r){ return '<div class="k">' + r[0] + '</div><div class="v">' + (r[1] === null || r[1] === undefined || r[1] === '' ? '<span class="muted">—</span>' : r[1]) + '</div>'; }).join('') + '</div>';
}
function plDocRow(uid_, k){
  var t = docTypeOf(k);
  var f = (DB.files[uid_] || {})[k];
  if(!f) return '<div class="doc-item"><div class="doc-ico">' + I('file') + '</div><div class="doc-info"><div class="doc-name">' + esc(docLabelOf(k)) + '</div><div class="doc-meta">Belum diunggah</div></div><span class="badge b-gray">Tidak Ada</span></div>';
  var lams = DB.lamaran.filter(function(l){ return l.pelamarId === uid_; });
  var ver = null;
  lams.forEach(function(l){ var d = (l.berkas.docs||{})[k]; if(d && d.status === 'valid') ver = 'valid'; if(d && d.status === 'perlu_perbaikan' && ver !== 'valid') ver = 'perlu_perbaikan'; });
  return '<div class="doc-item"><div class="doc-ico">' + I('file') + '</div><div class="doc-info"><div class="doc-name">' + esc(docLabelOf(k)) + '</div><div class="doc-meta">' + esc(f.name || '-') + ' · ' + ((f.size||0)/1024).toFixed(0) + ' KB · ' + fmtDate(f.uploadedAt) + '</div></div>' +
    (ver === 'valid' ? '<span class="badge b-ok">Valid</span>' : ver === 'perlu_perbaikan' ? '<span class="badge b-dan">Perlu Perbaikan</span>' : '<span class="badge b-info">Terunggah</span>') +
    '<button class="btn btn-out btn-sm" data-action="pl-view-doc" data-id="' + uid_ + '" data-k="' + k + '">' + I('eye') + ' Lihat</button></div>';
}
/* v2.1.0: blok dokumen detail pelamar — 5 kategori resmi + arsip jenis lama
   (read-only). Dipakai openPelamarDetail & ppOpenDetail agar konsisten. */
function saDocsHTML(uid_){
  var files = DB.files[uid_] || {};
  var html = DOC_TYPES.map(function(t){ return plDocRow(uid_, t.key); }).join('');
  var arsip = DOC_ARSIP_KEYS.filter(function(k){ return files[k]; });
  if(arsip.length){
    html += '<div class="mt-12 pt-8" style="border-top:1px dashed var(--border)"><div class="small h-font mb-8">' + I('archive') + ' Arsip Jenis Lama (read-only)</div>' +
      arsip.map(function(k){ return plDocRow(uid_, k); }).join('') + '</div>';
  }
  return html;
}
function openPelamarDetail(uid_){
  var u = DB.users.find(function(x){ return x.id === uid_; });
  if(!u){ toast('Pelamar tidak ditemukan.', 'err'); return; }
  var p = DB.profiles[uid_] || {};
  var pend = normalizePendidikan(p.pendidikan);
  var peng = Array.isArray(p.pengalaman) ? p.pengalaman : [];
  var org = Array.isArray(p.org) ? p.org : [];
  var lams = DB.lamaran.filter(function(l){ return l.pelamarId === uid_; }).slice().sort(function(a,b){ return (a.createdAt||0) - (b.createdAt||0); });
  var g = function(v){ return esc(v === null || v === undefined ? '' : String(v)); };
  var foto = u.foto
    ? '<div class="pl-foto-wrap" data-action="pl-foto-zoom" data-id="' + uid_ + '" title="Klik untuk memperbesar"><img src="' + u.foto + '" alt="Foto ' + esc(u.name) + '" class="pl-foto"></div>'
    : '<div class="pl-foto-wrap"><div class="avatar" style="width:96px;height:96px;font-size:1.6rem">' + initials(u.name) + '</div><div class="tiny muted mt-4">Belum ada foto profil</div></div>';
  var pendHTML = pend.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Jenjang</th><th>Institusi</th><th>Jurusan</th><th>Tahun</th><th>IPK</th></tr></thead><tbody>' +
    pend.map(function(r){ return '<tr><td>' + esc(r.jenjang||'-') + '</td><td>' + esc(r.institusi||'-') + '</td><td>' + esc(r.jurusan||'-') + '</td><td>' + esc(r.tahun||'-') + '</td><td>' + (typeof r.ipk === 'number' ? '<span class="badge ' + (r.ipk >= 3 ? 'b-ok' : 'b-warn') + '">' + (Math.round(r.ipk*100)/100).toFixed(2).replace('.', ',') + '</span>' : '<span class="badge b-gray">belum diisi</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>'
    : '<span class="muted">Belum ada riwayat pendidikan.</span>';
  var pekerjaanHTML = (peng.length || org.length) ?
    (peng.length ? plKV(peng.map(function(r){ return ['Pengalaman', esc(r.pos) + ' — ' + esc(r.inst) + ' (' + esc(r.tahun||'-') + ')']; })) : '') +
    (org.length ? plKV(org.map(function(r){ return ['Organisasi', esc(r.nama) + ' — ' + esc(r.pos) + ' (' + esc(r.tahun||'-') + ')']; })) : '')
    : '<span class="muted">Belum ada data pekerjaan/organisasi.</span>';
  var riwayatHTML = lams.length ? lams.map(function(l){
    var lo = lowonganOf(l);
    var bs = l.berkas && l.berkas.status;
    return '<div class="between wrap mb-8" style="gap:8px"><div><b>' + esc(lo ? lo.jabatan : '-') + '</b> <span class="mono tiny muted">' + l.id + '</span>' +
      (lo ? ' ' + jalurBadge(lo.jalur) : '') + '<div class="tiny muted">Diajukan ' + fmtDT(l.createdAt) + ' · Tahap: ' + (STAGES.find(function(s){ return s.key === l.stage; }) || {}).label + '</div>' +
      (bs === 'ditolak' && l.berkas.note ? '<div class="tiny" style="color:var(--danger)">Catatan: ' + esc(l.berkas.note) + '</div>' : '') + '</div>' +
      badge(bs || 'menunggu') + '</div>';
  }).join('') : '<span class="muted">Belum ada pengajuan lamaran.</span>';
  var docsHTML = saDocsHTML(uid_);
  openModal({ title:'Detail Pelamar', wide:true,
    body:
      '<div class="row" style="gap:16px;align-items:flex-start;margin-bottom:16px">' + foto +
      '<div><h3 class="h-font">' + esc(u.name) + '</h3><div class="small muted">' + esc(u.email) + '</div>' +
      '<div class="row wrap mt-4" style="gap:6px">' + userRoleBadges(u) + (u.active ? '<span class="badge b-ok">Aktif</span>' : '<span class="badge b-dan">Nonaktif</span>') +
      (biodataReq(p).ok ? '<span class="badge b-teal">Biodata Lengkap</span>' : '<span class="badge b-warn">Biodata Kurang: ' + esc(biodataReq(p).missing.join(', ')) + '</span>') + '</div></div></div>' +
      '<h4 class="h-font mt-16 mb-8">' + I('user') + ' Identitas Pribadi</h4>' +
      plKV([['Nama Lengkap', esc(u.name)], ['NIK', g(p.nik)], ['Tempat Lahir', g(p.tempatLahir)], ['Tanggal Lahir', fmtDate(p.tglLahir ? p.tglLahir + 'T00:00:00+08:00' : null)],
        ['Jenis Kelamin', p.gender === 'L' ? 'Laki-laki' : p.gender === 'P' ? 'Perempuan' : ''], ['Agama', g(p.agama)], ['Status Pernikahan', g(p.statusNikah)],
        ['Tinggi / Berat', (p.tinggi ? p.tinggi + ' cm' : '—') + ' / ' + (p.berat ? p.berat + ' kg' : '—')]]) +
      '<h4 class="h-font mt-16 mb-8">' + I('msg') + ' Informasi Kontak</h4>' +
      plKV([['No. HP / WhatsApp', g(p.phone)], ['Email', g(u.email)]]) +
      '<h4 class="h-font mt-16 mb-8">' + I('brief') + ' Data Domisili</h4>' +
      plKV([['Alamat KTP', g(p.alamat)], ['Alamat Domisili', g(p.domisili)]]) +
      '<h4 class="h-font mt-16 mb-8">' + I('book') + ' Riwayat Pendidikan</h4>' + pendHTML +
      '<h4 class="h-font mt-16 mb-8">' + I('clipcheck') + ' Informasi Pekerjaan & Organisasi</h4>' + pekerjaanHTML +
      '<h4 class="h-font mt-16 mb-8">' + I('folder') + ' Dokumen Persyaratan</h4>' +
      '<div class="small muted mb-8">Dokumen hanya dapat dilihat/unduh oleh staf berwenang melalui hak akses aplikasi.</div>' + docsHTML +
      '<h4 class="h-font mt-16 mb-8">' + I('lock') + ' Informasi Akun</h4>' +
      plKV([['ID Akun', g(u.id)], ['Email', g(u.email)], ['Role', userRoles(u).map(function(r){ return ROLES[r] ? ROLES[r].label : r; }).join(', ')],
        ['Status Akun', u.active ? 'Aktif' : 'Nonaktif'], ['Tanggal Registrasi', fmtDT(u.createdAt)]]) +
      '<h4 class="h-font mt-16 mb-8">' + I('activity') + ' Riwayat Pengajuan Lamaran</h4>' + riwayatHTML,
    footer:'<div class="modal-f"><button class="btn btn-ghost" data-action="modal-close">Tutup</button></div>' });
}
function viewDocPelamar(uid_, k){
  var f = (DB.files[uid_] || {})[k];
  if(!f){ toast('Dokumen belum diunggah.', 'warn'); return; }
  var owner = DB.users.find(function(x){ return x.id === uid_; });
  /* v1.7.8: pratinjau Superadmin memakai modal .doc yang SAMA dengan Operator
     Berkas/Pelamar (docPreviewInner di 08-boot): 3/4+ layar per device
     (±94vw×92vh; mobile penuh) + tombol "Buka di Tab Baru" (Blob URL via
     _openDocCtx — dataURL tidak diletakkan di atribut DOM). */
  _openDocCtx = { uid: uid_, k: k };
  /* v2.1.0: docLabelOf — label resmi 5 kategori + arsip jenis lama */
  /* v1.8.0: pratinjau on-demand (GET /api/file) */
  openDocModalAsync(f, docLabelOf(k) + ' — ' + (owner ? owner.name : uid_));
}
function plFotoZoom(uid_){
  var u = DB.users.find(function(x){ return x.id === uid_; });
  if(!u || !u.foto) return;
  openModal({ title:'Foto Profil — ' + esc(u.name), wide:true, body:'<img src="' + u.foto + '" style="width:100%;max-width:420px;border-radius:12px" alt="Foto ' + esc(u.name) + '">',
    footer:'<div class="modal-f"><button class="btn btn-pri" data-action="modal-close">Tutup</button></div>' });
}
/* Ekspor Excel via endpoint khusus (hanya role superadmin di server) */
function exportPelamarXlsx(){
  /* v2.2.0 FIX (endpoint mati): sebelumnya fetch('api/pelamar?export=xlsx') —
     endpoint backend lama sudah tidak ada di arsitektur GitHub Pages + Supabase,
     sehingga tombol selalu gagal di produksi. Kini ekspor dibangun sisi klien
     (DTUI registry 'pelamar') dari baris terfilter yang sama dengan tabel. */
  DTUI.onExport('pelamar', 'xlsx');
}
/* v2.2.0: Tambah Pelamar manual (superadmin) — melalui RPC resmi server
   sirek_daftar_pelamar (validasi + bcrypt di server; akun langsung aktif). */
function saPelamarAddModal(){
  openModal({
    title: 'Tambah Pelamar', wide: true,
    body:
      '<div class="callout info">' + I('info') + '<div>Akun dibuat melalui RPC server resmi — email langsung terverifikasi, sandi ter-hash bcrypt di server. Biodata & dokumen dilengkapi pelamar setelah masuk. Untuk banyak akun sekaligus gunakan <b>Upload Massal CSV</b>.</div></div>' +
      '<div class="field"><label>Nama Lengkap <span class="f-req">*</span></label><input class="input" id="spa-nama" maxlength="120"></div>' +
      '<div class="field"><label>Email <span class="f-req">*</span></label><input class="input" id="spa-email" type="email"></div>' +
      '<div class="field"><label>Kata Sandi Sementara <span class="f-req">*</span></label><input class="input" id="spa-pass" type="text" placeholder="min. 8 karakter"><div class="tiny muted mt-4">Wajib diganti pelamar; komunikasikan via kanal resmi.</div></div>' +
      '<div class="field"><label>No. HP/WA</label><input class="input" id="spa-phone"></div>',
    okText: 'Simpan ke Database', onOk: function(){
      var g = function(id){ return document.getElementById(id); };
      var nama = (g('spa-nama').value || '').trim();
      var email = (g('spa-email').value || '').trim().toLowerCase();
      var pass = g('spa-pass').value || '';
      var phone = (g('spa-phone').value || '').trim();
      if(nama.length < 3){ toast('Nama minimal 3 karakter.', 'err'); return false; }
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ toast('Format email tidak valid.', 'err'); return false; }
      if(pass.length < 8){ toast('Kata sandi minimal 8 karakter.', 'err'); return false; }
      if(phone && phone.replace(/\D/g,'').length < 9){ toast('Nomor WhatsApp tidak valid.', 'err'); return false; }
      if(DB.users.some(function(u){ return String(u.email||'').toLowerCase() === email; })){ toast('Email sudah terdaftar.', 'err'); return false; }
      var okBtn = document.querySelector('[data-action="modal-ok"]');
      if(okBtn){ okBtn.disabled = true; okBtn.textContent = 'Menyimpan…'; }
      if(!window.sb){ if(okBtn){ okBtn.disabled = false; okBtn.textContent = 'Simpan ke Database'; } toast('Supabase belum terhubung.', 'err'); return false; }
      window.sb.rpc('sirek_daftar_pelamar', { p_name: nama, p_email: email, p_pass: pass, p_phone: phone })
        .then(function(res){
          if(res && res.error){ throw new Error(String(res.error.message || 'ditolak server')); }
          audit(me().id, 'REGISTER_PELAMAR_SA', email, 'Akun pelamar dibuat Superadmin');
          saveDB();
          closeModal();
          toast('Pelamar tersimpan di database — akun dapat login.', 'ok');
          if(window.SirekSync && window.SirekSync.pullNow) window.SirekSync.pullNow({ silent:true }).then(render).catch(render); else render();
        })
        .catch(function(e){
          if(okBtn){ okBtn.disabled = false; okBtn.textContent = 'Simpan ke Database'; }
          toast('Gagal menyimpan: ' + String(e && e.message || e).replace(/^VALIDASI:\s*/, ''), 'err');
        });
      return false;
    }
  });
}

/* ==================================================================
   v1.7.0: PROFIL PELAMAR (superadmin-only) — pusat pemantauan biodata
   ==================================================================
   Menu "Lainnya → Profil Pelamar" pada dashboard Superadmin. Menampilkan
   SELURUH biodata pelamar yang tersedia di database sirek (tabel users +
   profiles + files + lamaran), termasuk kolom tambahan di luar daftar
   minimum (agama, status pernikahan, tinggi/berat, domisili, pengalaman,
   organisasi, foto, dokumen, waktu pembaruan profil) — tanpa menghilangkan
   data yang sudah tersimpan.

   Sumber data: database pusat (Neon) via sinkronisasi SirekSync yang sudah
   berjalan — BUKAN data dummy/statis/localStorage; halaman selalu membaca
   DB yang ditarik ulang dari server (pull berkala 30 dtk + saat fokus).
   Otorisasi: route roles:['superadmin'] + endpoint ekspor /api/profil-pelamar
   menolak token non-superadmin di BACKEND (403 + audit server).
   Fitur: pencarian nama/NIK/email/HP, filter status pendidikan & periode
   pendaftaran, urut nama & tanggal registrasi, detail lengkap per pelamar
   dengan riwayat pembaruan, dan ekspor Excel. */
var PP_AUDIT_ACTIONS = ['REGISTER','UPDATE_BIODATA','PROFIL_DIPERBARUI','UBAH_FOTO','HAPUS_FOTO','UPLOAD_DOKUMEN','HAPUS_DOKUMEN'];
var PP_AUDIT_LABEL = {
  REGISTER:'Registrasi Akun', UPDATE_BIODATA:'Simpan Biodata', PROFIL_DIPERBARUI:'Simpan Biodata (server)',
  UBAH_FOTO:'Ubah Foto Profil', HAPUS_FOTO:'Hapus Foto Profil', UPLOAD_DOKUMEN:'Unggah Dokumen', HAPUS_DOKUMEN:'Hapus Dokumen'
};
function ppJoinRows(){
  /* v1.7.0: hanya akun yang BENAR-BENAR memegang role pelamar (role tersimpan,
     TANPA ekspansi implisit superadmin) — kanonik dengan query ekspor backend
     `where role = 'pelamar' or roles::text like '%"pelamar"%'`, sehingga jumlah
     baris UI = jumlah baris Excel. Pengguna hybrid pelamar+staf tetap tampil. */
  function isPelamarAccount(u){
    if(u.role === 'pelamar') return true;
    return Array.isArray(u.roles) && u.roles.indexOf('pelamar') !== -1;
  }
  return DB.users.filter(function(u){ return isPelamarAccount(u); }).map(function(u){
    var p = DB.profiles[u.id] || {};
    var b = biodataReq(p);
    var pend = normalizePendidikan(p.pendidikan);
    var pendLast = pend.length ? pend[pend.length - 1] : null;
    var peng = Array.isArray(p.pengalaman) ? p.pengalaman : [];
    var docs = DB.files[u.id] || {};
    /* v2.1.0: kelengkapan dihitung dari 5 kategori resmi saja */
    var docKeys = DOC_TYPES.filter(function(t){ return docs[t.key]; }).map(function(t){ return t.key; });
    var lams = DB.lamaran.filter(function(l){ return l.pelamarId === u.id; });
    var lUtama = lams.length ? lams[lams.length - 1] : null;
    var loPp = lUtama ? lowonganOf(lUtama) : null;
    /* v1.9.0 UBAC: unit/penempatan dari relasi lamaran → lowongan */
    return { u:u, p:p, biodataOk:b.ok, biodataMissing:b.missing, pend:pend, pendLast:pendLast,
      peng:peng, docs:docs, docKeys:docKeys, docCount:docKeys.length, lams:lams,
      unit: loPp ? (loPp.unit || '') : (lams.length ? '' : null),
      updatedAt:p.updatedAt || null };
  });
}
function ppApplyFilters(rows){
  var q = (window._ppQ || '').trim().toLowerCase();
  var fPendSt = window._ppPendSt || '', fYear = window._ppYear || '', fSort = window._ppSort || 'nama-asc';
  /* v1.9.0 UBAC: filter unit/penempatan */
  var fUnit = window._ppUnit || '';
  var out = rows.filter(function(r){
    if(q){
      var hay = ((r.u.name||'') + ' ' + (r.p.nik||'') + ' ' + (r.u.email||'') + ' ' + (r.p.phone||'')).toLowerCase();
      if(hay.indexOf(q) === -1) return false;
    }
    if(fUnit && r.unit !== fUnit) return false;
    /* v1.7.3: filter IPK pendidikan terakhir — memenuhi (≥ 3,00) / di bawah 3,00 atau belum diisi */
    if(fPendSt){
      var ipkV = (r.pendLast && typeof r.pendLast.ipk === 'number') ? r.pendLast.ipk : null;
      if(fPendSt === 'ok' && !(ipkV !== null && ipkV >= 3)) return false;
      if(fPendSt === 'kurang' && !(ipkV === null || ipkV < 3)) return false;
    }
    /* filter periode pendaftaran: tahun registrasi akun (dari data aktual) */
    if(fYear){
      var y = r.u.createdAt ? new Date(r.u.createdAt).getFullYear() : null;
      if(String(y) !== fYear) return false;
    }
    return true;
  });
  out.sort(function(a, b){
    if(fSort === 'nama-desc') return String(b.u.name||'').localeCompare(String(a.u.name||''), 'id');
    if(fSort === 'reg-asc') return (a.u.createdAt||0) - (b.u.createdAt||0);
    if(fSort === 'reg-desc') return (b.u.createdAt||0) - (a.u.createdAt||0);
    return String(a.u.name||'').localeCompare(String(b.u.name||''), 'id');
  });
  return out;
}
/* v1.7.3: badge IPK pendidikan terakhir — pengganti badge Lulus/Sedang Menempuh.
   Hijau = memenuhi persyaratan (≥ 3,00), kuning = di bawah 3,00, abu = belum diisi. */
function ppPendStBadge(pendLast){
  if(!pendLast || typeof pendLast.ipk !== 'number') return '<span class="badge b-gray">IPK belum diisi</span>';
  return pendLast.ipk >= 3
    ? '<span class="badge b-ok">IPK ' + (Math.round(pendLast.ipk*100)/100).toFixed(2).replace('.', ',') + '</span>'
    : '<span class="badge b-warn">IPK ' + (Math.round(pendLast.ipk*100)/100).toFixed(2).replace('.', ',') + '</span>';
}
function ppUpdateHistory(uid_){
  var list = DB.audit.filter(function(a){ return a.userId === uid_ && PP_AUDIT_ACTIONS.indexOf(a.action) !== -1; })
    .slice().sort(function(a,b){ return (b.ts||0) - (a.ts||0); }).slice(0, 15);
  if(!list.length) return '<span class="muted">Belum ada riwayat pembaruan yang tercatat.</span>';
  return '<div class="pp-history">' + list.map(function(a, i){
    return '<div class="pp-hrow">' +
      '<div class="pp-hdot' + (i === 0 ? ' first' : '') + '"></div>' +
      '<div style="flex:1"><b>' + esc(PP_AUDIT_LABEL[a.action] || a.action) + '</b>' +
      '<div class="tiny muted">' + esc(a.detail || '') + '</div></div>' +
      '<div class="tiny muted td-nowrap" title="' + esc(fmtDT(a.ts)) + '">' + esc(fmtDT(a.ts)) + '<div class="tiny" style="text-align:right">' + esc(timeAgo(a.ts)) + '</div></div>' +
      '</div>';
  }).join('') + '</div>';
}
function profilPelamarView(){
  var semua = ppJoinRows();
  var rows = ppApplyFilters(semua);
  var lengkap = semua.filter(function(r){ return r.biodataOk; }).length;
  var proses = semua.filter(function(r){ return r.pendLast && typeof r.pendLast.ipk === 'number' && r.pendLast.ipk >= 3; }).length;
  var totalDocs = semua.reduce(function(a, r){ return a + r.docCount; }, 0);
  /* tahun pendaftaran dari data aktual (filter periode pendaftaran) */
  var years = {};
  semua.forEach(function(r){ if(r.u.createdAt) years[new Date(r.u.createdAt).getFullYear()] = 1; });
  var yearList = Object.keys(years).sort().reverse();
  var html = pageHead('Profil Pelamar', 'Pusat pemantauan seluruh biodata pelamar sirek — data lengkap langsung dari database pusat (Neon): identitas, kontak, pendidikan, pekerjaan, foto, dokumen, dan riwayat pembaruan profil.');
  html += '<div class="g4 mb-24">' +
    statCard('pp-a', semua.length, 'Total Pelamar', 'users', 'si-teal', '') +
    statCard('pp-b', lengkap, 'Biodata Lengkap', 'usercheck', 'si-em', '') +
    statCard('pp-c', proses, 'IPK Memenuhi (≥ 3,00)', 'book', 'si-info', '') +
    statCard('pp-d', totalDocs, 'Dokumen Terunggah', 'folder', 'si-purple', '') +
  '</div>';
  html += '<div class="card mb-16"><div class="card-b">' +
    '<div class="row wrap" style="gap:8px">' +
    '<input class="input" id="pp-search" placeholder="Cari nama / NIK / email / No. HP…" style="flex:1;min-width:200px" value="' + esc(window._ppQ||'') + '">' +
    '<select class="select" id="pp-f-pend" style="width:auto"><option value="">IPK: Semua</option>' +
      '<option value="ok"' + ((window._ppPendSt||'') === 'ok' ? ' selected' : '') + '>IPK ≥ 3,00 (Memenuhi)</option>' +
      '<option value="kurang"' + ((window._ppPendSt||'') === 'kurang' ? ' selected' : '') + '>IPK &lt; 3,00 / Belum Diisi</option></select>' +
    '<select class="select" id="pp-f-per" style="width:auto"><option value="">Periode Pendaftaran: Semua</option>' +
      yearList.map(function(y){ return '<option value="' + y + '"' + ((window._ppYear||'') === y ? ' selected' : '') + '>Tahun ' + y + '</option>'; }).join('') + '</select>' +
    /* v1.9.0 UBAC: filter unit/penempatan */
    '<select class="select" id="pp-unit" style="width:auto"><option value="">Semua Unit</option>' + distinctUnits().map(function(u){ return '<option value="' + esc(u) + '"' + ((window._ppUnit||'') === u ? ' selected' : '') + '>' + esc(u) + '</option>'; }).join('') + '</select>' +
    '<select class="select" id="pp-sort" style="width:auto"><option value="nama-asc"' + ((window._ppSort||'nama-asc') === 'nama-asc' ? ' selected' : '') + '>Nama A–Z</option><option value="nama-desc"' + ((window._ppSort||'') === 'nama-desc' ? ' selected' : '') + '>Nama Z–A</option><option value="reg-desc"' + ((window._ppSort||'') === 'reg-desc' ? ' selected' : '') + '>Pendaftaran Terbaru</option><option value="reg-asc"' + ((window._ppSort||'') === 'reg-asc' ? ' selected' : '') + '>Pendaftaran Terlama</option></select>' +
    '<div class="row wrap" style="gap:6px">' + DT.toolbar('profil', { import: false }) +
    '<button class="btn btn-pri" data-action="export-profil-pelamar" id="btn-export-profil">' + I('download') + ' Ekspor Excel</button>' +
    '<button class="btn btn-ghost" data-action="pp-reset" title="Bersihkan filter">' + I('x') + ' Reset</button>' +
    '</div></div></div>';
  html += '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr>' +
    '<th>Pelamar</th><th>NIK</th><th>Tempat, Tgl Lahir</th><th>L/P</th><th>Alamat</th><th>No. HP/WA</th><th>Email</th>' +
    '<th>Pendidikan Terakhir</th><th>Jurusan</th><th>Institusi</th><th>IPK</th><th>Pekerjaan Terakhir</th>' +
    '<th>Dokumen</th><th>Registrasi</th><th>Pembaruan Profil</th><th>Biodata</th><th>Unit/Penempatan</th><th></th>' +
    '</tr></thead><tbody>' +
    (rows.length ? rows.map(function(r, i){
      var upd = r.updatedAt ? fmtDT(r.updatedAt) : '—';
      return '<tr>' +
        '<td><div class="row" style="gap:10px">' + avatarHTML(r.u, 'width:36px;height:36px') + '<div><b class="semi">' + esc(r.u.name) + '</b><div class="tiny muted">' + esc(r.u.id) + '</div></div></div></td>' +
        '<td class="mono tiny">' + esc(r.p.nik || '—') + '</td>' +
        '<td class="small">' + esc(r.p.tempatLahir || '—') + ', ' + fmtDate(r.p.tglLahir ? r.p.tglLahir + 'T00:00:00+08:00' : null) + '</td>' +
        '<td class="small">' + esc(r.p.gender === 'L' ? 'L' : r.p.gender === 'P' ? 'P' : '—') + '</td>' +
        '<td class="small" style="max-width:220px">' + esc(r.p.alamat || '—') + '</td>' +
        '<td class="small td-nowrap">' + esc(r.p.phone || '—') + '</td>' +
        '<td class="small">' + esc(r.u.email || '—') + '</td>' +
        '<td class="small">' + esc(r.pendLast ? r.pendLast.jenjang : '—') + '</td>' +
        '<td class="small">' + esc(r.pendLast ? r.pendLast.jurusan || '—' : '—') + '</td>' +
        '<td class="small">' + esc(r.pendLast ? r.pendLast.institusi : '—') + '</td>' +
        '<td>' + ppPendStBadge(r.pendLast) + '</td>' +
        '<td class="small" style="max-width:180px">' + esc(r.peng.length ? (r.peng[r.peng.length-1].pos + ' — ' + r.peng[r.peng.length-1].inst) : '—') + '</td>' +
        '<td class="small td-nowrap">' + r.docCount + ' / ' + DOC_TYPES.length + '</td>' +
        '<td class="small td-nowrap">' + fmtDate(r.u.createdAt) + '</td>' +
        '<td class="small td-nowrap">' + esc(upd) + '</td>' +
        '<td>' + (r.biodataOk ? '<span class="badge b-ok">Lengkap</span>' : '<span class="badge b-warn">Kurang</span>') + '</td>' +
        '<td>' + (r.unit === null ? '<span class="tiny muted">—</span>' : unitBadge(r.unit)) + '</td>' +
        '<td><button class="btn btn-out btn-sm" data-action="pp-detail" data-id="' + r.u.id + '">' + I('eye') + ' Detail</button></td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="18">' + emptyState('search','Tidak ada data','Tidak ada pelamar yang cocok dengan pencarian/filter saat ini.','') + '</td></tr>') +
    '</tbody></table></div><div class="card-b small muted">' + rows.length + ' dari ' + semua.length + ' pelamar ditampilkan · data langsung dari database pusat.</div></div>';
  return html;
}
/* Detail profil pelamar — seluruh biodata yang tersimpan + dokumen +
   riwayat pembaruan profil (dari audit log). Hanya superadmin. */
function ppOpenDetail(id){
  if(!userHasRole(me(), 'superadmin')){ toast('Hanya Superadmin yang dapat membuka detail profil pelamar.', 'err'); return; }
  var u = DB.users.find(function(x){ return x.id === id; });
  if(!u){ toast('Pelamar tidak ditemukan.', 'err'); return; }
  var p = DB.profiles[id] || {};
  var pend = normalizePendidikan(p.pendidikan);
  var peng = Array.isArray(p.pengalaman) ? p.pengalaman : [];
  var org = Array.isArray(p.org) ? p.org : [];
  var lams = DB.lamaran.filter(function(l){ return l.pelamarId === id; }).slice().sort(function(a,b){ return (a.createdAt||0) - (b.createdAt||0); });
  var g = function(v){ return esc(v === null || v === undefined ? '' : String(v)); };
  var foto = u.foto
    ? '<div class="pl-foto-wrap" data-action="pp-foto-zoom" data-id="' + id + '" title="Klik untuk memperbesar"><img src="' + esc(u.foto) + '" alt="Foto ' + esc(u.name) + '" class="pl-foto"></div>'
    : '<div class="pl-foto-wrap"><div class="avatar" style="width:96px;height:96px;font-size:1.6rem">' + initials(u.name) + '</div><div class="tiny muted mt-4">Belum ada foto profil</div></div>';
  var pendHTML = pend.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Jenjang</th><th>Institusi</th><th>Jurusan</th><th>Tahun</th><th>IPK</th></tr></thead><tbody>' +
    pend.map(function(r){ return '<tr><td>' + esc(r.jenjang||'-') + '</td><td>' + esc(r.institusi||'-') + '</td><td>' + esc(r.jurusan||'-') + '</td><td>' + esc(r.tahun||'-') + '</td><td>' + (typeof r.ipk === 'number' ? '<span class="badge ' + (r.ipk >= 3 ? 'b-ok' : 'b-warn') + '">' + (Math.round(r.ipk*100)/100).toFixed(2).replace('.', ',') + '</span>' : '<span class="badge b-gray">belum diisi</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>'
    : '<span class="muted">Belum ada riwayat pendidikan.</span>';
  var kerjaHTML = (peng.length || org.length) ?
    (peng.length ? plKV(peng.map(function(r){ return ['Pengalaman', esc(r.pos) + ' — ' + esc(r.inst) + ' (' + esc(r.tahun||'-') + ')']; })) : '') +
    (org.length ? plKV(org.map(function(r){ return ['Organisasi', esc(r.nama) + ' — ' + esc(r.pos) + ' (' + esc(r.tahun||'-') + ')']; })) : '')
    : '<span class="muted">Belum ada data pekerjaan/organisasi.</span>';
  var docsHTML = saDocsHTML(id);
  var riwayatHTML = lams.length ? lams.map(function(l){
    var lo = lowonganOf(l);
    var bs = l.berkas && l.berkas.status;
    return '<div class="between wrap mb-8" style="gap:8px"><div><b>' + esc(lo ? lo.jabatan : '-') + '</b> <span class="mono tiny muted">' + l.id + '</span>' +
      (lo ? ' ' + jalurBadge(lo.jalur) : '') + '<div class="tiny muted">Diajukan ' + fmtDT(l.createdAt) + ' · Tahap: ' + (STAGES.find(function(s){ return s.key === l.stage; }) || {}).label + '</div></div>' +
      badge(bs || 'menunggu') + '</div>';
  }).join('') : '<span class="muted">Belum ada pengajuan lamaran.</span>';
  openModal({ title:'Profil Pelamar', wide:true,
    body:
      '<div class="row" style="gap:16px;align-items:flex-start;margin-bottom:16px">' + foto +
      '<div><h3 class="h-font">' + esc(u.name) + '</h3><div class="small muted">' + esc(u.email) + '</div>' +
      '<div class="row wrap mt-4" style="gap:6px">' + userRoleBadges(u) + (u.active ? '<span class="badge b-ok">Aktif</span>' : '<span class="badge b-dan">Nonaktif</span>') +
      (biodataReq(p).ok ? '<span class="badge b-teal">Biodata Lengkap</span>' : '<span class="badge b-warn">Biodata Kurang: ' + esc(biodataReq(p).missing.join(', ')) + '</span>') + '</div></div></div>' +
      '<h4 class="h-font mt-16 mb-8">' + I('idcard') + ' Identitas Kependudukan</h4>' +
      plKV([['Nama Lengkap', esc(u.name)], ['NIK', g(p.nik)], ['Tempat Lahir', g(p.tempatLahir)], ['Tanggal Lahir', fmtDate(p.tglLahir ? p.tglLahir + 'T00:00:00+08:00' : null)],
        ['Jenis Kelamin', p.gender === 'L' ? 'Laki-laki' : p.gender === 'P' ? 'Perempuan' : ''], ['Agama', g(p.agama)], ['Status Pernikahan', g(p.statusNikah)],
        ['Tinggi / Berat', (p.tinggi ? p.tinggi + ' cm' : '—') + ' / ' + (p.berat ? p.berat + ' kg' : '—')]]) +
      '<h4 class="h-font mt-16 mb-8">' + I('phone') + ' Kontak Aktif</h4>' +
      plKV([['No. HP / WhatsApp', g(p.phone)], ['Email Aktif', g(u.email)]]) +
      '<h4 class="h-font mt-16 mb-8">' + I('pin') + ' Alamat Lengkap</h4>' +
      plKV([['Alamat KTP', g(p.alamat)], ['Alamat Domisili', g(p.domisili)]]) +
      '<h4 class="h-font mt-16 mb-8">' + I('book') + ' Pendidikan Terakhir & Riwayat</h4>' + pendHTML +
      '<h4 class="h-font mt-16 mb-8">' + I('brief') + ' Pekerjaan & Organisasi</h4>' + kerjaHTML +
      '<h4 class="h-font mt-16 mb-8">' + I('folder') + ' Dokumen Persyaratan (' + DOC_TYPES.filter(function(t){ return (DB.files[id]||{})[t.key]; }).length + ' dari ' + DOC_TYPES.length + ' terunggah)</h4>' +
      '<div class="small muted mb-8">Dokumen hanya dapat dilihat/diunduh melalui hak akses aplikasi (Superadmin/staf berwenang).</div>' + docsHTML +
      '<h4 class="h-font mt-16 mb-8">' + I('lock') + ' Informasi Akun</h4>' +
      plKV([['ID Akun', g(u.id)], ['Email', g(u.email)], ['Role', userRoles(u).map(function(r){ return ROLES[r] ? ROLES[r].label : r; }).join(', ')],
        ['Status Akun', u.active ? 'Aktif' : 'Nonaktif'], ['Tanggal Pendaftaran', fmtDT(u.createdAt)],
        ['Pembaruan Profil Terakhir', p.updatedAt ? fmtDT(p.updatedAt) : 'Belum pernah diperbarui setelah registrasi']]) +
      '<h4 class="h-font mt-16 mb-8">' + I('activity') + ' Riwayat Pembaruan Profil</h4>' + ppUpdateHistory(id) +
      '<h4 class="h-font mt-16 mb-8">' + I('send') + ' Riwayat Pengajuan Lamaran</h4>' + riwayatHTML,
    footer:'<div class="modal-f"><button class="btn btn-ghost" data-action="modal-close">Tutup</button></div>' });
}
/* Ekspor Excel Profil Pelamar — endpoint khusus (hanya role superadmin di server) */
function ppExportXlsx(){
  /* v2.2.0 FIX (endpoint mati): fetch('api/profil-pelamar') tidak ada lagi di
     arsitektur GitHub Pages + Supabase. Ekspor kini dibangun sisi klien dari
     baris terfilter yang sama dengan tabel (registry DTUI 'profil'). */
  DTUI.onExport('profil', 'xlsx');
}


/* ---------- v1.9.9: MONITOR DOKUMEN (Superadmin) ----------
   Kondisi seluruh dokumen pelamar di penyimpanan pusat via GET /api/doc-audit:
   Normal / Perlu Pemeriksaan / File Tidak Ditemukan / Gagal Diakses /
   Metadata Bermasalah + daftar arsip recycle-bin yang dapat dipulihkan.
   Aksi: Pemeriksaan Ulang (recheck), Perbaiki Ukuran (fix-size),
   Bersihkan Duplikat (dedupe), Pulihkan dari Arsip (restore). */
var _docMon = null;
function docMonitorView(){
  if(!canDo(['superadmin'])) return '<div class="card">' + emptyState('lock','Khusus Superadmin','','') + '</div>';
  var d = _docMon;
  var head = pageHead('Monitor Dokumen',
    'Kondisi penyimpanan dokumen pelamar di <b>server pusat</b> (tabel files — dataURL base64 + checksum SHA-256). Status sesuai kondisi nyata yang terverifikasi; kegagalan preview karena jaringan/autentikasi <b>tidak</b> dicatat sebagai dokumen hilang.') +
    '<div class="between wrap mb-16"><span class="tiny muted">' + (d ? 'Terakhir dipindai: ' + esc(fmtDT(d.scannedAt)) : 'Memuat kondisi dokumen…') + '</span>' +
    '<div class="row" style="gap:8px">' + DT.toolbar('dokumen', { import: false }) +
    '<button class="btn btn-out btn-sm" data-action="docmon-verify" title="Hitung ulang SHA-256 seluruh berkas berisi; checksum kosong di-backfill; tidak cocok = CORRUPTED">' + I('shield') + ' Verifikasi Integritas</button>' +
    '<button class="btn btn-out btn-sm" data-action="docmon-scan">' + I('refresh') + ' Segarkan</button></div></div>';
  if(!d){ setTimeout(function(){ docMonScan(true); }, 0); return head + '<div class="card"><div class="doc-loading"><div class="doc-spin"></div><div class="small muted mt-8">Memindai dokumen…</div></div></div>'; }
  var sum = d.summary || {};
  var cat = function(n, lb, cls){ return '<div class="stat-card ' + cls + '"><div class="sc-num">' + n + '</div><div class="sc-lb">' + lb + '</div></div>'; };
  var html = head + '<div class="g4 mb-16">' +
    cat(sum.normal || 0, 'Normal', 'si-teal') +
    cat(sum.perluPeriksa || 0, 'Perlu Pemeriksaan', 'si-em') +
    cat(sum.fileTidakAda || 0, 'File Tidak Ditemukan', 'si-dan') +
    cat(sum.gagalDiakses || 0, 'Gagal Diakses', 'si-info') +
    cat(sum.metadataBermasalah || 0, 'Metadata Bermasalah', 'si-purple') +
    '</div>';
  /* v1.10.2: STATUS 7-TINGKAT — klasifikasi permanen dokumen (bukan kegagalan
     jaringan): AVAILABLE/CORRUPTED/PENDING/UPLOAD_FAILED/RECOVERY_REQUIRED/
     MISSING/RECOVERED, turunan scan server (magic bytes + checksum + recycle). */
  var s7 = d.summary7 || {};
  var stChip = function(n, lb, cls, hint){
    return '<div class="card" style="padding:10px 14px;border-left:4px solid ' + cls + '" title="' + (hint || '') + '"><b class="h-font">' + (n || 0) + '</b> <span class="small muted">' + lb + '</span></div>';
  };
  html += '<div class="g4 mb-16">' +
    stChip(s7.AVAILABLE, 'AVAILABLE — isi ada, terverifikasi', '#0f766e', 'Isi ada; signature JPG/PNG/PDF sah; checksum cocok atau belum dicatat.') +
    stChip(s7.CORRUPTED, 'CORRUPTED — isi rusak', '#b91c1c', 'Isi ada tetapi signature tidak dikenal atau checksum SHA-256 tidak cocok.') +
    stChip(s7.PENDING, 'PENDING — belum selesai', '#b45309', 'Metadata tanpa isi, usia ≤ 1 jam — proses penyimpanan mungkin masih berjalan.') +
    stChip(s7.UPLOAD_FAILED, 'UPLOAD_FAILED — isi tak pernah sampai', '#b45309', 'Metadata tanpa isi, usia ≤ 24 jam — push isi gagal/tidak pernah dieksekusi.') +
    stChip(s7.RECOVERY_REQUIRED, 'RECOVERY_REQUIRED — ada kandidat arsip', '#7c3aed', 'Metadata tanpa isi > 24 jam; kandidat pemulihan tersedia di recycle-bin.') +
    stChip(s7.MISSING, 'MISSING — hilang, perlu unggah ulang', '#b91c1c', 'Metadata tanpa isi > 24 jam tanpa kandidat arsip — satu-satunya jalur: unggah ulang pemilik.') +
    stChip(s7.RECOVERED, 'RECOVERED — berhasil dipulihkan', '#0f766e', 'Isi kini tersedia dan tercatat dipulihkan via DOC_RESTORE.') +
    '</div>';
  html += '<div class="callout ' + ((sum.fileTidakAda || 0) + (sum.gagalDiakses || 0) + (sum.metadataBermasalah || 0) > 0 ? 'warn' : 'info') + ' mb-16">' + I('info') + '<div>' +
    'Total berkas tercatat: <b>' + (sum.total || 0) + '</b> · dapat dipulihkan dari arsip: <b>' + (sum.dapatDipulihkan || 0) + '</b>. ' +
    'Isi dokumen disimpan di database pusat (kolom files.data); baris "File Tidak Ditemukan" berarti metadata ada tetapi isinya tidak — pulihkan dari arsip bila tersedia, atau minta pemilik akun mengunggah ulang hanya berkas yang benar-benar hilang.</div></div>';
  /* ---- v1.10.0: kondisi TEMPLATE DOKUMEN — kini ARSIP (v2.1.0) ----
     Alur template panitia dihapus dari standar 5 kategori; baris historis
     tetap dipantau di sini sebagai arsip (read-only, tanpa aksi unggah). */
  var tplD = d.templates || { summary: { total: 0, normal: 0, fileTidakAda: 0, perluPeriksa: 0 }, items: [] };
  html += '<div class="card mb-16"><div class="card-h"><h3 class="h-font">Arsip Template Dokumen (alur lama)</h3><span class="tiny muted">' +
    tplD.summary.total + ' baris historis · ' + tplD.summary.normal + ' berkas tersedia · ' + tplD.summary.fileTidakAda + ' kosong di pusat</span></div><div class="card-b">' +
    (tplD.items.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Kunci</th><th>Nama Berkas</th><th>Format</th><th>Ukuran</th><th>Penyimpanan</th><th>Diunggah</th><th>Keterangan</th><th></th></tr></thead><tbody>' +
      tplD.items.map(function(x){
        return '<tr><td><span class="badge b-gray">' + esc(x.key) + '</span></td><td>' + esc(x.name) + '</td><td class="tiny">' + esc(x.mime) + '</td>' +
          '<td class="tiny">' + (x.bytes ? (x.bytes / 1024).toFixed(0) + ' KB' : '-') + '</td>' +
          '<td>' + (x.hasData ? '<span class="badge b-ok">Isi ada</span>' : '<span class="badge b-dan">Isi hilang</span>') + '</td>' +
          '<td class="tiny muted">' + (x.uploadedAt ? esc(fmtDT(x.uploadedAt)) : '-') + '</td>' +
          '<td style="max-width:260px" class="tiny muted">' + esc((x.issues || []).join('; ') || '-') + '</td>' +
          '<td><span class="badge b-gray">Arsip — tidak dipakai standar 5 kategori</span></td></tr>';
      }).join('') + '</tbody></table></div>'
    : '<div class="small muted">Tidak ada template historis.</div>') +
    '</div></div>';
  /* ---- tabel arsip yang dapat dipulihkan ---- */
  if((d.recycle || []).length){
    html += '<div class="card mb-16"><div class="card-h"><h3 class="h-font">Arsip Dapat Dipulihkan (Recycle-Bin)</h3><span class="tiny muted">Isi terselamatkan otomatis sebelum baris dihapus</span></div><div class="card-b"><div class="table-wrap"><table class="tbl"><thead><tr><th>ID Arsip</th><th>Pemilik</th><th>Jenis</th><th>Nama Berkas</th><th>Diarsipkan</th><th></th></tr></thead><tbody>' +
      d.recycle.map(function(r){
        var own = (DB.users.find(function(u){ return u.id === r.userId; }) || {}).name || r.userId;
        return '<tr><td class="mono">' + r.id + '</td><td>' + esc(own) + '</td><td><span class="badge b-gray">' + esc(r.key) + '</span></td><td>' + esc(r.name) + '</td><td class="tiny muted">' + esc(fmtDT(r.recycledAt)) + '</td>' +
          '<td><button class="btn btn-pri btn-sm" data-action="docmon-restore" data-id="' + r.id + '">' + I('upload') + ' Pulihkan</button></td></tr>';
      }).join('') + '</tbody></table></div></div></div>';
  }
  /* ---- tabel dokumen bermasalah ---- */
  var probs = (d.items || []).filter(function(x){ return x.category !== 'NORMAL'; });
  html += '<div class="card"><div class="card-h"><h3 class="h-font">Dokumen Perlu Perhatian</h3><span class="tiny muted">' + probs.length + ' dari ' + (d.items || []).length + ' berkas</span></div><div class="card-b">';
  if(!probs.length){
    html += emptyState('checkc','Semua dokumen normal','Tidak ada dokumen yang perlu diperiksa saat ini.','');
  } else {
    html += '<div class="table-wrap"><table class="tbl"><thead><tr><th>Pelamar</th><th>No. Registrasi</th><th>Jenis</th><th>Nama Berkas</th><th>Format</th><th>Ukuran</th><th>Penyimpanan</th><th>Preview</th><th>Diunggah</th><th>Keterangan</th><th></th></tr></thead><tbody>' +
      probs.map(function(x){
        var own = (DB.users.find(function(u){ return u.id === x.userId; }) || {}).name || x.userId;
        var catB = { NORMAL:'b-ok', PERLU_PERIKSA:'b-dan', FILE_TIDAK_ADA:'b-dan', GAGAL_DIAKSES:'b-info', METADATA_BERMASALAH:'b-gray' }[x.category] || 'b-gray';
        var catLb = { NORMAL:'Normal', PERLU_PERIKSA:'Perlu Periksa', FILE_TIDAK_ADA:'File Tidak Ada', GAGAL_DIAKSES:'Gagal Diakses', METADATA_BERMASALAH:'Metadata' }[x.category] || x.category;
        /* v1.10.2: status 7-tingkat + bukti checksum */
        var stB = { AVAILABLE:'b-ok', RECOVERED:'b-ok', CORRUPTED:'b-dan', MISSING:'b-dan', UPLOAD_FAILED:'b-warn', PENDING:'b-warn', RECOVERY_REQUIRED:'b-purple' }[x.status] || 'b-gray';
        var stLb = { AVAILABLE:'AVAILABLE', RECOVERED:'RECOVERED', CORRUPTED:'CORRUPTED', MISSING:'MISSING', UPLOAD_FAILED:'UPLOAD_FAILED', PENDING:'PENDING', RECOVERY_REQUIRED:'RECOVERY_REQUIRED' }[x.status] || (x.status || '-');
        var ckLb = (x.checksumOk === false) ? '<span class="badge b-dan">Checksum ✗</span> ' : (x.checksum ? '<span class="badge b-ok">Checksum ✓</span> ' : '<span class="badge b-gray">Checksum belum dicatat</span> ');
        var issHtml = (x.issues || []).join('; ') || '-';
        if(x.restoredAt) issHtml = 'Dipulihkan ' + esc(fmtDT(x.restoredAt)) + ' — ' + issHtml;
        return '<tr><td>' + esc(own) + '</td><td class="mono tiny">' + esc(x.nomorRegistrasi || '-') + '</td>' +
          '<td><span class="badge b-gray">' + esc(x.key) + '</span></td><td>' + esc(x.name) + '</td><td class="tiny">' + esc(x.mime) + '</td>' +
          '<td class="tiny">' + (x.bytes ? (x.bytes / 1024).toFixed(0) + ' KB' : '-') + '</td>' +
          '<td>' + (x.hasData ? '<span class="badge b-ok">Isi ada</span>' : '<span class="badge b-dan">Isi hilang</span>') + '</td>' +
          '<td><span class="badge ' + stB + '">' + esc(stLb) + '</span><div class="tiny muted mt-4">' + esc(catLb) + '</div></td>' +
          '<td class="tiny muted">' + (x.uploadedAt ? esc(fmtDT(x.uploadedAt)) : '-') + '</td>' +
          '<td style="max-width:280px" class="tiny muted">' + ckLb + esc(issHtml) + '</td>' +
          '<td><div class="td-actions">' +
          '<button class="btn btn-out btn-sm" data-action="docmon-recheck" data-id="' + x.id + '" title="Pemeriksaan ulang">' + I('refresh') + '</button>' +
          (x.hasData && x.bytes && x.size && Math.abs(x.bytes - x.size) > 256 ? '<button class="btn btn-out btn-sm" data-action="docmon-fixsize" data-id="' + x.id + '" title="Perbaiki metadata ukuran">' + I('save') + '</button>' : '') +
          (x.dupe ? '<button class="btn btn-out-dan btn-sm" data-action="docmon-dedupe" data-user="' + esc(x.userId) + '" data-key="' + esc(x.key) + '" title="Bersihkan duplikat tanpa isi">' + I('trash') + '</button>' : '') +
          '</div></td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  html += '</div></div>';
  return html;
}
function docMonScan(silent){
  if(!canDo(['superadmin'])) return Promise.resolve();
  return window.SirekSync.fetchAuthed('api/doc-audit', { cache: 'no-store' }).then(function(r){
    return r.json();
  }).then(function(j){
    if(j && j.ok){ _docMon = j; render(); }
    else if(!silent) toast((j && j.message) || 'Pemindaian dokumen gagal.', 'err');
  }).catch(function(e){
    if(!silent) toast('Pemindaian dokumen gagal: ' + String(e && e.message || e), 'err');
  });
}
function docMonAct(action, qs, btn, doneLb){
  if(btn){ btn.disabled = true; }
  return window.SirekSync.fetchAuthed('api/doc-audit?action=' + action + (qs ? '&' + qs : ''), { cache: 'no-store' }).then(function(r){
    return r.json().catch(function(){ return {}; }).then(function(j){ return { status: r.status, b: j }; });
  }).then(function(x){
    if(btn){ btn.disabled = false; if(doneLb) btn.innerHTML = doneLb; }
    if(x.status === 200 && x.b && x.b.ok){ return x.b; }
    throw new Error((x.b && x.b.message) || ('Gagal (' + x.status + ')'));
  });
}

/* ---------- Route registration ---------- */
registerRoute('#/admin/pengguna',   {fn:usersView, roles:['superadmin'], title:'Pengguna & Role'});
registerRoute('#/admin/dokumen',    {fn:docMonitorView, roles:['superadmin'], title:'Monitor Dokumen'});
registerRoute('#/admin/pelamar',    {fn:pelamarAdminView, roles:['superadmin'], title:'Kelola Data Pelamar'});
/* v1.7.0: PROFIL PELAMAR — hanya superadmin (route guard + endpoint backend) */
registerRoute('#/admin/profil-pelamar', {fn:profilPelamarView, roles:['superadmin'], title:'Profil Pelamar'});
registerRoute('#/admin/lowongan',   {fn:lowonganAdminView, roles:['superadmin'], title:'Kelola Lowongan'});
registerRoute('#/admin/pengaturan', {fn:settingsView, roles:['superadmin'], title:'Pengaturan'});
registerRoute('#/admin/distribusi', {fn:distribusiView, roles:['superadmin'], title:'Distribusi Berkas'});
registerRoute('#/admin/hasil',      {fn:adminHasilView, roles:['superadmin'], title:'Publikasi Hasil'});
registerRoute('#/audit',            {fn:auditView, roles:['kapdus','superadmin'], title:'Audit Log'});
