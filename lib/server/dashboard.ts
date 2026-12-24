import "server-only";
import { type AdminUser, can, OPEN_STATUSES, VOID_STATUSES } from "@/lib/admin/types";
import { addDays, addMonths, daysBetween, formatDay, istDay, monthStart } from "@/lib/dates";
import { LOW_STOCK } from "./badges";
import { collections } from "./db";
import { expensesIn, moneyIn, salesSeries, salesSummary } from "./reports";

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
  const [sales, salesBefore, received, spent, thisMonth, lastMonth] = await Promise.all([
    salesSummary(ranges.now),
    salesSummary(ranges.before),
    moneyIn(ranges.now),
    expensesIn(ranges.now),
    salesSeries(ranges.now),
    salesSeries(ranges.lastMonth),
  ]);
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

/** Work waiting to be done, limited to what this person can open. */
export async function workOverview(user: AdminUser) {
  const c = await collections();
  const seesOrders = can(user, "orders");
  const live = { status: { $nin: VOID_STATUSES } };
  const monthAgo = new Date(new Date().getTime() - 30 * 86_400_000);
  const [byStatus, owed, recent, pay, newEnquiries, low, soldOut, inShop, unpriced, noPhoto, shippedLong] = await Promise.all([
    seesOrders ? c.orders.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]).toArray() : [],
    seesOrders ? c.orders.aggregate<{ amount: number; n: number }>([{ $match: { ...live, balance: { $gt: 0 } } }, { $group: { _id: null, amount: { $sum: "$balance" }, n: { $sum: 1 } } }]).next() : null,
    seesOrders ? c.orders.find().sort({ placedAt: -1, _id: -1 }).limit(6).toArray() : [],
    seesOrders
      ? c.orders.aggregate<{ total: number; paid: number; n: number; delivered: number }>([{ $match: { ...live, placedAt: { $gte: monthAgo } } }, { $group: { _id: null, total: { $sum: "$total" }, paid: { $sum: "$paid" }, n: { $sum: 1 }, delivered: { $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] } } } }]).next()
      : null,
    can(user, "enquiries") ? c.enquiries.countDocuments({ status: "new" }) : 0,
    can(user, "stock") ? c.products.countDocuments(LOW_STOCK) : 0,
    can(user, "stock") ? c.products.countDocuments({ hidden: { $ne: true }, stock: 0 }) : 0,
    c.products.countDocuments({ hidden: { $ne: true } }),
    can(user, "products") ? c.products.countDocuments({ hidden: { $ne: true }, stock: { $gt: 0 }, price: null }) : 0,
    can(user, "products") ? c.products.countDocuments({ hidden: { $ne: true }, "images.0": { $exists: false } }) : 0,
    seesOrders ? c.orders.countDocuments({ status: "shipped", updatedAt: { $lt: new Date(new Date().getTime() - 7 * 86_400_000) } }) : 0,
  ]);
  const count = (status: string) => byStatus.find((s) => s._id === status)?.n ?? 0;
  return {
    status: { new: count("new"), confirmed: count("confirmed"), packed: count("packed"), shipped: count("shipped") },
    toProcess: OPEN_STATUSES.filter((s) => s !== "shipped").reduce((n, s) => n + count(s), 0),
    owed: { amount: owed?.amount ?? 0, orders: owed?.n ?? 0 },
    recent,
    month: { total: pay?.total ?? 0, paid: pay?.paid ?? 0, orders: pay?.n ?? 0, delivered: pay?.delivered ?? 0 },
    newEnquiries,
    low,
    soldOut,
    inShop,
    unpriced,
    noPhoto,
    shippedLong,
  };
}
