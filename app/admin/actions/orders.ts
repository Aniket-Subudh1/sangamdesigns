"use server";

import { labelOf, ORDER_STATUSES } from "@/lib/admin/types";
import { istDay, istStart } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { run } from "@/lib/server/action";
import { logActivity } from "@/lib/server/activity";
import { collections } from "@/lib/server/db";
import { UserError } from "@/lib/server/errors";
import { changeStatus, createOrder, recordPayment, removePayment, updateOrder } from "@/lib/server/orders";
import * as schemas from "@/lib/server/schemas";

/** Today keeps the current time; an earlier day is saved as midday, so it stays on that day everywhere. */
function momentOn(day: string | null | undefined, now = new Date()) {
  if (!day || day === istDay(now)) return undefined;
  if (day > istDay(now)) throw new UserError("The date can't be in the future.");
  return new Date(istStart(day).getTime() + 12 * 3_600_000);
}

export async function saveOrder(input: schemas.OrderFormInput) {
  return run("orders", schemas.order, input, async ({ id, placedOn, payment, ...data }, { user, publish }) => {
    const placedAt = momentOn(placedOn);
    if (id) {
      /* An unchanged date keeps the exact time the order came in. */
      const current = await (await collections()).orders.findOne({ _id: id }, { projection: { placedAt: 1 } });
      const sameDay = current && placedOn === istDay(current.placedAt);
      const order = await updateOrder(id, { ...data, placedAt: sameDay || !placedOn ? undefined : (placedAt ?? new Date()) }, user);
      await logActivity(user, `Changed order ${order.number}`, `/admin/orders/${id}`);
      publish("catalog");
      return { id, number: order.number };
    }
    const order = await createOrder({ ...data, placedAt, payment: payment ? { ...payment, at: momentOn(payment.at) } : undefined }, user);
    await logActivity(user, `Created order ${order.number} for ${order.customer.name} (${formatPrice(order.total)})`, `/admin/orders/${order._id}`);
    publish("catalog");
    return { id: order._id, number: order.number };
  });
}

export async function setOrderStatus(input: { id: string; to: string; restock?: boolean; courier?: string; tracking?: string; note?: string }) {
  return run("orders", schemas.orderStatus, input, async ({ id, to, ...options }, { user, publish }) => {
    const order = await changeStatus(id, to, options, user);
    await logActivity(user, `Marked order ${order.number} ${labelOf(ORDER_STATUSES, to).toLowerCase()}`, `/admin/orders/${id}`);
    publish("catalog");
    return { number: order.number };
  });
}

export async function addPayment(input: { id: string; amount: number; method: string; reference: string; note: string; at?: string }) {
  return run("orders", schemas.orderPayment, input, async ({ id, at, ...payment }, { user }) => {
    const order = await recordPayment(id, { ...payment, at: momentOn(at) }, user);
    await logActivity(user, `${payment.amount > 0 ? "Recorded" : "Refunded"} ${formatPrice(Math.abs(payment.amount))} on order ${order.number}`, `/admin/orders/${id}`);
    return { balance: order.balance };
  });
}

export async function deletePayment(input: { id: string; paymentId: string }) {
  return run("orders", schemas.orderPaymentRemove, input, async ({ id, paymentId }, { user }) => {
    const order = await removePayment(id, paymentId, user);
    await logActivity(user, `Removed a payment entry from order ${order.number}`, `/admin/orders/${id}`);
  });
}

export async function saveOrderNote(input: { id: string; privateNotes: string }) {
  return run("orders", schemas.orderNote, input, async ({ id, privateNotes }) => {
    const { orders } = await collections();
    const result = await orders.updateOne({ _id: id }, { $set: { privateNotes, updatedAt: new Date() } });
    if (!result.matchedCount) throw new UserError("That order no longer exists.");
  });
}
