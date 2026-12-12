// ============================================================
// SIREK v2 — documents.js: komponen dokumen bersama
// (unggah/unggah-ulang/pratinjau/hapus + panel dokumen pelamar
// dan tindakan verifikator). File → Cloudflare R2 via Worker;
// metadata → Supabase.
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const Docs = {};

  /**
   * Panel dokumen untuk pemilik lamaran (pelamar).
   * app: baris applications (dengan job_vacancies), docs: baris application_documents
   * docTypes: jenis dokumen, requirements: persyaratan lowongan, editable: boleh unggah.
   */
  Docs.panel = function (app, docs, docTypes, requirements, editable) {
    const needTypes = docTypes.filter(t => t.is_mandatory_default);
    const missing = needTypes.filter(t => !docs.some(d => d.document_type_id === t.id));
    return `
      ${missing.length && app.status !== 'draft' && app.status !== 'need_fix' ? '' : ''}
      ${docTypes.map(t => {
        const d = docs.find(x => x.document_type_id === t.id);
        const isReq = t.is_mandatory_default || requirements.some(r => r.requirement_type === 'dokumen' && (r.config || {}).doc_type_code === t.code);
        const isStr = t.code === 'str';
        const required = isReq || (isStr && requirements.some(r => r.requirement_type === 'str'));
        return `<div class="doc-item">
          <div class="d-info">
            <b>${U.esc(t.name)}</b> ${required ? '<span class="badge danger">Wajib</span>' : '<span class="badge gray">Opsional</span>'}
            ${d ? `<div class="muted" style="font-size:.8rem">${U.esc(d.file_name)} · ${U.fmtBytes(d.size_bytes)} · v${d.version || 1}</div>` : '<div class="muted" style="font-size:.8rem">Belum diunggah</div>'}
          </div>
          <div class="d-actions">
            ${d ? U.st(d.status) + (d.notes ? `<div class="muted" style="font-size:.76rem">Catatan: ${U.esc(d.notes)}</div>` : '') : ''}
            ${editable ? `<input type="file" id="file-${U.esc(t.id)}" accept="${(t.allowed_mime || []).map(m => m.split('/')[1]).map(e => '.' + e).join(',')}" style="max-width:220px">
              <button class="btn small teal" data-up="${U.esc(t.id)}">${d ? 'Unggah Ulang' : 'Unggah'}</button>` : ''}
            ${d ? `<button class="btn small ghost" data-prev="${U.esc(d.id)}">${U.icon('eye', 14)} Pratinjau</button>` : ''}
            ${d && editable ? `<button class="btn small danger" data-rm="${U.esc(d.id)}">Hapus</button>` : ''}
          </div></div>`;
      }).join('')}`;
  };

  /** Ikatkan interaksi panel pemilik lamaran; onDone dipanggil setelah mutasi. */
  Docs.bindOwner = function (rootEl, app, docs, docTypes, onDone) {
    rootEl.querySelectorAll('[data-up]').forEach(b => b.addEventListener('click', async () => {
      const tId = b.dataset.up;
      const file = document.getElementById('file-' + tId).files[0];
      const t = docTypes.find(x => x.id === tId);
      if (!file) return UI.err('Pilih berkas terlebih dahulu.');
      if (file.size > (t.max_size_mb || 5) * 1048576) return UI.err('Ukuran file melebihi ' + (t.max_size_mb || 5) + ' MB.');
      if (!(t.allowed_mime || []).includes(file.type)) return UI.err('Format file tidak diizinkan untuk ' + t.name + ' (gunakan ' + (t.allowed_mime || []).join(', ') + ').');
      try {
        const existing = docs.find(x => x.document_type_id === tId);
        if (existing) await DB.replaceDocument(existing.id, app.id, tId, file);
        else await DB.uploadDocument(app.id, tId, file);
        UI.toast('Dokumen terunggah.');
        await DB.logActivity('upload_dokumen', 'application_documents', tId);
        onDone();
      } catch (e) { UI.err(U.friendlyError(e)); }
    }));
    rootEl.querySelectorAll('[data-prev]').forEach(b => b.addEventListener('click', async () => {
      try {
        const url = await DB.docPreviewUrl(b.dataset.prev);
        if (url) window.open(url, '_blank'); else UI.err('Pratinjau tidak tersedia.');
      } catch (e) { UI.err(U.friendlyError(e)); }
    }));
    rootEl.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Hapus dokumen ini? Berkas pada penyimpanan ikut dihapus.', async () => {
        try {
          await DB.deleteDocument(b.dataset.rm);
          UI.toast('Dokumen dihapus.');
          await DB.logActivity('hapus_dokumen', 'application_documents', b.dataset.rm);
          onDone();
        } catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Hapus')));
  };

  /** Tindakan dokumen untuk verifikator (pratinjau, valid, perlu perbaikan). */
  Docs.bindStaff = function (rootEl, onDone) {
    rootEl.querySelectorAll('[data-doc]').forEach(b => b.addEventListener('click', async () => {
      try { const url = await DB.docPreviewUrl(b.dataset.doc); if (url) window.open(url, '_blank'); else UI.err('Pratinjau tidak tersedia.'); }
      catch (e) { UI.err(U.friendlyError(e)); }
    }));
    rootEl.querySelectorAll('[data-good]').forEach(b => b.addEventListener('click', async () => {
      try { await DB.backend.update('application_documents', b.dataset.good, { status: 'valid' }); UI.toast('Dokumen ditandai valid.'); onDone(); }
      catch (e) { UI.err(U.friendlyError(e)); }
    }));
    rootEl.querySelectorAll('[data-bad]').forEach(b => b.addEventListener('click', () => {
      const note = prompt('Catatan perbaikan untuk dokumen ini:');
      if (note === null) return;
      DB.backend.update('application_documents', b.dataset.bad, { status: 'perlu_perbaikan', notes: note })
        .then(() => { UI.toast('Dokumen ditandai perlu perbaikan.'); onDone(); })
        .catch(e => UI.err(U.friendlyError(e)));
    }));
  };

  /** Daftar status dokumen untuk pelamar di halaman hasil/dashboard ringkas. */
  Docs.summary = function (docs, docTypes) {
    const mandatory = docTypes.filter(t => t.is_mandatory_default);
    const have = docs.filter(d => d.status !== 'ditolak').length;
    const missing = mandatory.filter(t => !docs.some(d => d.document_type_id === t.id)).length;
    return { have, missing, complete: missing === 0 };
  };

  /** documents.js adalah modul komponen bersama (tanpa route sendiri). */
  Docs.register = function () { /* komponen dipakai applicant.js & verification.js */ };

  window.Views = window.Views || {};
  window.Views.Documents = Docs;
})();
