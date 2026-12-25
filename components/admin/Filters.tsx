"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Spinner } from "./Dialog";
import { SearchBox } from "./fields";
import { startMoving, useMoving } from "./moving";
import { buttonClass, cn, inputClass } from "./ui";

/* Filters live in the page address, so Back, reload and shared links keep them. */

function useQuery() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const href = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  const go = (changes: Record<string, string | null>) => {
    startMoving(href(changes));
    start(() => router.replace(href(changes), { scroll: false }));
  };
  return { params, pathname, pending, href, go };
}

export function SearchFilter({ placeholder }: { placeholder: string }) {
  const { params, pending, go } = useQuery();
  const current = params.get("q") ?? "";
  const [text, setText] = useState(current);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <span className="relative flex min-w-48 basis-full items-center sm:flex-1 sm:basis-0">
      <SearchBox
        value={text}
        placeholder={placeholder}
        onChange={(value) => {
          setText(value);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => go({ q: value.trim() || null }), 280);
        }}
      />
      {pending ? (
        <span className="absolute right-9 text-muted">
          <Spinner size={14} />
        </span>
      ) : null}
    </span>
  );
}

export function SelectFilter({ name, label, options }: { name: string; label: string; options: readonly { key: string; label: string; indent?: boolean }[] }) {
  const { params, go } = useQuery();
  const value = params.get(name) ?? "";
  return (
    <select aria-label={label} value={value} onChange={(e) => go({ [name]: e.target.value || null })} className={cn(inputClass, "w-auto! min-w-32! flex-1 sm:max-w-44 sm:flex-none", value && "border-accent text-accent-deep")}>
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o.key} value={o.key}>
          {o.indent ? `\u2003${o.label}` : o.label}
        </option>
      ))}
    </select>
  );
}

export function DateFilter({ name, label }: { name: string; label: string }) {
  const { params, go } = useQuery();
  return (
    <label className="grid min-w-0 flex-1 gap-1 text-xs text-muted sm:flex sm:flex-none sm:items-center sm:gap-2">
      {label}
      <input type="date" value={params.get(name) ?? ""} onChange={(e) => go({ [name]: e.target.value || null })} className={cn(inputClass, "px-2.5 sm:w-auto!")} />
    </label>
  );
}

/** Tabs that filter the list below, with counts. */
export function TabFilter({ name, tabs }: { name: string; tabs: { key: string; label: string; count?: number }[] }) {
  const { params, pathname, href } = useQuery();
  const moving = useMoving();
  const value = (moving?.pathname === pathname ? moving.searchParams : params).get(name) ?? "";
  return (
    <nav aria-label="Filter" className="no-scrollbar -mx-1 flex min-w-0 gap-1 overflow-x-auto px-1 py-0.5">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={href({ [name]: t.key || null })}
          replace
          scroll={false}
          aria-current={value === t.key ? "true" : undefined}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-steel hover:bg-band aria-[current]:bg-ink aria-[current]:text-card"
        >
          {t.label}
          {t.count !== undefined ? <span className="text-xs tabular-nums opacity-70">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function Pager({ page, pages, total, noun }: { page: number; pages: number; total: number; noun: string }) {
  const { href } = useQuery();
  if (pages <= 1) return null;
  const to = (n: number) => href({ page: n > 1 ? String(n) : null });
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-muted sm:px-5">
      <span>
        Page {page} of {pages} · {total.toLocaleString("en-IN")} {noun}
      </span>
      <span className="flex gap-2">
        <Link href={to(page - 1)} aria-disabled={page <= 1} aria-label="Previous page" className={cn(buttonClass("secondary", "icon"), page <= 1 && "pointer-events-none opacity-40")}>
          <ChevronLeft size={16} />
        </Link>
        <Link href={to(page + 1)} aria-disabled={page >= pages} aria-label="Next page" className={cn(buttonClass("secondary", "icon"), page >= pages && "pointer-events-none opacity-40")}>
          <ChevronRight size={16} />
        </Link>
      </span>
    </div>
  );
}

/** Tabs that move between the pages of one area. `counts` are things waiting on each page, by address. */
export function AreaTabs({ tabs, counts = {} }: { tabs: { href: string; label: string }[]; counts?: Record<string, number> }) {
  const here = usePathname();
  const pathname = useMoving()?.pathname ?? here;
  return (
    <nav aria-label="Section" className="no-scrollbar flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-card p-1 shadow-card">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={pathname === t.href ? "page" : undefined} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium text-steel hover:bg-band aria-[current]:bg-accent aria-[current]:text-on-accent">
          {t.label}
          {counts[t.href] ? <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-stitch px-1 text-[11px] font-semibold text-card tabular-nums">{counts[t.href]}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
