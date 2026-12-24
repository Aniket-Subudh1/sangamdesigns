import "server-only";
import type { Badges } from "@/components/admin/Shell";
import { type AdminUser, can } from "@/lib/admin/types";
import { collections } from "./db";

/** Pieces that are sold out or at their "low" level, and still shown in the shop. */
export const LOW_STOCK = { hidden: { $ne: true }, lowStockAt: { $gt: 0 }, $expr: { $lte: ["$stock", "$lowStockAt"] } };

/** Menu counts, for the areas this person can open. */
export async function readBadges(user: AdminUser): Promise<Badges> {
  const c = await collections();
  const seesOrders = can(user, "orders");
  const [orders, latest, enquiries, stock] = await Promise.all([
    seesOrders ? c.orders.countDocuments({ status: "new" }) : 0,
    seesOrders ? c.orders.find({ channel: "website" }).sort({ placedAt: -1 }).limit(1).project<{ _id: string; number: string; customer: { name: string } }>({ number: 1, "customer.name": 1 }).next() : null,
    can(user, "enquiries") ? c.enquiries.countDocuments({ status: "new" }) : 0,
    can(user, "stock") ? c.products.countDocuments(LOW_STOCK) : 0,
  ]);
  return { orders, enquiries, stock, latest: latest ? { id: latest._id, number: latest.number, name: latest.customer.name } : null };
}
