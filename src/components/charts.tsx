type Datum = { label: string; value: number };

const palette = ["#7f5416", "#a67121", "#d4a95f", "#ecd6ab", "#5c4a36"];

function formatShortAxisLabel(label: string): string {
  const ymMatch = label.match(/^(\d{4})-(\d{2})$/);
  if (ymMatch) {
    const dt = new Date(Number(ymMatch[1]), Number(ymMatch[2]) - 1, 1);
    return dt.toLocaleString("en-IN", { month: "short" });
  }
  return label.split(" ")[0].slice(0, 3);
}

export function AreaChart({ data, format }: { data: Datum[]; format: (value: number) => string }) {
  if (data.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-muted sm:h-56">
        No data recorded yet.
      </div>
    );
  }
  const width = 600;
  const height = 200;
  const max = Math.max(1, ...data.map((datum) => datum.value)) * 1.1;
  const points = data.map((datum, i) => [
    data.length === 1 ? width / 2 : (i / (data.length - 1)) * width,
    height - (datum.value / max) * height,
  ]);
  const line = points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

  return (
    <figure className="min-w-0">
      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="h-44 w-full sm:h-56"
          role="img"
          aria-label={data.map((datum) => `${datum.label}: ${format(datum.value)}`).join(", ")}
        >
          <defs>
            <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a67121" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#a67121" stopOpacity={0} />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((step) => (
            <line
              key={step}
              x1={0}
              x2={width}
              y1={height * step}
              y2={height * step}
              stroke="#ece2d0"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={`${line} L${width} ${height} L0 ${height} Z`} fill="url(#area-fill)" />
          <path d={line} fill="none" stroke="#a67121" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="absolute inset-0 flex">
          {data.map((datum) => (
            <div key={datum.label} title={`${datum.label}: ${format(datum.value)}`} className="flex-1 hover:bg-primary/5" />
          ))}
        </div>
        <span className="absolute top-0 left-0 text-[11px] text-muted sm:text-xs">{format(max)}</span>
      </div>
      <figcaption className="mt-2 flex justify-between gap-1 text-[10px] text-muted sm:text-[11px]">
        {data.map((datum, i) => (
          <span
            key={datum.label}
            className={i % 3 !== 0 ? "hidden sm:inline" : ""}
          >
            {datum.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

export function ColumnChart({ data, format }: { data: Datum[]; format: (value: number) => string }) {
  if (data.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-muted sm:h-56">
        No monthly records yet.
      </div>
    );
  }

  const max = Math.max(1, ...data.map((datum) => datum.value));

  return (
    <div className="relative">
      <div className="flex h-48 items-end gap-2 pt-5 sm:h-56 sm:gap-3">
        {data.map((datum) => {
          const pct = datum.value > 0 ? Math.max(8, Math.round((datum.value / max) * 100)) : 0;
          return (
            <div
              key={datum.label}
              className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5 text-center"
            >
              <span className="text-[10px] font-semibold tabular-nums text-[#6A5F51] group-hover:text-[#0A0A0A]">
                {format(datum.value)}
              </span>
              <div className="flex w-full max-w-12 flex-1 items-end justify-center">
                {pct > 0 ? (
                  <div
                    title={`${datum.label}: ${format(datum.value)}`}
                    className="w-full rounded-t-lg bg-[#D4AF37]/80 transition-all duration-200 group-hover:bg-[#7F5416]"
                    style={{ height: `${pct}%` }}
                  />
                ) : (
                  <div
                    title={`${datum.label}: ${format(datum.value)}`}
                    className="h-1 w-full rounded-full bg-[#E6DFCF]"
                  />
                )}
              </div>
              <span className="w-full truncate text-[10px] font-medium text-muted sm:text-[11px]">
                {formatShortAxisLabel(datum.label)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DonutChart({ data, format, centerLabel }: { data: Datum[]; format: (value: number) => string; centerLabel: string }) {
  const total = data.reduce((sum, datum) => sum + datum.value, 0);
  if (data.length === 0 || total <= 0) {
    return (
      <div className="flex h-40 items-center justify-center text-xs text-muted">
        No data recorded yet.
      </div>
    );
  }
  const offsets = data.map((_, i) => data.slice(0, i).reduce((sum, datum) => sum + (datum.value / total) * 100, 0));

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-6">
      <div className="relative h-36 w-36 shrink-0 sm:h-40 sm:w-40">
        <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90" aria-hidden>
          {data.map((datum, i) => {
            const share = (datum.value / total) * 100;
            return (
              <circle
                key={datum.label}
                cx={21}
                cy={21}
                r={15.915}
                fill="none"
                stroke={palette[i % palette.length]}
                strokeWidth={6}
                strokeDasharray={`${share} ${100 - share}`}
                strokeDashoffset={-offsets[i]}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-base font-semibold sm:text-lg">{format(total)}</span>
          <span className="text-[11px] text-muted">{centerLabel}</span>
        </div>
      </div>
      <ul className="w-full space-y-2 text-xs sm:min-w-36 sm:flex-1 sm:space-y-2.5 sm:text-sm">
        {data.map((datum, i) => (
          <li key={datum.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: palette[i % palette.length] }} />
            <span className="min-w-0 flex-1 truncate">{datum.label}</span>
            <span className="shrink-0 text-muted">{((datum.value / total) * 100).toFixed(0)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarList({ data, format }: { data: (Datum & { note?: string })[]; format: (value: number) => string }) {
  if (data.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center text-xs text-muted">
        No records available yet.
      </div>
    );
  }
  const max = Math.max(1, ...data.map((datum) => datum.value));

  return (
    <ul className="space-y-3 sm:space-y-3.5">
      {data.map((datum) => (
        <li key={datum.label} className="min-w-0">
          <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs sm:gap-3 sm:text-sm">
            <span className="min-w-0 truncate">
              {datum.label}
              {datum.note && <span className="ml-1.5 text-[11px] text-muted sm:ml-2 sm:text-xs">{datum.note}</span>}
            </span>
            <span className="shrink-0 font-medium text-muted">{format(datum.value)}</span>
          </div>
          <div className="h-2 rounded-full bg-tint">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max((datum.value / max) * 100, 1)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
