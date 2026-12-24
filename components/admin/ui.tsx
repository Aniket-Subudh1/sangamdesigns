import { ArrowLeft, ArrowUpRight, ImageOff, type LucideIcon, TrendingDown, TrendingUp } from "lucide-react";
import { Photo } from "@/components/ui/Photo";
import Link from "next/link";
import type { ReactNode } from "react";
import { labelOf, ORDER_STATUSES, type OrderStatus, PAYMENT_STATES, type PaymentState, type Tone, VOID_STATUSES } from "@/lib/admin/types";

/* Building blocks for every admin screen. No client code, so server pages can use them too. */

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/* ---------- Class strings ---------- */

const buttonBase =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50";
const buttonTone = {
  primary: "bg-accent text-on-accent hover:bg-accent-deep",
  secondary: "border border-line bg-card text-ink hover:bg-band",
  ghost: "text-steel hover:bg-band hover:text-ink",
  danger: "bg-danger-tint text-danger hover:bg-danger hover:text-card",
} as const;
const buttonSize = { md: "h-10 px-4 text-sm", sm: "h-10 px-3 text-[13px]", icon: "size-10" } as const;

export function buttonClass(tone: keyof typeof buttonTone = "primary", size: keyof typeof buttonSize = "md") {
  return cn(buttonBase, buttonTone[tone], buttonSize[size]);
}

/* 16px on phones stops iOS zooming in when a field is tapped. */
export const inputClass =
  "h-10 w-full min-w-0 rounded-xl border border-line bg-card px-3 text-base text-ink outline-none transition-colors placeholder:text-muted focus:border-accent disabled:bg-band disabled:text-muted aria-invalid:border-danger sm:text-sm";
export const textareaClass = cn(inputClass, "h-auto min-h-20 resize-y py-2 leading-relaxed");
export const labelClass = "text-[13px] font-medium text-steel";

/* ---------- Layout ---------- */

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("min-w-0 rounded-2xl border border-line bg-card shadow-card", className)}>{children}</section>;
}

export function CardHead({ title, detail, href, hrefLabel = "View all", children }: { title: string; detail?: ReactNode; href?: string; hrefLabel?: string; children?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
      <div className="min-w-0">
        <h2 className="m-0 truncate text-sm font-semibold text-ink">{title}</h2>
        {detail ? <p className="m-0 text-xs text-muted">{detail}</p> : null}
      </div>
      {children}
      {href ? (
        <Link href={href} className="-my-2.5 inline-flex min-h-10 shrink-0 items-center gap-1 text-xs font-medium text-accent hover:underline">
          {hrefLabel} <ArrowUpRight size={12} />
        </Link>
      ) : null}
    </div>
  );
}

export function PageHead({ title, detail, back, children }: { title: ReactNode; detail?: ReactNode; back?: { href: string; label: string }; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        {back ? (
          <Link href={back.href} className="-mt-2 inline-flex min-h-10 items-center gap-1 pr-3 text-[13px] font-medium text-muted hover:text-ink">
            <ArrowLeft size={13} /> {back.label}
          </Link>
        ) : null}
        <h1 className="m-0 text-xl font-semibold tracking-tight text-ink">{title}</h1>
        {detail ? <p className="m-0 mt-0.5 text-[13px] text-muted">{detail}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

/** Page column: even gaps, room for the phone navigation at the bottom. */
export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return <div className={cn("grid min-w-0 content-start gap-4 px-3 pt-3 pb-28 sm:px-4 md:px-1 md:pt-1 md:pb-6 [&>*]:min-w-0", narrow && "mx-auto w-full max-w-3xl")}>{children}</div>;
}

export function Empty({ icon: Icon, title, detail, children }: { icon: LucideIcon; title: string; detail?: string; children?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-1 px-6 py-12 text-center">
      <span className="mb-2 grid size-11 place-items-center rounded-2xl bg-band text-muted">
        <Icon size={20} />
      </span>
      <p className="m-0 text-sm font-medium text-ink">{title}</p>
      {detail ? <p className="m-0 max-w-sm text-[13px] text-muted">{detail}</p> : null}
      {children ? <div className="mt-3 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: Tone; children: ReactNode }) {
  return <div className={cn("rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed", toneClass[tone])}>{children}</div>;
}

/* ---------- Status ---------- */

const toneClass: Record<Tone, string> = {
  info: "bg-accent-soft text-accent-deep",
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
  neutral: "bg-band text-steel",
};

export function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs leading-4 font-medium whitespace-nowrap", toneClass[tone])}>{children}</span>;
}
export function OrderPill({ status }: { status: OrderStatus }) {
  return <Pill tone={ORDER_STATUSES.find((s) => s.key === status)?.tone}>{labelOf(ORDER_STATUSES, status)}</Pill>;
}
/** Nothing is owed on a cancelled or returned order, so "Unpaid" is left off. */
export function PaymentPill({ order: { status, paymentState: state } }: { order: { status: OrderStatus; paymentState: PaymentState } }) {
  if (state === "unpaid" && VOID_STATUSES.includes(status)) return null;
  return <Pill tone={PAYMENT_STATES.find((s) => s.key === state)?.tone}>{labelOf(PAYMENT_STATES, state)}</Pill>;
}
export function StockPill({ stock, lowStockAt }: { stock: number; lowStockAt: number }) {
  if (stock === 0) return <Pill tone="danger">Sold out</Pill>;
  if (stock <= lowStockAt) return <Pill tone="warning">{stock} left</Pill>;
  return <Pill tone="success">{stock} in stock</Pill>;
}

/* ---------- Numbers ---------- */

export function KpiStrip({ children, count }: { children: ReactNode; count: number }) {
  return (
    <div className="@container overflow-hidden rounded-2xl border border-line bg-line shadow-card">
      <div
        className={cn(
          "grid grid-cols-2 gap-px",
          count >= 6 && "@min-[34rem]:grid-cols-3 @min-[64rem]:grid-cols-6",
          count === 5 && "@min-[34rem]:grid-cols-3 @min-[54rem]:grid-cols-5",
          count === 4 && "@min-[42rem]:grid-cols-4",
          count === 3 && "@min-[34rem]:grid-cols-3",
          /* A lone last tile fills its row instead of leaving a hole. */
          "[&>*:last-child:nth-child(odd)]:max-[34rem]:col-span-2",
        )}
      >
        {children}
      </div>
    </div>
  );
}

export type Delta = { text: string; up: boolean; good: boolean };

export function Kpi({ icon: Icon, label, value, detail, delta, href }: { icon: LucideIcon; label: string; value: string; detail?: string; delta?: Delta; href?: string }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-xs text-muted">{label}</span>
        {delta ? (
          <span className={cn("inline-flex shrink-0 items-center gap-0.5 text-xs font-medium", delta.good ? "text-success" : "text-danger")}>
            {delta.up ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {delta.text}
          </span>
        ) : null}
      </span>
      <span className="mt-2 flex items-end justify-between gap-2">
        <span className="min-w-0 truncate text-xl leading-tight font-semibold tracking-tight text-ink sm:text-[22px]">{value}</span>
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-band text-steel">
          <Icon size={15} strokeWidth={1.8} />
        </span>
      </span>
      {detail ? <span className="mt-1.5 block text-xs leading-4 text-muted">{detail}</span> : null}
    </>
  );
  const box = "flex min-w-0 flex-col bg-card px-3.5 py-3";
  return href ? (
    <Link href={href} className={cn(box, "transition-colors hover:bg-band")}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** Change against an earlier period; nothing to compare with shows no arrow. */
export function deltaOf(now: number, before: number, moreIsGood = true): Delta | undefined {
  if (!before || now === before) return undefined;
  const change = Math.round(((now - before) / before) * 100);
  if (!change) return undefined;
  return { text: `${Math.min(Math.abs(change), 999)}%`, up: change > 0, good: change > 0 === moreIsGood };
}

/* ---------- Bits ---------- */

export function Thumb({ src, size = 40, className }: { src: string | null | undefined; size?: number; className?: string }) {
  return (
    <span className={cn("relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-band text-muted", className)} style={{ width: size, height: size }}>
      {src ? <Photo src={src} alt="" fill sizes={`${size * 2}px`} className="object-cover" /> : <ImageOff size={Math.round(size * 0.4)} strokeWidth={1.5} />}
    </span>
  );
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? (words.at(-1)?.[0] ?? "") : "")).toUpperCase() || "?";
}
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent-deep" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initials(name)}
    </span>
  );
}

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("grid min-w-0 content-start gap-1.5", className)}>
      <span className={labelClass}>{label}</span>
      {children}
      {error ? <span className="text-xs text-danger">{error}</span> : hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

/** Label and value rows, for summaries. */
export function Line({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 text-sm", strong ? "font-semibold text-ink" : "text-steel")}>
      <span>{label}</span>
      <span className="text-right text-ink tabular-nums">{children}</span>
    </div>
  );
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
}
