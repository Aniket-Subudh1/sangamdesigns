"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Card } from "./ui";

const parts = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true });
const dayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
const hourFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false });

function greeting(now: Date) {
  const hour = Number(hourFormat.format(now));
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** Welcome bar with India time. */
export function Greeting({ name, children }: { name: string; children?: ReactNode }) {
  /* Set after the page loads, so the server's clock never has to match the browser's. */
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 15_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);
  return (
    <Card className="relative flex flex-wrap items-center gap-x-6 gap-y-3 py-3.5 pr-4 pl-7 sm:pr-5 sm:pl-8">
      <span aria-hidden className="absolute inset-y-4 left-3 w-[3px] bg-[repeating-linear-gradient(180deg,var(--stitch)_0_8px,transparent_8px_13px)] sm:left-3.5" />
      <div className="min-w-0 flex-1 basis-48">
        <h1 className="m-0 truncate text-lg font-semibold tracking-tight text-ink">
          {now ? greeting(now) : "Hello"}, {name.split(" ")[0]}
        </h1>
        <p className="m-0 min-h-5 text-[13px] text-muted">{now ? dayFormat.format(now) : ""}</p>
      </div>
      <p className="m-0 min-w-20 text-right text-lg font-semibold tracking-tight text-ink tabular-nums">{now ? parts.format(now) : ""}</p>
      {children}
    </Card>
  );
}
