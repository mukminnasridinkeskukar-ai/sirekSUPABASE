/**
 * Grafik SVG ringan buatan sendiri (tanpa library visualisasi berat).
 * Bar chart dan donut chart untuk dashboard, hemat bandwidth (beberapa KB).
 */
export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
}

const PALETTE = ['#12857a', '#7c3aed', '#0ea5e9', '#16a34a', '#f59e0b', '#ef4444', '#64748b'];

export function BarChart({ data, height = 180, valueSuffix = '' }: {
  data: ChartDatum[];
  height?: number;
  valueSuffix?: string;
}) {
  if (data.length === 0) {
    return <p className="py-8 text-center text-xs text-slate-400">Belum ada data.</p>;
  }
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="space-y-2.5" role="img" aria-label="Grafik batang">
      {data.map((d, i) => (
        <div key={d.label} className="flex items-center gap-2">
          <span className="w-28 shrink-0 truncate text-xs text-slate-600 dark:text-slate-300" title={d.label}>{d.label}</span>
          <div className="h-4 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${Math.max(2, (d.value / max) * 100)}%`, backgroundColor: d.color ?? PALETTE[i % PALETTE.length] }}
            />
          </div>
          <span className="w-12 shrink-0 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">
            {d.value}{valueSuffix}
          </span>
        </div>
      ))}
    </div>
  );
}

export function FunnelChart({ data }: { data: ChartDatum[] }) {
  if (data.length === 0) return <p className="py-8 text-center text-xs text-slate-400">Belum ada data.</p>;
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex flex-col items-center gap-1.5 py-2" role="img" aria-label="Grafik corong tahapan">
      {data.map((d, i) => {
        const pct = Math.max(6, (d.value / max) * 100);
        return (
          <div key={d.label} className="flex w-full items-center gap-2">
            <div
              className="flex h-9 items-center justify-center rounded-md text-xs font-semibold text-white"
              style={{ width: `${pct}%`, backgroundColor: PALETTE[i % PALETTE.length], minWidth: 60 }}
              title={`${d.label}: ${d.value}`}
            >
              {d.value}
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-300">{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function DonutChart({ data, size = 140, centerLabel, centerValue }: {
  data: ChartDatum[];
  size?: number;
  centerLabel?: string;
  centerValue?: string | number;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) return <p className="py-8 text-center text-xs text-slate-400">Belum ada data.</p>;
  const r = size / 2 - 14;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <svg width={size} height={size} role="img" aria-label="Grafik donat">
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {data.map((d, i) => {
            const frac = d.value / total;
            const dash = `${frac * c} ${c - frac * c}`;
            const offset = -acc * c;
            acc += frac;
            return (
              <circle
                key={d.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                strokeWidth={16}
                stroke={d.color ?? PALETTE[i % PALETTE.length]}
                strokeDasharray={dash}
                strokeDashoffset={offset}
              />
            );
          })}
        </g>
        {centerValue !== undefined ? (
          <>
            <text x="50%" y="47%" textAnchor="middle" className="fill-slate-800 text-lg font-bold dark:fill-slate-100" style={{ fontSize: 18 }}>
              {centerValue}
            </text>
            <text x="50%" y="60%" textAnchor="middle" className="fill-slate-400" style={{ fontSize: 10 }}>
              {centerLabel}
            </text>
          </>
        ) : null}
      </svg>
      <ul className="space-y-1.5">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: d.color ?? PALETTE[i % PALETTE.length] }} />
            <span className="text-slate-600 dark:text-slate-300">{d.label}</span>
            <span className="font-semibold text-slate-800 dark:text-slate-100">{d.value}</span>
            <span className="text-slate-400">({Math.round((d.value / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
