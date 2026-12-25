import "server-only";
import { CREDIT, VOID_STATUSES } from "@/lib/admin/types";
import { creditHeld } from "./credits";
import { collections, isDbConfigured } from "./db";
import type { RequestDoc } from "./docs";
import { askable, cancelMode, canProve, moneyDue, returnUntil } from "./requests";
import { getSiteSettings } from "./settings";

/** A request as its customer sees it. Credit codes and refund details stay out: the link alone doesn't show those. */
const publicRequest = (r: RequestDoc) => ({
  id: r._id,
  kind: r.kind,
  status: r.status,
  items: r.items.map((i) => ({ itemId: i.itemId, name: i.name, qty: i.qty })),
  reason: r.source === "customer" ? r.reason : null,
  message: r.source === "customer" ? r.message : "",
  photos: r.photos,
  wants: r.wants,
  exchangeFor: r.exchangeFor,
  reply: r.reply,
  outcome: r.outcome && { how: r.outcome.how, amount: r.outcome.amount, reference: r.outcome.how === "refund" ? r.outcome.reference : "", orderNumber: r.outcome.orderNumber, at: r.outcome.at, creditLeft: r.outcome.how === "exchange" && r.outcome.reference !== "" },
  canWithdraw: r.status === "new" && r.source === "customer",
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});
export type PublicRequest = ReturnType<typeof publicRequest>;

/** What a customer may see of their own order. Costs, private notes and staff names stay out. */
export async function findPublicOrder(token: string) {
  if (!isDbConfigured() || !/^[\w-]{24}$/.test(token)) return null;
  const { orders, requests } = await collections();
  const o = await orders.findOne({ token });
  if (!o) return null;
  const [asked, { returnDays }] = await Promise.all([requests.find({ orderId: o._id }).sort({ createdAt: -1 }).toArray(), getSiteSettings()]);
  const waiting = asked.some((r) => r.open);
  const until = waiting ? null : returnUntil(o, returnDays);
  const left = askable(o);
  const pieces = o.items.flatMap((i) => (left.get(i.id) ? [{ itemId: i.id, name: i.name, image: i.image, max: left.get(i.id) ?? 0 }] : []));
  const inCredit = [...creditHeld(o.payments).values()].reduce((sum, amount) => sum + amount, 0);
  return {
    number: o.number,
    status: o.status,
    placedAt: o.placedAt,
    items: o.items.map((i) => ({ id: i.id, name: i.name, sku: i.sku, image: i.image, qty: i.qty, returned: i.returned ?? 0, price: i.price })),
    subtotal: o.subtotal,
    discount: o.discount,
    shipping: o.shipping,
    returnedValue: o.returnedValue ?? 0,
    total: o.total,
    paid: o.paid,
    balance: o.balance,
    name: o.customer.name,
    address: o.address,
    courier: o.courier,
    tracking: o.tracking,
    isVoid: VOID_STATUSES.includes(o.status),
    /** Whether we can check it's really them. Without it they're asked to message instead. */
    canProve: canProve(o),
    cancel: waiting ? null : cancelMode(o, asked),
    returns: until && pieces.length ? { until, pieces } : null,
    /** Paid in real money, which is sent back by UPI or bank. Store credit goes back on its code. */
    cashPaid: Math.max(0, o.paid - inCredit),
    creditPaid: Math.min(o.paid, inCredit),
    /** Store credit once spent here, including any that has gone back on its code. */
    creditSpent: o.payments.reduce((sum, p) => sum + (p.method === CREDIT && p.amount > 0 ? p.amount : 0), 0),
    due: moneyDue(o),
    /** Taken-back requests are left out: there's nothing more to say about them. */
    requests: asked.filter((r) => r.status !== "withdrawn").map(publicRequest),
  };
}
export type PublicOrder = NonNullable<Awaited<ReturnType<typeof findPublicOrder>>>;
