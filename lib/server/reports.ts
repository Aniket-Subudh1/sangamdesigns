import "server-only";
import { type Channel, CREDIT, type ExpenseCategory, keptQty, VOID_STATUSES } from "@/lib/admin/types";
import { addDays, addMonths, daysBetween, istDay, istStart, monthStart } from "@/lib/dates";
import { collections } from "./db";
import type { OrderDoc } from "./docs";

export type Range = { from: string; to: string };
export type SaleRow = Pick<OrderDoc, "items" | "total" | "placedAt" | "channel" | "status">;

/** Both days are included, in India time. */
const between = ({ from, to }: Range) => ({ $gte: istStart(from), $lt: istStart(addDays(to, 1)) });

/** Orders that count as sales in the period, by the day they were placed. */
export async function salesIn(range: Range): Promise<SaleRow[]> {
  const { orders } = await collections();
  return orders
    .find({ placedAt: between(range), status: { $nin: VOID_STATUSES } })
    .project<SaleRow>({ items: 1, total: 1, placedAt: 1, channel: 1, status: 1 })
    .toArray();
}

/** The part of rows already read that falls in a shorter period, so one question can answer several. */
export function within(rows: SaleRow[], range: Range) {
  const { $gte, $lt } = between(range);
  return rows.filter((o) => o.placedAt >= $gte && o.placedAt < $lt);
}

export function summarise(rows: SaleRow[]) {
  return { orders: rows.length, sales: rows.reduce((s, o) => s + o.total, 0), pieces: rows.reduce((s, o) => s + o.items.reduce((n, i) => n + keptQty(i), 0), 0) };
}

/** One entry per day for short periods, one per month for long ones. */
export function buckets(range: Range): { unit: "day" | "month"; keys: string[] } {
  const days = daysBetween(range.from, range.to) + 1;
  if (days <= 62) return { unit: "day", keys: Array.from({ length: days }, (_, i) => addDays(range.from, i)) };
  const keys: string[] = [];
  for (let m = monthStart(range.from); m <= range.to; m = addMonths(m, 1)) keys.push(m);
  return { unit: "month", keys };
}

/** `rows` are the sales in the period. */
export function salesByDay(rows: SaleRow[], range: Range) {
  const { unit, keys } = buckets(range);
  const totals = new Map(keys.map((k) => [k, 0]));
  for (const o of rows) {
    const day = istDay(o.placedAt);
    const key = unit === "day" ? day : monthStart(day);
    totals.set(key, (totals.get(key) ?? 0) + o.total);
  }
  return { unit, points: keys.map((key) => ({ key, value: totals.get(key) ?? 0 })) };
}

/** Payments in a period. Store credit isn't money, so it's left out. */
export const moneyMoved = (range: Range) => ({ "payments.at": between(range), "payments.method": { $ne: CREDIT } });

/** Payments received (less refunds), by the day the money moved. */
export async function moneyIn(range: Range) {
  const { orders } = await collections();
  const [row] = await orders
    .aggregate<{ received: number; refunded: number }>([
      { $match: { "payments.at": between(range) } },
      { $unwind: "$payments" },
      { $match: moneyMoved(range) },
      {
        $group: {
          _id: null,
          received: { $sum: { $max: ["$payments.amount", 0] } },
          refunded: { $sum: { $multiply: [{ $min: ["$payments.amount", 0] }, -1] } },
        },
      },
    ])
    .toArray();
  return { received: row?.received ?? 0, refunded: row?.refunded ?? 0, net: (row?.received ?? 0) - (row?.refunded ?? 0) };
}

export async function expensesIn(range: Range) {
  const { expenses } = await collections();
  const rows = await expenses
    .aggregate<{ _id: ExpenseCategory; amount: number }>([{ $match: { date: between(range) } }, { $group: { _id: "$category", amount: { $sum: "$amount" } } }, { $sort: { amount: -1 } }])
    .toArray();
  return { total: rows.reduce((s, r) => s + r.amount, 0), byCategory: rows.map((r) => ({ key: r._id, value: r.amount })) };
}

/** Money received (less refunds) and money spent, side by side for each day or month. */
export async function cashSeries(range: Range) {
  const { unit, keys } = buckets(range);
  const { orders, expenses } = await collections();
  const keyOf = (field: string) => ({ $dateToString: { date: field, format: unit === "day" ? "%Y-%m-%d" : "%Y-%m-01", timezone: "+05:30" } });
  const [paid, spent] = await Promise.all([
    orders
      .aggregate<{ _id: string; amount: number }>([
        { $match: { "payments.at": between(range) } },
        { $unwind: "$payments" },
        { $match: moneyMoved(range) },
        { $group: { _id: keyOf("$payments.at"), amount: { $sum: "$payments.amount" } } },
      ])
      .toArray(),
    expenses.aggregate<{ _id: string; amount: number }>([{ $match: { date: between(range) } }, { $group: { _id: keyOf("$date"), amount: { $sum: "$amount" } } }]).toArray(),
  ]);
  const received = new Map(paid.map((r) => [r._id, r.amount]));
  const out = new Map(spent.map((r) => [r._id, r.amount]));
  return { unit, keys, received: keys.map((k) => received.get(k) ?? 0), spent: keys.map((k) => out.get(k) ?? 0) };
}

export type Breakdown = { key: string; label: string; value: number; count: number };

/** What sold in a period and where. `names` are the category names by address. */
export function salesReport(rows: SaleRow[], names: Map<string, string>) {
  const channels = new Map<string, Breakdown>();
  const categories = new Map<string, Breakdown>();
  const pieces = new Map<string, Breakdown>();
  const add = (map: Map<string, Breakdown>, key: string, label: string, value: number, count: number) => {
    const row = map.get(key) ?? { key, label, value: 0, count: 0 };
    row.value += value;
    row.count += count;
    map.set(key, row);
  };
  let soldWithCost = 0;
  let costOfSold = 0;
  let withoutCost = 0;
  for (const order of rows) {
    add(channels, order.channel satisfies Channel, order.channel, order.total, 1);
    for (const item of order.items) {
      const qty = keptQty(item);
      if (!qty) continue;
      const amount = qty * item.price;
      add(categories, item.category, item.category === "custom" ? "Custom orders" : (names.get(item.category) ?? item.category), amount, qty);
      add(pieces, item.productId ?? `custom:${item.name}`, item.name, amount, qty);
      if (item.cost === null) withoutCost += qty;
      else {
        soldWithCost += amount;
        costOfSold += item.cost * qty;
      }
    }
  }
  const sorted = (map: Map<string, Breakdown>) => [...map.values()].sort((a, b) => b.value - a.value);
  return {
    orders: rows.length,
    sales: rows.reduce((s, o) => s + o.total, 0),
    channels: sorted(channels),
    categories: sorted(categories),
    pieces: sorted(pieces).slice(0, 10),
    /** Only counts pieces whose cost is filled in, before discounts and shipping. */
    margin: { sold: soldWithCost, cost: costOfSold, profit: soldWithCost - costOfSold, withoutCost },
  };
}
