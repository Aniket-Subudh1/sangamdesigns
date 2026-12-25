import "server-only";
import { istDay, istStart } from "@/lib/dates";
import { UserError } from "./errors";

/** A day picked on a form. Today keeps the current time; an earlier day is saved as midday, so it stays on that day everywhere. */
export function momentOn(day: string | null | undefined, now = new Date()) {
  if (!day || day === istDay(now)) return undefined;
  if (day > istDay(now)) throw new UserError("The date can't be in the future.");
  return new Date(istStart(day).getTime() + 12 * 3_600_000);
}
