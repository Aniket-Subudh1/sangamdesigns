/*
 * The admin pages read several answers in one question to the database. These
 * compare each combined answer with the same thing asked one by one.
 * Needs a MongoDB replica set, like shop.test.mts.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { RequestDoc } from "@/lib/server/docs";

process.env.MONGODB_URI = process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27117/?replicaSet=rs0";
process.env.MONGODB_DB = `sangamdesigns_test_speed_${process.pid}`;

const { collections, ensureIndexes, getClient, getDb } = await import("@/lib/server/db");
const { countTabs, readPage } = await import("@/lib/server/lists");
const { ORDER_TABS, orderFilter } = await import("@/lib/server/order-list");
const { LOW_STOCK } = await import("@/lib/server/badges");
const { moneyOverview, workOverview } = await import("@/lib/server/dashboard");
const reports = await import("@/lib/server/reports");
const users = await import("@/lib/server/users");
const { CHANNELS, ORDER_STATUSES, VOID_STATUSES } = await import("@/lib/admin/types");
const { addDays, addMonths, daysBetween, istDay, istStart, monthStart } = await import("@/lib/dates");
const c = await collections();

/* The same "random" shop every time. */
let seed = 7;
const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
const pick = <T,>(list: readonly T[]) => list[random(list.length)];
const today = istDay(new Date());
const owner = { id: "u", name: "Owner", email: "", role: "owner" as const, permissions: [] };

before(async () => {
  await ensureIndexes();
  await c.products.insertMany(
    Array.from({ length: 130 }, (_, i) => ({ _id: `p${i}`, slug: `p${i}`, name: `Quilt ${i}`, skus: [`QU${i}`], stock: random(4), lowStockAt: random(3), price: random(3) ? 500 + random(900) : null, hidden: random(5) === 0, featured: random(4) === 0, images: random(4) ? ["/a.webp"] : [], category: pick(["quilts", "bags"]), sort: random(50) })) as never[],
  );
  await c.orders.insertMany(
    Array.from({ length: 300 }, (_, i) => {
      const total = 500 + random(3000);
      const paid = pick([0, 200, total]);
      /* Some land exactly on midnight in India, where days and months change. */
      const day = addDays(today, -random(100));
      const placedAt = random(6) ? new Date(istStart(day).getTime() + random(86_400_000)) : istStart(pick([day, monthStart(day)]));
      return { _id: `o${i}`, number: `SD-${i}`, token: `t${i}`, status: pick(ORDER_STATUSES).key, channel: pick(CHANNELS).key, paymentState: paid ? (paid === total ? "paid" : "part") : "unpaid", total, paid, balance: total - paid, customer: { name: pick(["Asha", "Ravi"]), phone: "+91 98765 43210", email: "" }, items: [{ id: "i", productId: `p${random(130)}`, name: "Quilt", sku: "Q", category: "quilts", qty: 1 + random(3), price: 100, cost: 40 }], payments: [], placedAt, updatedAt: new Date(placedAt.getTime() + random(5) * 86_400_000) };
    }) as never[],
  );
  await c.enquiries.insertMany(Array.from({ length: 9 }, (_, i) => ({ _id: `e${i}`, status: i % 2 ? "new" : "closed", createdAt: new Date() })) as never[]);
});
after(async () => {
  const db = await getDb();
  assert.match(db.databaseName, /^sangamdesigns_test_/);
  await db.dropDatabase();
  await (await getClient()).close();
});

test("tab counts are the same as counting each tab", async () => {
  const tabs = [{ filter: {} }, { filter: { hidden: { $ne: true }, stock: { $gt: 0 } } }, { filter: LOW_STOCK }, { filter: { price: null } }, { filter: { featured: true } }, { filter: { hidden: true } }];
  for (const base of [{}, { category: "bags" }, { name: { $regex: "1", $options: "i" } }, { category: "none" }]) {
    assert.deepEqual(await countTabs(c.products, base, tabs), await Promise.all(tabs.map((t) => c.products.countDocuments({ $and: [base, t.filter] }))));
  }
  for (const params of [{}, { q: "asha" }, { q: "98765" }, { payment: "due" }, { channel: "instagram", from: addDays(today, -40), to: addDays(today, -3) }]) {
    const base = orderFilter(params);
    const counts = await countTabs(c.orders, base, ORDER_TABS);
    assert.deepEqual(counts, await Promise.all(ORDER_TABS.map((t) => c.orders.countDocuments({ $and: [base, t.filter] }))), JSON.stringify(params));
  }
});

test("a page of rows is the right one, wherever the page number points", async () => {
  const all = (await c.products.find().sort({ sort: 1, _id: 1 }).toArray()).map((p) => p._id);
  let asked = 0;
  const read = (page: string | undefined, filter = {}) => {
    asked = 0;
    return readPage(page, 50, c.products.countDocuments(filter), (skip) => {
      asked += 1;
      return c.products.find(filter).sort({ sort: 1, _id: 1 }).skip(skip).limit(50).toArray();
    });
  };
  for (const [page, at, times] of [[undefined, 1, 1], ["2", 2, 1], ["3", 3, 1], ["4", 3, 2], ["99999999999999999999", 3, 2], ["-5", 1, 1], ["abc", 1, 1], ["2.7", 2, 1]] as const) {
    const result = await read(page);
    assert.deepEqual([result.page, result.pages, result.total, asked], [at, 3, 130, times], `page ${page}`);
    assert.deepEqual(result.rows.map((p) => p._id), all.slice((at - 1) * 50, at * 50), `page ${page}`);
  }
  assert.deepEqual(await read("3", { category: "none" }), { total: 0, page: 1, pages: 1, rows: [] });
});

test("the overview shows the same figures as asking for each one", async () => {
  const live = { status: { $nin: VOID_STATUSES } };
  const shop = { hidden: { $ne: true } };
  const orders = await c.orders.find().toArray();
  const sum = (list: typeof orders, key: "total" | "paid" | "balance") => list.reduce((n, o) => n + o[key], 0);
  const status = (key: string) => orders.filter((o) => o.status === key).length;
  const owed = await c.orders.find({ ...live, balance: { $gt: 0 } }).toArray();
  const now = Date.now();
  /* Only the ones waiting for us count: not a parcel on its way, or anything finished. */
  await c.requests.insertMany((["new", "new", "new", "approved", "refund", "refund", "done", "declined"] as const).map((status, i) => ({ _id: `request-${i}`, orderId: `order-${i}`, status, open: i < 6 }) as RequestDoc));
  const month = await c.orders.find({ ...live, placedAt: { $gte: new Date(now - 30 * 86_400_000) } }).toArray();
  const work = await workOverview(owner);
  const expected = {
    status: { new: status("new"), confirmed: status("confirmed"), packed: status("packed"), shipped: status("shipped") },
    toProcess: status("new") + status("confirmed") + status("packed"),
    owed: { amount: sum(owed, "balance"), orders: owed.length },
    month: { total: sum(month, "total"), paid: sum(month, "paid"), orders: month.length, delivered: month.filter((o) => o.status === "delivered").length },
    toAnswer: 3,
    refunds: 2,
    newEnquiries: 4,
    inShop: await c.products.countDocuments(shop),
    low: await c.products.countDocuments(LOW_STOCK),
    soldOut: await c.products.countDocuments({ ...shop, stock: 0 }),
    unpriced: await c.products.countDocuments({ ...shop, stock: { $gt: 0 }, price: null }),
    noPhoto: await c.products.countDocuments({ ...shop, "images.0": { $exists: false } }),
    shippedLong: await c.orders.countDocuments({ status: "shipped", updatedAt: { $lt: new Date(now - 7 * 86_400_000) } }),
  };
  const { recent, ...figures } = work;
  assert.deepEqual(figures, expected);
  assert.ok(expected.low > 0 && expected.shippedLong > 0 && expected.owed.orders > 0, "the test shop has something to count");
  assert.deepEqual(recent.map((o) => o._id), [...orders].sort((a, b) => b.placedAt.getTime() - a.placedAt.getTime() || (a._id < b._id ? 1 : -1)).slice(0, 6).map((o) => o._id));

  const packer = await workOverview({ ...owner, role: "staff", permissions: ["enquiries"] });
  assert.deepEqual([packer.recent, packer.owed, packer.month.total, packer.low, packer.unpriced, packer.shippedLong, packer.toAnswer, packer.refunds], [[], { amount: 0, orders: 0 }, 0, 0, 0, 0, 0, 0], "staff only get figures for their areas");
});

test("sales split from one reading match sales read period by period", async () => {
  const start = monthStart(today);
  const lastStart = addMonths(start, -1);
  const lastEnd = addDays(start, -1);
  const sameDay = addDays(lastStart, daysBetween(start, today));
  const before = { from: lastStart, to: sameDay < lastEnd ? sameDay : lastEnd };
  const money = await moneyOverview();
  assert.deepEqual(money.sales, reports.summarise(await reports.salesIn({ from: start, to: today })));
  assert.deepEqual(money.salesBefore, reports.summarise(await reports.salesIn(before)));
  assert.equal(money.chart.now.filter((v) => v !== null).at(-1), money.sales.sales);
  assert.equal(money.chart.before.filter((v) => v !== null).at(-1), reports.summarise(await reports.salesIn({ from: lastStart, to: lastEnd })).sales);

  const wide = { from: addDays(today, -80), to: today };
  const rows = await reports.salesIn(wide);
  assert.ok(rows.length > 50);
  for (const range of [{ from: today, to: today }, { from: addDays(today, -9), to: addDays(today, -4) }, { from: lastStart, to: lastEnd }, wide]) {
    const alone = await reports.salesIn(range);
    const ids = (list: typeof rows) => JSON.stringify(list.map((o) => [o.placedAt, o.total]).sort());
    assert.equal(ids(reports.within(rows, range)), ids(alone));
    assert.deepEqual(reports.salesByDay(reports.within(rows, range), range), reports.salesByDay(alone, range));
  }
});

test("a login stops working the moment it's switched off, signed out or too old", async () => {
  await users.createUser({ name: "Owner", email: "o@shop.in", password: "long-enough-1", role: "owner", permissions: [] });
  const staff = await users.createUser({ name: "Staff", email: "s@shop.in", password: "long-enough-1", role: "staff", permissions: ["orders"] });
  const { token } = await users.startSession(staff.id);
  assert.deepEqual(await users.findSessionUser(token), staff, "nothing extra, such as the password, comes along");
  await users.updateUser(staff.id, { name: "Staff", role: "staff", permissions: ["stock"], active: true });
  assert.deepEqual((await users.findSessionUser(token))?.permissions, ["stock"], "new access counts at once");
  await c.users.updateOne({ _id: staff.id }, { $set: { active: false } });
  assert.equal(await users.findSessionUser(token), null, "even while the session is still stored");
  await c.users.updateOne({ _id: staff.id }, { $set: { active: true } });
  await c.sessions.updateMany({ userId: staff.id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal(await users.findSessionUser(token), null);
  const again = await users.startSession(staff.id);
  await c.users.deleteOne({ _id: staff.id });
  assert.equal(await users.findSessionUser(again.token), null, "a removed person");
});
