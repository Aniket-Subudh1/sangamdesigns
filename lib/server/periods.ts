import "server-only";
import { addDays, addMonths, daysBetween, formatDate, istDay, istStart, monthStart } from "@/lib/dates";
import { param } from "./lists";
import type { Range } from "./reports";

export const PERIODS = [
  { key: "", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "90-days", label: "Last 90 days" },
  { key: "year", label: "This financial year" },
  { key: "last-year", label: "Last financial year" },
  { key: "custom", label: "Choose dates" },
];

const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** The dates picked on a money page. India's financial year starts on 1 April. */
export function readPeriod(params: Record<string, string | string[] | undefined>): Range & { key: string; text: string } {
  const today = istDay(new Date());
  const start = monthStart(today);
  const year = Number(today.slice(0, 4)) - (today.slice(5) < "04-01" ? 1 : 0);
  const from = param(params.from);
  const to = param(params.to);
  const key = param(params.period);
  let range: Range = { from: start, to: today };
  if (key === "last-month") range = { from: addMonths(start, -1), to: addDays(start, -1) };
  else if (key === "90-days") range = { from: addDays(today, -89), to: today };
  else if (key === "year") range = { from: `${year}-04-01`, to: today };
  else if (key === "last-year") range = { from: `${year - 1}-04-01`, to: `${year}-03-31` };
  else if (key === "custom") {
    const a = isDay(from) ? from : start;
    const b = isDay(to) ? to : today;
    range = a <= b ? { from: a, to: b } : { from: b, to: a };
    /* Five years is plenty, and keeps a typo from asking for centuries. */
    if (daysBetween(range.from, range.to) > 1830) range.from = addDays(range.to, -1830);
  }
  return { ...range, key, text: `${formatDate(istStart(range.from))} to ${formatDate(istStart(range.to))}` };
}

/** The stretch of the same length just before, for comparisons. */
export function periodBefore({ from, to }: Range): Range {
  const days = daysBetween(from, to) + 1;
  return { from: addDays(from, -days), to: addDays(from, -1) };
}
