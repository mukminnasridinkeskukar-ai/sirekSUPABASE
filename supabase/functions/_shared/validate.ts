/* ==================================================================
   SIREK v2.4.0 — _shared/validate.ts
   Validasi server-side unggahan — PARITY PERSIS dengan:
   - trigger sirek_guard_files_write (supabase/15-standar-dokumen.sql)
   - bucket Storage file_size_limit/allowed_mime_types (04-storage.sql)
   - validasi browser (validasiBerkasUpload pada views-pelamar)
   Pelamar tetap divalidasi di browser & trigger; Edge Function
   memvalidasi ULANG di sini (defense in depth, server-side).
   ================================================================== */

export const DOC_KEYS_RESMI = [
  'surat_lamaran',
  'identitas_ktp_npwp_kk',
  'pendidikan_ijazah_transkrip_str',
  'cv_sertifikat_pengalaman',
  'pasfoto',
] as const;

export const PDF_MIME = 'application/pdf';
export const MAX_BYTES = 204_800;        // 200 KB — ambang bucket (inklusif)
export const PDF_MAX_BYTES = 102_400;    // 100 KB — dokumen PDF resmi (inklusif)
export const FOTO_MIN_BYTES = 51_200;    // 50 KB — pasfoto (inklusif)
export const FOTO_MAX_BYTES = 204_800;   // 200 KB — pasfoto (inklusif)

export const ALLOWED_MIMES = ['application/pdf', 'image/jpeg', 'image/png'];

/** Magic bytes (isi, bukan klaim ekstensi). */
export function sniffMime(bytes: Uint8Array): string | null {
  if (bytes.length < 8) return null;
  // PDF: %PDF-
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) return PDF_MIME;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  return null;
}

export interface ValidationResult {
  ok: boolean;
  status: number;
  code?: string;
  message?: string;
  mime: string;
}

/** Validasi unggahan dokumen pelamar (kind='dokumen'). */
export function validateDokumen(key: string, claimedMime: string, bytes: Uint8Array): ValidationResult {
  if (!DOC_KEYS_RESMI.includes(key as (typeof DOC_KEYS_RESMI)[number])) {
    return { ok: false, status: 400, code: 'FILE_VALIDATION',
      message: 'Jenis dokumen "' + key + '" bukan bagian dari 5 kategori resmi SIREK (surat_lamaran, identitas_ktp_npwp_kk, pendidikan_ijazah_transkrip_str, cv_sertifikat_pengalaman, pasfoto).', mime: claimedMime };
  }
  const real = sniffMime(bytes);
  if (!real) {
    return { ok: false, status: 400, code: 'FILE_VALIDATION',
      message: 'Isi berkas bukan PDF/JPG/PNG yang sah — unggah ulang berkas yang sah.', mime: claimedMime };
  }
  if (bytes.length <= 0) {
    return { ok: false, status: 400, code: 'FILE_VALIDATION',
      message: 'Berkas kosong — unggah ulang berkas yang sah.', mime: claimedMime };
  }
  if (bytes.length > MAX_BYTES) {
    return { ok: false, status: 400, code: 'FILE_VALIDATION',
      message: 'Ukuran berkas melebihi batas maksimal 200 KB.', mime: claimedMime };
  }
  if (key === 'pasfoto') {
    if (real !== 'image/jpeg' && real !== 'image/png') {
      return { ok: false, status: 400, code: 'FILE_VALIDATION',
        message: 'Pasfoto harus menggunakan format JPG, JPEG, atau PNG.', mime: claimedMime };
    }
    if (bytes.length < FOTO_MIN_BYTES) {
      return { ok: false, status: 400, code: 'FILE_VALIDATION',
        message: 'Ukuran pasfoto minimal 50 KB.', mime: claimedMime };
    }
    if (bytes.length > FOTO_MAX_BYTES) {
      return { ok: false, status: 400, code: 'FILE_VALIDATION',
        message: 'Ukuran pasfoto maksimal 200 KB.', mime: claimedMime };
    }
    return { ok: true, status: 200, mime: real };
  }
  if (real !== PDF_MIME) {
    return { ok: false, status: 400, code: 'FILE_VALIDATION',
      message: 'Format dokumen harus PDF.', mime: claimedMime };
  }
  if (bytes.length > PDF_MAX_BYTES) {
    return { ok: false, status: 400, code: 'FILE_VALIDATION',
      message: 'Ukuran maksimal dokumen adalah 100 KB.', mime: claimedMime };
  }
  return { ok: true, status: 200, mime: real };
}

/** Validasi unggahan template panitia (kind='template') — MIME & batas bucket. */
export function validateTemplate(claimedMime: string, bytes: Uint8Array): ValidationResult {
  const real = sniffMime(bytes) || (claimedMime && ALLOWED_MIMES.includes(claimedMime) ? claimedMime : null);
  if (!real) {
    return { ok: false, status: 400, code: 'FILE_VALIDATION',
      message: 'Template harus berformat PDF/JPG/PNG.', mime: claimedMime };
  }
  return { ok: true, status: 200, mime: real };
}

/** Validasi unggahan avatar (kind='avatar'). */
export function validateAvatar(claimedMime: string, bytes: Uint8Array): ValidationResult {
  const real = sniffMime(bytes);
  if (!real || (real !== 'image/jpeg' && real !== 'image/png')) {
    return { ok: false, status: 400, code: 'FOTO_VALIDATION',
      message: 'Foto profil harus berformat JPG/JPEG/PNG.', mime: claimedMime };
  }
  if (bytes.length > MAX_BYTES * 8) {
    return { ok: false, status: 400, code: 'FOTO_VALIDATION',
      message: 'Ukuran foto profil terlalu besar.', mime: claimedMime };
  }
  return { ok: true, status: 200, mime: real };
}

/** Nama standar berkas (ketentuan E.3 v2.1.0) — sama dengan DOC_STORAGE_NAMES. */
const DOC_STORAGE_NAMES: Record<string, string> = {
  'surat_lamaran': 'surat-lamaran',
  'identitas_ktp_npwp_kk': 'identitas-ktp-npwp-kk',
  'pendidikan_ijazah_transkrip_str': 'pendidikan-ijazah-transkrip-str',
  'cv_sertifikat_pengalaman': 'cv-sertifikat-pengalaman',
  'pasfoto': 'pasfoto',
};

export function docStorageName(key: string): string {
  return DOC_STORAGE_NAMES[key] || String(key).replace(/[^a-z0-9-]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'dokumen';
}

export function extOf(name: string, mime: string): string {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(String(name || ''));
  if (m) return m[1].toLowerCase();
  const mm: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' };
  return mm[mime] || 'bin';
}

export async function sha256Hex(bytes: Uint8Array): Promise<string | null> {
  try {
    const hash = await crypto.subtle.digest('SHA-256', bytes.slice().buffer as ArrayBuffer);
    return Array.from(new Uint8Array(hash)).map((b) => ('0' + b.toString(16)).slice(-2)).join('');
  } catch (_e) {
    return null;
  }
}

export function b64ToBytes(b64: string): Uint8Array | null {
  try {
    const bin = atob(String(b64 || '').trim());
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch (_e) {
    return null;
  }
}
