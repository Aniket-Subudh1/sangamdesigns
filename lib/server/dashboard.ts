import "server-only";
import type { Collection } from "mongodb";
import { type AdminUser, can, OPEN_STATUSES, VOID_STATUSES } from "@/lib/admin/types";
import { addDays, addMonths, daysBetween, formatDay, istDay, monthStart } from "@/lib/dates";
import { LOW_STOCK } from "./badges";
import { collections } from "./db";
import type { OrderDoc } from "./docs";
import { countTabs } from "./lists";
import { expensesIn, moneyIn, salesByDay, salesIn, summarise, within } from "./reports";

/** This month so far, and the same number of days last month. */
function monthRanges(today: string) {
  const start = monthStart(today);
  const lastStart = addMonths(start, -1);
  const sameDay = addDays(lastStart, daysBetween(start, today));
  const lastEnd = addDays(start, -1);
  return { now: { from: start, to: today }, before: { from: lastStart, to: sameDay < lastEnd ? sameDay : lastEnd }, lastMonth: { from: lastStart, to: lastEnd } };
}

/** Sales, costs and profit. Only for people with money access. */
export async function moneyOverview() {
  const today = istDay(new Date());
  const ranges = monthRanges(today);
  const [rows, received, spent] = await Promise.all([salesIn({ from: ranges.lastMonth.from, to: ranges.now.to }), moneyIn(ranges.now), expensesIn(ranges.now)]);
  const sold = within(rows, ranges.now);
  const sales = summarise(sold);
  const salesBefore = summarise(within(rows, ranges.before));
  const thisMonth = salesByDay(sold, ranges.now);
  const lastMonth = salesByDay(within(rows, ranges.lastMonth), ranges.lastMonth);
  const runningTotal = (points: { value: number }[]) => {
    let sum = 0;
    return points.map((p) => (sum += p.value));
  };
  const now = runningTotal(thisMonth.points);
  const before = runningTotal(lastMonth.points);
  const days = Math.max(before.length, daysBetween(ranges.now.from, addMonths(ranges.now.from, 1)));
  return {
    sales,
    salesBefore,
    received,
    spent: spent.total,
    chart: {
      labels: Array.from({ length: days }, (_, i) => `Day ${i + 1}`),
      ticks: Array.from({ length: days }, (_, i) => String(i + 1)),
      now: Array.from({ length: days }, (_, i) => now[i] ?? null),
      before: Array.from({ length: days }, (_, i) => before[i] ?? null),
    },
    since: formatDay(ranges.now.from),
  };
}

const IN_SHOP = { hidden: { $ne: true } };
const SHOP_COUNTS = [{ filter: {} }, { filter: LOW_STOCK }, { filter: { stock: 0 } }, { filter: { stock: { $gt: 0 }, price: null } }, { filter: { "images.0": { $exists: false } } }];

type OrderTotals = {
  byStatus: { _id: string; n: number }[];
  owed: { amount: number; n: number }[];
  month: { total: number; paid: number; n: number; delivered: number }[];
  shippedLong: { n: number }[];
};

/** Every order figure on the overview, in one question. */
function orderTotals(orders: Collection<OrderDoc>, now: Date) {
  const live = { status: { $nin: VOID_STATUSES } };
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
  return orders
    .aggregate<OrderTotals>([
      { $project: { status: 1, balance: 1, total: 1, paid: 1, placedAt: 1, updatedAt: 1 } },
      {
        $facet: {
          byStatus: [{ $group: { _id: "$status", n: { $sum: 1 } } }],
          owed: [{ $match: { ...live, balance: { $gt: 0 } } }, { $group: { _id: null, amount: { $sum: "$balance" }, n: { $sum: 1 } } }],
          month: [
            { $match: { ...live, placedAt: { $gte: daysAgo(30) } } },
            { $group: { _id: null, total: { $sum: "$total" }, paid: { $sum: "$paid" }, n: { $sum: 1 }, delivered: { $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] } } } },
          ],
          shippedLong: [{ $match: { status: "shipped", updatedAt: { $lt: daysAgo(7) } } }, { $count: "n" }],
        },
      },
    ])
    .next();
}

/** Work waiting to be done, limited to what this person can open. */
export async function workOverview(user: AdminUser) {
  const c = await collections();
  const seesOrders = can(user, "orders");
  const [totals, recent, [toAnswer, refunds], newEnquiries, [inShop, low, soldOut, unpriced, noPhoto]] = await Promise.all([
    seesOrders ? orderTotals(c.orders, new Date()) : null,
    seesOrders ? c.orders.find().sort({ placedAt: -1, _id: -1 }).limit(6).toArray() : [],
    seesOrders ? countTabs(c.requests, { open: true }, [{ filter: { status: "new" } }, { filter: { status: "refund" } }]) : [0, 0],
    can(user, "enquiries") ? c.enquiries.countDocuments({ status: "new" }) : 0,
    countTabs(c.products, IN_SHOP, SHOP_COUNTS),
  ]);
  const byStatus = totals?.byStatus ?? [];
  const owed = totals?.owed[0];
  const pay = totals?.month[0];
  const count = (status: string) => byStatus.find((s) => s._id === status)?.n ?? 0;
  return {
    status: { new: count("new"), confirmed: count("confirmed"), packed: count("packed"), shipped: count("shipped") },
    toProcess: OPEN_STATUSES.filter((s) => s !== "shipped").reduce((n, s) => n + count(s), 0),
    owed: { amount: owed?.amount ?? 0, orders: owed?.n ?? 0 },
    recent,
    month: { total: pay?.total ?? 0, paid: pay?.paid ?? 0, orders: pay?.n ?? 0, delivered: pay?.delivered ?? 0 },
    toAnswer,
    refunds,
    newEnquiries,
    inShop,
    low: can(user, "stock") ? low : 0,
    soldOut: can(user, "stock") ? soldOut : 0,
    unpriced: can(user, "products") ? unpriced : 0,
    noPhoto: can(user, "products") ? noPhoto : 0,
    shippedLong: totals?.shippedLong[0]?.n ?? 0,
  };
}
