"use server";

import type { ActionResult } from "@/lib/admin/types";
import { checkInput, toFailure } from "@/lib/server/action";
import { clientIp } from "@/lib/server/auth";
import { collections, newId } from "@/lib/server/db";
import type { Actor } from "@/lib/server/docs";
import { UserError } from "@/lib/server/errors";
import { createOrder } from "@/lib/server/orders";
import * as schemas from "@/lib/server/schemas";
import { publish } from "@/lib/server/publish";
import { rateLimit } from "@/lib/server/users";

/* Public forms. Anyone can call these, so nothing here trusts what the browser sends. */

const WEBSITE: Actor = { id: null, name: "Website" };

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
      },
      WEBSITE,
      { website: true, expectedTotal: data.expectedTotal },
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
