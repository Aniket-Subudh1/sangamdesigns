import "server-only";
import type { ClientSession } from "mongodb";
import { VOID_STATUSES } from "@/lib/admin/types";
import { phoneKey } from "@/lib/india";
import { collections, newId } from "./db";
import type { CustomerDoc, OrderAddress, OrderCustomer } from "./docs";

/**
 * Finds the customer by phone, then email, or adds them. Details typed by the
 * team replace what's saved; details from the public website only fill blanks,
 * so a stranger can't rewrite someone's record.
 */
export async function linkCustomer(tx: ClientSession, person: OrderCustomer, address: OrderAddress, trusted: boolean): Promise<string | null> {
  const key = phoneKey(person.phone);
  const email = person.email.trim().toLowerCase();
  if (!key && !email) return null;
  const { customers } = await collections();
  const found =
    (key ? await customers.findOne({ phoneKey: key }, { session: tx }) : null) ??
    (email ? await customers.findOne({ email, ...(key && { phoneKey: { $exists: false } }) }, { session: tx }) : null);
  const now = new Date();

  if (!found) {
    const doc: CustomerDoc = { _id: newId(), name: person.name.trim(), phone: person.phone.trim(), ...(key && { phoneKey: key }), email, address, notes: "", createdAt: now, updatedAt: now };
    await customers.insertOne(doc, { session: tx });
    return doc._id;
  }

  const pick = (next: string, saved: string) => (trusted ? next || saved : saved || next);
  const useNewAddress = Boolean(address.line) && (trusted || !found.address.line);
  await customers.updateOne(
    { _id: found._id },
    {
      $set: {
        name: pick(person.name.trim(), found.name),
        phone: pick(person.phone.trim(), found.phone),
        email: pick(email, found.email),
        ...(key && !found.phoneKey && { phoneKey: key }),
        ...(useNewAddress && { address }),
        updatedAt: now,
      },
    },
    { session: tx },
  );
  return found._id;
}

export type CustomerStats = { orders: number; spent: number; balance: number; lastOrderAt: Date | null };
export const NO_STATS: CustomerStats = { orders: 0, spent: 0, balance: 0, lastOrderAt: null };

/** Order totals per customer. Cancelled and returned orders don't count. */
export async function customerStats(ids?: string[]) {
  const { orders } = await collections();
  const rows = await orders
    .aggregate<{ _id: string } & CustomerStats>([
      { $match: { customerId: ids ? { $in: ids } : { $ne: null }, status: { $nin: VOID_STATUSES } } },
      { $group: { _id: "$customerId", orders: { $sum: 1 }, spent: { $sum: "$total" }, balance: { $sum: { $max: ["$balance", 0] } }, lastOrderAt: { $max: "$placedAt" } } },
    ])
    .toArray();
  return new Map(rows.map(({ _id, ...stats }) => [_id, stats]));
}
