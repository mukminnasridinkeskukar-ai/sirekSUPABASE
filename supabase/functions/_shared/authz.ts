/* ==================================================================
   SIREK v2.4.0 — _shared/authz.ts
   Resolusi identitas & otorisasi server-side — REPLIKA PERSIS kebijakan
   RLS yang berlaku (supabase/03-rls-policies.sql + 04-storage.sql):
   - files_read   : pemilik ATAU superadmin ATAU (staf & pelamar dalam
                    lingkup unit kewenangan staf tsb.)
   - unit-scoped  : operator/penguji/wawancara (terikat users.units);
                    kapdus = observer tidak terikat unit (baca semua);
                    superadmin bebas.
   - lowongan.unit kosong/null = umum (semua staf berwenang) — parity
     rewriteStaffUnitPull versi asli.
   - templates_read : seluruh akun terotentikasi; tulis superadmin.
   - avatar : pemilik ATAU superadmin (FIX AUDIT 14 Des 2026).
   ================================================================== */

import {
  sbSelect, sbSelectOne, sbInsert, authGetUser,
  strArr, jsonValue, safeText,
} from './supadb.ts';

export interface Actor {
  authUid: string;
  appId: string | null;          // users.id
  role: string;                  // users.role
  roles: string[];               // users.roles (fallback [role])
  units: string[];               // users.units
  active: boolean;
  name: string;
  isSuper: boolean;
  isStaff: boolean;              // operator/penguji/wawancara/kapdus/superadmin
  unitScoped: boolean;           // operator/penguji/wawancara (bukan super)
}

/** Ambil baris users aplikasi dari auth_uid Supabase Auth. */
export async function loadAppUser(authUid: string): Promise<Actor | null> {
  let rows: Record<string, unknown>[];
  try {
    rows = await sbSelect('users', 'auth_uid=eq.' + encodeURIComponent(authUid) +
      '&select=id,name,email,role,roles,units,active&limit=1');
  } catch (_e) {
    return null;
  }
  if (!rows.length) return null;
  const u = rows[0];
  const role = String(u.role || 'pelamar');
  const rolesRaw = strArr(u.roles);
  const roles = rolesRaw.length ? rolesRaw : [role];
  const isSuper = roles.includes('superadmin') || role === 'superadmin';
  const staffSet = ['operator', 'penguji', 'wawancara', 'kapdus', 'superadmin'];
  const isStaff = roles.some((r) => staffSet.includes(r)) || staffSet.includes(role);
  const unitScopedSet = ['operator', 'penguji', 'wawancara'];
  const unitScoped = !isSuper && (roles.some((r) => unitScopedSet.includes(r)) || unitScopedSet.includes(role));
  return {
    authUid,
    appId: u.id ? String(u.id) : null,
    role,
    roles,
    units: strArr(u.units),
    active: u.active !== false,
    name: String(u.name || ''),
    isSuper,
    isStaff,
    unitScoped,
  };
}

/** Resolusi aktor dari header Authorization: Bearer <jwt> pengguna.
 *  JWT divalidasi ke GoTrue (server-side), BUKAN sekadar dipercaya. */
export async function resolveActor(req: Request): Promise<Actor | null> {
  const h = req.headers.get('Authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) return null;
  const user = await authGetUser(m[1].trim());
  if (!user) return null;
  const actor = await loadAppUser(user.id);
  if (!actor || !actor.appId || !actor.active) return null;
  return actor;
}

/** Apakah pelamar (ownerId) berada dalam lingkup unit aktor — parity
 *  sirek_pelamar_in_unit_scope(): cukup SATU lamaran milik pelamar pada
 *  lowongan berunit umum (null/'') atau berunit ∈ actor.units. */
export async function pelamarInUnitScope(actor: Actor, ownerId: string): Promise<boolean> {
  if (!actor.unitScoped) return true;
  let lams: Record<string, unknown>[];
  try {
    lams = await sbSelect('lamaran', 'pelamar_id=eq.' + encodeURIComponent(ownerId) + '&select=lowongan_id&limit=200');
  } catch (_e) {
    return false; // gagal baca → gagal tertutup
  }
  if (!lams.length) return false;
  const ids = Array.from(new Set(lams.map((l) => String(l.lowongan_id || '')).filter(Boolean)));
  if (!ids.length) return false;
  const inQ = '(' + ids.map((x) => '"' + x.replace(/"/g, '') + '"').join(',') + ')';
  let los: Record<string, unknown>[];
  try {
    los = await sbSelect('lowongan', 'id=in.' + encodeURIComponent(inQ) + '&select=id,unit&limit=200');
  } catch (_e) {
    return false;
  }
  return los.some((lo) => {
    const unit = String(lo.unit || '').trim();
    return unit === '' || actor.units.includes(unit);
  });
}

/** files_read parity — hak PRATINJAU dokumen pelamar. */
export async function canReadDokumen(actor: Actor, ownerId: string): Promise<{ ok: boolean; code?: string; status: number }> {
  if (ownerId === actor.appId) return { ok: true, status: 200 };
  if (actor.isSuper) return { ok: true, status: 200 };
  if (actor.isStaff) {
    const inScope = await pelamarInUnitScope(actor, ownerId);
    if (inScope) return { ok: true, status: 200 };
    return { ok: false, status: 403, code: 'UNIT_FORBIDDEN' };
  }
  return { ok: false, status: 403, code: 'FORBIDDEN_FILE' };
}

/** files_write_own/files_admin parity — hak UNGGAH/HAPUS dokumen. */
export function canWriteDokumen(actor: Actor, ownerId: string): boolean {
  return ownerId === actor.appId || actor.isSuper;
}

/** templates_read parity. */
export function canReadTemplate(_actor: Actor): boolean {
  return true;
}

/** templates_admin parity. */
export function canWriteTemplate(actor: Actor): boolean {
  return actor.isSuper;
}

/** arsip-sirek (avatar) parity: pemilik ATAU superadmin. */
export function canReadAvatar(actor: Actor, ownerId: string): boolean {
  return ownerId === actor.appId || actor.isSuper;
}

/* ---------- Audit akses dokumen (document_access_logs) ---------- */
export async function logDocumentAccess(row: {
  file_id: number | null;
  user_id: string | null;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  ok: boolean;
}): Promise<void> {
  try {
    await sbInsert('document_access_logs', {
      file_id: row.file_id,
      user_id: row.user_id,
      actor_id: row.actor_id,
      actor_role: row.actor_role,
      action: row.action,
      ok: row.ok,
    });
  } catch (_e) { /* audit tidak boleh menggagalkan akses */ }
}

/* ---------- Catatan baris DB util ---------- */
export function rowStr(row: Record<string, unknown>, k: string): string | null {
  const v = row[k];
  return (v === null || v === undefined) ? null : String(v);
}

export function rowNum(row: Record<string, unknown>, k: string): number | null {
  const v = jsonValue(row[k], null);
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function maybeSingle(table: string, query: string): Promise<Record<string, unknown> | null> {
  try {
    return await sbSelectOne(table, query);
  } catch (_e) {
    return null;
  }
}

export async function safeSel(table: string, query: string): Promise<Record<string, unknown>[]> {
  try {
    return await sbSelect(table, query);
  } catch (_e) {
    return [];
  }
}

export { safeText };
