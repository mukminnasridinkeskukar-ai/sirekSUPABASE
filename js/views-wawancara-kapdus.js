/* ================= SIREK Views: Tim Wawancara + Kepala Dinas ================= */

/* ---------- Wawancara: Dashboard ---------- */
function wawancaraDashboard(){
  /* v1.9.0 UBAC: seluruh daftar dibatasi unit kewenangan (users.units ×
     lowongan.unit) — server menegakkan di /api/sql & /api/sync. */
  var L = staffVisibleLamaran();
  var totalPeserta = L.filter(function(l){ return l.wawancara.status !== 'belum' || l.stage === 'wawancara'; }).length;
  var belum = L.filter(function(l){ return l.stage === 'wawancara' && l.wawancara.status === 'belum'; });
  var dijadwalkan = L.filter(function(l){ return l.wawancara.status === 'dijadwalkan'; });
  var selesai = L.filter(function(l){ return l.wawancara.status === 'selesai'; });
  var avg = selesai.length ? Math.round(selesai.reduce(function(a,l){ return a+(l.wawancara.scores.final||0); },0)/selesai.length*10)/10 : 0;
  var html = '<div class="hero-card mb-24"><div class="hc-eyebrow">Penilaian Wawancara</div>' +
    '<h2>' + dijadwalkan.length + ' wawancara terjadwal · ' + selesai.length + ' selesai dinilai</h2>' +
    '<p>Wawancara menilai <b>kepribadian</b> (penampilan, komunikasi, stabilitas emosi, motivasi) dan <b>loyalitas</b> (kesetiaan, integritas, kedisiplinan, komitmen).</p>' +
    '<div class="hc-actions"><button class="btn btn-white" data-nav="#/wawancara/jadwal">' + I('cal') + ' Jadwalkan</button><button class="btn btn-white-out" data-nav="#/wawancara/penilaian">' + I('clipcheck') + ' Nilai Wawancara</button></div></div>';
  /* v1.9.0 UBAC: jumlah pelamar per unit kewenangan — kartu dapat diklik →
     pop-up daftar pelamar unit (profil singkat view-only, tanpa NIK) */
  html += unitStatCards('wa', L, 'brief');
  html += '<div class="g4 mb-24">' +
    statCard('w1', totalPeserta, 'Total Peserta Wawancara', 'users', 'si-teal', '#/wawancara/jadwal') +
    statCard('w2', belum.length + dijadwalkan.length, 'Belum Dinilai', 'cal', 'si-warn', '#/wawancara/penilaian') +
    statCard('w3', selesai.length, 'Sudah Dinilai', 'checkc', 'si-em', '#/wawancara/penilaian') +
    statCard('w4', avg, 'Rata-rata Hasil Penilaian', 'award', 'si-purple', '#/wawancara/penilaian') +
  '</div>';
  var upcoming = dijadwalkan.slice().sort(function(a,b){ return a.wawancara.jadwal.start - b.wawancara.jadwal.start; });
  html += '<div class="card"><div class="card-h"><h3 class="h-font">Agenda Wawancara Terdekat</h3><a class="small semi" href="#/wawancara/jadwal">Kelola</a></div>' +
    (upcoming.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Pelamar</th><th>Posisi</th><th>Unit/Penempatan</th><th>Waktu</th><th>Lokasi</th></tr></thead><tbody>' +
      upcoming.slice(0,6).map(function(l){
        var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
        var lo = lowonganOf(l);
        return '<tr><td class="mono">' + l.id + '</td><td>' + esc(u2 ? u2.name : '-') + '</td><td>' + esc(lo ? lo.jabatan : '-') + '</td><td>' + unitBadge(lowonganUnitOf(l)) + '</td>' +
          '<td class="td-nowrap">' + fmtDT(l.wawancara.jadwal.start) + '</td><td>' + esc(l.wawancara.jadwal.lokasi||'—') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : emptyState('users','Agenda kosong','Jadwalkan wawancara bagi peserta yang lolos Test Kompetensi.','')) + '</div>';
  return html;
}

/* ---------- Wawancara: Jadwal ---------- */
function wawJadwalView(){
  /* v1.9.0 UBAC: hanya pelamar unit kewenangan + filter unit + pencarian */
  var fUnit = window._waUnit || '';
  var q = (window._waQ || '').toLowerCase();
  var list = staffVisibleLamaran().filter(function(l){ return l.stage === 'wawancara'; });
  if(fUnit){ list = list.filter(function(l){ return lowonganUnitOf(l) === fUnit; }); }
  if(q){ list = list.filter(function(l){ var u2 = userOf(l), lo = lowonganOf(l);
    return ((u2 && u2.name) || '').toLowerCase().indexOf(q) !== -1 || l.id.toLowerCase().indexOf(q) !== -1 || ((lo && lo.jabatan) || '').toLowerCase().indexOf(q) !== -1; }); }
  var belum = list.filter(function(l){ return l.wawancara.status === 'belum'; });
  var html = pageHead('Jadwal Wawancara', 'Jadwalkan wawancara kepribadian & loyalitas bagi peserta pada unit kewenangan Anda yang lolos Test Kompetensi.') +
    '<div class="between wrap mb-16"><span class="small muted">' + belum.length + ' peserta belum dijadwalkan</span>' +
    unitFilterSelect('wa-unit', fUnit) +
    '<div style="min-width:220px;flex:1;max-width:300px"><div class="row" style="gap:0">' +
    '<span class="row" style="margin-left:1px;padding:0 12px 0 14px;background:var(--card);border:1.5px solid var(--border-2);border-right:none;border-radius:10px 0 0 10px;color:var(--muted)">' + I('search') + '</span>' +
    '<input class="input" id="wa-search" placeholder="Cari peserta / ID / posisi…" value="' + esc(window._waQ||'') + '" style="border-radius:0 10px 10px 0"></div></div>' +
    '<button class="btn btn-pri" data-action="wa-bulk"' + (belum.length ? '' : ' disabled') + '>' + I('cal') + ' Jadwalkan Semua (' + belum.length + ')</button></div>';
  if(!list.length) return html + '<div class="card">' + emptyState('users','Belum ada peserta wawancara','Peserta muncul setelah nilai Test Kompetensi ditetapkan dan peserta dinyatakan lolos pada unit kewenangan Anda.','') + '</div>';
  html += '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Pelamar</th><th>Posisi</th><th>Unit/Penempatan</th><th>Waktu</th><th>Lokasi</th><th>Pewawancara</th><th>Status</th><th>Nilai</th><th></th></tr></thead><tbody>' +
    list.map(function(l){
      var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
      var lo = lowonganOf(l);
      var w = l.wawancara;
      return '<tr><td class="mono">' + l.id + '</td><td>' + esc(u2 ? u2.name : '-') + '</td><td>' + esc(lo ? lo.jabatan : '-') + '</td>' +
        '<td>' + unitBadge(lowonganUnitOf(l)) + '</td>' +
        '<td class="td-nowrap">' + (w.jadwal ? fmtDT(w.jadwal.start) : '—') + '</td><td>' + esc(w.jadwal ? w.jadwal.lokasi : '—') + '</td>' +
        '<td class="small">' + esc(w.jadwal ? w.jadwal.pewawancara : '—') + '</td>' +
        '<td>' + badge(w.status) + '</td><td><b>' + (w.scores ? fmtNum(w.scores.final) : '—') + '</b></td>' +
        '<td><div class="td-actions">' +
        '<button class="btn btn-ghost btn-sm" data-action="wa-docs" data-id="' + l.id + '">' + I('file') + ' Dokumen</button>' +
        (w.status === 'belum' || w.status === 'dijadwalkan' ? '<button class="btn btn-out btn-sm" data-action="wa-schedule" data-id="' + l.id + '">' + I('cal') + ' ' + (w.status === 'belum' ? 'Jadwalkan' : 'Ubah') + '</button>' : '') +
        (w.status === 'dijadwalkan' ? '<button class="btn btn-pri btn-sm" data-action="wa-score" data-id="' + l.id + '">' + I('clipcheck') + ' Nilai</button>' : '') +
        '</div></td></tr>';
    }).join('') + '</tbody></table></div></div>';
  return html;
}
function waScheduleModal(lamId){
  var isBulk = !lamId;
  openModal({ title: isBulk ? 'Jadwalkan Wawancara — Semua Peserta Belum' : 'Jadwalkan Wawancara',
    body:'<div class="field"><label>Tanggal & Jam <span class="f-req">*</span></label><input class="input" type="datetime-local" id="wa-start" value="' + toLocalInput(new Date(now()+86400e3)) + '"></div>' +
      '<div class="field"><label>Lokasi <span class="f-req">*</span></label><input class="input" id="wa-lok" placeholder="contoh: Ruang Rapat Dinas / Zoom Meeting"></div>' +
      '<div class="field"><label>Pewawancara</label><input class="input" id="wa-pew" placeholder="Nama pewawancara / tim"></div>',
    okText:'Simpan Jadwal', onOk:function(){
      var start = document.getElementById('wa-start').value;
      var lok = document.getElementById('wa-lok').value.trim();
      if(!start || !lok){ toast('Waktu & lokasi wajib diisi.', 'err'); return false; }
      var ts = new Date(start).getTime();
      if(isNaN(ts)){ toast('Tanggal tidak valid.', 'err'); return false; }
      var pew = document.getElementById('wa-pew').value.trim() || 'Tim Wawancara';
      /* v1.9.0 UBAC: penjadwalan massal hanya menyentuh peserta unit kewenangan */
      var targets = isBulk ? staffVisibleLamaran().filter(function(l){ return l.stage === 'wawancara' && l.wawancara.status === 'belum'; }) : [staffVisibleLamaran().find(function(l){ return l.id === lamId; }) || DB.lamaran.find(function(l){ return l.id === lamId; })];
      targets.forEach(function(l){
        if(!l) return;
        l.wawancara = {status:'dijadwalkan', jadwal:{start:ts, lokasi:lok, pewawancara:pew}};
        notify(l.pelamarId,'Jadwal Wawancara','Wawancara Anda dijadwalkan ' + fmtDT(ts) + ' di ' + lok + '. Hadir 15 menit lebih awal.', 'info', '#/pelamar/lamaran');
        audit(me().id,'SCHEDULE_WAWANCARA', l.id, fmtDT(ts) + ' · ' + lok + ' — Unit: ' + (lowonganUnitOf(l) || 'Umum'));
      });
      saveDB(); closeModal(); toast(targets.length + ' peserta dijadwalkan.', 'ok'); render(); return true;
    }});
}

/* ---------- Wawancara: Penilaian ---------- */
function wawPenilaianView(){
  /* v1.9.0 UBAC: daftar penilaian dibatasi unit kewenangan + filter unit */
  var fUnit = window._waUnit2 || '';
  var list = staffVisibleLamaran().filter(function(l){ return l.wawancara.status === 'dijadwalkan' || l.wawancara.status === 'selesai'; });
  if(fUnit){ list = list.filter(function(l){ return lowonganUnitOf(l) === fUnit; }); }
  list = list.slice().sort(function(a,b){ return (b.wawancara.scores ? (b.wawancara.scores.at||0) : 1) - (a.wawancara.scores ? (a.wawancara.scores.at||0) : 0); });
  return pageHead('Penilaian Wawancara', 'Nilai kepribadian & loyalitas pada skala 1—10 per kriteria. Nilai akhir = ' + DB.settings.wWawancara.kepribadian + '% kepribadian + ' + DB.settings.wWawancara.loyalitas + '% loyalitas (×10).') +
    '<div class="between wrap mb-16">' + unitFilterSelect('wa-unit2', fUnit) + '<span class="small muted">' + list.length + ' peserta</span>' + DT.toolbar('wawancara', { import: false }) + '</div>' +
    '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Pelamar</th><th>Posisi</th><th>Unit/Penempatan</th><th>Kepribadian</th><th>Loyalitas</th><th>Akhir</th><th>Status</th><th></th></tr></thead><tbody>' +
    (list.length ? list.map(function(l){
      var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
      var lo = lowonganOf(l);
      var w = l.wawancara;
      var kep = w.scores ? fmtNum(avgCriteria(w.scores.kepribadian)) : '—';
      var loy = w.scores ? fmtNum(avgCriteria(w.scores.loyalitas)) : '—';
      return '<tr><td class="mono">' + l.id + '</td><td>' + esc(u2 ? u2.name : '-') + '</td><td>' + esc(lo ? lo.jabatan : '-') + '</td>' +
        '<td>' + unitBadge(lowonganUnitOf(l)) + '</td>' +
        '<td>' + kep + '</td><td>' + loy + '</td><td><b>' + (w.scores ? fmtNum(w.scores.final) : '—') + '</b></td>' +
        '<td>' + badge(w.status) + '</td>' +
        '<td><div class="td-actions"><button class="btn btn-ghost btn-sm" data-action="wa-docs" data-id="' + l.id + '">' + I('file') + ' Dokumen</button>' +
        '<button class="btn ' + (w.status === 'dijadwalkan' ? 'btn-pri' : 'btn-out') + ' btn-sm" data-action="wa-score" data-id="' + l.id + '">' + I('clipcheck') + ' ' + (w.status === 'dijadwalkan' ? 'Nilai' : 'Lihat / Ubah') + '</button></div></td></tr>';
    }).join('') : '<tr><td colspan="9">' + emptyState('clipcheck','Belum ada yang dinilai','Jadwalkan wawancara terlebih dahulu, lalu input nilai setelah pelaksanaan.','') + '</td></tr>') +
    '</tbody></table></div></div>';
}
function waScoreModal(lamId){
  var l = DB.lamaran.find(function(x){ return x.id === lamId; });
  if(!l) return;
  var s = l.wawancara.scores || {kepribadian:{}, loyalitas:{}, note:''};
  function sliderRow(name, label, val){
    val = val || 7;
    return '<div class="field"><label>' + esc(label) + ' — <b class="mono" id="v-' + name + '">' + val + '</b>/10</label>' +
      '<input type="range" min="1" max="10" step="1" value="' + val + '" data-slider="' + name + '"></div>';
  }
  openModal({ title:'Penilaian Wawancara — ' + l.id, wide:true,
    body:'<h4 class="h-font mb-8">' + I('user') + ' Kepribadian (' + DB.settings.wWawancara.kepribadian + '%)</h4>' +
      KEPRI_CRITERIA.map(function(c, i){ return sliderRow('kep'+i, c, s.kepribadian[c]); }).join('') +
      '<h4 class="h-font mt-16 mb-8">' + I('shield') + ' Loyalitas (' + DB.settings.wWawancara.loyalitas + '%)</h4>' +
      LOYAL_CRITERIA.map(function(c, i){ return sliderRow('loy'+i, c, s.loyalitas[c]); }).join('') +
      '<div class="field mt-16"><label>Catatan Wawancara</label><textarea class="textarea" id="wa-note" style="min-height:60px" placeholder="Observasi kualitatif…">' + esc(s.note||'') + '</textarea></div>' +
      '<div class="mini-card between"><span class="small muted">Nilai akhir (terhitung live)</span><b class="h-font" id="wa-final" style="font-size:1.2rem;color:var(--teal)">—</b></div>',
    okText:'Simpan Penilaian',
    onOpen:function(){
      document.querySelectorAll('[data-slider]').forEach(function(r){
        r.addEventListener('input', function(){
          document.getElementById('v-' + r.getAttribute('data-slider')).textContent = r.value;
          waUpdateFinal();
        });
      });
      waUpdateFinal();
    },
    onOk:function(){
      var kep = {}, loy = {};
      KEPRI_CRITERIA.forEach(function(c, i){ kep[c] = Number(document.querySelector('[data-slider="kep'+i+'"]').value); });
      LOYAL_CRITERIA.forEach(function(c, i){ loy[c] = Number(document.querySelector('[data-slider="loy'+i+'"]').value); });
      var kepAvg = avgCriteria(kep), loyAvg = avgCriteria(loy);
      var final = calcWawancaraFinal(kepAvg, loyAvg);
      var already = l.wawancara.status === 'selesai';
      l.wawancara.status = 'selesai';
      l.wawancara.scores = {kepribadian:kep, loyalitas:loy, note:document.getElementById('wa-note').value.trim(), final:final, by:me().id, at:now()};
      l.stage = 'kesehatan';
      audit(me().id,'INPUT_NILAI_WAWANCARA', l.id, 'Kepribadian ' + Math.round(kepAvg*10) + ' · Loyalitas ' + Math.round(loyAvg*10) + ' · Akhir ' + final + ' — Unit: ' + (lowonganUnitOf(l) || 'Umum'));
      notify(l.pelamarId,'Wawancara selesai','Penilaian wawancara Anda telah dicatat (nilai akhir ' + final + '). Menunggu penjadwalan Test Kesehatan.', 'ok', '#/pelamar/lamaran');
      DB.users.filter(function(x){ return userHasRole(x, 'penguji'); }).forEach(function(pg){
        notify(pg.id,'Perlu penjadwalan Test Kesehatan', l.id + ' selesai wawancara — masuk daftar penjadwalan MMPI & Lab.', 'info', '#/penguji/kesehatan');
      });
      saveDB(); closeModal();
      toast(already ? 'Penilaian diperbarui.' : 'Penilaian tersimpan — lanjut ke Test Kesehatan.', 'ok');
      render(); return true;
    }});
}
function waUpdateFinal(){
  if(!document.getElementById('wa-final')) return;
  var kep = [], loy = [];
  for(var i=0;i<4;i++){
    kep.push(Number(document.querySelector('[data-slider="kep'+i+'"]').value));
    loy.push(Number(document.querySelector('[data-slider="loy'+i+'"]').value));
  }
  function avg(arr){ return arr.reduce(function(a,b){ return a+b; },0)/arr.length; }
  document.getElementById('wa-final').textContent = calcWawancaraFinal(avg(kep), avg(loy));
}

/* ---------- Kepala Dinas (read-only) ---------- */
function kapdusDashboard(){
  var total = DB.lamaran.length;
  var funnel = STAGES.map(function(s, i){
    var c = DB.lamaran.filter(function(l){ return stageOf(l) === i; }).length;
    var done = DB.lamaran.filter(function(l){ return stageOf(l) > i; }).length;
    return {label:s.label, n:c + done};
  });
  var maxF = Math.max.apply(null, funnel.map(function(f){ return f.n; }).concat([1]));
  var lulus = DB.lamaran.filter(function(l){ return l.hasil.statusAkhir === 'LULUS'; }).length;
  var html = '<div class="hero-card mb-24"><div class="hc-eyebrow">Pemantauan — Akses Observator (Read-only)</div>' +
    '<h2>Rekrutmen Periode ' + esc(DB.settings.periode) + ' · ' + total + ' lamaran aktif</h2>' +
    '<p>Ringkasan seluruh tahapan rekrutmen secara real-time. Akun Kepala Dinas bersifat observator — tidak dapat mengubah data.</p>' +
    '<div class="hc-actions"><button class="btn btn-white" data-nav="#/kapdus/hasil">' + I('award') + ' Hasil Akhir</button><button class="btn btn-white-out" data-nav="#/audit">' + I('list') + ' Audit Log</button></div></div>';
  html += '<div class="g4 mb-24">' +
    statCard('k1', DB.lowongan.filter(function(x){return x.status==='aktif';}).length, 'Lowongan Aktif', 'brief', 'si-teal', '#/') +
    statCard('k2', DB.users.filter(function(x){return x.role==='pelamar';}).length, 'Akun Pelamar', 'users', 'si-info', '#/') +
    statCard('k3', DB.lamaran.filter(function(l){return l.stage==='berkas' && l.berkas.status==='menunggu';}).length, 'Berkas Menunggu Verifikasi', 'clipcheck', 'si-warn', '#/') +
    statCard('k4', lulus, 'Dinyatakan LULUS', 'award', 'si-em', '#/kapdus/hasil') +
  '</div>';
  html += '<div class="g2">';
  html += '<div class="card"><div class="card-h"><h3 class="h-font">Corong Seleksi (posisi tahap + telah melewati)</h3></div><div class="card-b">' +
    funnel.map(function(f){
      return '<div class="funnel-row"><div class="fr-lbl">' + esc(f.label) + '</div><div class="fr-bar"><div style="width:' + (f.n/maxF*100) + '%"></div></div><div class="fr-val">' + f.n + '</div></div>';
    }).join('') + '</div></div>';
  var perLo = DB.lowongan.map(function(lo){
    var ls = DB.lamaran.filter(function(l){ return l.lowonganId === lo.id; });
    /* v1.9.0 UBAC: kolom Unit/Penempatan pada rekap per lowongan */
    return '<tr><td><b>' + esc(lo.jabatan) + '</b><div class="tiny muted">' + esc(lo.kode) + '</div></td><td>' + unitBadge(lo.unit || '') + '</td><td>' + jalurBadge(lo.jalur) + '</td>' +
      '<td>' + lo.kuota + '</td><td>' + ls.length + '</td><td>' + ls.filter(function(l){ return l.berkas.status === 'diterima'; }).length + '</td><td>' + ls.filter(function(l){ return l.hasil.statusAkhir === 'LULUS'; }).length + '</td></tr>';
  }).join('');
  html += '<div class="card"><div class="card-h"><h3 class="h-font">Rekap per Lowongan</h3></div><div class="table-wrap"><table class="tbl tbl-mini"><thead><tr><th>Posisi</th><th>Unit/Penempatan</th><th>Jalur</th><th>Kuota</th><th>Lamaran</th><th>Diterima</th><th>Lulus</th></tr></thead><tbody>' + perLo + '</tbody></table></div></div>';
  html += '</div>';
  var recent = DB.audit.slice(-8).reverse();
  html += '<div class="card mt-24"><div class="card-h"><h3 class="h-font">Aktivitas Terakhir</h3><a class="small semi" href="#/audit">Audit Log penuh</a></div>' +
    auditTable(recent, true) + '</div>';
  return html;
}
function auditTable(list, compact){
  if(!list.length) return emptyState('list','Log kosong','Belum ada aktivitas tercatat.','');
  return '<div class="table-wrap"><table class="tbl tbl-mini"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Target</th><th>Detail</th></tr></thead><tbody>' +
    list.map(function(a){
      return '<tr><td class="td-nowrap small">' + fmtDT(a.ts) + '</td><td><b>' + esc(a.userName) + '</b><div class="tiny muted">' + (ROLES[a.role] ? ROLES[a.role].label : a.role) + '</div></td>' +
        '<td><span class="badge ' + auditBadgeClass(a.action) + '">' + esc(a.action) + '</span></td><td class="mono tiny">' + esc(a.target) + '</td>' +
        '<td class="small muted" style="max-width:280px">' + esc(a.detail) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}
function auditBadgeClass(action){
  if(action.indexOf('KEPUTUSAN') !== -1 || action.indexOf('INPUT_NILAI') !== -1) return 'b-warn';
  if(action.indexOf('LOGIN') !== -1 || action.indexOf('LOGOUT') !== -1) return 'b-gray';
  if(action.indexOf('CREATE') !== -1 || action.indexOf('REGISTER') !== -1) return 'b-em';
  if(action.indexOf('PUBLISH') !== -1 || action.indexOf('RESET') !== -1) return 'b-purple';
  return 'b-info';
}

/* ---------- Kapdus: Hasil akhir ---------- */
function kapdusHasilView(){
  var pub = DB.settings.resultsPublished;
  return pageHead('Hasil Akhir — Skor Gabungan', 'Peringkat seluruh peserta yang telah menyelesaikan seluruh tahapan. Bobot: Kompetensi ' + DB.settings.weights.kompetensi + '% · Wawancara ' + DB.settings.weights.wawancara + '% · Kesehatan ' + DB.settings.weights.kesehatan + '%.') +
    '<div class="callout ' + (pub ? 'ok' : 'warn') + ' mb-16">' + I(pub ? 'checkc' : 'clock') + '<div>' + (pub ? 'Hasil telah <b>diumumkan resmi</b> pada ' + fmtDT(DB.settings.publishedAt) + ' — pelamar dapat melihat hasil.' : 'Hasil <b>belum diumumkan</b> — tabel ini hanya terlihat oleh komite. Pengumuman dilakukan oleh Superadmin.') + '</div></div>' +
    rankingCard();
}
function rankingCard(){
  /* v1.9.0 UBAC: filter unit + kolom Unit/Penempatan pada peringkat hasil */
  var fUnit = window._rkUnit || '';
  var list = DB.lamaran.filter(function(l){ return l.stage === 'hasil' && l.hasil.final !== null; });
  if(fUnit){ list = list.filter(function(l){ return lowonganUnitOf(l) === fUnit; }); }
  list = list.slice().sort(function(a,b){ return b.hasil.final - a.hasil.final; });
  return '<div class="card"><div class="card-h"><h3 class="h-font">Peringkat Peserta</h3><button class="btn btn-out btn-sm" data-action="export-hasil">' + I('download') + ' Ekspor CSV</button></div>' +
    '<div class="between wrap mb-12">' + unitFilterSelect('rk-unit', fUnit) + '<span class="small muted">' + list.length + ' peserta final</span></div>' +
    (list.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th></th><th>Pelamar</th><th>Posisi</th><th>Unit/Penempatan</th><th>Kompetensi</th><th>Wawancara</th><th>Kesehatan</th><th>Skor Akhir</th><th>Status</th></tr></thead><tbody>' +
      list.map(function(l, i){
        var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
        var lo = lowonganOf(l);
        var rk = i < 3 ? ' r' + (i+1) : '';
        return '<tr><td><div class="rank-num' + rk + '">' + (i+1) + '</div></td><td><b>' + esc(u2 ? u2.name : '-') + '</b><div class="tiny muted mono">' + l.id + '</div></td>' +
          '<td>' + esc(lo ? lo.jabatan : '-') + '</td><td>' + unitBadge(lowonganUnitOf(l)) + '</td>' +
          '<td>' + fmtNum(l.kompetensi.score) + '</td><td>' + (l.wawancara.scores ? fmtNum(l.wawancara.scores.final) : '—') + '</td><td>' + (l.kesehatan.final !== null && l.kesehatan.final !== undefined ? fmtNum(l.kesehatan.final) : '—') + '</td>' +
          '<td><b class="h-font" style="color:var(--teal)">' + fmtNum(l.hasil.final) + '</b></td>' +
          '<td>' + (l.hasil.statusAkhir ? badge(l.hasil.statusAkhir) : '<span class="badge b-gray">Belum ditetapkan</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : emptyState('award','Belum ada peserta final','Peringkat muncul setelah ada peserta yang menyelesaikan seluruh tahapan.','')) + '</div>';
}

/* ---------- Ekspor CSV ---------- */
function exportHasilCSV(){
  var list = DB.lamaran.filter(function(l){ return l.stage === 'hasil' && l.hasil.final !== null; })
    .sort(function(a,b){ return b.hasil.final - a.hasil.final; });
  if(!list.length){ toast('Belum ada data hasil.', 'warn'); return; }
  /* v1.9.0 UBAC: kolom Unit/Penempatan pada ekspor (tanpa NIK — eksklusif Superadmin) */
  var rows = [['Peringkat','ID','Nama','Email','Posisi','Kode Lowongan','Unit/Penempatan','Jalur','Kompetensi','Wawancara','Kesehatan','Skor Akhir','Status']];
  list.forEach(function(l, i){
    var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
    var lo = lowonganOf(l);
    rows.push([i+1, l.id, u2 ? u2.name : '', u2 ? u2.email : '', lo ? lo.jabatan : '', lo ? lo.kode : '', lo ? (lo.unit || 'Umum') : '', lo ? lo.jalur : '',
      l.kompetensi.score, l.wawancara.scores ? l.wawancara.scores.final : '', l.kesehatan.final, l.hasil.final, l.hasil.statusAkhir || '']);
  });
  downloadCSV('sirek-hasil-akhir-' + DB.settings.periode + '.csv', rows);
}
function downloadCSV(filename, rows){
  var csv = rows.map(function(r){ return r.map(function(c){ return '"' + String(c === null || c === undefined ? '' : c).replace(/"/g,'""') + '"'; }).join(';'); }).join('\n');
  var blob = new Blob(['\ufeff' + csv], {type:'text/csv;charset=utf-8'});
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 400);
}

/* ---------- Route registration ---------- */
registerRoute('#/wawancara/jadwal',    {fn:wawJadwalView, roles:['wawancara','superadmin'], title:'Jadwal Wawancara'});
registerRoute('#/wawancara/penilaian', {fn:wawPenilaianView, roles:['wawancara','superadmin'], title:'Penilaian Wawancara'});
registerRoute('#/kapdus/hasil',        {fn:kapdusHasilView, roles:['kapdus','superadmin'], title:'Hasil Akhir'});
