"use server";

import { formatPrice } from "@/lib/format";
import { run } from "@/lib/server/action";
import { logActivity } from "@/lib/server/activity";
import { readCredit } from "@/lib/server/credits";
import { momentOn } from "@/lib/server/moment";
import { approveRequest, declineRequest, receiveReturn, returnByTeam, settleRequest } from "@/lib/server/requests";
import * as schemas from "@/lib/server/schemas";

/* Answering cancellations and returns. Anyone who can open orders can do these. */

const page = (orderId: string) => `/admin/orders/${orderId}`;

export async function approveOrderRequest(input: { id: string; approval: string; reply: string }) {
  return run("orders", schemas.requestApprove, input, async ({ id, approval, reply }, { user, publish }) => {
    const request = await approveRequest(id, approval, reply, user);
    await logActivity(user, `Approved the ${request.kind === "cancel" ? "cancellation" : "return"} of order ${request.orderNumber}`, page(request.orderId));
    if (request.kind === "cancel") publish("catalog");
  });
}

export async function declineOrderRequest(input: { id: string; reply: string }) {
  return run("orders", schemas.requestDecline, input, async ({ id, reply }, { user }) => {
    const request = await declineRequest(id, reply, user);
    await logActivity(user, `Declined the ${request.kind === "cancel" ? "cancellation" : "return"} of order ${request.orderNumber}`, page(request.orderId));
  });
}

export async function receiveOrderReturn(input: { id: string; restock: string[] }) {
  return run("orders", schemas.requestReceive, input, async ({ id, restock }, { user, publish }) => {
    const request = await receiveReturn(id, restock, user);
    await logActivity(user, `Received the return for order ${request.orderNumber}`, page(request.orderId));
    publish("catalog");
  });
}

export async function startOrderReturn(input: schemas.TeamReturnInput) {
  return run("orders", schemas.teamReturn, input, async ({ orderId, ...data }, { user, publish }) => {
    const request = await returnByTeam(orderId, data, user);
    await logActivity(user, `Started a return for order ${request.orderNumber}`, page(orderId));
    publish("catalog");
  });
}

export async function settleOrderRequest(input: schemas.SettleInput) {
  return run("orders", schemas.requestSettle, input, async ({ id, ...data }, { user }) => {
    const request = await settleRequest(id, data.how === "refund" ? { ...data, payment: { ...data.payment, at: momentOn(data.payment.at) } } : data, user);
    const { how = "none", amount = 0, reference = "" } = request.outcome ?? {};
    const did = how === "refund" ? `Refunded ${formatPrice(amount)} on` : how === "credit" ? `Gave ${formatPrice(amount)} store credit for` : "Closed the request on";
    await logActivity(user, `${did} order ${request.orderNumber}`, page(request.orderId));
    return { how, amount, code: how === "credit" ? reference : "" };
  });
}

/** What's left on a store credit code, for a new order. */
export async function lookUpCredit(input: { code: string }) {
  return run("orders", schemas.creditCode, input, async ({ code }) => {
    const credit = await readCredit(code);
    return { code: credit.code, left: credit.left };
  });
}
