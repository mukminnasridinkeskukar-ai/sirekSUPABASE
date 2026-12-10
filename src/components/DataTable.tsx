/**
 * Tabel data universal SIREK: kolom responsif, loading skeleton, empty state,
 * pagination. Data besar selalu dipaginasi dari sisi adapter (hemat bandwidth).
 */
import type { ReactNode } from 'react';
import { Pagination, SkeletonRows } from './ui';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  /** Sembunyikan kolom di layar kecil */
  hideOnMobile?: boolean;
}

export function DataTable<T>({ columns, rows, loading, error, empty, page, pageSize, total, onPage, footer }: {
  columns: Column<T>[];
  rows: T[];
  loading?: boolean;
  error?: string;
  empty?: ReactNode;
  page?: number;
  pageSize?: number;
  total?: number;
  onPage?: (p: number) => void;
  footer?: ReactNode;
}) {
  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-center text-sm text-red-600 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
        {error}
      </div>
    );
  }
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr className="border-b border-line dark:border-line-dark">
              {columns.map((c) => (
                <th key={c.key} className={`th ${c.hideOnMobile ? 'hidden md:table-cell' : ''} ${c.className ?? ''}`}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length}>
                  <SkeletonRows rows={4} />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-8 text-center text-sm text-slate-400">
                  {empty ?? 'Belum ada data.'}
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr
                  key={i}
                  className="border-b border-line/70 transition-colors last:border-0 hover:bg-slate-50 dark:border-line-dark/70 dark:hover:bg-slate-800/50"
                >
                  {columns.map((c) => (
                    <td key={c.key} className={`td ${c.hideOnMobile ? 'hidden md:table-cell' : ''} ${c.className ?? ''}`}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {footer}
      {page !== undefined && pageSize !== undefined && total !== undefined && onPage && !loading ? (
        <Pagination page={page} pageSize={pageSize} total={total} onPage={onPage} />
      ) : null}
    </div>
  );
}
