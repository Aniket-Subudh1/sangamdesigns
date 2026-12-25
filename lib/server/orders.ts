import "server-only";
import { randomBytes } from "node:crypto";
import type { ClientSession } from "mongodb";
import {
  type Channel,
  CREDIT,
  EDITABLE_STATUSES,
  keptQty,
  labelOf,
  nextStatuses,
  ORDER_FLOW,
  ORDER_STATUSES,
  type OrderStatus,
  PAYMENT_METHODS,
  type PaymentMethod,
  type PaymentState,
  RETURNABLE_STATUSES,
  type StockReason,
  VOID_STATUSES,
} from "@/lib/admin/types";
import { formatPrice } from "@/lib/format";
import { readCredit, spendCredit, undoCredit } from "./credits";
import { linkCustomer } from "./customers";
import { collections, inTransaction, newId } from "./db";
import type { Actor, OrderAddress, OrderCustomer, OrderDoc, OrderItem, Payment, ProductDoc } from "./docs";
import { UserError } from "./errors";
import { getBusiness } from "./settings";
import { moveStock } from "./stock";

/** Who placed an order that came in from the shop itself. */
export const WEBSITE: Actor = { id: null, name: "Website" };

export type NewItem = {
  /** Set when editing, to keep the line's original cost. */
  id?: string;
  productId: string | null;
  name?: string;
  sku?: string;
  qty: number;
  /** Unit price in rupees. Required when the catalogue has no price. */
  price?: number;
};

export type PaymentInput = { amount: number; method: PaymentMethod; reference: string; note: string; at?: Date };

export type OrderInput = {
  channel: Channel;
  items: NewItem[];
  discount: number;
  shipping: number;
  customer: OrderCustomer;
  address: OrderAddress;
  notes: string;
  privateNotes: string;
  placedAt?: Date;
  enquiryId?: string | null;
  payment?: PaymentInput;
  /** Store credit to spend on this order: as much of it as the order needs. */
  creditCode?: string | null;
};

export function orderTotals(items: Pick<OrderItem, "qty" | "price">[], discount: number, shipping: number, returnedValue = 0) {
  const subtotal = items.reduce((sum, i) => sum + i.qty * i.price, 0);
  if (discount > subtotal) throw new UserError("The discount is more than the items cost.", { discount: "Too high" });
  return { subtotal, discount, shipping, returnedValue, total: subtotal - discount + shipping - returnedValue };
}

export function settle(total: number, payments: Pick<Payment, "amount">[]): Pick<OrderDoc, "paid" | "balance" | "paymentState"> {
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  const paymentState: PaymentState = paid >= total && (paid > 0 || total === 0) ? "paid" : paid > 0 ? "partial" : "unpaid";
  return { paid, balance: total - paid, paymentState };
}

function toPayment(input: PaymentInput, actor: Actor): Payment {
  return { id: newId(), amount: input.amount, method: input.method, reference: input.reference, note: input.note, at: input.at ?? new Date(), by: actor.name };
}

/** Pieces per product, so several lines of one product move stock once. Counts what hasn't come back unless told otherwise. */
export function quantities<T extends Pick<OrderItem, "productId" | "qty" | "returned">>(items: T[], count: (item: T) => number = keptQty) {
  const map = new Map<string, number>();
  for (const item of items) if (item.productId) map.set(item.productId, (map.get(item.productId) ?? 0) + count(item));
  return map;
}

async function buildItems(tx: ClientSession, input: NewItem[], options: { website: boolean; previous?: OrderItem[] }): Promise<OrderItem[]> {
  if (!input.length) throw new UserError("Add at least one item to the order.");
  const { products } = await collections();
  const ids = [...new Set(input.flatMap((i) => (i.productId ? [i.productId] : [])))];
  const found = new Map((await products.find({ _id: { $in: ids } }, { session: tx }).toArray()).map((p): [string, ProductDoc] => [p._id, p]));

  return input.map((line) => {
    if (!Number.isInteger(line.qty) || line.qty < 1) throw new UserError("Quantities must be 1 or more.");
    const before = options.previous?.find((p) => p.id === line.id);
    if (!line.productId) {
      if (!line.name?.trim()) throw new UserError("Give each custom item a name.");
      if (line.price === undefined) throw new UserError(`Enter a price for ${line.name}.`);
      return { id: before?.id ?? newId(), productId: null, slug: null, sku: line.sku?.trim() || "CUSTOM", name: line.name.trim(), category: "custom", image: null, qty: line.qty, price: line.price, cost: before?.cost ?? null };
    }
    const product = found.get(line.productId);
    /* A deleted product can stay on an order that already has it. */
    if (!product) {
      if (before && before.productId === line.productId) return { ...before, qty: line.qty, price: line.price ?? before.price };
      throw new UserError("One of these products no longer exists.");
    }
    if (options.website && (product.hidden || product.price === null)) throw new UserError(`${product.name} can't be ordered online. Please message us about it.`);
    /* The shop always charges the catalogue price; only the team can change it. */
    const price = options.website ? product.price : (line.price ?? product.price);
    if (price === null) throw new UserError(`Enter a price for ${product.name}.`);
    return {
      id: before?.id ?? newId(),
      productId: product._id,
      slug: product.slug,
      sku: line.sku?.trim() || product.skus[0] || "",
      name: product.name,
      category: product.category,
      image: product.images[0] ?? null,
      qty: line.qty,
      price,
      cost: before && before.productId === product._id ? before.cost : product.cost,
    };
  });
}

export async function moveAll(tx: ClientSession, deltas: Map<string, number>, reason: StockReason, order: Pick<OrderDoc, "_id" | "number">, actor: Actor) {
  const { products } = await collections();
  /* A fixed order stops two orders for the same pieces blocking each other. */
  for (const [productId, delta] of [...deltas].sort(([a], [b]) => a.localeCompare(b))) {
    if (!delta) continue;
    /* Nothing to put back if the product has since been deleted. */
    if (delta > 0 && !(await products.findOne({ _id: productId }, { session: tx, projection: { _id: 1 } }))) continue;
    await moveStock(tx, productId, delta, { reason, orderId: order._id, orderNumber: order.number }, actor);
  }
}

const negate = (map: Map<string, number>) => new Map([...map].map(([k, v]): [string, number] => [k, -v]));

type CreateOptions = {
  website?: boolean;
  /** What the shopper saw. Compared with what's true in this same step, so they are never charged more. */
  expectedTotal?: number;
  expectedCredit?: number;
  /** Why it was made, for the order's history. */
  event?: string;
};

export async function createOrder(input: OrderInput, actor: Actor, options: CreateOptions = {}): Promise<OrderDoc> {
  const { orderPrefix } = await getBusiness();
  return inTransaction((tx) => insertOrder(tx, input, orderPrefix, actor, options));
}

/** Creates an order as part of a bigger step, such as an exchange. */
export async function insertOrder(tx: ClientSession, input: OrderInput, orderPrefix: string, actor: Actor, options: CreateOptions = {}): Promise<OrderDoc> {
  const website = options.website ?? false;
  const { counters, orders, enquiries } = await collections();
  const items = await buildItems(tx, input.items, { website });
  const totals = orderTotals(items, website ? 0 : input.discount, website ? 0 : input.shipping);
  if (options.expectedTotal !== undefined && totals.total !== options.expectedTotal) {
    throw new UserError(`A price has changed since you added it. Your total is now ${formatPrice(totals.total)}. Please check and place the order again.`, { bag: "changed" });
  }
  const credit = input.creditCode ? await readCredit(input.creditCode, tx) : null;
  const fromCredit = credit ? Math.min(credit.left, totals.total) : 0;
  if (options.expectedCredit !== undefined && fromCredit !== options.expectedCredit) {
    throw new UserError(`There is now ${formatPrice(credit?.left ?? 0)} on that store credit. Please check the amount to pay and place the order again.`, { creditCode: "The amount has changed" });
  }
  if (input.payment && !(Number.isInteger(input.payment.amount) && input.payment.amount > 0)) throw new UserError("Enter the amount received.", { payment: "Enter an amount" });
  if (input.payment && input.payment.amount > totals.total - fromCredit) {
    throw new UserError(fromCredit ? `Only ${formatPrice(totals.total - fromCredit)} is left to pay after the store credit.` : "The payment is more than the order total.", { payment: "Too high" });
  }
  const counter = await counters.findOneAndUpdate({ _id: "orders" }, { $inc: { value: 1 } }, { session: tx, upsert: true, returnDocument: "after" });
  const now = new Date();
  const payments: Payment[] = [
    ...(credit && fromCredit ? [{ id: newId(), amount: fromCredit, method: CREDIT, reference: credit.code, note: "", at: now, by: actor.name } as const] : []),
    ...(input.payment ? [toPayment(input.payment, actor)] : []),
  ];
  const order: OrderDoc = {
    _id: newId(),
    number: `${orderPrefix}-${1000 + (counter?.value ?? 1)}`,
    token: randomBytes(18).toString("base64url"),
    channel: website ? "website" : input.channel,
    status: website ? "new" : "confirmed",
    items,
    ...totals,
    payments,
    ...settle(totals.total, payments),
    customerId: await linkCustomer(tx, input.customer, input.address, !website),
    customer: input.customer,
    address: input.address,
    notes: input.notes,
    privateNotes: website ? "" : input.privateNotes,
    courier: "",
    tracking: "",
    stockHeld: true,
    timeline: [
      { at: now, by: actor.name, text: website ? "Order placed on the website" : (options.event ?? "Order created") },
      ...(fromCredit ? [{ at: now, by: actor.name, text: `${formatPrice(fromCredit)} paid with store credit` }] : []),
    ],
    enquiryId: input.enquiryId ?? null,
    placedAt: website ? now : (input.placedAt ?? now),
    deliveredAt: null,
    createdBy: actor.name,
    updatedAt: now,
  };
  if (credit && fromCredit) await spendCredit(tx, credit.code, fromCredit, order);
  await moveAll(tx, negate(quantities(items)), "order", order, actor);
  await orders.insertOne(order, { session: tx });
  if (order.enquiryId) await enquiries.updateOne({ _id: order.enquiryId }, { $set: { status: "won", orderId: order._id, updatedAt: now } }, { session: tx });
  return order;
}

export async function loadOrder(tx: ClientSession, id: string) {
  const { orders } = await collections();
  const order = await orders.findOne({ _id: id }, { session: tx });
  if (!order) throw new UserError("That order no longer exists.");
  return order;
}

/** Pieces came back, or money was given back for one the customer kept. */
export const hasReturns = (order: Pick<OrderDoc, "items" | "returnedValue">) => Boolean(order.returnedValue) || order.items.some((i) => i.returned);

export function updateOrder(id: string, input: Omit<OrderInput, "payment" | "enquiryId">, actor: Actor) {
  return inTransaction(async (tx) => {
    const { orders } = await collections();
    const order = await loadOrder(tx, id);
    if (!EDITABLE_STATUSES.includes(order.status)) throw new UserError(`This order is ${labelOf(ORDER_STATUSES, order.status).toLowerCase()}, so its items can't be changed.`);
    if (hasReturns(order)) throw new UserError("Pieces from this order have come back, so its items can't be changed.");
    const items = await buildItems(tx, input.items, { website: false, previous: order.items });
    const totals = orderTotals(items, input.discount, input.shipping);
    if (order.paid > totals.total) throw new UserError(`${formatPrice(order.paid)} is already paid, which is more than the new total. Record a refund first.`);
    const before = quantities(order.items);
    const after = quantities(items);
    const deltas = new Map([...new Set([...before.keys(), ...after.keys()])].map((key): [string, number] => [key, (before.get(key) ?? 0) - (after.get(key) ?? 0)]));
    await moveAll(tx, deltas, "order-edit", order, actor);
    const changes = {
      channel: input.channel,
      items,
      ...totals,
      ...settle(totals.total, order.payments),
      customerId: await linkCustomer(tx, input.customer, input.address, true),
      customer: input.customer,
      address: input.address,
      notes: input.notes,
      privateNotes: input.privateNotes,
      placedAt: input.placedAt ?? order.placedAt,
      updatedAt: new Date(),
    };
    const text = totals.total === order.total ? "Order details changed" : `Order changed: total ${formatPrice(order.total)} → ${formatPrice(totals.total)}`;
    await orders.updateOne({ _id: id }, { $set: changes, $push: { timeline: { at: new Date(), by: actor.name, text } } }, { session: tx });
    return { ...order, ...changes };
  });
}

type StatusOptions = { courier?: string; tracking?: string; note?: string };

/** Moves an order along. Cancelling and returning also settle money, so the app does those through ./requests. */
export function changeStatus(id: string, to: OrderStatus, options: StatusOptions, actor: Actor) {
  return inTransaction(async (tx) => applyStatus(tx, await loadOrder(tx, id), to, options, actor));
}

export async function applyStatus(tx: ClientSession, order: OrderDoc, to: OrderStatus, options: StatusOptions, actor: Actor): Promise<OrderDoc> {
  const { orders, requests } = await collections();
  if (order.status === to) return order;
  if (!nextStatuses(order.status).includes(to)) {
    throw new UserError(`An order that is ${labelOf(ORDER_STATUSES, order.status).toLowerCase()} can't be marked ${labelOf(ORDER_STATUSES, to).toLowerCase()}.`);
  }
  const reopening = VOID_STATUSES.includes(order.status);
  const request = await requests.findOne({ orderId: order._id, open: true }, { session: tx });
  if (request && !reopening) {
    if (request.kind === "cancel" && RETURNABLE_STATUSES.includes(to)) throw new UserError("The customer has asked to cancel this order. Answer that first.");
    if (request.kind === "return" && !RETURNABLE_STATUSES.includes(to)) throw new UserError("This order has an open return. Finish that first.");
  }

  const now = new Date();
  let { stockHeld, items } = order;
  let returnedValue = order.returnedValue ?? 0;
  let text = `Marked ${labelOf(ORDER_STATUSES, to).toLowerCase()}`;
  if (to === "cancelled" && stockHeld) {
    await moveAll(tx, quantities(items), "order-cancelled", order, actor);
    stockHeld = false;
    text += ", pieces put back in stock";
  } else if (reopening) {
    const taken = quantities(items, (i) => (order.status === "returned" && i.returned ? (i.restocked ?? 0) : stockHeld ? 0 : keptQty(i)));
    await moveAll(tx, negate(taken), "order-reopened", order, actor);
    text = [...taken.values()].some(Boolean) ? "Order reopened, pieces taken from stock again" : "Order reopened";
    if (order.status === "returned") {
      items = items.map((i) => ({ ...i, returned: 0, restocked: 0, paidBack: 0 }));
      returnedValue = 0;
    }
    stockHeld = true;
    if (request) await requests.updateOne({ _id: request._id }, { $set: { status: "withdrawn", open: false, refundTo: "", reply: "This order was reopened.", updatedAt: now } }, { session: tx });
  }
  if (options.note) text += ` — ${options.note}`;
  const totals = orderTotals(items, order.discount, order.shipping, returnedValue);
  const changes = {
    status: to,
    stockHeld,
    items,
    ...totals,
    ...settle(totals.total, order.payments),
    ...(ORDER_FLOW.includes(to) && { deliveredAt: to === "delivered" ? now : null }),
    ...(options.courier !== undefined && { courier: options.courier }),
    ...(options.tracking !== undefined && { tracking: options.tracking }),
    updatedAt: now,
  };
  const event = { at: now, by: actor.name, text };
  await orders.updateOne({ _id: order._id }, { $set: changes, $push: { timeline: event } }, { session: tx });
  return { ...order, ...changes, timeline: [...order.timeline, event] };
}

/** Saves one payment entry, whatever rules came before it. */
export function pushPayment(tx: ClientSession, order: OrderDoc, payment: Payment, text: string, actor: Actor, returnedValue = order.returnedValue ?? 0) {
  return saveReturned(tx, order, { returnedValue, payments: [...order.payments, payment] }, text, actor);
}

type ReturnedChanges = Partial<Pick<OrderDoc, "items" | "payments" | "status" | "stockHeld">> & { returnedValue: number };

/** Saves pieces that came back and money that changed hands, with the totals worked out again. */
export async function saveReturned(tx: ClientSession, order: OrderDoc, input: ReturnedChanges, text: string, actor: Actor): Promise<OrderDoc> {
  const { orders } = await collections();
  const next = { ...order, ...input };
  const totals = orderTotals(next.items, order.discount, order.shipping, input.returnedValue);
  const event = { at: new Date(), by: actor.name, text };
  const changes = { ...input, ...totals, ...settle(totals.total, next.payments), updatedAt: event.at };
  await orders.updateOne({ _id: order._id }, { $set: changes, $push: { timeline: event } }, { session: tx });
  return { ...next, ...changes, timeline: [...order.timeline, event] };
}

/** A positive amount is money in; a negative amount is a refund. */
export function recordPayment(id: string, input: PaymentInput, actor: Actor) {
  return inTransaction(async (tx) => {
    const { requests } = await collections();
    const order = await loadOrder(tx, id);
    if (!Number.isInteger(input.amount) || input.amount === 0) throw new UserError("Enter an amount in whole rupees.", { amount: "Required" });
    if (input.amount > 0 && VOID_STATUSES.includes(order.status)) throw new UserError(`This order is ${labelOf(ORDER_STATUSES, order.status).toLowerCase()}, so it can't take a payment. Reopen it first.`);
    if (input.amount > order.balance) throw new UserError(`Only ${formatPrice(Math.max(0, order.balance))} is left to pay.`, { amount: "Too high" });
    if (-input.amount > order.paid) throw new UserError(`Only ${formatPrice(order.paid)} has been paid.`, { amount: "Too high" });
    if (input.amount < 0 && (await requests.findOne({ orderId: id, status: "refund" }, { session: tx, projection: { _id: 1 } }))) {
      throw new UserError("This order has a refund waiting under Cancellations and returns. Record it there, so it isn't sent twice.");
    }
    const verb = input.amount > 0 ? "received" : "refunded";
    return pushPayment(tx, order, toPayment(input, actor), `${formatPrice(Math.abs(input.amount))} ${verb} by ${labelOf(PAYMENT_METHODS, input.method)}`, actor);
  });
}

/** For fixing a payment entered by mistake. The order keeps a note of it, and a refund that settled a request is waiting again. */
export function removePayment(id: string, paymentId: string, actor: Actor) {
  return inTransaction(async (tx) => {
    const { orders, requests } = await collections();
    const order = await loadOrder(tx, id);
    const payment = order.payments.find((p) => p.id === paymentId);
    if (!payment) throw new UserError("That payment was already removed.");
    const payments = order.payments.filter((p) => p.id !== paymentId);
    const settled = settle(order.total, payments);
    if (settled.paid < 0) throw new UserError("Remove the refund first.");
    if (payment.method === CREDIT) await undoCredit(tx, order, payment);
    /* Not when the order has been reopened since: the money is simply part of it again. */
    if (payment.requestId && (hasReturns(order) || VOID_STATUSES.includes(order.status))) {
      if (await requests.findOne({ orderId: id, open: true }, { session: tx, projection: { _id: 1 } })) throw new UserError("Another request is open on this order. Finish that first.");
      await requests.updateOne({ _id: payment.requestId }, { $set: { status: "refund", open: true, outcome: null, updatedAt: new Date() } }, { session: tx });
    }
    await orders.updateOne(
      { _id: id },
      {
        $set: { ...settled, payments, updatedAt: new Date() },
        $push: { timeline: { at: new Date(), by: actor.name, text: `Removed a ${formatPrice(Math.abs(payment.amount))} ${payment.amount > 0 ? "payment" : "refund"} entry` } },
      },
      { session: tx },
    );
    return { ...order, ...settled, payments };
  });
}
