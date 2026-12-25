"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/lib/admin/types";
import { checkInput, toFailure } from "@/lib/server/action";
import { clientIp } from "@/lib/server/auth";
import { readCredit } from "@/lib/server/credits";
import { collections, newId } from "@/lib/server/db";
import { UserError } from "@/lib/server/errors";
import { createOrder, WEBSITE } from "@/lib/server/orders";
import { publish } from "@/lib/server/publish";
import { cancelByCustomer, creditsFrom, findOrderToken, proveOrder, returnByCustomer, withdrawRequest } from "@/lib/server/requests";
import * as schemas from "@/lib/server/schemas";
import { rateLimit } from "@/lib/server/users";

/* Public forms. Anyone can call these, so nothing here trusts what the browser sends. */

/** Saves the order, holds the stock, and returns the key to its private page. */
export async function placeOrder(input: schemas.CheckoutInput): Promise<ActionResult<{ token: string }>> {
  try {
    const data = checkInput(schemas.checkout, input);
    if (data.website) throw new UserError("We couldn't take that order. Please message us instead.");
    await rateLimit(`order:${await clientIp()}`, 10, 60, "That's a lot of orders in a short time. Please message us and we'll help.");

    const { products } = await collections();
    const found = new Map((await products.find({ slug: { $in: data.items.map((i) => i.slug) }, hidden: { $ne: true } }).toArray()).map((p) => [p.slug, p]));
    const items = data.items.map((line) => {
      const product = found.get(line.slug);
      if (!product || product.price === null) throw new UserError("Something in your bag is no longer available. We've refreshed your bag, so please check it.", { bag: "changed" });
      return { productId: product._id, qty: line.qty };
    });

    const order = await createOrder(
      {
        channel: "website",
        items,
        discount: 0,
        shipping: 0,
        customer: { name: data.name, phone: data.phone, email: data.email },
        address: { line: data.address, city: data.city, state: data.state, pin: data.pin },
        notes: data.notes,
        privateNotes: "",
        creditCode: data.creditCode || null,
      },
      WEBSITE,
      { website: true, expectedTotal: data.expectedTotal, expectedCredit: data.expectedCredit },
    );
    /* Stock changed, so the shop pages need fresh numbers. */
    publish("catalog");
    return { ok: true, data: { token: order.token } };
  } catch (error) {
    const failure = toFailure(error);
    /* Sold out or repriced while they were checking out: refresh what they see. */
    if (error instanceof UserError && (!error.fields || error.fields.bag)) publish("catalog");
    return failure;
  }
}

/** Saves a message from the contact form or "ask about this piece". */
export async function sendEnquiry(input: schemas.EnquiryInput): Promise<ActionResult> {
  try {
    const data = checkInput(schemas.enquiry, input);
    /* Bots see a normal reply, and nothing is saved. */
    if (data.website) return { ok: true, data: undefined };
    await rateLimit(`enquiry:${await clientIp()}`, 8, 60, "That's a lot of messages in a short time. Please try again later, or message us on Instagram.");
    const { enquiries, products } = await collections();
    const product = data.productSlug ? await products.findOne({ slug: data.productSlug }) : null;
    const now = new Date();
    await enquiries.insertOne({
      _id: newId(),
      kind: data.kind,
      topic: data.topic,
      name: data.name,
      phone: data.phone,
      email: data.email.toLowerCase(),
      message: data.message,
      product: product ? { slug: product.slug, name: product.name, sku: product.skus[0] ?? "", image: product.images[0] ?? null } : null,
      status: "new",
      notes: "",
      orderId: null,
      createdAt: now,
      updatedAt: now,
    });
    return { ok: true, data: undefined };
  } catch (error) {
    return toFailure(error);
  }
}

const TOO_MANY = "That's a lot of tries in a short time. Please wait an hour, or message us and we'll help.";

/** What's left on a store credit code, before it's spent. */
export async function checkCredit(input: { code: string }): Promise<ActionResult<{ code: string; left: number }>> {
  try {
    const { code } = checkInput(schemas.creditCode, input);
    await rateLimit(`credit:${await clientIp()}`, 20, 60, TOO_MANY);
    const credit = await readCredit(code);
    return { ok: true, data: { code: credit.code, left: credit.left } };
  } catch (error) {
    return toFailure(error);
  }
}

/* ---------- Orders already placed ---------- */

/** Returns the key to an order's private page. */
export async function findOrder(input: { number: string; contact: string }): Promise<ActionResult<{ token: string }>> {
  try {
    const { number, contact } = checkInput(schemas.findOrder, input);
    await rateLimit(`find:${await clientIp()}`, 20, 60, TOO_MANY);
    return { ok: true, data: { token: await findOrderToken(number, contact) } };
  } catch (error) {
    return toFailure(error);
  }
}

/** Cancels at once when it still can, and otherwise asks the team. */
export async function cancelOrder(input: schemas.CancelRequestInput): Promise<ActionResult<{ cancelled: boolean }>> {
  try {
    const { token, contact, ...data } = checkInput(schemas.cancelRequest, input);
    await rateLimit(`request:${await clientIp()}`, 20, 60, TOO_MANY);
    const order = await proveOrder(token, contact);
    const result = await cancelByCustomer(order._id, data);
    /* The pieces are on sale again. */
    if (result.cancelled) publish("catalog");
    refresh();
    return { ok: true, data: result };
  } catch (error) {
    return toFailure(error);
  }
}

export async function returnOrder(input: schemas.ReturnRequestInput): Promise<ActionResult> {
  try {
    const { token, contact, ...data } = checkInput(schemas.returnRequest, input);
    await rateLimit(`request:${await clientIp()}`, 20, 60, TOO_MANY);
    const order = await proveOrder(token, contact);
    await returnByCustomer(order._id, data);
    refresh();
    return { ok: true, data: undefined };
  } catch (error) {
    return toFailure(error);
  }
}

export async function withdrawOrderRequest(input: { token: string }): Promise<ActionResult> {
  try {
    const { token } = checkInput(schemas.orderByToken, input);
    await withdrawRequest(token);
    refresh();
    return { ok: true, data: undefined };
  } catch (error) {
    return toFailure(error);
  }
}

/** The store credit codes given for an order, once we know it's theirs. */
export async function showCredit(input: { token: string; contact: string }): Promise<ActionResult<{ code: string; left: number }[]>> {
  try {
    const { token, contact } = checkInput(schemas.orderProof, input);
    const order = await proveOrder(token, contact);
    return { ok: true, data: (await creditsFrom(order)).map(({ code, left }) => ({ code, left })) };
  } catch (error) {
    return toFailure(error);
  }
}
