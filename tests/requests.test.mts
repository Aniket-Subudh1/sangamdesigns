/*
 * Cancellations, returns, refunds, exchanges and store credit, against a real database.
 * Needs a MongoDB replica set: TEST_MONGODB_URI (default: 127.0.0.1:27117).
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import sharp from "sharp";

process.env.MONGODB_URI = process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27117/?replicaSet=rs0";
process.env.MONGODB_DB = `sangamdesigns_test_r${process.pid}`;

const { collections, getClient, getDb, newId, ensureIndexes } = await import("@/lib/server/db");
const { createOrder, updateOrder, changeStatus, removePayment } = await import("@/lib/server/orders");
const r = await import("@/lib/server/requests");
const { readCredit, tidyCode, unusedCredit } = await import("@/lib/server/credits");
const { customerStats } = await import("@/lib/server/customers");
const { clearRateLimit } = await import("@/lib/server/users");
const reports = await import("@/lib/server/reports");
const { findPublicOrder } = await import("@/lib/server/public-order");
const { saveSetting } = await import("@/lib/server/settings");
const schemas = await import("@/lib/server/schemas");
const { istDay, monthStart } = await import("@/lib/dates");
type ProductDoc = import("@/lib/server/docs").ProductDoc;
type OrderDoc = import("@/lib/server/docs").OrderDoc;
type OrderInput = import("@/lib/server/orders").OrderInput;
type OrderStatus = import("@/lib/admin/types").OrderStatus;

const actor = { id: "u1", name: "Tester" };
const c = await collections();
const DAY = 86_400_000;

async function addProduct(over: Partial<ProductDoc> = {}) {
  const _id = newId();
  const doc: ProductDoc = {
    _id, slug: `p-${_id}`, skus: ["T1"], name: "Test quilt", category: "quilts", patterns: [], description: "", descriptionSource: "admin", price: 1000, stock: 5,
    lowStockAt: 0, hidden: false, featured: false, colors: [], images: [], sort: 0, cost: 400, privateNotes: "", createdAt: new Date(), updatedAt: new Date(), ...over,
  };
  await c.products.insertOne(doc);
  return doc;
}
const PHONE = "98765 43210";
const base = {
  channel: "instagram" as const, discount: 0, shipping: 0, notes: "", privateNotes: "",
  customer: { name: "Asha", phone: `+91 ${PHONE}`, email: "Asha@home.in" }, address: { line: "1 Road", city: "Puri", state: "Odisha", pin: "752001" },
};
const upi = (amount: number) => ({ amount, method: "upi" as const, reference: "UTR1", note: "" });
const line = (productId: string, qty = 1, price?: number) => ({ productId, qty, ...(price !== undefined && { price }) });
const make = (items: OrderInput["items"], over: Partial<OrderInput> = {}) => createOrder({ ...base, ...over, items }, actor);
const stockOf = async (id: string) => (await c.products.findOne({ _id: id }))!.stock;
const load = async (o: { _id: string }) => (await c.orders.findOne({ _id: o._id }))!;
const openOn = async (o: { _id: string }) => (await c.requests.findOne({ orderId: o._id, open: true }))!;
const move = (o: { _id: string }, to: OrderStatus) => changeStatus(o._id, to, {}, actor);

const cancel = { reason: "changed" as const, message: "", wants: "refund" as const, refundTo: "asha@upi" };
const team = { reason: "other" as const, message: "", wants: "refund" as const, pieces: "here" as const, restock: [] as string[] };
const all = (o: OrderDoc) => o.items.map((i) => ({ itemId: i.id, qty: i.qty }));

const jpeg = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#884422" } }).withExif({ IFD0: { Copyright: "secret place" } }).jpeg().toBuffer();
const addPhoto = (o: OrderDoc) => r.saveRequestPhoto(o.token, jpeg);
async function askReturn(o: OrderDoc, over: Partial<Parameters<typeof r.returnByCustomer>[1]> = {}) {
  const photos = over.photos ?? [await addPhoto(o)];
  return r.returnByCustomer(o._id, { items: [{ itemId: o.items[0].id, qty: 1 }], reason: "damaged", message: "Torn seam", wants: "refund", refundTo: "asha@upi", exchangeFor: "", ...over, photos });
}

before(ensureIndexes);
beforeEach(async () => {
  for (const name of ["products", "orders", "customers", "stockMoves", "rateLimits", "counters", "requests", "requestPhotos", "credits", "settings"] as const) await c[name].deleteMany({});
});
after(async () => {
  const db = await getDb();
  assert.match(db.databaseName, /^sangamdesigns_test_/);
  await db.dropDatabase();
  await (await getClient()).close();
});

/* ---------- Cancelling ---------- */

test("a customer cancels at once until it's packed, then has to ask", async () => {
  const p = await addProduct({ stock: 4 });
  for (const status of ["new", "confirmed"] as const) {
    const order = await createOrder({ ...base, items: [line(p._id, 2)] }, actor, { website: true });
    if (status !== "new") await move(order, status);
    assert.equal(await stockOf(p._id), 2);
    assert.deepEqual(await r.cancelByCustomer(order._id, cancel), { cancelled: true });
    assert.equal(await stockOf(p._id), 4);
    const request = (await c.requests.findOne({ orderId: order._id }))!;
    assert.deepEqual([(await load(order)).status, request.status, request.open, request.refundTo], ["cancelled", "done", false, ""], "nothing was paid, so nothing is waiting");
    await assert.rejects(r.cancelByCustomer(order._id, cancel), /already cancelled/);
  }
  const packed = await make([line(p._id)]);
  await move(packed, "packed");
  assert.deepEqual(await r.cancelByCustomer(packed._id, cancel), { cancelled: false });
  assert.deepEqual([(await load(packed)).status, (await openOn(packed)).status], ["packed", "new"]);
  await assert.rejects(r.cancelByCustomer(packed._id, cancel), /already a request open/);
  await assert.rejects(move(packed, "shipped"), /asked to cancel/);

  const sent = await make([line(p._id)]);
  await move(sent, "shipped");
  await assert.rejects(r.cancelByCustomer(sent._id, cancel), /already been sent/);
});

test("a made-to-order piece that's confirmed needs the team's answer", async () => {
  const order = await make([{ productId: null, name: "Custom quilt", qty: 1, price: 4000 }], { payment: upi(1000) });
  await assert.rejects(r.cancelByCustomer(order._id, { ...cancel, refundTo: "" }), /where to send/);
  assert.deepEqual(await r.cancelByCustomer(order._id, cancel), { cancelled: false });
  const request = await openOn(order);
  const answered = await r.approveRequest(request._id, "send", "Sorry to see it go", actor);
  assert.deepEqual([answered.status, answered.reply, answered.refundTo], ["refund", "Sorry to see it go", "asha@upi"]);
  await assert.rejects(r.approveRequest(request._id, "send", "", actor), /already answered/);
  const done = await r.settleRequest(request._id, { how: "refund", payment: upi(1000) }, actor);
  assert.deepEqual([done.status, done.open, done.refundTo, done.outcome?.amount, done.outcome?.reference], ["done", false, "", 1000, "UTR1"]);
  assert.deepEqual([(await load(order)).paid, (await load(order)).total], [0, 4000]);
});

test("cancelling a paid order puts the refund on the list, whoever cancels", async () => {
  const p = await addProduct();
  const mine = await make([line(p._id)], { payment: upi(1000) });
  await r.cancelByTeam(mine._id, "Fabric ran out", actor);
  const request = await openOn(mine);
  assert.deepEqual([request.source, request.status, request.message], ["team", "refund", "Fabric ran out"]);
  await r.cancelByTeam(mine._id, "", actor);
  assert.equal(await c.requests.countDocuments({ orderId: mine._id }), 1, "cancelling twice doesn't ask for two refunds");
  await assert.rejects(r.settleRequest(request._id, { how: "refund", payment: upi(1001) }, actor), /Only ₹1,000/);

  const unpaid = await make([line(p._id)]);
  await r.cancelByTeam(unpaid._id, "", actor);
  assert.equal(await c.requests.countDocuments({ orderId: unpaid._id }), 0);

  /* The team cancelling is the same as saying yes to the customer. */
  const asked = await make([line(p._id)], { payment: upi(500) });
  await move(asked, "packed");
  await r.cancelByCustomer(asked._id, cancel);
  await r.cancelByTeam(asked._id, "", actor);
  assert.deepEqual([(await openOn(asked)).status, await c.requests.countDocuments({ orderId: asked._id })], ["refund", 1]);
});

test("a declined or withdrawn cancellation leaves the order alone", async () => {
  const p = await addProduct({ stock: 2 });
  const order = await make([line(p._id)]);
  await move(order, "packed");
  await r.cancelByCustomer(order._id, cancel);
  const no = await r.declineRequest((await openOn(order))._id, "It has already left us", actor);
  assert.deepEqual([no.status, no.open, no.refundTo, (await load(order)).status, await stockOf(p._id)], ["declined", false, "", "packed", 1]);
  await assert.rejects(r.cancelByCustomer(order._id, cancel), /already answered/);

  const other = await make([line(p._id)]);
  await move(other, "packed");
  await r.cancelByCustomer(other._id, cancel);
  assert.equal((await r.withdrawRequest(other.token)).status, "withdrawn");
  await assert.rejects(r.withdrawRequest(other.token), /already closed/);
  assert.deepEqual(await r.cancelByCustomer(other._id, cancel), { cancelled: false }, "they can ask again after taking it back");
});

test("the customer and the team cancelling together: pieces go back once", async () => {
  const p = await addProduct({ stock: 1 });
  const order = await make([line(p._id)], { payment: upi(1000) });
  await Promise.allSettled([r.cancelByCustomer(order._id, cancel), r.cancelByTeam(order._id, "", actor), r.cancelByCustomer(order._id, cancel)]);
  assert.equal(await stockOf(p._id), 1);
  assert.equal(await c.requests.countDocuments({ orderId: order._id }), 1);
  assert.equal((await openOn(order)).status, "refund");
});

/* ---------- Returning ---------- */

test("returns are open for 7 days after delivery, and only then", async () => {
  const p = await addProduct();
  const order = await make([line(p._id)]);
  await assert.rejects(askReturn(order, { photos: [] }), /can't be returned right now/);
  await assert.rejects(addPhoto(order), /can't be returned/);
  await move(order, "delivered");
  const delivered = (daysAgo: number) => c.orders.updateOne({ _id: order._id }, { $set: { deliveredAt: new Date(Date.now() - daysAgo * DAY) } });
  await delivered(8);
  await assert.rejects(askReturn(order, { photos: [] }), /time to return this order has passed/);
  await delivered(7);
  assert.equal((await askReturn(order)).status, "new");
  await r.withdrawRequest(order.token);

  await saveSetting("site", { returnDays: 0 });
  await assert.rejects(askReturn(order, { photos: [] }), /passed/);
  assert.equal((await findPublicOrder(order.token))!.returns, null);
  await saveSetting("site", { returnDays: 30 });
  await delivered(25);
  assert.equal((await askReturn(order)).status, "new");
});

test("an order delivered before this was built uses its own history", async () => {
  const order = await make([line((await addProduct())._id)]);
  await move(order, "delivered");
  await c.orders.updateOne({ _id: order._id }, { $unset: { deliveredAt: "" } });
  assert.ok(r.returnUntil(await load(order), 7));
  await c.orders.updateOne({ _id: order._id, "timeline.text": "Marked delivered" }, { $set: { "timeline.$.at": new Date(Date.now() - 20 * DAY) } });
  assert.equal(r.returnUntil(await load(order), 7), null);
});

test("a part return: right value, stock, totals, sales and customer figures", async () => {
  const a = await addProduct({ stock: 3, price: 1000 });
  const b = await addProduct({ stock: 1, price: 2000 });
  const order = await make([line(a._id, 3), line(b._id)], { discount: 500, shipping: 100, payment: upi(4600) });
  await move(order, "delivered");
  const request = await askReturn(order, { items: [{ itemId: order.items[0].id, qty: 1 }] });
  assert.equal((await r.approveRequest(request._id, "send", "Please send it to us", actor)).status, "approved");
  assert.equal((await load(order)).total, 4600, "nothing changes until the piece is back");
  const back = await r.receiveReturn(request._id, [order.items[0].id], actor);
  assert.equal(back.status, "refund");
  let now = await load(order);
  /* ₹1,000 less its tenth of the discount. */
  assert.deepEqual([now.returnedValue, now.total, now.balance, now.status, r.moneyDue(now)], [900, 3700, -900, "delivered", 900]);
  assert.deepEqual([await stockOf(a._id), now.items[0].returned, now.items[0].restocked], [1, 1, 1]);
  await r.settleRequest(request._id, { how: "refund", payment: upi(900) }, actor);
  now = await load(order);
  assert.deepEqual([now.total, now.paid, now.balance, now.paymentState], [3700, 3700, 0, "paid"]);

  const today = istDay(new Date());
  const range = { from: monthStart(today), to: today };
  const rows = await reports.salesIn(range);
  const report = reports.salesReport(rows, new Map());
  assert.deepEqual([report.sales, reports.summarise(rows).pieces, report.pieces.find((x) => x.key === a._id)?.count], [3700, 3, 2]);
  assert.deepEqual(await reports.moneyIn(range), { received: 4600, refunded: 900, net: 3700 });
  assert.deepEqual([(await customerStats()).get(order.customerId!)!.spent], [3700]);
  await move(order, "packed");
  await assert.rejects(updateOrder(order._id, { ...base, items: [line(a._id)] }, actor), /have come back/);
  /* Cancelling now puts back only the pieces still with the customer. */
  await r.cancelByTeam(order._id, "", actor);
  assert.deepEqual([await stockOf(a._id), await stockOf(b._id)], [3, 1]);
});

test("returning everything makes the order returned, and several part returns add up exactly", async () => {
  const p = await addProduct({ stock: 3, price: 333 });
  const order = await make([line(p._id, 3)], { discount: 100, payment: upi(899) });
  await move(order, "delivered");
  let sum = 0;
  for (let i = 0; i < 3; i++) {
    const request = await r.returnByTeam(order._id, { ...team, items: [{ itemId: order.items[0].id, qty: 1 }], restock: i ? [] : [order.items[0].id] }, actor);
    const due = r.moneyDue(await load(order));
    sum += due;
    await r.settleRequest(request._id, { how: "refund", payment: upi(due) }, actor);
  }
  const end = await load(order);
  assert.deepEqual([sum, end.status, end.total, end.paid, await stockOf(p._id)], [899, "returned", 0, 0, 1]);
  await assert.rejects(r.returnByTeam(order._id, { ...team, items: all(order) }, actor), /has been shipped/);
  /* Reopening takes back only the one piece that went into stock. */
  await move(order, "confirmed");
  const again = await load(order);
  assert.deepEqual([again.total, again.balance, again.items[0].returned, await stockOf(p._id)], [899, 899, 0, 0]);
});

test("a customer can't return the same piece twice, or more than they bought", async () => {
  const p = await addProduct();
  const order = await make([line(p._id, 2)], { payment: upi(2000) });
  await move(order, "delivered");
  const id = order.items[0].id;
  await assert.rejects(askReturn(order, { items: [{ itemId: id, qty: 3 }] }), /Only 2/);
  await assert.rejects(askReturn(order, { items: [{ itemId: id, qty: 2 }, { itemId: id, qty: 1 }] }), /Only 2/);
  await assert.rejects(askReturn(order, { items: [{ itemId: newId(), qty: 1 }] }), /isn't on this order/);
  const one = await askReturn(order);
  /* Kept by the customer: money comes off, but no piece moves. */
  await r.approveRequest(one._id, "keep", "Please keep it", actor);
  const kept = await load(order);
  assert.deepEqual([kept.total, kept.items[0].returned ?? 0, await stockOf(p._id), (await openOn(order)).status], [1000, 0, 3, "refund"]);
  await r.settleRequest(one._id, { how: "refund", payment: upi(1000) }, actor);
  await assert.rejects(askReturn(order, { items: [{ itemId: id, qty: 2 }] }), /Only 1/);
  const two = await askReturn(order);
  await r.declineRequest(two._id, "That's how it's meant to look", actor);
  assert.equal((await askReturn(order)).status, "new", "a declined piece can be asked about again");
});

test("the agreed refund can be less or more than suggested, and nothing is left owing", async () => {
  const p = await addProduct();
  for (const [amount, total] of [[700, 450], [1150, 0]] as const) {
    const order = await make([line(p._id)], { shipping: 150, payment: upi(1150) });
    await move(order, "delivered");
    const request = await r.returnByTeam(order._id, { ...team, items: all(order) }, actor);
    assert.equal(r.moneyDue(await load(order)), 1000);
    await r.settleRequest(request._id, { how: "refund", payment: upi(amount) }, actor);
    const end = await load(order);
    assert.deepEqual([end.total, end.paid, end.balance], [total, total, 0]);
  }
});

test("a part-paid order is only refunded what was overpaid", async () => {
  const p = await addProduct();
  const order = await make([line(p._id, 2)], { payment: upi(1200) });
  await move(order, "delivered");
  await r.returnByTeam(order._id, { ...team, items: [{ itemId: order.items[0].id, qty: 1 }] }, actor);
  assert.equal(r.moneyDue(await load(order)), 200);
  const less = await make([line(p._id, 2)], { payment: upi(300) });
  await move(less, "delivered");
  const request = await r.returnByTeam(less._id, { ...team, items: [{ itemId: less.items[0].id, qty: 1 }] }, actor);
  assert.deepEqual([request.status, request.outcome?.how, (await load(less)).balance], ["done", "none", 700]);
});

test("closing with nothing to send, and a parcel that never comes", async () => {
  const p = await addProduct({ stock: 2 });
  const order = await make([line(p._id)], { payment: upi(1000) });
  await move(order, "shipped");
  const waiting = await r.returnByTeam(order._id, { ...team, reason: "undelivered", pieces: "coming", items: all(order) }, actor);
  await assert.rejects(move(order, "packed"), /open return/);
  await move(order, "delivered");
  await r.declineRequest(waiting._id, "The parcel never reached us", actor);
  const second = await r.returnByTeam(order._id, { ...team, items: all(order) }, actor);
  await r.settleRequest(second._id, { how: "none" }, actor);
  const end = await load(order);
  assert.deepEqual([end.balance, end.paid, end.status], [0, 1000, "returned"]);
  await assert.rejects(r.settleRequest(second._id, { how: "none" }, actor), /isn't waiting for a refund/);
});

test("two people recording the same refund: only one is saved", async () => {
  const order = await make([line((await addProduct())._id)], { payment: upi(1000) });
  await r.cancelByTeam(order._id, "", actor);
  const { _id } = await openOn(order);
  const results = await Promise.allSettled([1, 2, 3].map(() => r.settleRequest(_id, { how: "refund", payment: upi(1000) }, actor)));
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await load(order)).paid, 0);
});

test("removing a refund entered by mistake puts it back on the list", async () => {
  const order = await make([line((await addProduct())._id)], { payment: upi(1000) });
  await move(order, "delivered");
  const request = await r.returnByTeam(order._id, { ...team, items: all(order) }, actor);
  await r.settleRequest(request._id, { how: "refund", payment: upi(1000) }, actor);
  await removePayment(order._id, (await load(order)).payments.at(-1)!.id, actor);
  assert.deepEqual([(await openOn(order)).status, r.moneyDue(await load(order))], ["refund", 1000]);
});

test("reopening a cancelled order closes the refund that was waiting", async () => {
  const p = await addProduct({ stock: 1 });
  const order = await make([line(p._id)], { payment: upi(1000) });
  await r.cancelByTeam(order._id, "", actor);
  await move(order, "confirmed");
  assert.deepEqual([await openOn(order), await stockOf(p._id), (await load(order)).paid], [null, 0, 1000]);
});

/* ---------- Store credit and exchanges ---------- */

async function giveCredit(amount: number) {
  const order = await make([line((await addProduct({ price: amount }))._id)], { payment: upi(amount) });
  await move(order, "delivered");
  const request = await r.returnByTeam(order._id, { ...team, wants: "credit", items: all(order) }, actor);
  const done = await r.settleRequest(request._id, { how: "credit", amount }, actor);
  return { order, request, code: done.outcome!.reference };
}

test("store credit is spent, leaves change, and never goes below zero", async () => {
  const p = await addProduct({ stock: 20, price: 700 });
  const { code } = await giveCredit(1000);
  assert.match(code, /^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
  assert.equal(tidyCode(` ${code.toLowerCase().replace("-", " ")} `), code);
  await assert.rejects(readCredit("ABCDE-FGHJK"), /don't recognise/);
  await assert.rejects(readCredit("' || 1"), /don't recognise/);

  const website = { ...base, items: [line(p._id)], creditCode: code.toLowerCase() };
  await assert.rejects(createOrder(website, actor, { website: true, expectedTotal: 700, expectedCredit: 500 }), /now ₹1,000 on that store credit/);
  const first = await createOrder(website, actor, { website: true, expectedTotal: 700, expectedCredit: 700 });
  assert.deepEqual([first.paid, first.balance, first.payments[0].method, (await readCredit(code)).left], [700, 0, "credit", 300]);
  await assert.rejects(make([line(p._id)], { creditCode: code, payment: upi(500) }), /Only ₹400 is left/);
  assert.equal((await readCredit(code)).left, 300, "a refused order takes nothing");
  const second = await make([line(p._id)], { creditCode: code, payment: upi(400) });
  assert.deepEqual([second.paid, second.balance], [700, 0]);
  await assert.rejects(readCredit(code), /all been used/);
  assert.deepEqual(await unusedCredit(), { amount: 0, codes: 0 });
});

test("many orders racing for one code never spend more than it holds", async () => {
  const p = await addProduct({ stock: 20, price: 400 });
  const { code } = await giveCredit(1000);
  const results = await Promise.allSettled(Array.from({ length: 6 }, () => createOrder({ ...base, items: [line(p._id)], creditCode: code }, actor, { website: true, expectedCredit: 400 })));
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 2);
  assert.equal((await readCredit(code)).left, 200);
});

test("cancelling an order paid with credit puts it back on the code", async () => {
  const p = await addProduct({ price: 1500 });
  const { code } = await giveCredit(1000);
  const order = await make([line(p._id)], { creditCode: code, payment: upi(500) });
  await r.cancelByCustomer(order._id, cancel);
  assert.equal((await readCredit(code)).left, 1000);
  /* Only the ₹500 that was really paid is left to send. */
  assert.deepEqual([r.moneyDue(await load(order)), (await openOn(order)).status], [500, "refund"]);
  assert.deepEqual((await r.creditsFrom(await load(order))).map((x) => [x.code, x.left]), [[code, 1000]], "the customer can see the code it went back to");
});

test("an order in progress doesn't show the code it was paid with", async () => {
  const p = await addProduct({ price: 1500 });
  const { code } = await giveCredit(1000);
  const order = await make([line(p._id)], { creditCode: code });
  assert.deepEqual(await r.creditsFrom(await load(order)), []);
});

test("a piece the customer was told to keep isn't paid back twice", async () => {
  const p = await addProduct({ price: 1000 });
  const order = await make([line(p._id, 2)], { payment: upi(2000) });
  await move(order, "delivered");
  const one = { ...team, items: [{ itemId: order.items[0].id, qty: 1 }], pieces: "kept" as const };
  await r.settleRequest((await r.returnByTeam(order._id, one, actor))._id, { how: "refund", payment: upi(1000) }, actor);
  await assert.rejects(r.returnByTeam(order._id, { ...one, items: all(order) }, actor), /Only 1 of/);
  await r.settleRequest((await r.returnByTeam(order._id, { ...one, pieces: "here" }, actor))._id, { how: "refund", payment: upi(1000) }, actor);
  await assert.rejects(r.returnByTeam(order._id, one, actor), /already been returned/);
  assert.deepEqual([(await load(order)).total, (await load(order)).paid], [0, 0]);
});

test("an order returned by mistake can be reopened and returned again", async () => {
  const p = await addProduct({ price: 1000, stock: 3 });
  const order = await make([line(p._id)], { payment: upi(1000) });
  await move(order, "delivered");
  const back = { ...team, items: all(order), restock: [order.items[0].id] };
  await r.returnByTeam(order._id, back, actor);
  assert.deepEqual([(await load(order)).status, await stockOf(p._id)], ["returned", 3]);
  await move(order, "confirmed");
  await move(order, "delivered");
  assert.deepEqual([(await load(order)).total, await stockOf(p._id)], [1000, 2]);
  await r.returnByTeam(order._id, back, actor);
  assert.deepEqual([(await load(order)).status, r.moneyDue(await load(order)), await stockOf(p._id)], ["returned", 1000, 3]);
});

test("store credit isn't counted as money received or refunded", async () => {
  const { code } = await giveCredit(1000);
  await make([line((await addProduct({ price: 1000 }))._id)], { creditCode: code });
  const today = istDay(new Date());
  const range = { from: monthStart(today), to: today };
  assert.deepEqual(await reports.moneyIn(range), { received: 1000, refunded: 0, net: 1000 });
  assert.equal((await reports.cashSeries(range)).received.at(-1), 1000);
});

test("removing credit entries: unused is deleted, spent goes back, and used is protected", async () => {
  const { order, code } = await giveCredit(1000);
  const spent = await make([line((await addProduct({ price: 300 }))._id)], { creditCode: code });
  const given = (await load(order)).payments.at(-1)!;
  await assert.rejects(removePayment(order._id, given.id, actor), new RegExp(`used on order ${spent.number}`));
  await removePayment(spent._id, spent.payments[0].id, actor);
  assert.equal((await readCredit(code)).left, 1000);
  await removePayment(order._id, given.id, actor);
  await assert.rejects(readCredit(code), /don't recognise/);
  assert.equal((await openOn(order)).status, "refund");
});

test("an exchange that costs more leaves a balance; one that costs less leaves credit", async () => {
  const old = await addProduct({ stock: 9, price: 1000 });
  const dear = await addProduct({ stock: 1, price: 1800 });
  const cheap = await addProduct({ stock: 1, price: 600 });
  const start = async () => {
    const order = await make([line(old._id)], { payment: upi(1000) });
    await move(order, "delivered");
    return { order, request: await r.returnByTeam(order._id, { ...team, wants: "exchange", items: all(order) }, actor) };
  };
  const one = await start();
  const up = await r.settleWithOrder(one.request._id, 1000, { ...base, items: [line(dear._id)] }, actor);
  assert.deepEqual([up.order.balance, up.left, up.order.timeline[0].text], [800, 0, `Exchange for order ${one.order.number}`]);
  assert.equal(await stockOf(dear._id), 0);
  const closed = (await c.requests.findOne({ _id: one.request._id }))!;
  assert.deepEqual([closed.status, closed.outcome?.how, closed.outcome?.orderNumber, closed.outcome?.reference], ["done", "exchange", up.order.number, ""]);

  const two = await start();
  await assert.rejects(r.settleWithOrder(two.request._id, 1000, { ...base, items: [line(dear._id)] }, actor), /sold out/);
  assert.deepEqual([(await openOn(two.order)).status, (await load(two.order)).paid, await c.credits.countDocuments()], ["refund", 1000, 1], "a failed exchange changes nothing");
  const down = await r.settleWithOrder(two.request._id, 1000, { ...base, items: [line(cheap._id)] }, actor);
  const code = (await c.requests.findOne({ _id: two.request._id }))!.outcome!.reference;
  assert.deepEqual([down.order.balance, down.left, (await readCredit(code)).left], [0, 400, 400]);
});

/* ---------- Who can do what ---------- */

test("the order's phone or email is needed, and guessing is blocked", async () => {
  const order = await make([line((await addProduct())._id)]);
  for (const contact of [PHONE, "09876543210", "+91-98765-43210", " ASHA@home.in "]) assert.equal((await r.proveOrder(order.token, contact))._id, order._id);
  for (let i = 0; i < 8; i++) await assert.rejects(r.proveOrder(order.token, `98765432${10 + i + 1}`), /isn't the phone number/);
  await assert.rejects(r.proveOrder(order.token, PHONE), /too many tries/);
  await clearRateLimit(`prove:${order._id}`);

  const nobody = await make([line((await addProduct())._id)], { customer: { name: "Walk-in", phone: "", email: "" } });
  await assert.rejects(r.proveOrder(nobody.token, ""), /message us/);
});

test("find my order gives the same answer for a wrong number and a wrong phone", async () => {
  const order = await make([line((await addProduct())._id)]);
  const digits = order.number.split("-")[1];
  for (const typed of [order.number, order.number.toLowerCase(), digits, `# ${digits}`]) assert.equal(await r.findOrderToken(typed, PHONE), order.token);
  const said = async (work: Promise<unknown>) => work.then(() => "found", (error: Error) => error.message);
  assert.equal(await said(r.findOrderToken(order.number, "9000000000")), await said(r.findOrderToken("SD-9999", PHONE)));
  for (let i = 0; i < 8; i++) await said(r.findOrderToken(order.number, "9000000000"));
  const blocked = await said(r.findOrderToken(order.number, PHONE));
  assert.match(blocked, /too many tries/);
  for (let i = 0; i < 9; i++) await said(r.findOrderToken("SD-9999", PHONE));
  assert.equal(await said(r.findOrderToken("SD-9999", PHONE)), blocked, "and the same answer once blocked");
});

test("photos: real ones only, private to the order, and limited", async () => {
  const p = await addProduct();
  const [mine, other] = [await make([line(p._id)]), await make([line(p._id)])];
  for (const o of [mine, other]) await move(o, "delivered");
  await assert.rejects(r.saveRequestPhoto(mine.token, Buffer.from("<svg onload=alert(1)>")), /isn't a photo/);
  await assert.rejects(r.saveRequestPhoto(mine.token, Buffer.alloc(4 * 1024 * 1024 + 1)), /over 4 MB/);
  await assert.rejects(r.saveRequestPhoto("x".repeat(24), jpeg), /can't be returned/);

  const id = await addPhoto(mine);
  const bytes = (await r.readRequestPhoto(id, mine.token))!;
  const meta = await sharp(bytes).metadata();
  assert.deepEqual([meta.format, meta.width, meta.exif], ["webp", 1600, undefined]);
  assert.equal(await r.readRequestPhoto(id, other.token), null);
  assert.equal(await r.readRequestPhoto("../etc", mine.token), null);
  await assert.rejects(askReturn(other, { photos: [id] }), /no longer there/);
  await assert.rejects(askReturn(mine, { photos: [] }), /Add 1 to 4 photos/);

  const spare = await addPhoto(mine);
  await askReturn(mine, { photos: [id] });
  assert.ok(await r.readRequestPhoto(id, mine.token));
  assert.equal(await r.readRequestPhoto(spare, mine.token), null, "photos that weren't sent are deleted");
  await assert.rejects(addPhoto(mine), /can't be returned/);
  for (let i = 0; i < 12; i++) await addPhoto(other);
  await assert.rejects(addPhoto(other), /lot of photos/);
});

test("the customer's page never shows costs, staff names, payment details or a credit code", async () => {
  const { order, code } = await giveCredit(1000);
  const view = (await findPublicOrder(order.token))!;
  const text = JSON.stringify(view);
  assert.ok(!text.includes(code) && !text.includes("Tester") && !text.includes('"cost"') && !text.includes("asha@upi"));
  assert.deepEqual([view.requests[0].outcome?.how, view.requests[0].outcome?.amount], ["credit", 1000]);
  assert.deepEqual((await r.creditsFrom(await load(order))).map((x) => [x.code, x.left]), [[code, 1000]]);
});

test("forms refuse what customers and the team can't choose", () => {
  const ok = { token: "a".repeat(24), contact: PHONE, items: [{ itemId: newId(), qty: 1 }], reason: "damaged", message: "", photos: [newId()], wants: "refund", refundTo: "", exchangeFor: "" };
  const customer = (over: object) => schemas.returnRequest.safeParse({ ...ok, ...over }).success;
  assert.deepEqual([customer({}), customer({ reason: "other" }), customer({ photos: [] }), customer({ photos: Array(5).fill(newId()) }), customer({ token: { $ne: "" } }), customer({ items: [{ itemId: newId(), qty: -1 }] })], [true, false, false, false, false, false]);
  assert.equal(schemas.orderStatus.safeParse({ id: newId(), to: "returned" }).success, false);
  assert.equal(schemas.orderPayment.safeParse({ id: newId(), amount: 5, method: "credit", reference: "", note: "" }).success, false);
  assert.equal(schemas.requestDecline.safeParse({ id: newId(), reply: " " }).success, false);
});
