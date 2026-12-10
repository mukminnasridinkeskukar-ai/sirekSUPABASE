/**
 * Pemilih adapter data SIREK.
 * - Bila VITE_SUPABASE_URL terisi: adapter Supabase (produksi, RLS aktif).
 * - Bila tidak: adapter demo (data tersimpan di browser, jelas ditandai MODE DEMO).
 * Keduanya mengimplementasikan interface DataSource yang sama.
 */
import type { DataSource } from './types';

let instance: DataSource | null = null;
let initializing: Promise<DataSource> | null = null;

export const hasSupabaseConfig = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY,
);

export function getDataSource(): Promise<DataSource> {
  if (instance) return Promise.resolve(instance);
  if (initializing) return initializing;
  initializing = (async () => {
    if (hasSupabaseConfig) {
      const m = await import('./supabase');
      instance = m.supabaseSource;
    } else {
      const m = await import('./demo');
      instance = m.demoSource;
    }
    return instance as DataSource;
  })();
  return initializing;
}
