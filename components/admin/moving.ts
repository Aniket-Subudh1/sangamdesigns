"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

/*
 * Which admin page is being opened right now. The menu, tabs and progress line
 * use it to answer a click at once, while the next page is still on its way.
 */

let target: URL | null = null;
let giveUp: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: URL | null) {
  clearTimeout(giveUp);
  /* If the page never arrives, stop saying that it will. */
  if (next) giveUp = setTimeout(() => set(null), 15_000);
  if (next === target) return;
  target = next;
  listeners.forEach((tell) => tell());
}

/** Call just before opening a page from code. Links are noticed by themselves. */
export function startMoving(href: string) {
  const next = new URL(href, window.location.href);
  const same = next.pathname === window.location.pathname && next.search === window.location.search;
  if (!same && next.origin === window.location.origin && /^\/admin(\/|$)/.test(next.pathname)) set(next);
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => listeners.delete(tell);
}

/** The page being opened, or null. */
export function useMoving() {
  return useSyncExternalStore(subscribe, () => target, () => null);
}

/** Notices clicks on links, and when the new page has arrived. Used once, by the admin frame. */
export function useMovingWatch() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => () => set(null), [pathname, search]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      /* Next.js stops the browser's own navigation only for links it opens itself, so new tabs and downloads are left out. */
      if (e.defaultPrevented && link instanceof HTMLAnchorElement) startMoving(link.href);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
}
