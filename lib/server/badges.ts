import "server-only";
import type { Badges } from "@/components/admin/Shell";
import { type AdminUser, can } from "@/lib/admin/types";
import { collections } from "./db";
import type { RequestDoc } from "./docs";
import { WEBSITE } from "./orders";
import { NEEDS_US } from "./request-list";

/** Pieces that are sold out or at their "low" level, and still shown in the shop. */
export const LOW_STOCK = { hidden: { $ne: true }, lowStockAt: { $gt: 0 }, $expr: { $lte: ["$stock", "$lowStockAt"] } };

/** Menu counts, for the areas this person can open. */
export async function readBadges(user: AdminUser): Promise<Badges> {
  const c = await collections();
  const seesOrders = can(user, "orders");
  const [orders, latest, requests, asked, enquiries, stock] = await Promise.all([
    seesOrders ? c.orders.countDocuments({ status: "new" }) : 0,
    seesOrders ? c.orders.find({ channel: "website", createdBy: WEBSITE.name }).sort({ placedAt: -1 }).limit(1).project<{ _id: string; number: string; customer: { name: string } }>({ number: 1, "customer.name": 1 }).next() : null,
    seesOrders ? c.requests.countDocuments({ status: { $in: NEEDS_US } }) : 0,
    seesOrders ? c.requests.find({ source: "customer" }).sort({ createdAt: -1 }).limit(1).project<Pick<RequestDoc, "_id" | "orderId" | "orderNumber" | "kind" | "status" | "customer">>({ orderId: 1, orderNumber: 1, kind: 1, status: 1, "customer.name": 1 }).next() : null,
    can(user, "enquiries") ? c.enquiries.countDocuments({ status: "new" }) : 0,
    can(user, "stock") ? c.products.countDocuments(LOW_STOCK) : 0,
  ]);
  return {
    orders,
    requests,
    enquiries,
    stock,
    latest: latest ? { id: latest._id, number: latest.number, name: latest.customer.name } : null,
    latestRequest: asked ? { id: asked._id, orderId: asked.orderId, text: `${asked.customer.name} ${asked.kind === "return" ? "asked to return something from" : asked.status === "new" ? "asked to cancel" : "cancelled"} order ${asked.orderNumber}` } : null,
  };
}
