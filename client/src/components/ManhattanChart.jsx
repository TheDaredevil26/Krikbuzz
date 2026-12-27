import React from 'react';

export default function ManhattanChart({ overByOver = [] }) {
  if (!overByOver || overByOver.length === 0) return null;

  const maxRuns = Math.max(12, ...overByOver.map((o) => o.runs));
  const chartHeight = 76;
  const barWidth = 28;
  const gap = 14;
  const totalWidth = Math.max(220, overByOver.length * (barWidth + gap) + gap);

  return (
    <section
      aria-label="Over-by-over Manhattan chart"
      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
    >
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
          Runs Per Over (Manhattan)
        </h3>
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Runs
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Wicket
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${totalWidth} ${chartHeight + 24}`}
          className="h-28 w-full min-w-[240px]"
          role="img"
          aria-label="Bar chart of runs scored per over"
        >
          {overByOver.map((o, idx) => {
            const x = gap + idx * (barWidth + gap);
            const barH = Math.max(4, Math.round((o.runs / maxRuns) * (chartHeight - 18)));
            const y = chartHeight - barH;
            const barColor =
              o.runs >= 12 ? '#4f46e5' : o.runs >= 8 ? '#10b981' : '#0ea5e9';

            return (
              <g key={o.over}>
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx="5"
                  fill={barColor}
                  className="transition-all duration-300"
                />
                <text
                  x={x + barWidth / 2}
                  y={y - 4}
                  textAnchor="middle"
                  className="fill-slate-700 text-[10px] font-bold"
                >
                  {o.runs}
                </text>
                {o.wickets > 0 && (
                  <circle
                    cx={x + barWidth / 2}
                    cy={Math.max(5, y - 14)}
                    r="3.5"
                    fill="#dc2626"
                  />
                )}
                <text
                  x={x + barWidth / 2}
                  y={chartHeight + 14}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-medium"
                >
                  Ov {o.over + 1}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
