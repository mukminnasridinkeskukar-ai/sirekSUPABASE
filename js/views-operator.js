/* ================= SIREK Views: Operator Berkas ================= */

/* ---------- Operator: Dashboard ---------- */
function operatorDashboard(){
  var u = me();
  /* v1.9.0 UBAC: seluruh daftar dibatasi unit kewenangan (users.units ×
     lowongan.unit) — server menegakkan hal yang sama di /api/sql & /api/sync. */
  var L = staffVisibleLamaran();
  var menunggu = L.filter(function(l){ return l.stage === 'berkas' && l.berkas.status === 'menunggu'; });
  var sanggah = L.filter(function(l){ return l.sanggah.status === 'diajukan'; });
  var diterima = L.filter(function(l){ return l.berkas.status === 'diterima'; });
  var ditolak = L.filter(function(l){ return l.berkas.status === 'ditolak'; });
  var html = '<div class="hero-card mb-24"><div class="hc-eyebrow">Antrian Verifikasi Hari Ini</div>' +
    '<h2>Ada ' + menunggu.length + ' berkas menunggu keputusan</h2>' +
    '<p>Verifikasi kelengkapan & keabsahan dokumen standar. Keputusan ditolak otomatis membuka hak sanggah ' + DB.settings.sanggahDays + ' hari untuk pelamar.</p>' +
    '<div class="hc-actions"><button class="btn btn-white" data-nav="#/operator/verifikasi">' + I('clipcheck') + ' Buka Antrian Verifikasi</button>' +
    (sanggah.length ? '<button class="btn btn-white-out" data-nav="#/operator/sanggah">' + I('msg') + ' ' + sanggah.length + ' Sanggah Masuk</button>' : '') + '</div></div>';
  /* v1.9.0 UBAC: jumlah pelamar per unit kewenangan — kartu dapat diklik →
     pop-up daftar pelamar unit tersebut (profil singkat view-only, tanpa NIK) */
  html += unitStatCards('op', L, 'brief');
  html += '<div class="g4 mb-24">' +
    statCard('m1', menunggu.length, 'Menunggu Verifikasi', 'clipcheck', 'si-warn', '#/operator/verifikasi') +
    statCard('m2', diterima.length, 'Berkas Diterima', 'checkc', 'si-em', '#/operator/verifikasi') +
    statCard('m3', ditolak.length, 'Berkas Ditolak', 'xc', 'si-dan', '#/operator/verifikasi') +
    statCard('m4', sanggah.length, 'Sanggah Perlu Respon', 'msg', 'si-purple', '#/operator/sanggah') +
  '</div>';
  html += '<div class="card"><div class="card-h"><h3 class="h-font">Antrian Terbaru</h3><a class="small semi" href="#/operator/verifikasi">Semua</a></div>' +
    (menunggu.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Pelamar</th><th>Posisi</th><th>Kode & Unit/Penempatan</th><th>Dokumen</th><th></th></tr></thead><tbody>' +
      menunggu.slice(0,5).map(function(l){ return operatorRow(l); }).join('') + '</tbody></table></div>' :
      emptyState('checkc','Antrian kosong','Semua berkas telah diputuskan. Kerja bagus!','')) + '</div>';
  return html;
}

/* ---------- Operator: Verifikasi berkas ---------- */
function verifikasiView(){
  var tab = window._opTab || 'menunggu';
  var q = (window._opQ || '').toLowerCase();
  /* v1.9.0 UBAC: hanya pelamar unit kewenangan + filter unit */
  var fUnit = window._opUnit || '';
  var all = staffVisibleLamaran().filter(function(l){ return l.stage === 'berkas'; });
  var list = all.filter(function(l){
    if(tab === 'menunggu') return l.berkas.status === 'menunggu';
    if(tab === 'diterima') return l.berkas.status === 'diterima';
    if(tab === 'ditolak') return l.berkas.status === 'ditolak';
    return true;
  });
  if(fUnit){ list = list.filter(function(l){ return lowonganUnitOf(l) === fUnit; }); }
  if(q){ list = list.filter(function(l){ var u2 = DB.users.find(function(x){return x.id===l.pelamarId;}); var lo = lowonganOf(l);
    return (u2 && u2.name.toLowerCase().indexOf(q) !== -1) || l.id.toLowerCase().indexOf(q) !== -1 || (lo && lo.jabatan.toLowerCase().indexOf(q) !== -1); }); }
  var html = pageHead('Verifikasi Berkas', 'Periksa kelengkapan biodata & dokumen standar setiap pelamar sebelum mengambil keputusan.') +
    '<div class="between wrap mb-16"><div class="tabs" style="margin-bottom:0">' +
    [['menunggu','Menunggu'],['semua','Semua'],['diterima','Diterima'],['ditolak','Ditolak']].map(function(t){
      return '<button class="tab' + (tab === t[0] ? ' active' : '') + '" data-action="op-tab" data-t="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>' +
    /* v1.9.0 UBAC: filter unit/penempatan */
    unitFilterSelect('op-unit', fUnit) +
    /* v2.2.0: ekspor daftar berkas (tab + filter aktif) */
    DT.toolbar('verifikasi', { import: false }) +
    '<div style="min-width:220px;flex:1;max-width:320px"><div class="row" style="gap:0">' +
    '<span class="row" style="margin-left:1px;padding:0 12px 0 14px;background:var(--card);border:1.5px solid var(--border-2);border-right:none;border-radius:10px 0 0 10px;color:var(--muted)">' + I('search') + '</span>' +
    '<input class="input" id="op-search" placeholder="Cari pelamar / ID / posisi…" value="' + esc(window._opQ||'') + '" style="border-radius:0 10px 10px 0"></div></div></div>';
  if(!list.length){
    html += '<div class="card">' + emptyState('clipcheck','Tidak ada berkas pada tab ini','Antrian akan terisi otomatis saat pelamar mengajukan lamaran pada unit kewenangan Anda.','') + '</div>';
  } else {
    /* v1.9.2 KINERJA: pagination klien — render 15 baris/halaman */
    var pg = pageSlice(list, 'verif');
    html += '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Pelamar</th><th>Posisi</th><th>Kode & Unit/Penempatan</th><th>Dokumen</th><th>Status</th><th></th></tr></thead><tbody>' +
      pg.slice.map(function(l){ return operatorRow(l); }).join('') + '</tbody></table></div>' + pagerBar(pg, 'verif', 'berkas') + '</div>';
  }
  return html;
}
function operatorRow(l){
  var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
  var lo = lowonganOf(l);
  var files = DB.files[l.pelamarId] || {};
  /* v2.1.0: kelengkapan dihitung dari 5 kategori resmi (semuanya wajib) */
  var need = DOC_TYPES.filter(function(t){ return t.req; });
  var have = need.filter(function(t){ return files[t.key]; }).length;
  /* v1.9.0 UBAC: kolom Kode & Unit/Penempatan — identitas unit tampil pada
     seluruh tahapan (sumber = relasi lamaran → lowongan) */
  return '<tr><td class="mono">' + l.id + '</td><td><b>' + esc(u2 ? u2.name : '-') + '</b></td>' +
    '<td>' + esc(lo ? lo.jabatan : '-') + (lo ? '<div class="tiny muted mono">' + esc(lo.kode) + '</div>' : '') + '</td>' +
    '<td>' + unitBadge(lowonganUnitOf(l)) + '</td>' +
    '<td><div style="min-width:110px"><div class="prog thin"><div style="width:' + (need.length ? have/need.length*100 : 0) + '%"></div></div><span class="tiny muted">' + have + '/' + need.length + ' terunggah</span></div></td>' +
    '<td>' + badge(l.berkas.status) + '</td>' +
    '<td><div class="td-actions"><button class="btn btn-out btn-sm" data-action="open-review" data-id="' + l.id + '">' + I('eye') + ' Review</button></div></td></tr>';
}
/* ---------- v1.8.2: REVIEW BERKAS PELAMAR — HALAMAN ROUTE ----------
   AKAR PERBAIKAN alur kerja Verifikasi Berkas:
   Dulu Review berupa MODAL di atas halaman daftar, sementara aplikasi hanya
   punya SATU slot modal (modal-root). Membuka Preview Dokumen MENIMPA modal
   Review; ketika preview ditutup, modal Review ikut lenyap — pengguna
   terlempar ke Daftar Verifikasi dan seluruh pilihan status/catatan HILANG.
   KINI Review adalah halaman #/operator/review/<idLamaran>:
   - applicantId ada di URL (tahan refresh, bisa deep-link);
   - Preview Dokumen tetap modal NON-route di atas halaman → ditutup = tepat
     kembali ke halaman review yang sama (TIDAK pernah redirect ke daftar);
   - Draft verifikasi (status + catatan per berkas, catatan umum, keputusan)
     hidup di _reviewDrafts — TIDAK di-reset render() maupun tutup preview;
   - Aksi "Simpan & Selesaikan Verifikasi" menyimpan seluruh status berkas,
     catatan, dan keputusan akhir dalam SATU proses (batch) — guard
     double-submit (_reviewSaving) + loading state + notifikasi sukses +
     navigasi lanjutan (Kembali ke Daftar / Lanjut ke Pelamar Berikutnya).
   Hak akses: operator & superadmin (registerRoute + canDo); server menegakkan
   whitelist tulis lamaran untuk staf dan fail-closed untuk pelamar. */
var _reviewLamId = null;
var _reviewDrafts = {};      /* lamId → draft verifikasi */
var _reviewSaving = false;   /* guard double-submit */
var _reviewSavedFor = null;  /* lamId yang selesai diverifikasi → panel sukses */
var _reviewSavedDecision = '';
function openReview(lamId){ nav('#/operator/review/' + encodeURIComponent(lamId)); }
function reviewDraftOf(l){
  var lo = lowonganOf(l), files = DB.files[l.pelamarId] || {};
  if(!_reviewDrafts[l.id]){
    var docs = {};
    /* v2.1.0: slot verifikasi hanya untuk 5 kategori resmi. Jenis lama pada
       l.berkas.docs historis TIDAK diubah — tampil read-only di bagian arsip. */
    DOC_TYPES.forEach(function(t){
      var dd = (l.berkas.docs && l.berkas.docs[t.key]) || { status:'menunggu', note:null };
      docs[t.key] = { status: dd.status || 'menunggu', note: dd.note || '' };
    });
    _reviewDrafts[l.id] = {
      docs: docs,
      noteUmum: l.berkas.catatan || (l.berkas.status === 'menunggu' ? (l.berkas.note || '') : ''),
      decision: '', alasan: ''
    };
  }
  return _reviewDrafts[l.id];
}
function reviewNextId(){
  var list = DB.lamaran.filter(function(x){
    return x.stage === 'berkas' && x.berkas.status === 'menunggu' && x.id !== _reviewLamId;
  });
  list.sort(function(a,b){ return (a.createdAt||0) - (b.createdAt||0); });
  return list.length ? list[0].id : null;
}
function reviewDocRow(t, f, dd, lo, isReq){
  var isImg = f && /^image\//.test(f.type);
  var stOpts = [['menunggu','Menunggu'],['valid','Valid'],['perlu_perbaikan','Perlu Perbaikan']].map(function(s){
    return '<option value="' + s[0] + '"' + (dd.status === s[0] ? ' selected' : '') + '>' + s[1] + '</option>';
  }).join('');
  return '<div class="doc-item" style="padding:10px 12px">' +
    '<div class="doc-ico">' + I(isImg ? 'eye' : 'file') + '</div>' +
    '<div class="doc-info"><div class="doc-name">' + esc(t.label) + (isReq ? ' <span class="f-req">*</span>' : '') + '</div>' +
    '<div class="doc-meta">' + (f ? esc(f.name) + ' · ' + (f.size/1024).toFixed(0) + ' KB' : '<span style="color:var(--danger)">Tidak diunggah</span>') + '</div>' +
    (dd.note ? '<div class="doc-note">' + I('alert') + ' ' + esc(dd.note) + '</div>' : '') + '</div>' +
    (isImg && f ? (f.data ? '<img class="doc-thumb" src="' + esc(f.data) + '" data-action="view-doc-op" data-k="' + t.key + '">' : (f.id != null ? '<img class="doc-thumb" data-fid="' + esc(f.id) + '" data-at="' + esc(f.uploadedAt || '') + '" data-action="view-doc-op" data-k="' + t.key + '">' : '')) : '') +
    (f ? '<button class="btn btn-ghost btn-sm" data-action="view-doc-op" data-k="' + t.key + '" title="Pratinjau dokumen">' + I('eye') + ' Pratinjau</button>' : '') +
    '<div class="row" style="gap:6px"><select class="select" style="width:auto;padding:6px 30px 6px 10px;font-size:.78rem" data-doc-status="' + t.key + '" aria-label="Status ' + esc(t.label) + '">' + stOpts + '</select>' +
    '<input class="input" style="width:170px;padding:6px 10px;font-size:.78rem" placeholder="Catatan berkas…" data-doc-note="' + t.key + '" value="' + esc(dd.note||'') + '" aria-label="Catatan ' + esc(t.label) + '"></div></div>';
}
function reviewPageView(u, lamId){
  lamId = String(lamId || '').trim();
  var l = DB.lamaran.find(function(x){ return x.id === decodeURIComponent(lamId); });
  if(!l) return pageHead('Review Berkas Pelamar') + '<div class="card"><div class="card-b">' +
    emptyState('search','Lamaran tidak ditemukan','ID lamaran tidak tersedia — mungkin sudah dihapus atau alamat salah.',
      '<button class="btn btn-pri" data-nav="#/operator/verifikasi">Kembali ke Daftar Verifikasi Berkas</button>') + '</div></div>';
  _reviewLamId = l.id;
  var d = reviewDraftOf(l);
  var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
  var p = DB.profiles[l.pelamarId] || {};
  var lo = lowonganOf(l);
  var files = DB.files[l.pelamarId] || {};
  var isSaving = _reviewSaving;
  var finalized = _reviewSavedFor === l.id;
  var canDecide = l.berkas.status === 'menunggu' || l.berkas.status === 'ditolak';
  var decisionOpts = '<option value=""' + (!d.decision ? ' selected' : '') + '>— Pilih keputusan —</option>' +
    (canDecide ? '<option value="diterima"' + (d.decision === 'diterima' ? ' selected' : '') + '>Terima Berkas — lanjut Test Kompetensi</option>' +
    '<option value="ditolak"' + (d.decision === 'ditolak' ? ' selected' : '') + '>Tolak Berkas — buka hak sanggah</option>'
    : '<option value="diterima"' + (d.decision === 'diterima' ? ' selected' : '') + ' disabled>Terima Berkas (sudah diputuskan)</option>');
  var html = pageHead('Review Berkas Pelamar', 'Periksa seluruh dokumen, beri status & catatan, lalu selesaikan verifikasi dalam satu langkah.',
      '<button class="btn btn-out btn-sm" data-action="review-back">' + I('list') + ' Daftar Verifikasi Berkas</button>') +
    '<div class="card mb-16"><div class="card-b">' +
    '<div class="row wrap mb-16"><div class="avatar">' + initials(u2 ? u2.name : '-') + '</div>' +
    '<div class="flex-1"><b class="h-font">' + esc(u2 ? u2.name : '-') + '</b><div class="small muted mono">' + esc(u2 ? u2.email : '-') + ' · ' + esc(l.id) + '</div></div>' +
    '<div class="row wrap">' + jalurBadge(lo.jalur) + unitBadge(lo.unit || '') + badge(l.berkas.status) + '</div></div>' +
    '<div class="kv">' +
    '<div class="k">Posisi</div><div class="v">' + esc(lo.jabatan) + '</div>' +
    '<div class="k">Unit/Penempatan</div><div class="v">' + esc(lo.unit || '—') + '<div class="tiny muted mono">' + esc(lo.kode || '') + '</div></div>' +
    /* v1.9.0 UBAC: NIK EKSKLUSIF SUPERADMIN — tidak pernah ditampilkan ke
       Operator Berkas/Tim Penguji/Tim Wawancara (server juga tidak mengirim
       kolom nik ke browser staf; baris ini hanya render untuk superadmin). */
    (canDo(['superadmin']) ? '<div class="k">NIK</div><div class="v mono">' + esc(p.nik||'—') + '</div>' : '') +
    '<div class="k">TTL</div><div class="v">' + esc(p.tempatLahir||'—') + ', ' + fmtDate(p.tglLahir) + '</div>' +
    '<div class="k">Jenis Kelamin / Agama</div><div class="v">' + (p.gender === 'L' ? 'Laki-laki' : p.gender === 'P' ? 'Perempuan' : '—') + ' / ' + esc(p.agama||'—') + '</div>' +
    '<div class="k">Pendidikan</div><div class="v">' + ((p.pendidikan||[]).map(function(pd){ return pd.jenjang + ' ' + esc(pd.jurusan||'') + ' — ' + esc(pd.institusi||'') + ' (' + (pd.tahun||'-') + ')'; }).join('; ') || '—') + '</div>' +
    '<div class="k">Alamat</div><div class="v small">' + esc(p.alamat||'—') + '</div>' +
    '<div class="k">Kontak</div><div class="v">' + esc(p.phone||'—') + '</div>' +
    (p.pengalaman&&p.pengalaman.length ? '<div class="k">Pengalaman</div><div class="v small">' + p.pengalaman.map(function(g){ return esc(g.pos) + ' — ' + esc(g.inst||'') + ' (' + esc(g.tahun||'') + ')'; }).join('; ') + '</div>' : '') +
    '</div></div></div>' +
    (finalized ? '<div class="callout ok mb-16">' + I('checkc') + '<div><b>Verifikasi pelamar ini selesai disimpan.</b> Status berkas: <b>' +
      (_reviewSavedDecision === 'diterima' ? 'DITERIMA — lanjut Test Kompetensi' : 'DITOLAK — hak sanggah dibuka ' + DB.settings.sanggahDays + ' hari') +
      '.</b><div class="small muted mt-4">Seluruh status berkas & catatan sudah terkirim ke server pusat dan tercatat di jejak audit.</div>' +
      '<div class="row wrap mt-8">' +
      '<button class="btn btn-pri" data-action="review-back">' + I('list') + ' Kembali ke Daftar Verifikasi Berkas</button>' +
      (reviewNextId() ? '<button class="btn btn-out" data-action="review-next">' + I('arrowR') + ' Lanjut ke Pelamar Berikutnya (' + reviewNextId() + ')</button>' : '') +
      '</div></div></div>' : '') +
    '<h4 class="h-font mb-8">' + I('folder') + ' Kelengkapan & Status Dokumen</h4><div class="card mb-16"><div class="card-b">' +
    /* v2.1.0: hanya 5 kategori resmi — slot verifikasi aktif */
    DOC_TYPES.filter(function(t){ return t.req || files[t.key]; }).map(function(t){
      var f = files[t.key];
      var dd = d.docs[t.key] || { status:'menunggu', note:'' };
      if(!d.docs[t.key]) d.docs[t.key] = dd;
      return reviewDocRow(t, f, dd, lo, !!t.req);
    }).join('') +
    /* v2.1.0: arsip jenis lama — read-only (status + catatan historis tetap
       terlihat; tidak ada slot unggah/verifikasi untuk jenis lama) */
    (function(){
      var seen = {};
      var legacy = [];
      Object.keys(files || {}).forEach(function(k){ if(!docTypeOf(k) && !seen[k]){ seen[k] = 1; legacy.push(k); } });
      Object.keys((l.berkas.docs)||{}).forEach(function(k){ if(!docTypeOf(k) && !seen[k]){ seen[k] = 1; legacy.push(k); } });
      if(!legacy.length) return '';
      return '<div class="mt-12 pt-8" style="border-top:1px dashed var(--border)"><div class="small h-font mb-8">' + I('archive') + ' Arsip Jenis Lama (read-only)</div>' +
        legacy.map(function(k){
          var f = files[k] || null;
          var dd = (l.berkas.docs||{})[k] || {};
          var st = dd.status ? '<span class="badge ' + (dd.status === 'valid' ? 'b-ok' : dd.status === 'perlu_perbaikan' ? 'b-dan' : 'b-info') + '">' + esc(dd.status) + '</span>' : '<span class="badge b-gray">arsip</span>';
          return '<div class="doc-item" style="padding:10px 12px"><div class="doc-ico">' + I('file') + '</div>' +
            '<div class="doc-info"><div class="doc-name">' + esc(docLabelOf(k)) + '</div>' +
            '<div class="doc-meta">' + (f ? esc(f.name || '-') + ' · ' + ((f.size||0)/1024).toFixed(0) + ' KB' : 'Metadata verifikasi historis tanpa berkas') + '</div>' +
            (dd.note ? '<div class="doc-note">' + I('alert') + ' ' + esc(dd.note) + '</div>' : '') + '</div>' + st +
            (f ? '<button class="btn btn-ghost btn-sm" data-action="view-doc-op" data-k="' + k + '" title="Pratinjau arsip">' + I('eye') + ' Pratinjau</button>' : '') +
            '</div>';
        }).join('') + '</div>';
    })() + '</div></div>' +
    '<div class="card mb-16"><div class="card-h"><h3 class="h-font">Catatan Umum untuk Pelamar</h3></div><div class="card-b">' +
    '<textarea class="textarea" id="rv-note" data-review-note="1" style="min-height:70px" placeholder="Catatan umum verifikasi (opsional) — tampil bersama status berkas pelamar…">' + esc(d.noteUmum||'') + '</textarea>' +
    '<div class="tiny muted mt-4">Catatan ini otomatis ikut tersimpan ketika verifikasi diselesaikan.</div></div></div>' +
    '<div class="card mb-16"><div class="card-h"><h3 class="h-font">Keputusan Akhir Verifikasi</h3><div class="ch-desc">Selesaikan verifikasi pelamar ini sekaligus: seluruh status berkas, catatan, dan keputusan tersimpan dalam satu proses.</div></div><div class="card-b">' +
    '<div class="field"><label>Keputusan <span class="f-req">*</span></label><select class="select" data-review-decision="1" style="max-width:420px">' + decisionOpts + '</select></div>' +
    (d.decision === 'ditolak' ? '<div class="field"><label>Alasan Penolakan <span class="f-req">*</span></label>' +
      '<textarea class="textarea" id="rv-alasan" data-review-alasan="1" style="min-height:70px" placeholder="Objektif & merujuk dokumen — otomatis membuka hak sanggah ' + DB.settings.sanggahDays + ' hari…">' + esc(d.alasan||'') + '</textarea>' +
      '<div class="f-hint">Minimal 10 karakter. Pelamar mendapat notifikasi + hak sanggah ' + DB.settings.sanggahDays + ' hari.</div></div>' : '') +
    (d.decision === 'diterima' ? '<div class="tiny muted">Berkas diterima → pelamar melanjut ke <b>Test Kompetensi</b> dan Tim Penguji mendapat notifikasi penjadwalan.</div>' : '') +
    '</div></div>' +
    /* v1.9.5 FULL ACCESS: riwayat verifikasi + identitas petugas pelaksana —
       keputusan terakhir dan jejak audit lamaran ini (waktu, aksi, petugas,
       role aktif saat aksi, detail). Terlihat untuk operator & superadmin. */
    '<div class="card mb-16"><div class="card-h"><h3 class="h-font">Riwayat Verifikasi & Identitas Petugas</h3>' +
    '<div class="ch-desc">Jejak kronologis tindakan verifikasi pada lamaran ini — tercatat di audit log server.</div></div><div class="card-b">' +
    (l.berkas.decidedBy
      ? '<div class="callout ' + (l.berkas.status === 'diterima' ? 'ok' : 'warn') + '">' + I(l.berkas.status === 'diterima' ? 'checkc' : 'alert') +
        '<div><b>Keputusan terakhir: ' + l.berkas.status.toUpperCase() + '</b> oleh <b>' + esc(userById(l.berkas.decidedBy) ? userById(l.berkas.decidedBy).name : l.berkas.decidedBy) + '</b>' +
        ' (' + esc(roleLabel((userById(l.berkas.decidedBy) || {}).role || 'operator')) + ') — ' + fmtDT(l.berkas.decidedAt) +
        (l.berkas.note ? '<div class="tiny muted mt-4">Catatan: ' + esc(l.berkas.note) + '</div>' : '') + '</div></div>'
      : '<div class="tiny muted mb-8">Belum ada keputusan akhir pada lamaran ini.</div>') +
    (function(){
      var hist = DB.audit.filter(function(a){ return a.target === l.id && ['VERIFIKASI_DOKUMEN','KEPUTUSAN_BERKAS','SANGGAH_RESPON'].indexOf(a.action) !== -1; })
        .sort(function(a,b){ return b.ts - a.ts; }).slice(0, 12);
      if(!hist.length) return '<div class="tiny muted">Belum ada riwayat tercatat.</div>';
      return '<div class="table-wrap"><table class="tbl"><thead><tr><th>Waktu</th><th>Aksi</th><th>Petugas</th><th>Role</th><th>Detail</th></tr></thead><tbody>' +
        hist.map(function(a){ return '<tr><td class="tiny">' + fmtDT(a.ts) + '</td><td><span class="badge b-info">' + esc(a.action) + '</span></td><td>' + esc(a.userName || a.userId) + '</td><td class="tiny">' + esc(roleLabel(a.role) || a.role) + '</td><td class="tiny muted">' + esc(a.detail || '') + '</td></tr>'; }).join('') +
        '</tbody></table></div>';
    })() +
    '</div></div>' +
    '<div class="card"><div class="card-b"><div class="between wrap">' +
    '<div class="tiny muted">' + (isSaving ? 'Menyimpan ke server pusat…' : 'Draft Anda tersimpan aman di halaman ini saat membuka & menutup pratinjau dokumen.') + '</div>' +
    '<div class="row wrap">' +
    '<button class="btn btn-out" id="rv-save-draft" data-action="review-save-draft"' + (isSaving ? ' disabled' : '') + '>' + I('save') + ' ' + (isSaving ? 'Menyimpan…' : 'Simpan Status (Draft)') + '</button>' +
    '<button class="btn btn-pri" id="rv-finalize" data-action="review-finalize"' + (isSaving ? ' disabled' : '') + '>' + I('clipcheck') + ' ' + (isSaving ? 'Menyimpan…' : 'Simpan & Selesaikan Verifikasi') + '</button>' +
    '</div></div></div></div>';
  return html;
}
function reviewCollect(){
  var l = DB.lamaran.find(function(x){ return x.id === _reviewLamId; });
  if(!l) return null;
  var d = reviewDraftOf(l);
  document.querySelectorAll('[data-doc-status]').forEach(function(sel){
    var k = sel.getAttribute('data-doc-status');
    if(d.docs[k]) d.docs[k].status = sel.value;
  });
  document.querySelectorAll('[data-doc-note]').forEach(function(inp){
    var k = inp.getAttribute('data-doc-note');
    if(d.docs[k]) d.docs[k].note = inp.value || '';
  });
  var noteEl = document.querySelector('[data-review-note]');
  if(noteEl) d.noteUmum = noteEl.value || '';
  var decEl = document.querySelector('[data-review-decision]');
  if(decEl) d.decision = decEl.value || '';
  var alsEl = document.querySelector('[data-review-alasan]');
  if(alsEl) d.alasan = alsEl.value || '';
  return { l: l, d: d };
}
function reviewApplyDocs(l, d){
  Object.keys(d.docs).forEach(function(k){
    l.berkas.docs[k] = { status: d.docs[k].status, note: d.docs[k].note || null };
  });
  l.berkas.catatan = d.noteUmum || null;
}
function reviewFlush(){
  saveDB();
  var syn = window.SirekSync;
  if(!(syn && syn.flush)) return Promise.resolve(true); /* mode lokal legacy */
  return syn.flush().then(function(ok2){ return ok2 === true; }).catch(function(){ return false; });
}
function reviewSaveDraft(){
  if(_reviewSaving) return;
  if(!canDo(['operator','superadmin'])){ toast('Peran aktif Anda tidak berhak menyimpan verifikasi berkas.', 'err'); return; }
  var c = reviewCollect(); if(!c) return;
  _reviewSaving = true; render();
  reviewApplyDocs(c.l, c.d);
  audit(me().id,'VERIFIKASI_DOKUMEN', c.l.id, 'Draft verifikasi disimpan — ' + Object.keys(c.d.docs).length + ' berkas + catatan umum');
  reviewFlush().then(function(ok2){
    _reviewSaving = false;
    if(ok2){ toast('Draft verifikasi tersimpan di server pusat.', 'ok'); }
    else { toast('Draft tersimpan lokal — pengiriman ke pusat diulang otomatis. Perubahan Anda aman di halaman ini.', 'warn'); }
    render();
  });
}
function reviewFinalize(){
  if(_reviewSaving) return;
  if(!canDo(['operator','superadmin'])){ toast('Peran aktif Anda tidak berhak menyelesaikan verifikasi berkas.', 'err'); return; }
  var c = reviewCollect(); if(!c) return;
  var l = c.l, d = c.d, lo = lowonganOf(l);
  if(!d.decision){ toast('Pilih keputusan akhir terlebih dahulu (Terima / Tolak).', 'warn'); return; }
  if(d.decision === 'ditolak' && d.alasan.trim().length < 10){ toast('Alasan penolakan minimal 10 karakter.', 'err'); return; }
  var belumValid = Object.keys(d.docs).filter(function(k){ return d.docs[k].status !== 'valid'; }).length;
  function doFinalize(){
    _reviewSaving = true; render();
    reviewApplyDocs(l, d);
    if(d.decision === 'diterima'){
      l.berkas.status = 'diterima'; l.berkas.decidedBy = me().id; l.berkas.decidedAt = now();
      l.stage = 'kompetensi';
      audit(me().id,'KEPUTUSAN_BERKAS', l.id, 'DITERIMA — ' + lo.jabatan + ' (verifikasi sekaligus) — Unit: ' + (lo.unit || 'Umum'));
      notify(l.pelamarId,'Berkas Anda diterima','Selamat! Berkas lamaran ' + l.id + ' (' + lo.jabatan + ') diterima. Menunggu penjadwalan Test Kompetensi oleh Tim Penguji.', 'ok', '#/pelamar/lamaran');
      DB.users.filter(function(x){ return userHasRole(x, 'penguji'); }).forEach(function(pg){
        notify(pg.id,'Perlu penjadwalan CBT', l.id + ' (' + lo.jabatan + ') berkas diterima — masuk daftar penjadwalan Test Kompetensi.', 'info', '#/penguji/jadwal');
      });
    } else {
      var alasan = d.alasan.trim();
      l.berkas.status = 'ditolak'; l.berkas.decidedBy = me().id; l.berkas.decidedAt = now(); l.berkas.note = alasan;
      l.sanggah = { status:'terbuka', deadline: now() + DB.settings.sanggahDays*86400e3, alasanPenolakan: alasan, text:null, submittedAt:null, response:null };
      audit(me().id,'KEPUTUSAN_BERKAS', l.id, 'DITOLAK — ' + alasan);
      notify(l.pelamarId,'Berkas Anda ditolak','Lamaran ' + l.id + ' (' + lo.jabatan + ') ditolak: ' + alasan + ' — hak sanggah dibuka selama ' + DB.settings.sanggahDays + ' hari.', 'dan', '#/pelamar/lamaran');
    }
    audit(me().id,'VERIFIKASI_DOKUMEN', l.id, 'Verifikasi diselesaikan sekaligus — ' + Object.keys(d.docs).length + ' berkas, keputusan: ' + d.decision.toUpperCase());
    reviewFlush().then(function(ok2){
      _reviewSaving = false;
      if(ok2){
        _reviewSavedFor = l.id; _reviewSavedDecision = d.decision;
        delete _reviewDrafts[l.id]; /* draft diselesaikan — muat ulang dari state server */
        toast(d.decision === 'diterima' ? 'Verifikasi selesai — berkas ' + l.id + ' DITERIMA.' : 'Verifikasi selesai — berkas ' + l.id + ' DITOLAK, sanggah terbuka.', d.decision === 'diterima' ? 'ok' : 'warn');
      } else {
        toast('Keputusan tersimpan lokal — pengiriman ke pusat diulang otomatis. Jangan tutup tab ini.', 'warn');
      }
      render();
    });
  }
  if(d.decision === 'diterima' && belumValid > 0){
    confirmDialog('Ada dokumen belum valid', belumValid + ' berkas belum berstatus "Valid". Tetap selesaikan verifikasi sebagai <b>Diterima</b>?', 'Tetap Terima', doFinalize);
  } else doFinalize();
}
function acceptBerkas(id){
  var l = DB.lamaran.find(function(x){ return x.id === id; });
  if(!l || !canDo(['operator','superadmin'])) return;
  var lo = lowonganOf(l);
  var invalid = Object.keys(l.berkas.docs).filter(function(k){ return l.berkas.docs[k].status === 'perlu_perbaikan'; });
  function doIt(){
    l.berkas.status = 'diterima'; l.berkas.decidedBy = me().id; l.berkas.decidedAt = now();
    l.stage = 'kompetensi';
    audit(me().id,'KEPUTUSAN_BERKAS', id, 'DITERIMA — ' + lo.jabatan + ' — Unit: ' + (lo.unit || 'Umum'));
    notify(l.pelamarId,'Berkas Anda diterima','Selamat! Berkas lamaran ' + id + ' (' + lo.jabatan + ') diterima. Menunggu penjadwalan Test Kompetensi oleh Tim Penguji.', 'ok', '#/pelamar/lamaran');
    DB.users.filter(function(x){ return userHasRole(x, 'penguji'); }).forEach(function(pg){
      notify(pg.id,'Perlu penjadwalan CBT', l.id + ' (' + lo.jabatan + ') berkas diterima — masuk daftar penjadwalan Test Kompetensi.', 'info', '#/penguji/jadwal');
    });
    saveDB(); closeModal();
    toast('Berkas ' + id + ' diterima — lanjut ke Test Kompetensi.', 'ok');
    render();
  }
  if(invalid.length){
    confirmDialog('Masih ada dokumen bermasalah', invalid.length + ' dokumen berstatus "Perlu Perbaikan". Tetap terima berkas?', 'Tetap Terima', doIt);
  } else doIt();
}
function rejectBerkasAsk(id){
  var l = DB.lamaran.find(function(x){ return x.id === id; });
  if(!l) return;
  openModal({ title:'Tolak Berkas ' + id,
    body:'<p class="small muted mb-12">Penolakan akan otomatis membuka <b>hak sanggah ' + DB.settings.sanggahDays + ' hari</b> bagi pelamar. Isi alasan dengan objektif dan merujuk dokumen.</p>' +
      '<div class="field"><label>Alasan Penolakan <span class="f-req">*</span></label>' +
      '<textarea class="textarea" id="rej-alasan" placeholder="contoh: Transkrip nilai tidak ditemukan; STR tidak relevan dengan formasi…"></textarea><div class="f-err" id="rej-alasan-err"></div></div>',
    okText:'Tolak Berkas', okClass:'btn-dan', onOk:function(){
      var alasan = document.getElementById('rej-alasan').value.trim();
      if(alasan.length < 10){ fieldErr('rej-alasan','Alasan minimal 10 karakter.'); return false; }
      var lo = lowonganOf(l);
      l.berkas.status = 'ditolak'; l.berkas.decidedBy = me().id; l.berkas.decidedAt = now(); l.berkas.note = alasan;
      l.sanggah = { status:'terbuka', deadline: now() + DB.settings.sanggahDays*86400e3, alasanPenolakan: alasan, text:null, submittedAt:null, response:null };
      audit(me().id,'KEPUTUSAN_BERKAS', id, 'DITOLAK — ' + alasan + ' — Unit: ' + (lo.unit || 'Umum'));
      notify(l.pelamarId,'Berkas Anda ditolak','Lamaran ' + id + ' (' + lo.jabatan + ') ditolak: ' + alasan + ' — hak sanggah dibuka selama ' + DB.settings.sanggahDays + ' hari.', 'dan', '#/pelamar/lamaran');
      saveDB(); closeModal();
      toast('Berkas ditolak — sanggah terbuka ' + DB.settings.sanggahDays + ' hari.', 'warn');
      render();
      return true;
    }});
}

/* ---------- Operator: Sanggah ---------- */
function sanggahView(){
  /* v1.9.0 UBAC: daftar sanggah dibatasi unit kewenangan */
  var list = staffVisibleLamaran().filter(function(l){ return l.sanggah.status === 'diajukan'; });
  var hist = staffVisibleLamaran().filter(function(l){ return ['diterima','ditolak','kadaluarsa'].indexOf(l.sanggah.status) !== -1; });
  var html = pageHead('Sanggah Pelamar', 'Respon sanggah maksimal 1×24 jam sejak diterima sistem. Batas pengajuan pelamar: ' + DB.settings.sanggahDays + ' hari sejak penolakan.') +
    '<div class="card mb-24"><div class="card-h"><h3 class="h-font">' + I('msg') + ' Menunggu Respon (' + list.length + ')</h3></div>' +
    (list.length ? '<div class="card-b">' + list.map(function(l){ return sanggahCard(l); }).join('<hr class="divider">') + '</div>' :
      emptyState('checkc','Tidak ada sanggah','Tidak ada sanggah yang menunggu respon.','')) + '</div>';
  if(hist.length){
    html += '<div class="card"><div class="card-h"><h3 class="h-font">Riwayat Sanggah</h3></div><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Pelamar</th><th>Unit/Penempatan</th><th>Status</th><th>Diajukan</th><th>Direspon</th></tr></thead><tbody>' +
      hist.map(function(l){
        var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
        return '<tr><td class="mono">' + l.id + '</td><td>' + esc(u2 ? u2.name : '-') + '</td><td>' + unitBadge(lowonganUnitOf(l)) + '</td><td>' + badge(l.sanggah.status) + '</td>' +
          '<td class="small">' + fmtDT(l.sanggah.submittedAt) + '</td><td class="small">' + fmtDT(l.sanggah.respondedAt) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }
  return html;
}
function sanggahCard(l){
  var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
  var lo = lowonganOf(l);
  var sla = now() - l.sanggah.submittedAt;
  var slaOver = sla > 86400e3;
  return '<div><div class="between wrap mb-8"><div class="row wrap"><b class="h-font">' + esc(u2 ? u2.name : '-') + '</b><span class="mono tiny muted">' + l.id + ' · ' + esc(lo ? lo.jabatan : '-') + '</span>' + unitBadge(lowonganUnitOf(l)) + '</div>' +
    '<div class="row"><span class="chip' + (slaOver ? '" style="background:var(--danger-bg);color:var(--danger);border-color:var(--danger)' : '') + '">' + I('clock') + ' SLA 24 jam: ' + (slaOver ? '<b>Terlampaui</b>' : countdown(86400e3 - sla)) + '</span></div></div>' +
    '<div class="mini-card mb-8"><div class="tiny semi muted mb-4">ALASAN PENOLAKAN BERKAS</div><div class="small">' + esc(l.sanggah.alasanPenolakan || l.berkas.note || '-') + '</div></div>' +
    '<div class="mini-card mb-8"><div class="tiny semi muted mb-4">ISI SANGGAH PELAMAR — ' + fmtDT(l.sanggah.submittedAt) + '</div><div class="small">' + esc(l.sanggah.text||'-') + '</div></div>' +
    '<div class="row wrap"><button class="btn btn-em" data-action="accept-sanggah" data-id="' + l.id + '">' + I('check') + ' Terima Sanggah (verifikasi ulang)</button>' +
    '<button class="btn btn-dan" data-action="reject-sanggah" data-id="' + l.id + '">' + I('x') + ' Tolak Sanggah</button></div></div>';
}
function acceptSanggah(id){
  var l = DB.lamaran.find(function(x){ return x.id === id; });
  if(!l || !canDo(['operator','superadmin'])) return;
  confirmDialog('Terima sanggah?', 'Berkas <b>' + id + '</b> akan kembali ke status <b>Menunggu Verifikasi</b> untuk ditinjau ulang.', 'Terima & Verifikasi Ulang', function(){
    l.sanggah.status = 'diterima'; l.sanggah.respondedAt = now();
    l.sanggah.response = 'Sanggah diterima — berkas masuk verifikasi ulang.';
    l.berkas.status = 'menunggu'; l.berkas.note = 'Verifikasi ulang hasil sanggah.';
    audit(me().id,'KEPUTUSAN_SANGGAH', id, 'SANGGAH DITERIMA — verifikasi ulang');
    notify(l.pelamarId,'Sanggah Anda diterima','Berkas ' + id + ' masuk verifikasi ulang oleh Operator Berkas.', 'ok', '#/pelamar/lamaran');
    saveDB(); toast('Sanggah diterima — verifikasi ulang dibuka.', 'ok'); render();
  });
}
function rejectSanggah(id){
  var l = DB.lamaran.find(function(x){ return x.id === id; });
  if(!l) return;
  openModal({ title:'Tolak Sanggah ' + id,
    body:'<p class="small muted mb-12">Sanggah yang ditolak membuat keputusan penolakan berkas menjadi <b>final</b>.</p>' +
      '<div class="field"><label>Respon / dasar penolakan <span class="f-req">*</span></label>' +
      '<textarea class="textarea" id="sg-rej" placeholder="contoh: setela ditinjau ulang, dokumen transkrip tetap tidak ditemukan…"></textarea></div>',
    okText:'Tolak Sanggah', okClass:'btn-dan', onOk:function(){
      var resp = document.getElementById('sg-rej').value.trim();
      if(resp.length < 10){ toast('Respon minimal 10 karakter.', 'err'); return false; }
      l.sanggah.status = 'ditolak'; l.sanggah.respondedAt = now(); l.sanggah.response = resp;
      audit(me().id,'KEPUTUSAN_SANGGAH', id, 'SANGGAH DITOLAK — ' + resp);
      notify(l.pelamarId,'Sanggah Anda ditolak','Sanggah untuk ' + id + ' ditolak. Keputusan berkas bersifat final. ' + resp, 'dan', '#/pelamar/lamaran');
      saveDB(); closeModal(); toast('Sanggah ditolak — keputusan final.', 'warn'); render();
      return true;
    }});
}

/* ---------- Route registration ---------- */
registerRoute('#/operator/verifikasi', {fn:verifikasiView, roles:['operator','superadmin'], title:'Verifikasi Berkas'});
/* v1.8.2: halaman Review Berkas Pelamar (berparameter) — operator & superadmin */
registerRoute('#/operator/review/', {fn:reviewPageView, roles:['operator','superadmin'], title:'Review Berkas Pelamar'});
registerRoute('#/operator/sanggah',    {fn:sanggahView, roles:['operator','superadmin'], title:'Sanggah'});
