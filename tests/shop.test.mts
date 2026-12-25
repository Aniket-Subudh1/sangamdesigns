/*
 * Order, stock, payment, login and import rules, against a real database.
 * Needs a MongoDB replica set: TEST_MONGODB_URI (default: 127.0.0.1:27117).
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";

process.env.MONGODB_URI = process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27117/?replicaSet=rs0";
process.env.MONGODB_DB = `sangamdesigns_test_${process.pid}`;

const { collections, getClient, getDb, newId, ensureIndexes } = await import("@/lib/server/db");
const { createOrder, updateOrder, changeStatus, recordPayment, removePayment, settle } = await import("@/lib/server/orders");
const { returnByTeam } = await import("@/lib/server/requests");
const { adjustStock } = await import("@/lib/server/stock");
const { customerStats } = await import("@/lib/server/customers");
const users = await import("@/lib/server/users");
const reports = await import("@/lib/server/reports");
const { can } = await import("@/lib/admin/types");
const { istDay, addDays, monthStart } = await import("@/lib/dates");
type ProductDoc = import("@/lib/server/docs").ProductDoc;

const actor = { id: "u1", name: "Tester" };
const c = await collections();

async function addProduct(over: Partial<ProductDoc> = {}) {
  const _id = newId();
  const doc: ProductDoc = {
    _id, slug: `p-${_id}`, skus: ["T1"], name: "Test quilt", category: "quilts", patterns: [], description: "", descriptionSource: "admin", price: 1000, stock: 1,
    lowStockAt: 0, hidden: false, featured: false, colors: [], images: [], sort: 0, cost: 400, privateNotes: "", createdAt: new Date(), updatedAt: new Date(), ...over,
  };
  await c.products.insertOne(doc);
  return doc;
}
const base = {
  channel: "instagram" as const, discount: 0, shipping: 0, notes: "", privateNotes: "",
  customer: { name: "Asha", phone: "+91 98765 43210", email: "" }, address: { line: "1 Road", city: "Puri", state: "Odisha", pin: "752001" },
};
const line = (productId: string, qty = 1, extra = {}) => ({ productId, qty, ...extra });
/** Everything on the order came back. */
const comesBack = (order: { _id: string; items: { id: string; qty: number }[] }, restock: boolean) =>
  returnByTeam(order._id, { items: order.items.map((i) => ({ itemId: i.id, qty: i.qty })), reason: "other", message: "", wants: "refund", pieces: "here", restock: restock ? order.items.map((i) => i.id) : [] }, actor);
const stockOf = async (id: string) => (await c.products.findOne({ _id: id }))!.stock;

before(ensureIndexes);
beforeEach(async () => {
  for (const name of ["products", "orders", "customers", "stockMoves", "users", "sessions", "rateLimits", "expenses", "counters", "requests", "credits"] as const) await c[name].deleteMany({});
});
after(async () => {
  const db = await getDb();
  assert.match(db.databaseName, /^sangamdesigns_test_/);
  await db.dropDatabase();
  await (await getClient()).close();
});

test("an order adds up, takes stock and writes history", async () => {
  const p = await addProduct({ stock: 5 });
  const order = await createOrder({ ...base, discount: 200, shipping: 150, items: [line(p._id, 2), { productId: null, name: "Custom runner", qty: 1, price: 500 }] }, actor);
  assert.equal(order.subtotal, 2500);
  assert.equal(order.total, 2450);
  assert.equal(order.balance, 2450);
  assert.equal(order.number, "SD-1001");
  assert.equal(await stockOf(p._id), 3);
  const move = await c.stockMoves.findOne({ productId: p._id });
  assert.deepEqual([move?.delta, move?.after, move?.orderNumber], [-2, 3, "SD-1001"]);
});

test("ten buyers racing for the last piece: exactly one gets it", async () => {
  const p = await addProduct({ stock: 1 });
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => createOrder({ ...base, items: [line(p._id)] }, actor, { website: true })));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  for (const r of results) if (r.status === "rejected") assert.match(r.reason.message, /sold out/);
  assert.equal(await stockOf(p._id), 0);
  assert.equal(await c.orders.countDocuments(), 1);
  assert.equal(await c.stockMoves.countDocuments(), 1);
});

test("if one item is short, nothing is taken", async () => {
  const a = await addProduct({ stock: 3 });
  const b = await addProduct({ stock: 1 });
  await assert.rejects(createOrder({ ...base, items: [line(a._id, 2), line(b._id, 2)] }, actor), /Only 1 left/);
  assert.deepEqual([await stockOf(a._id), await stockOf(b._id), await c.orders.countDocuments(), await c.customers.countDocuments()], [3, 1, 0, 0]);
});

test("the website always charges the catalogue price and can't add discounts", async () => {
  const p = await addProduct({ price: 1000 });
  const order = await createOrder({ ...base, discount: 900, shipping: -500, privateNotes: "x", items: [line(p._id, 1, { price: 1 })] }, actor, { website: true });
  assert.deepEqual([order.total, order.channel, order.status, order.privateNotes], [1000, "website", "new", ""]);
  const hidden = await addProduct({ hidden: true });
  const onRequest = await addProduct({ price: null });
  await assert.rejects(createOrder({ ...base, items: [line(hidden._id)] }, actor, { website: true }), /can't be ordered online/);
  await assert.rejects(createOrder({ ...base, items: [line(onRequest._id)] }, actor, { website: true }), /can't be ordered online/);
  await assert.rejects(createOrder({ ...base, items: [line(onRequest._id)] }, actor), /Enter a price/);
});

test("editing an order moves only the difference", async () => {
  const a = await addProduct({ stock: 5 });
  const b = await addProduct({ stock: 5 });
  const order = await createOrder({ ...base, items: [line(a._id, 3)] }, actor);
  await updateOrder(order._id, { ...base, items: [line(a._id, 1, { id: order.items[0].id }), line(b._id, 2)] }, actor);
  assert.deepEqual([await stockOf(a._id), await stockOf(b._id)], [4, 3]);
  await assert.rejects(updateOrder(order._id, { ...base, items: [line(b._id, 6)] }, actor), /left/);
  assert.deepEqual([await stockOf(a._id), await stockOf(b._id)], [4, 3]);
  await changeStatus(order._id, "shipped", {}, actor);
  await assert.rejects(updateOrder(order._id, { ...base, items: [line(a._id)] }, actor), /can't be changed/);
});

test("cancel returns stock once; reopening takes it again", async () => {
  const p = await addProduct({ stock: 1 });
  const order = await createOrder({ ...base, items: [line(p._id)] }, actor);
  await Promise.all([changeStatus(order._id, "cancelled", {}, actor), changeStatus(order._id, "cancelled", {}, actor)]);
  assert.equal(await stockOf(p._id), 1);
  await changeStatus(order._id, "confirmed", {}, actor);
  assert.equal(await stockOf(p._id), 0);
  await changeStatus(order._id, "cancelled", {}, actor);
  await createOrder({ ...base, items: [line(p._id)] }, actor);
  await assert.rejects(changeStatus(order._id, "confirmed", {}, actor), /sold out/);
});

test("a return only restocks when asked, and never double-restocks", async () => {
  const p = await addProduct({ stock: 2 });
  const one = await createOrder({ ...base, items: [line(p._id)] }, actor);
  const two = await createOrder({ ...base, items: [line(p._id)] }, actor);
  for (const o of [one, two]) await changeStatus(o._id, "delivered", {}, actor);
  await comesBack(one, false);
  assert.equal(await stockOf(p._id), 0);
  await comesBack(two, true);
  assert.equal(await stockOf(p._id), 1);
  /* `one` never went back into stock, so reopening it takes nothing. */
  await changeStatus(one._id, "confirmed", {}, actor);
  assert.equal(await stockOf(p._id), 1);
  await assert.rejects(changeStatus(one._id, "returned", {}, actor), /can't be marked/);
  await assert.rejects(comesBack(one, true), /has been shipped/);
  /* `two` did, so its piece is taken again. */
  await changeStatus(two._id, "confirmed", {}, actor);
  assert.equal(await stockOf(p._id), 0);
});

test("part payments, refunds and limits", async () => {
  const p = await addProduct({ stock: 1 });
  const order = await createOrder({ ...base, items: [line(p._id)], payment: { amount: 300, method: "upi", reference: "", note: "" } }, actor);
  assert.deepEqual([order.paid, order.balance, order.paymentState], [300, 700, "partial"]);
  const pay = (amount: number) => recordPayment(order._id, { amount, method: "cash", reference: "", note: "" }, actor);
  await assert.rejects(pay(701), /left to pay/);
  const paid = await pay(700);
  assert.deepEqual([paid.balance, paid.paymentState], [0, "paid"]);
  await assert.rejects(pay(-1001), /has been paid/);
  const refunded = await pay(-1000);
  assert.deepEqual([refunded.paid, refunded.paymentState], [0, "unpaid"]);
  await assert.rejects(removePayment(order._id, paid.payments[1].id, actor), /refund first/);
  await assert.rejects(updateOrder(order._id, { ...base, discount: 1001, items: [line(p._id)] }, actor), /discount/);
  assert.equal(settle(0, []).paymentState, "paid");
});

test("two people taking the same last payment: only one is recorded", async () => {
  const p = await addProduct();
  const order = await createOrder({ ...base, items: [line(p._id)] }, actor);
  const pay = () => recordPayment(order._id, { amount: 1000, method: "upi", reference: "", note: "" }, actor);
  const results = await Promise.allSettled([pay(), pay(), pay()]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await c.orders.findOne({ _id: order._id }))!.paid, 1000);
});

test("customers are matched by phone, and the website can't overwrite them", async () => {
  const p = await addProduct({ stock: 5 });
  const first = await createOrder({ ...base, items: [line(p._id)] }, actor);
  const again = await createOrder({ ...base, customer: { name: "Imposter", phone: "09876543210", email: "x@y.in" }, address: { line: "Elsewhere", city: "", state: "", pin: "" }, items: [line(p._id)] }, actor, { website: true });
  assert.equal(first.customerId, again.customerId);
  const saved = (await c.customers.findOne({ _id: first.customerId! }))!;
  assert.deepEqual([saved.name, saved.address.line, saved.email], ["Asha", "1 Road", "x@y.in"]);
  await changeStatus(again._id, "cancelled", {}, actor);
  const stats = (await customerStats()).get(first.customerId!)!;
  assert.deepEqual([stats.orders, stats.spent], [1, 1000]);
  const anonymous = await createOrder({ ...base, customer: { name: "Walk-in", phone: "", email: "" }, items: [line(p._id)] }, actor);
  assert.equal(anonymous.customerId, null);
});

test("stock can't go below zero by hand", async () => {
  const p = await addProduct({ stock: 2 });
  await adjustStock(p._id, 3, { reason: "made" }, actor);
  await assert.rejects(adjustStock(p._id, -6, { reason: "damaged" }, actor), /Only 5 left/);
  await assert.rejects(adjustStock(p._id, 1.5, { reason: "made" }, actor), /whole number/);
  assert.equal(await stockOf(p._id), 5);
});

test("reports leave out cancelled orders and keep money by date", async () => {
  const p = await addProduct({ stock: 5 });
  const today = istDay(new Date());
  const range = { from: monthStart(today), to: today };
  const kept = await createOrder({ ...base, items: [line(p._id, 2)], payment: { amount: 500, method: "upi", reference: "", note: "" } }, actor);
  const dropped = await createOrder({ ...base, items: [line(p._id)] }, actor);
  await changeStatus(dropped._id, "cancelled", {}, actor);
  await createOrder({ ...base, placedAt: new Date(Date.now() - 70 * 86_400_000), items: [line(p._id)] }, actor);
  await recordPayment(kept._id, { amount: -100, method: "upi", reference: "", note: "" }, actor);
  const report = reports.salesReport(await reports.salesIn(range), new Map());
  assert.deepEqual([report.orders, report.sales, report.margin.profit], [1, 2000, 1200]);
  assert.deepEqual(await reports.moneyIn(range), { received: 500, refunded: 100, net: 400 });
  const week = { from: addDays(today, -6), to: today };
  const series = reports.salesByDay(await reports.salesIn(week), week);
  assert.equal(series.points.length, 7);
  assert.equal(series.points.at(-1)!.value, 2000);
});

test("logins: wrong details, switched-off accounts, sign-out and last owner", async () => {
  const owner = await users.createUser({ name: "Owner", email: "Owner@Shop.in", password: "long-enough-1", role: "owner", permissions: [] });
  await assert.rejects(users.createUser({ name: "B", email: "owner@shop.in", password: "long-enough-1", role: "staff", permissions: [] }), /already/);
  await assert.rejects(users.createUser({ name: "B", email: "b@shop.in", password: "short", role: "staff", permissions: [] }), /at least/);
  assert.equal(await users.checkLogin("owner@shop.in", "wrong-password"), null);
  assert.equal(await users.checkLogin("nobody@shop.in", "long-enough-1"), null);
  assert.ok(await users.checkLogin(" OWNER@shop.in ", "long-enough-1"));
  await assert.rejects(users.updateUser(owner.id, { name: "Owner", role: "staff", permissions: [], active: true }), /at least one active owner/);

  const staff = await users.createUser({ name: "Staff", email: "s@shop.in", password: "long-enough-1", role: "staff", permissions: ["orders"] });
  const { token } = await users.startSession(staff.id);
  assert.equal((await users.findSessionUser(token))?.id, staff.id);
  assert.equal(await users.findSessionUser("made-up"), null);
  assert.equal(await c.sessions.countDocuments({ _id: token }), 0, "the cookie itself is never stored");
  await users.updateUser(staff.id, { name: "Staff", role: "staff", permissions: ["orders"], active: false });
  assert.equal(await users.findSessionUser(token), null);
  assert.equal(await users.checkLogin("s@shop.in", "long-enough-1"), null);
});

test("staff only reach the areas they're given", () => {
  const staff = { role: "staff" as const, permissions: ["orders" as const] };
  assert.deepEqual([can(staff, "orders"), can(staff, "money"), can(staff, "owner"), can(staff, "any")], [true, false, false, true]);
  assert.equal(can({ role: "owner", permissions: [] }, "owner"), true);
});

test("repeated attempts are slowed", async () => {
  for (let i = 0; i < 3; i++) await users.rateLimit("k", 3, 5, "Slow down");
  await assert.rejects(users.rateLimit("k", 3, 5, "Slow down"), /Slow down/);
  await users.clearRateLimit("k");
  await users.rateLimit("k", 3, 5, "Slow down");
});

test("a new order can't start with a refund or an empty payment", async () => {
  const p = await addProduct({ stock: 2 });
  const payment = (amount: number) => ({ amount, method: "upi" as const, reference: "", note: "" });
  for (const amount of [-500, 0, 10.5]) await assert.rejects(createOrder({ ...base, items: [line(p._id)], payment: payment(amount) }, actor), /amount received/);
  assert.equal(await c.orders.countDocuments(), 0);
  assert.equal(await stockOf(p._id), 2);
  assert.equal((await createOrder({ ...base, items: [line(p._id)], payment: payment(400) }, actor)).balance, 600);
});

test("a price change while someone is checking out is never charged silently", async () => {
  const p = await addProduct({ stock: 2, price: 1000 });
  await c.products.updateOne({ _id: p._id }, { $set: { price: 1200 } });
  await assert.rejects(createOrder({ ...base, items: [line(p._id)] }, actor, { website: true, expectedTotal: 1000 }), (error: Error & { fields?: Record<string, string> }) => /now ₹1,200/.test(error.message) && error.fields?.bag === "changed");
  assert.equal(await stockOf(p._id), 2);
  assert.equal(await c.orders.countDocuments(), 0);
  assert.equal((await createOrder({ ...base, items: [line(p._id)] }, actor, { website: true, expectedTotal: 1200 })).total, 1200);
});

test("cancelled and returned orders take no more money, and a waiting refund isn't sent twice", async () => {
  const payment = (amount: number) => ({ amount, method: "upi" as const, reference: "", note: "" });
  for (const end of ["cancelled", "returned"] as const) {
    const p = await addProduct();
    const order = await createOrder({ ...base, items: [line(p._id)], payment: payment(400) }, actor);
    if (end === "returned") {
      for (const step of ["packed", "shipped", "delivered"] as const) await changeStatus(order._id, step, {}, actor);
      await comesBack(order, true);
      await assert.rejects(recordPayment(order._id, payment(-400), actor), /isn't sent twice/);
    } else {
      await changeStatus(order._id, "cancelled", {}, actor);
      assert.equal((await recordPayment(order._id, payment(-400), actor)).paid, 0);
    }
    await assert.rejects(recordPayment(order._id, payment(100), actor), /can't take a payment/);
  }
});

test("forms refuse dates that don't exist and links that lead elsewhere", async () => {
  const schemas = await import("@/lib/server/schemas");
  const { home } = await import("@/data/home");
  const expense = (date: string) => schemas.expense.safeParse({ id: null, date, category: "other", amount: 10, paidTo: "", method: "cash", note: "" }).success;
  assert.deepEqual(["2026-02-28", "2028-02-29", "2026-02-31", "2026-02-29", "2026-13-01", "2026-00-10"].map(expense), [true, true, false, false, false, false]);
  const linkOk = (imageLink: string) => schemas.home.safeParse({ ...home, hero: { ...home.hero, imageLink } }).success;
  assert.deepEqual(["/shop?q=log%20cabin", "/", "https://instagram.com/x"].map(linkOk), [true, true, true]);
  assert.deepEqual(["//evil.example", "/\\evil.example", "/\t/evil.example", "https://", "javascript:alert(1)", "http://x.in", "/shop page"].map(linkOk), [false, false, false, false, false, false, false]);
});

test("the import matches the files, and a second run changes nothing", async () => {
  const { runImport } = await import("../scripts/import");
  const { products } = await import("@/data/products");
  const { categories } = await import("@/data/categories");
  await c.categories.deleteMany({});
  const first = await runImport();
  assert.deepEqual([first.products, first.categories], [products.length, categories.length]);
  const one = (await c.products.findOne({ skus: "TM1" }))!;
  assert.equal(one.stock, 4);
  await c.products.updateOne({ _id: one._id }, { $set: { price: 9 } });
  await c.products.deleteOne({ skus: "QU5" });
  assert.equal((await runImport()).alreadyDone, true);
  assert.equal((await c.products.findOne({ _id: one._id }))!.price, 9);
  assert.equal(await c.products.countDocuments(), products.length - 1);
});

test("the app refuses to use another project's database", async () => {
  const saved = process.env.MONGODB_DB;
  process.env.MONGODB_DB = "EliteCafe";
  await assert.rejects(getDb(), /must start with/);
  delete process.env.MONGODB_DB;
  await assert.rejects(getDb(), /not set/);
  process.env.MONGODB_DB = saved;
});
