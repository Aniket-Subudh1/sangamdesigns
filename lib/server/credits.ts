import "server-only";
import { randomInt } from "node:crypto";
import type { ClientSession } from "mongodb";
import { CREDIT } from "@/lib/admin/types";
import { formatPrice } from "@/lib/format";
import { collections, newId } from "./db";
import type { Actor, CreditDoc, OrderDoc, Payment } from "./docs";
import { UserError } from "./errors";

/*
 * Store credit: a code that can be spent on any later order until it's used up.
 * Whoever has the code can spend it, so codes are long and random, and trying
 * them is slowed down in the actions that accept one.
 */

/** No 0, O, 1, I or L, which are easy to mix up. */
const LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const HALF = 5;

function newCode() {
  const plain = Array.from({ length: HALF * 2 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  return `${plain.slice(0, HALF)}-${plain.slice(HALF)}`;
}

/** As it's saved, however it was typed. "" when it can't be a code. */
export function tidyCode(text: string) {
  const plain = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return plain.length === HALF * 2 ? `${plain.slice(0, HALF)}-${plain.slice(HALF)}` : "";
}

/** A code that still has money on it. */
export async function readCredit(text: string, tx?: ClientSession): Promise<CreditDoc> {
  const code = tidyCode(text);
  const { credits } = await collections();
  const credit = code ? await credits.findOne({ code }, { session: tx }) : null;
  if (!credit) throw new UserError("We don't recognise that store credit code.", { creditCode: "Check the code" });
  if (credit.left <= 0) throw new UserError("That store credit has all been used.", { creditCode: "All used" });
  return credit;
}

type OrderRef = Pick<OrderDoc, "_id" | "number">;

/** Turns money owed on an order into a new code. */
export async function issueCredit(tx: ClientSession, order: OrderRef & Pick<OrderDoc, "customerId" | "customer">, amount: number, paymentId: string, actor: Actor): Promise<CreditDoc> {
  const { credits } = await collections();
  const credit: CreditDoc = {
    _id: newId(),
    code: newCode(),
    amount,
    left: amount,
    customerId: order.customerId,
    name: order.customer.name,
    fromOrderId: order._id,
    fromOrderNumber: order.number,
    paymentId,
    uses: [],
    createdAt: new Date(),
    by: actor.name,
  };
  await credits.insertOne(credit, { session: tx });
  return credit;
}

/** Spends part of a code on an order. A negative amount puts it back. */
export async function spendCredit(tx: ClientSession, code: string, amount: number, order: OrderRef) {
  const { credits } = await collections();
  const result = await credits.updateOne(
    { code, ...(amount > 0 && { left: { $gte: amount } }) },
    { $inc: { left: -amount }, $push: { uses: { at: new Date(), orderId: order._id, orderNumber: order.number, amount } } },
    { session: tx },
  );
  if (!result.matchedCount) throw new UserError(`There isn't ${formatPrice(amount)} left on store credit ${code}.`, { creditCode: "Not enough left" });
}

/** Codes this order was paid with, and how much of each it still holds. */
export function creditHeld(payments: Payment[]) {
  const codes = new Map<string, number>();
  for (const p of payments) if (p.method === CREDIT) codes.set(p.reference, (codes.get(p.reference) ?? 0) + p.amount);
  return new Map([...codes].filter(([, amount]) => amount > 0));
}

/** Undoes a store credit entry that's being removed from an order. */
export async function undoCredit(tx: ClientSession, order: OrderRef, payment: Payment) {
  const { credits } = await collections();
  const credit = await credits.findOne({ code: payment.reference }, { session: tx });
  if (!credit) return;
  if (credit.paymentId !== payment.id) return spendCredit(tx, credit.code, -payment.amount, order);
  const used = credit.uses.findLast((u) => u.amount > 0);
  if (credit.left !== credit.amount) throw new UserError(`Part of this store credit has been used${used ? ` on order ${used.orderNumber}` : ""}. Remove it there first.`);
  await credits.deleteOne({ _id: credit._id }, { session: tx });
}

/** Everything given out and not spent yet. */
export async function unusedCredit() {
  const { credits } = await collections();
  const row = await credits.aggregate<{ amount: number; codes: number }>([{ $match: { left: { $gt: 0 } } }, { $group: { _id: null, amount: { $sum: "$left" }, codes: { $sum: 1 } } }]).next();
  return { amount: row?.amount ?? 0, codes: row?.codes ?? 0 };
}
