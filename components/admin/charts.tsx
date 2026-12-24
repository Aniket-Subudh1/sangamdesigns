"use client";

import Link from "next/link";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { formatPrice } from "@/lib/format";
import { cn } from "./ui";

/* Hand-drawn charts in the admin colours. Every value is also in the table under the chart. */

export type Series = { key: string; label: string; color: "chart-1" | "chart-2" | "chart-3" | "muted"; values: (number | null)[] };

function compact(n: number) {
  const short = (value: number, unit: string) => `${Number(value.toFixed(value < 10 && value % 1 ? 1 : 0))}${unit}`;
  const abs = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (abs >= 10_000_000) return `${sign}₹${short(abs / 10_000_000, "Cr")}`;
  if (abs >= 100_000) return `${sign}₹${short(abs / 100_000, "L")}`;
  if (abs >= 10_000) return `${sign}₹${short(abs / 1000, "K")}`;
  return `${sign}${formatPrice(abs)}`;
}

/** Round axis steps: 1, 2 or 5 times a power of ten. */
function axis(max: number) {
  const rough = Math.max(max, 100) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const top = Math.ceil(Math.max(max, 1) / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/** A column with rounded top corners and a square base. */
function column(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

type TimeChartProps = { /** Full names, for the pop-up and the table. */ labels: string[]; tickLabels?: string[]; series: Series[]; kind: "line" | "column"; title: string; height?: number };

export function TimeChart(props: TimeChartProps) {
  if (props.series.every((s) => s.values.every((v) => !v))) return <p className="m-0 grid h-40 place-items-center rounded-xl bg-band px-4 text-center text-sm text-muted">Nothing to show here yet</p>;
  return <Plot {...props} />;
}

function Plot({ labels, tickLabels = labels, series, kind, title, height = 220 }: TimeChartProps) {
  const { ref, width } = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const pad = { top: 12, right: 12, bottom: 24, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const ticks = axis(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
  const top = ticks.at(-1)!;
  const n = labels.length;
  const band = plotW / Math.max(1, n);
  const xOf = (i: number) => pad.left + (kind === "column" ? band * (i + 0.5) : n > 1 ? (plotW * i) / (n - 1) : plotW / 2);
  const yOf = (v: number) => pad.top + plotH * (1 - v / top);
  /* As many date labels as fit without touching. */
  const every = Math.max(1, Math.ceil((n * 46) / plotW));
  const colW = Math.max(2, Math.min(24, (band * 0.68 - 2 * (series.length - 1)) / series.length));

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left - pad.left;
    const i = kind === "column" ? Math.floor(x / band) : Math.round((x / plotW) * (n - 1));
    setAt(Math.min(n - 1, Math.max(0, i)));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setAt((now) => Math.min(n - 1, Math.max(0, (now ?? (e.key === "ArrowRight" ? -1 : n)) + (e.key === "ArrowRight" ? 1 : -1))));
  };

  return (
    <div>
      {series.length > 1 ? (
        <ul className="m-0 mb-2 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-steel">
          {series.map((s) => (
            <li key={s.key} className="inline-flex items-center gap-1.5">
              <span className={kind === "line" ? "h-0.5 w-3.5 rounded-full" : "size-2.5 rounded-[3px]"} style={{ background: `var(--${s.color})` }} /> {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      <div ref={ref} className="relative">
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={`${title}. Use the left and right arrow keys to read each value.`} tabIndex={0} className="block touch-pan-y rounded-lg" onPointerMove={onMove} onPointerLeave={() => setAt(null)} onKeyDown={onKey} onBlur={() => setAt(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={yOf(t)} y2={yOf(t)} stroke="var(--line)" />
              <text x={pad.left - 8} y={yOf(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--muted)">
                {compact(t)}
              </text>
            </g>
          ))}
          {tickLabels.map((label, i) =>
            i % every === 0 ? (
              <text key={i} x={xOf(i)} y={height - 6} textAnchor={kind === "line" && i === 0 ? "start" : "middle"} fontSize="11" fill="var(--muted)">
                {label}
              </text>
            ) : null,
          )}
          {kind === "column"
            ? series.map((s, k) =>
                s.values.map((v, i) => {
                  if (!v || v < 0) return null;
                  const x = xOf(i) - (colW * series.length + 2 * (series.length - 1)) / 2 + k * (colW + 2);
                  return <path key={`${s.key}${i}`} d={column(x, yOf(v), colW, yOf(0) - yOf(v))} fill={`var(--${s.color})`} opacity={at === null || at === i ? 1 : 0.45} />;
                }),
              )
            : null}
          {kind === "line" && at !== null ? <line x1={xOf(at)} x2={xOf(at)} y1={pad.top} y2={pad.top + plotH} stroke="var(--muted)" strokeWidth="1" /> : null}
          {kind === "line"
            ? [...series].reverse().map((s) => {
                const points = s.values.flatMap((v, i) => (v === null ? [] : [[xOf(i), yOf(v)]]));
                if (!points.length) return null;
                const path = `M${points.map((p) => p.join(",")).join("L")}`;
                const end = points.at(-1)!;
                const main = s === series[0];
                const mark = at !== null && s.values[at] !== null && s.values[at] !== undefined ? [xOf(at), yOf(s.values[at]!)] : main ? end : null;
                return (
                  <g key={s.key}>
                    {main ? <path d={`${path}L${end[0]},${yOf(0)}L${points[0][0]},${yOf(0)}Z`} fill={`var(--${s.color})`} opacity="0.1" /> : null}
                    <path d={path} fill="none" stroke={`var(--${s.color})`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    {mark ? <circle cx={mark[0]} cy={mark[1]} r="4.5" fill={`var(--${s.color})`} stroke="var(--card)" strokeWidth="2" /> : null}
                  </g>
                );
              })
            : null}
        </svg>
        {at !== null ? (
          <div className="pointer-events-none absolute top-0 z-10 min-w-32 rounded-xl border border-line bg-card px-3 py-2 text-xs shadow-pop" style={{ left: Math.min(Math.max(xOf(at), 80), width - 80), transform: "translateX(-50%)" }} role="status">
            <p className="m-0 mb-1 text-muted">{labels[at]}</p>
            {series.map((s) =>
              s.values[at] === null || s.values[at] === undefined ? null : (
                <p key={s.key} className="m-0 flex items-center gap-2 whitespace-nowrap">
                  <span className="h-0.5 w-3 rounded-full" style={{ background: `var(--${s.color})` }} />
                  <strong className="font-semibold text-ink tabular-nums">{formatPrice(s.values[at]!)}</strong>
                  {series.length > 1 ? <span className="text-muted">{s.label}</span> : null}
                </p>
              ),
            )}
          </div>
        ) : null}
      </div>
      <details className="text-xs text-muted">
        <summary className="w-fit cursor-pointer py-3 hover:text-ink">Show as a table</summary>
        <div className="max-h-60 overflow-auto rounded-xl border border-line">
          <table className="w-full border-collapse text-left tabular-nums [&_td]:px-3 [&_td]:py-1.5 [&_th]:px-3 [&_th]:py-1.5 [&_th]:font-medium">
            <thead className="sticky top-0 bg-band">
              <tr>
                <th scope="col">Date</th>
                {series.map((s) => (
                  <th key={s.key} scope="col" className="text-right">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {labels.map((label, i) => (
                <tr key={label}>
                  <td>{label}</td>
                  {series.map((s) => (
                    <td key={s.key} className="text-right text-ink">
                      {s.values[i] === null || s.values[i] === undefined ? "–" : formatPrice(s.values[i]!)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Ranked amounts as bars, with the value always written out. */
export function BarList({ rows, color = "chart-1" }: { rows: { key: string; label: string; value: number; detail?: string; href?: string }[]; color?: Series["color"] }) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="m-0 grid list-none gap-3 p-0">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            {r.href ? (
              <Link href={r.href} className="min-w-0 truncate -my-1 py-1 text-ink hover:text-accent pointer-coarse:-my-2.5 pointer-coarse:py-2.5">
                {r.label}
              </Link>
            ) : (
              <span className="min-w-0 truncate text-ink">{r.label}</span>
            )}
            <span className="shrink-0 text-xs text-muted">
              {r.detail ? `${r.detail} · ` : ""}
              <strong className="text-[13px] font-semibold text-ink tabular-nums">{formatPrice(r.value)}</strong>
            </span>
          </div>
          <span className="block h-2 rounded-r-[4px] bg-band">
            <span className="block h-2 min-w-0.5 rounded-r-[4px]" style={{ width: `${(Math.max(0, r.value) / top) * 100}%`, background: `var(--${color})` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export type Ring = { label: string; detail: string; percent: number | null; color: Series["color"] };

/** Three "how far along" rings. The numbers are always beside them. */
export function Rings({ rings }: { rings: Ring[] }) {
  const size = 140;
  const stroke = 11;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90" aria-hidden="true">
        {rings.map((r, i) => {
          const radius = (size - stroke) / 2 - i * (stroke + 4);
          const around = 2 * Math.PI * radius;
          const filled = (Math.min(100, Math.max(0, r.percent ?? 0)) / 100) * around;
          return (
            <g key={r.label} fill="none" strokeWidth={stroke}>
              <circle cx={size / 2} cy={size / 2} r={radius} stroke="var(--band)" />
              {filled > 0 ? <circle cx={size / 2} cy={size / 2} r={radius} stroke={`var(--${r.color})`} strokeLinecap="round" strokeDasharray={`${filled} ${around - filled}`} /> : null}
            </g>
          );
        })}
      </svg>
      <ul className="m-0 grid min-w-44 flex-1 list-none gap-3 p-0">
        {rings.map((r) => (
          <li key={r.label} className="flex items-start gap-2.5">
            <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: `var(--${r.color})` }} />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] text-ink">{r.label}</span>
              <span className="block text-xs text-muted">{r.detail}</span>
            </span>
            <strong className={cn("text-sm font-semibold tabular-nums", r.percent === null && "text-muted")}>{r.percent === null ? "–" : `${Math.round(r.percent)}%`}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
