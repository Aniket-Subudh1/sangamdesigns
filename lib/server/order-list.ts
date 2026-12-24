import "server-only";
import type { Filter } from "mongodb";
import { CHANNELS, OPEN_STATUSES, ORDER_STATUSES, PAYMENT_STATES, VOID_STATUSES } from "@/lib/admin/types";
import { addDays, istStart } from "@/lib/dates";
import type { OrderDoc } from "./docs";
import { param } from "./lists";
import { contains, phoneMatch } from "./search";

type Params = Record<string, string | string[] | undefined>;
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Everything except the status tab, so the tabs can show their own counts. */
export function orderFilter(params: Params): Filter<OrderDoc> {
  const q = param(params.q);
  const phone = phoneMatch(q);
  const channel = CHANNELS.find((c) => c.key === param(params.channel))?.key;
  const payment = PAYMENT_STATES.find((p) => p.key === param(params.payment))?.key;
  /* Unpaid and part paid together, leaving out cancelled and returned orders. */
  const due = param(params.payment) === "due";
  const from = param(params.from);
  const to = param(params.to);
  return {
    ...(q && { $or: [{ number: contains(q) }, { "customer.name": contains(q) }, { "items.name": contains(q) }, { "items.sku": contains(q) }, { tracking: contains(q) }, ...(phone ? [{ "customer.phone": phone }] : [])] }),
    ...(channel && { channel }),
    ...(payment && { paymentState: payment }),
    ...(due && { balance: { $gt: 0 }, $nor: [{ status: { $in: VOID_STATUSES } }] }),
    ...((isDay(from) || isDay(to)) && { placedAt: { ...(isDay(from) && { $gte: istStart(from) }), ...(isDay(to) && { $lt: istStart(addDays(to, 1)) }) } }),
  };
}

export const ORDER_TABS: { key: string; label: string; filter: Filter<OrderDoc> }[] = [
  { key: "", label: "All", filter: {} },
  { key: "open", label: "To do", filter: { status: { $in: OPEN_STATUSES } } },
  ...ORDER_STATUSES.map((s) => ({ key: s.key, label: s.label, filter: { status: s.key } })),
];
export function orderTab(params: Params) {
  return ORDER_TABS.find((t) => t.key === param(params.status)) ?? ORDER_TABS[0];
}
