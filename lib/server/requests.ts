import "server-only";
import { Binary, type ClientSession } from "mongodb";
import { CREDIT, EDITABLE_STATUSES, keptQty, labelOf, MAX_REQUEST_PHOTOS, OPEN_REQUESTS, PAYMENT_METHODS, reasonLabel, type RequestReason, type RequestStatus, RETURNABLE_STATUSES, type Wants } from "@/lib/admin/types";
import { addDays, istDay, istStart } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { phoneKey } from "@/lib/india";
import { creditHeld, issueCredit, spendCredit } from "./credits";
import { collections, inTransaction, newId } from "./db";
import type { Actor, CreditDoc, OrderDoc, Payment, RequestDoc, RequestItem, RequestOutcome } from "./docs";
import { UserError } from "./errors";
import { MAX_UPLOAD_BYTES, toPhoto } from "./media";
import { applyStatus, insertOrder, loadOrder, moveAll, type OrderInput, type PaymentInput, pushPayment, quantities, saveReturned } from "./orders";
import { getBusiness, getSiteSettings } from "./settings";
import { clearRateLimit, rateLimit } from "./users";

/*
 * Cancellations and returns. A request goes: to answer → waiting for the parcel
 * → refund to send → done. Every step also writes to the order in the same
 * transaction, so two people answering at once can't both succeed.
 */

const CUSTOMER: Actor = { id: null, name: "Customer" };

/* ---------- What an order allows ---------- */

/** "now" cancels at once, "ask" needs the team's answer, null is too late. */
export function cancelMode(order: Pick<OrderDoc, "status" | "items">, earlier: Pick<RequestDoc, "status" | "kind">[]): "now" | "ask" | null {
  /* A made-to-order piece may already be on the sewing table. */
  const started = order.status === "packed" || (order.status === "confirmed" && order.items.some((i) => i.productId === null));
  /* Once we've said no, asking again won't change it. They can still message us. */
  if (started) return earlier.some((r) => r.kind === "cancel" && r.status === "declined") ? null : "ask";
  return order.status === "new" || order.status === "confirmed" ? "now" : null;
}

/** The last day a customer can ask for a return, or null when they can't. */
export function returnUntil(order: Pick<OrderDoc, "status" | "deliveredAt" | "timeline" | "updatedAt">, days: number) {
  if (order.status !== "delivered" || days < 1) return null;
  const delivered = order.deliveredAt ?? order.timeline.findLast((e) => e.text.startsWith("Marked delivered"))?.at ?? order.updatedAt;
  const last = addDays(istDay(delivered), days);
  return istDay(new Date()) <= last ? istStart(last) : null;
}

/** Pieces of each line that can still be returned: not back already, and not paid back and kept. */
export const askable = (order: Pick<OrderDoc, "items">) => new Map(order.items.map((i) => [i.id, i.qty - settledQty(i)]));

const settledQty = (item: Pick<OrderDoc["items"][number], "returned" | "paidBack">) => (item.returned ?? 0) + (item.paidBack ?? 0);

/** Money the shop owes the customer on this order. */
export const moneyDue = (order: Pick<OrderDoc, "status" | "paid" | "balance">) => Math.max(0, order.status === "cancelled" ? order.paid : -order.balance);

/** What pieces are worth: their price less their share of the order's discount. */
export function returnValue(order: Pick<OrderDoc, "items" | "subtotal" | "discount" | "total">, items: Pick<RequestItem, "qty" | "price">[]) {
  const share = order.subtotal ? (order.subtotal - order.discount) / order.subtotal : 0;
  /* Rounding the running total keeps several part returns from adding up to a rupee too much. */
  const before = order.items.reduce((sum, i) => sum + settledQty(i) * i.price, 0);
  const now = items.reduce((sum, i) => sum + i.qty * i.price, 0);
  return Math.min(order.total, Math.round((before + now) * share) - Math.round(before * share));
}

/* ---------- Shared steps ---------- */

type NewRequest = Partial<Pick<RequestDoc, "items" | "message" | "photos" | "wants" | "refundTo" | "exchangeFor" | "reply" | "outcome">> & Pick<RequestDoc, "kind" | "source" | "reason" | "status">;

async function insertRequest(tx: ClientSession, order: OrderDoc, input: NewRequest): Promise<RequestDoc> {
  const { requests } = await collections();
  const now = new Date();
  const open = OPEN_REQUESTS.includes(input.status);
  const request: RequestDoc = {
    _id: newId(),
    orderId: order._id,
    orderNumber: order.number,
    customer: order.customer,
    items: [],
    message: "",
    photos: [],
    wants: "refund",
    exchangeFor: "",
    reply: "",
    outcome: null,
    ...input,
    refundTo: open ? (input.refundTo ?? "") : "",
    open,
    createdAt: now,
    updatedAt: now,
  };
  await requests.insertOne(request, { session: tx });
  return request;
}

async function saveRequest(tx: ClientSession, request: RequestDoc, status: RequestStatus, more: Partial<Pick<RequestDoc, "reply" | "outcome">> = {}): Promise<RequestDoc> {
  const { requests } = await collections();
  const open = OPEN_REQUESTS.includes(status);
  /* Payment details aren't needed once it's closed, so they aren't kept. */
  const changes = { status, open, ...(!open && { refundTo: "" }), ...more, updatedAt: new Date() };
  await requests.updateOne({ _id: request._id }, { $set: changes }, { session: tx });
  return { ...request, ...changes };
}

async function loadRequest(tx: ClientSession, id: string, status: RequestStatus[], problem: string) {
  const { requests } = await collections();
  const request = await requests.findOne({ _id: id }, { session: tx });
  if (!request) throw new UserError("That request no longer exists.");
  if (!status.includes(request.status)) throw new UserError(problem);
  return { request, order: await loadOrder(tx, request.orderId) };
}

const openRequest = async (tx: ClientSession, orderId: string) => (await collections()).requests.findOne({ orderId, open: true }, { session: tx });

async function addEvent(tx: ClientSession, order: OrderDoc, text: string, actor: Actor) {
  const { orders } = await collections();
  await orders.updateOne({ _id: order._id }, { $set: { updatedAt: new Date() }, $push: { timeline: { at: new Date(), by: actor.name, text } } }, { session: tx });
}

const nothingToSend = (): RequestOutcome => ({ how: "none", amount: 0, reference: "", orderId: null, orderNumber: null, at: new Date() });
/** Where a request stands once the pieces are dealt with. */
const afterPieces = (order: OrderDoc) => (moneyDue(order) > 0 ? ({ status: "refund", outcome: null } as const) : ({ status: "done", outcome: nothingToSend() } as const));

const listPieces = (items: Pick<RequestItem, "qty" | "name">[]) => items.map((i) => (i.qty > 1 ? `${i.qty} × ${i.name}` : i.name)).join(", ");

/** Cancels the order and puts any store credit it was paid with back on its code. */
async function cancelNow(tx: ClientSession, order: OrderDoc, note: string, actor: Actor) {
  let next = await applyStatus(tx, order, "cancelled", { note }, actor);
  for (const [code, held] of creditHeld(next.payments)) {
    const amount = Math.min(held, next.paid);
    if (amount <= 0) continue;
    await spendCredit(tx, code, -amount, order);
    next = await pushPayment(tx, next, { id: newId(), amount: -amount, method: CREDIT, reference: code, note: "", at: new Date(), by: actor.name }, `${formatPrice(amount)} put back on store credit ${code}`, actor);
  }
  return next;
}

/* ---------- Asked by the customer ---------- */

const NOT_FOUND = "We couldn't find an order with those details. Check the order number and the phone number or email you used.";

const matches = (order: Pick<OrderDoc, "customer">, contact: string) => {
  const key = phoneKey(contact);
  const email = contact.trim().toLowerCase();
  return (key !== "" && key === phoneKey(order.customer.phone)) || (email.includes("@") && email === order.customer.email.trim().toLowerCase());
};

/** Whether there's anything on the order to check a customer against. */
export const canProve = (order: Pick<OrderDoc, "customer">) => phoneKey(order.customer.phone) !== "" || order.customer.email.trim() !== "";

/** The link alone isn't enough to cancel an order or say where a refund goes. */
export async function proveOrder(token: string, contact: string): Promise<OrderDoc> {
  const { orders } = await collections();
  const order = await orders.findOne({ token });
  if (!order) throw new UserError("That order no longer exists.");
  if (!canProve(order)) throw new UserError("This order has no phone number or email on it. Please message us and we'll help.");
  const key = `prove:${order._id}`;
  await rateLimit(key, 8, 60, "That's too many tries. Please wait an hour, or message us and we'll help.");
  if (!matches(order, contact)) throw new UserError("That isn't the phone number or email used on this order.", { contact: "Use the one you ordered with" });
  await clearRateLimit(key);
  return order;
}

/** Finds an order's private page. A wrong number and a wrong phone get the same answer. */
export async function findOrderToken(typed: string, contact: string): Promise<string> {
  const { orderPrefix } = await getBusiness();
  const plain = typed.trim().toUpperCase().replace(/^#\s*/, "").replace(/\s+/g, "");
  const number = /^\d+$/.test(plain) ? `${orderPrefix}-${plain}` : plain;
  const key = `find:${number}`;
  await rateLimit(key, 8, 60, "That's too many tries. Please wait an hour, or message us and we'll help.");
  const { orders } = await collections();
  const order = await orders.findOne({ number }, { projection: { token: 1, customer: 1 } });
  if (!order || !matches(order, contact)) throw new UserError(NOT_FOUND);
  await clearRateLimit(key);
  return order.token;
}

type Asked = { reason: RequestReason; message: string; wants: Wants; refundTo: string };

/** Cancels at once while it still can, and otherwise asks the team. */
export function cancelByCustomer(orderId: string, input: Asked): Promise<{ cancelled: boolean }> {
  return inTransaction(async (tx) => {
    const order = await loadOrder(tx, orderId);
    if (await openRequest(tx, orderId)) throw new UserError("There's already a request open on this order.");
    const { requests } = await collections();
    const mode = cancelMode(order, await requests.find({ orderId }, { session: tx }).toArray());
    if (!mode) throw new UserError(order.status === "cancelled" ? "This order is already cancelled." : EDITABLE_STATUSES.includes(order.status) ? "We've already answered this. Message us if something has changed." : "This order has already been sent, so it can't be cancelled.");
    const ask = { kind: "cancel", source: "customer", ...input } as const;
    const why = [reasonLabel("cancel", input.reason), input.message].filter(Boolean).join(": ");
    if (mode === "ask") {
      if (order.paid > 0 && input.wants === "refund" && !input.refundTo) throw new UserError("Tell us where to send your money.", { refundTo: "Enter a UPI ID or bank details" });
      await addEvent(tx, order, `Asked to cancel — ${why}`, CUSTOMER);
      await insertRequest(tx, order, { ...ask, status: "new" });
      return { cancelled: false };
    }
    const after = await cancelNow(tx, order, why, CUSTOMER);
    if (moneyDue(after) > 0 && input.wants === "refund" && !input.refundTo) throw new UserError("Tell us where to send your money.", { refundTo: "Enter a UPI ID or bank details" });
    await insertRequest(tx, after, { ...ask, ...afterPieces(after) });
    return { cancelled: true };
  });
}

export type Piece = { itemId: string; qty: number };

function pickPieces(order: OrderDoc, pieces: Piece[], left: Map<string, number>): RequestItem[] {
  const wanted = new Map<string, number>();
  for (const p of pieces) wanted.set(p.itemId, (wanted.get(p.itemId) ?? 0) + p.qty);
  if (!wanted.size) throw new UserError("Choose what's coming back.", { items: "Choose at least one piece" });
  return [...wanted].map(([itemId, qty]) => {
    const item = order.items.find((i) => i.id === itemId);
    if (!item) throw new UserError("One of those pieces isn't on this order.");
    const max = left.get(itemId) ?? 0;
    if (!Number.isInteger(qty) || qty < 1 || qty > max) throw new UserError(max ? `Only ${max} of ${item.name} can be returned.` : `${item.name} has already been returned.`, { items: "Check how many" });
    return { itemId, sku: item.sku, name: item.name, image: item.image, qty, price: item.price };
  });
}

export async function returnByCustomer(orderId: string, input: Asked & { items: Piece[]; photos: string[]; exchangeFor: string }): Promise<RequestDoc> {
  const { returnDays } = await getSiteSettings();
  return inTransaction(async (tx) => {
    const { requestPhotos } = await collections();
    const order = await loadOrder(tx, orderId);
    if (await openRequest(tx, orderId)) throw new UserError("There's already a request open on this order.");
    if (!returnUntil(order, returnDays)) throw new UserError(order.status === "delivered" ? "The time to return this order has passed. Please message us if something is wrong." : "This order can't be returned right now.");
    const items = pickPieces(order, input.items, askable(order));
    if (input.wants === "refund" && order.paid > 0 && !input.refundTo) throw new UserError("Tell us where to send your money.", { refundTo: "Enter a UPI ID or bank details" });
    if (input.wants === "exchange" && !input.exchangeFor) throw new UserError("Tell us which piece you'd like instead.", { exchangeFor: "Which piece would you like?" });
    const photos = [...new Set(input.photos)];
    const found = photos.length ? await requestPhotos.countDocuments({ _id: { $in: photos }, orderId, requestId: null }, { session: tx }) : 0;
    if (!photos.length || photos.length > MAX_REQUEST_PHOTOS) throw new UserError(`Add 1 to ${MAX_REQUEST_PHOTOS} photos of the problem.`, { photos: "Add a photo" });
    if (found !== photos.length) throw new UserError("One of your photos is no longer there. Please add it again.", { photos: "Add it again" });
    await addEvent(tx, order, `Asked to return ${listPieces(items)} — ${reasonLabel("return", input.reason)}`, CUSTOMER);
    const request = await insertRequest(tx, order, { kind: "return", source: "customer", ...input, items, photos, status: "new" });
    await requestPhotos.updateMany({ _id: { $in: photos } }, { $set: { requestId: request._id } }, { session: tx });
    await requestPhotos.deleteMany({ orderId, requestId: null }, { session: tx });
    return request;
  });
}

/** A customer can take a request back until the team answers it. */
export function withdrawRequest(token: string) {
  return inTransaction(async (tx) => {
    const { orders } = await collections();
    const order = await orders.findOne({ token }, { session: tx });
    const request = order && (await openRequest(tx, order._id));
    if (!order || !request) throw new UserError("That request is already closed.");
    if (request.status !== "new" || request.source !== "customer") throw new UserError("We've already answered this one. Please message us to change it.");
    await addEvent(tx, order, `Withdrew the ${request.kind === "cancel" ? "cancellation" : "return"} request`, CUSTOMER);
    return saveRequest(tx, request, "withdrawn");
  });
}

/** Store credit given for this order, or put back when it was cancelled. For its own customer only. */
export async function creditsFrom(order: Pick<OrderDoc, "_id" | "status" | "payments">): Promise<Pick<CreditDoc, "code" | "amount" | "left">[]> {
  const { credits } = await collections();
  const paidWith = order.status === "cancelled" ? order.payments.flatMap((p) => (p.method === CREDIT && p.amount > 0 ? [p.reference] : [])) : [];
  return credits.find({ $or: [{ fromOrderId: order._id }, { code: { $in: paidWith } }] }).sort({ createdAt: 1 }).project<Pick<CreditDoc, "code" | "amount" | "left">>({ _id: 0, code: 1, amount: 1, left: 1 }).toArray();
}

/* ---------- Photos of the problem ---------- */

/** Unsent photos an order can hold, so a page that's left open can't fill the database. */
const MAX_LOOSE = 12;

export async function saveRequestPhoto(token: string, file: Buffer): Promise<string> {
  const { orders, requests, requestPhotos } = await collections();
  const order = await orders.findOne({ token });
  const { returnDays } = await getSiteSettings();
  if (!order || !returnUntil(order, returnDays) || (await requests.findOne({ orderId: order._id, open: true }, { projection: { _id: 1 } }))) throw new UserError("This order can't be returned right now.");
  if (file.length > MAX_UPLOAD_BYTES) throw new UserError("That photo is over 4 MB. Please choose a smaller one.");
  if ((await requestPhotos.countDocuments({ orderId: order._id, requestId: null })) >= MAX_LOOSE) throw new UserError("That's a lot of photos. Please wait a day, or send them to us in a message.");
  const photo = await toPhoto(file, 1600);
  const id = newId();
  await requestPhotos.insertOne({ _id: id, orderId: order._id, requestId: null, data: new Binary(photo.bytes), createdAt: new Date() });
  return id;
}

/** `token` limits it to one customer's order. Leave it out only for the team. */
export async function readRequestPhoto(id: string, token?: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const { orders, requestPhotos } = await collections();
  const photo = await requestPhotos.findOne({ _id: id });
  if (!photo) return null;
  if (token !== undefined && !(await orders.findOne({ _id: photo.orderId, token }, { projection: { _id: 1 } }))) return null;
  return new Uint8Array(photo.data.buffer);
}

/* ---------- Done by the team ---------- */

/** Cancels an order. If it was paid, the refund goes on the list to send. */
export function cancelByTeam(orderId: string, note: string, actor: Actor): Promise<OrderDoc> {
  return inTransaction(async (tx) => {
    const order = await loadOrder(tx, orderId);
    if (order.status === "cancelled") return order;
    const asked = await openRequest(tx, orderId);
    const after = await cancelNow(tx, order, note, actor);
    const next = afterPieces(after);
    if (asked) await saveRequest(tx, asked, next.status, { outcome: next.outcome });
    else if (next.status === "refund") await insertRequest(tx, after, { kind: "cancel", source: "team", reason: "other", message: note, ...next });
    return after;
  });
}

/** "send" = post it back first, "keep" = no need to send it back. */
export type Approval = "send" | "keep";

export function approveRequest(id: string, approval: Approval, reply: string, actor: Actor): Promise<RequestDoc> {
  return inTransaction(async (tx) => {
    const { request, order } = await loadRequest(tx, id, ["new"], "Someone has already answered this request.");
    if (request.kind === "cancel") {
      const next = afterPieces(await cancelNow(tx, order, "the customer asked", actor));
      return saveRequest(tx, request, next.status, { reply, outcome: next.outcome });
    }
    if (approval === "keep") {
      const next = afterPieces(await letKeep(tx, order, request.items, actor));
      return saveRequest(tx, request, next.status, { reply, outcome: next.outcome });
    }
    await addEvent(tx, order, `Return approved: ${listPieces(request.items)}`, actor);
    return saveRequest(tx, request, "approved", { reply });
  });
}

/** Says no, or closes a return whose parcel never came. */
export function declineRequest(id: string, reply: string, actor: Actor): Promise<RequestDoc> {
  return inTransaction(async (tx) => {
    const { request, order } = await loadRequest(tx, id, ["new", "approved"], "This request can't be declined any more.");
    await addEvent(tx, order, `${request.kind === "cancel" ? "Cancellation" : "Return"} declined — ${reply}`, actor);
    return saveRequest(tx, request, "declined", { reply });
  });
}

/** Takes the value off the order while the customer keeps the pieces. */
async function letKeep(tx: ClientSession, order: OrderDoc, items: RequestItem[], actor: Actor) {
  const value = returnValue(order, items);
  const kept = new Map(items.map((i) => [i.itemId, i.qty]));
  const after = order.items.map((i) => (kept.has(i.id) ? { ...i, paidBack: (i.paidBack ?? 0) + kept.get(i.id)! } : i));
  return saveReturned(tx, order, { items: after, returnedValue: (order.returnedValue ?? 0) + value }, `Return approved, no need to send back: ${listPieces(items)} (${formatPrice(value)})`, actor);
}

/** `restock` lists the lines whose pieces can be sold again. */
async function takeBack(tx: ClientSession, order: OrderDoc, pieces: RequestItem[], restock: string[], actor: Actor) {
  if (!RETURNABLE_STATUSES.includes(order.status)) throw new UserError("Pieces can only come back from an order that has been shipped.");
  const back = new Map(pieces.map((p) => [p.itemId, p.qty]));
  const value = returnValue(order, pieces);
  const items = order.items.map((i) => {
    const qty = back.get(i.id) ?? 0;
    if (!qty) return i;
    if (qty > keptQty(i)) throw new UserError(`Only ${keptQty(i)} of ${i.name} can come back.`);
    const sellable = i.productId !== null && restock.includes(i.id);
    return { ...i, returned: (i.returned ?? 0) + qty, restocked: (i.restocked ?? 0) + (sellable ? qty : 0) };
  });
  const toShelf = quantities(order.items, (i) => (restock.includes(i.id) ? (back.get(i.id) ?? 0) : 0));
  await moveAll(tx, toShelf, "order-returned", order, actor);
  const all = items.every((i) => keptQty(i) === 0);
  const shelved = [...toShelf.values()].some(Boolean) ? ", put back in stock" : "";
  return saveReturned(tx, order, { items, returnedValue: (order.returnedValue ?? 0) + value, ...(all && { status: "returned", stockHeld: false }) }, `Came back: ${listPieces(pieces)}${shelved}`, actor);
}

export function receiveReturn(id: string, restock: string[], actor: Actor): Promise<RequestDoc> {
  return inTransaction(async (tx) => {
    const { request, order } = await loadRequest(tx, id, ["approved"], "This return isn't waiting for a parcel.");
    const next = afterPieces(await takeBack(tx, order, request.items, restock, actor));
    return saveRequest(tx, request, next.status, { outcome: next.outcome });
  });
}

type TeamReturn = { items: Piece[]; reason: RequestReason; message: string; wants: Wants; /** Where the pieces are now. */ pieces: "coming" | "here" | "kept"; restock: string[] };

/** For customers who write in, and parcels that come back undelivered. Not limited to the days customers get. */
export function returnByTeam(orderId: string, input: TeamReturn, actor: Actor): Promise<RequestDoc> {
  return inTransaction(async (tx) => {
    const order = await loadOrder(tx, orderId);
    if (!RETURNABLE_STATUSES.includes(order.status)) throw new UserError("Pieces can only come back from an order that has been shipped.");
    if (await openRequest(tx, orderId)) throw new UserError("There's already a request open on this order. Finish that first.");
    const items = pickPieces(order, input.items, askable(order));
    const request = { kind: "return", source: "team", reason: input.reason, message: input.message, wants: input.wants, items } as const;
    if (input.pieces === "coming") {
      await addEvent(tx, order, `Return started: ${listPieces(items)} — ${reasonLabel("return", input.reason)}`, actor);
      return insertRequest(tx, order, { ...request, status: "approved" });
    }
    const after = input.pieces === "kept" ? await letKeep(tx, order, items, actor) : await takeBack(tx, order, items, input.restock, actor);
    return insertRequest(tx, after, { ...request, ...afterPieces(after) });
  });
}

const READY = "This request isn't waiting for a refund.";

function checkAmount(order: OrderDoc, amount: number) {
  if (!Number.isInteger(amount) || amount < 1) throw new UserError("Enter an amount in whole rupees.", { amount: "Required" });
  if (amount > order.paid) throw new UserError(`Only ${formatPrice(order.paid)} has been paid on this order.`, { amount: "Too high" });
}

/** Changes the order's total to what was agreed, so nothing is left owing either way. A cancelled order keeps its total. */
const agreedValue = (order: OrderDoc, amount: number) => (order.returnedValue ?? 0) + (order.status === "cancelled" ? 0 : amount - moneyDue(order));

async function payInCredit(tx: ClientSession, request: RequestDoc, order: OrderDoc, amount: number, actor: Actor) {
  const id = newId();
  const credit = await issueCredit(tx, order, amount, id, actor);
  const payment: Payment = { id, amount: -amount, method: CREDIT, reference: credit.code, note: "", at: new Date(), by: actor.name, requestId: request._id };
  await pushPayment(tx, order, payment, `${formatPrice(amount)} given as store credit ${credit.code}`, actor, agreedValue(order, amount));
  return credit;
}

export type Settlement = { how: "refund"; payment: PaymentInput } | { how: "credit"; amount: number } | { how: "none" };

/** Records how the money was given back, and closes the request. */
export function settleRequest(id: string, input: Settlement, actor: Actor): Promise<RequestDoc> {
  return inTransaction(async (tx) => {
    const { request, order } = await loadRequest(tx, id, ["refund"], READY);
    if (input.how === "none") {
      await saveReturned(tx, order, { returnedValue: agreedValue(order, 0) }, "Closed with nothing to send back", actor);
      return saveRequest(tx, request, "done", { outcome: nothingToSend() });
    }
    const amount = input.how === "refund" ? input.payment.amount : input.amount;
    checkAmount(order, amount);
    if (input.how === "credit") {
      const credit = await payInCredit(tx, request, order, amount, actor);
      return saveRequest(tx, request, "done", { outcome: { ...nothingToSend(), how: "credit", amount, reference: credit.code } });
    }
    const { method, reference, note, at = new Date() } = input.payment;
    const payment: Payment = { id: newId(), amount: -amount, method, reference, note, at, by: actor.name, requestId: request._id };
    await pushPayment(tx, order, payment, `${formatPrice(amount)} refunded by ${labelOf(PAYMENT_METHODS, method)}`, actor, agreedValue(order, amount));
    return saveRequest(tx, request, "done", { outcome: { ...nothingToSend(), how: "refund", amount, reference } });
  });
}

/** Makes the order that replaces returned pieces. What it doesn't use stays as store credit. */
export async function settleWithOrder(id: string, amount: number, input: OrderInput, actor: Actor): Promise<{ order: OrderDoc; left: number }> {
  const { orderPrefix } = await getBusiness();
  return inTransaction(async (tx) => {
    const { request, order: from } = await loadRequest(tx, id, ["refund"], READY);
    checkAmount(from, amount);
    const credit = await payInCredit(tx, request, from, amount, actor);
    const order = await insertOrder(tx, { ...input, creditCode: credit.code }, orderPrefix, actor, { event: `Exchange for order ${from.number}` });
    const left = Math.max(0, amount - order.total);
    await saveRequest(tx, request, "done", { outcome: { how: "exchange", amount, reference: left ? credit.code : "", orderId: order._id, orderNumber: order.number, at: new Date() } });
    return { order, left };
  });
}
