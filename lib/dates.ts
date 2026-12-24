/* The business runs on India time, which has no daylight saving. */
const IST_OFFSET = 330 * 60_000;
const DAY = 86_400_000;

/** "2026-12-24" for the India-time day a moment falls on. */
export function istDay(date: Date) {
  return new Date(date.getTime() + IST_OFFSET).toISOString().slice(0, 10);
}
/** The moment an India-time day begins. */
export function istStart(day: string) {
  return new Date(Date.parse(`${day}T00:00:00Z`) - IST_OFFSET);
}
export function addDays(day: string, days: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}
export function monthStart(day: string) {
  return `${day.slice(0, 7)}-01`;
}
export function addMonths(day: string, months: number) {
  const [y, m] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}

const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...options });
const dateFormat = format({ day: "numeric", month: "short", year: "numeric" });
const timeFormat = format({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const monthFormat = format({ month: "short", year: "2-digit" });
const shortFormat = format({ day: "numeric", month: "short" });

export const formatDate = (d: Date | string) => dateFormat.format(new Date(d));
export const formatDateTime = (d: Date | string) => timeFormat.format(new Date(d));
export const formatDay = (day: string) => shortFormat.format(istStart(day));
export const formatMonth = (day: string) => monthFormat.format(istStart(day));
