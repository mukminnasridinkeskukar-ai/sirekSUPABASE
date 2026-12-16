/* ==================================================================
   SIREK v2.4.0 — _shared/folders.ts
   Penataan struktur folder Google Drive sesuai brief §5:
     DOKUMEN_PELAMAR_SIREK
       └─ <Nama Formasi — Unit Tujuan>            (folder per pengajuan)
           └─ <Nama Pelamar (users.id)>           (folder per pelamar —
                                                   menjamin SETIAP
                                                   PENGAJUAN punya folder
                                                   tersendiri & tidak ada
                                                   dua pelamar bercampur)
               ├─ KTP
               ├─ Ijazah
               ├─ Transkrip Nilai
               ├─ STR
               ├─ CV
               ├─ Surat Lamaran
               └─ Dokumen Pendukung
   plus folder pendukung di luar taksonomi dokumen pelamar:
     TEMPLATE_DOKUMEN_SIREK/  (template panitia)
     ARSIP_SIREK/avatar/<uid>/ & ARSIP_SIREK/recycle/<files.id>/
   Anti-duplikat: setiap folder terdaftar di tabel drive_folders
   (drive_key → folder_id) dan DIBUAT SEKALI; pembuatan ulang selalu
   cek registry dulu, lalu cek fisik Drive (idempoten).
   ================================================================== */

import { createFolder, findChildFolder } from './gdrive.ts';
import { sbSelectOne, sbUpsert, env } from './supadb.ts';

export const KATEGORI_NAMES = [
  'KTP', 'Ijazah', 'Transkrip Nilai', 'STR', 'CV', 'Surat Lamaran', 'Dokumen Pendukung',
] as const;
export type KategoriName = (typeof KATEGORI_NAMES)[number];

/** Pemetaan files.key → folder kategori (5 kategori resmi + arsip lama). */
const KEY_TO_KATEGORI: Record<string, KategoriName> = {
  // 5 kategori resmi v2.1.0
  'surat_lamaran': 'Surat Lamaran',
  'identitas_ktp_npwp_kk': 'KTP',
  'pendidikan_ijazah_transkrip_str': 'Ijazah',
  'cv_sertifikat_pengalaman': 'CV',
  'pasfoto': 'Dokumen Pendukung',
  // arsip jenis lama (pra-v2.1.0, baca-saja)
  'ktp': 'KTP', 'kk': 'KTP', 'npwp': 'KTP', 'tabungan': 'KTP',
  'ijazah': 'Ijazah', 'pendidikan': 'Ijazah',
  'transkrip': 'Transkrip Nilai', 'transkrip_nilai': 'Transkrip Nilai',
  'str': 'STR', 'str_sipp': 'STR',
  'cv': 'CV', 'sertifikat': 'CV', 'skpengalaman': 'CV',
  'suratlamaran': 'Surat Lamaran', 'sp': 'Surat Lamaran',
  'foto': 'Dokumen Pendukung', 'skck': 'Dokumen Pendukung', 'sksehat': 'Dokumen Pendukung',
  'pkd-sedia': 'Dokumen Pendukung', 'pkd-kontrak': 'Dokumen Pendukung',
};

export function kategoriFor(docKey: string): KategoriName {
  return KEY_TO_KATEGORI[docKey] || 'Dokumen Pendukung';
}

/* ---------- Registry drive_folders (anti duplikat) ---------- */
async function registryGet(driveKey: string): Promise<string | null> {
  const row = await sbSelectOne('drive_folders', 'drive_key=eq.' + encodeURIComponent(driveKey) + '&select=folder_id');
  return row && row.folder_id ? String(row.folder_id) : null;
}

async function registryPut(driveKey: string, name: string, folderId: string, parentKey: string | null): Promise<void> {
  await sbUpsert('drive_folders', {
    drive_key: driveKey,
    parent_key: parentKey,
    name,
    folder_id: folderId,
  }, 'drive_key');
}

/** Pastikan folder terdaftar/fisik; idempoten & anti duplikat. */
export async function ensureFolder(
  driveKey: string,
  name: string,
  parentFolderId: string | null,
  parentKey: string | null
): Promise<string> {
  const cached = await registryGet(driveKey);
  if (cached) return cached;
  // Cari fisik di Drive dulu (anti duplikat saat registry hilang)
  if (parentFolderId) {
    try {
      const found = await findChildFolder(parentFolderId, name);
      if (found) {
        await registryPut(driveKey, name, found, parentKey);
        return found;
      }
    } catch (_e) { /* lanjut buat baru */ }
  }
  const made = await createFolder(name, parentFolderId || '');
  await registryPut(driveKey, name, made.id, parentKey);
  return made.id;
}

/* ---------- Folder akar ---------- */
export async function ensureRootFolders(): Promise<{ rootId: string; arsipId: string; templateId: string; belumId: string }> {
  const rootId = String(env('GDRIVE_ROOT_FOLDER_ID', '') || '');
  if (!rootId) {
    throw new Error('NO_DRIVE_CONFIG: GDRIVE_ROOT_FOLDER_ID belum diisi pada secrets Edge Functions (folder DOKUMEN_PELAMAR_SIREK).');
  }
  await registryPut('root', 'DOKUMEN_PELAMAR_SIREK', rootId, null);

  // TEMPLATE_DOKUMEN_SIREK & ARSIP_SIREK — id via secret atau dibuat sekali
  const templateId = await (async () => {
    const s = String(env('GDRIVE_TEMPLATE_ROOT_ID', '') || '');
    if (s) { await registryPut('template-root', 'TEMPLATE_DOKUMEN_SIREK', s, null); return s; }
    return await ensureFolder('template-root', 'TEMPLATE_DOKUMEN_SIREK', rootId, 'root');
  })();
  const arsipId = await (async () => {
    const s = String(env('GDRIVE_ARCHIVE_ROOT_ID', '') || '');
    if (s) { await registryPut('arsip-root', 'ARSIP_SIREK', s, null); return s; }
    return await ensureFolder('arsip-root', 'ARSIP_SIREK', rootId, 'root');
  })();
  const belumId = await ensureFolder('belumpengajuan-root', 'BELUM-PENGAJUAN', rootId, 'root');
  return { rootId, arsipId, templateId, belumId };
}

/* ---------- Folder pengajuan pelamar ---------- */
export interface PelamarFolders {
  pelamarFolderId: string;
  pelamarKey: string;
  formasiFolderId: string | null;
  formasiKey: string | null;
  folderByKategori: Record<KategoriName, string>;
}

/** Nama folder formasi: "<Jabatan> — <Unit Tujuan>" (brief §5). */
export function formasiFolderName(jabatan: string, unit: string | null): string {
  const j = String(jabatan || 'Formasi').trim();
  const u = String(unit || '').trim() || 'Umum';
  return (j + ' — ' + u).replace(/[\\/:*?"<>|]/g, '-').slice(0, 120);
}

/** Pastikan seluruh struktur folder pengajuan pelamar ada. Idempoten. */
export async function ensurePelamarFolders(opts: {
  userId: string;
  nama: string;
  lowongan?: { id: string; jabatan: string; unit: string | null } | null;
  ensureKategori: boolean;
}): Promise<PelamarFolders> {
  const roots = await ensureRootFolders();
  let formasiKey: string | null = null;
  let formasiFolderId: string | null = null;
  if (opts.lowongan && opts.lowongan.id) {
    formasiKey = 'formasi:' + opts.lowongan.id;
    formasiFolderId = await ensureFolder(
      formasiKey,
      formasiFolderName(opts.lowongan.jabatan, opts.lowongan.unit),
      roots.rootId,
      'root'
    );
  }
  const pelamarKey = 'pelamar:' + opts.userId;
  const pelamarName = (opts.nama || 'Pelamar') + ' (' + opts.userId + ')';
  const pelamarFolderId = await ensureFolder(
    pelamarKey,
    pelamarName,
    formasiFolderId || roots.belumId,
    formasiKey || 'belumpengajuan-root'
  );
  const folderByKategori = {} as Record<KategoriName, string>;
  if (opts.ensureKategori) {
    for (const kat of KATEGORI_NAMES) {
      folderByKategori[kat] = await ensureFolder(
        'kat:' + pelamarKey + ':' + kat,
        kat,
        pelamarFolderId,
        pelamarKey
      );
    }
  }
  return { pelamarFolderId, pelamarKey, formasiFolderId, formasiKey, folderByKategori };
}

/** Folder kategori tujuan untuk sebuah doc_key. */
export function kategoriFolderFor(f: PelamarFolders, docKey: string): string {
  const kat = kategoriFor(docKey);
  return f.folderByKategori[kat] || f.pelamarFolderId;
}

/* ---------- Folder avatar & recycle ---------- */
export async function ensureAvatarFolder(userId: string): Promise<string> {
  const roots = await ensureRootFolders();
  return await ensureFolder('avatar:' + userId, 'avatar-' + userId, roots.arsipId, 'arsip-root');
}

export async function ensureRecycleFolder(fileId: string): Promise<string> {
  const roots = await ensureRootFolders();
  return await ensureFolder('recycle:' + fileId, 'recycle-' + fileId, roots.arsipId, 'arsip-root');
}

export async function ensureTemplateRoot(): Promise<string> {
  const roots = await ensureRootFolders();
  return roots.templateId;
}
