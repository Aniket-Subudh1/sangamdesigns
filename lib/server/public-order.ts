import "server-only";
import { collections, isDbConfigured } from "./db";

/** What a customer may see of their own order. Costs, private notes and staff names stay out. */
export async function findPublicOrder(token: string) {
  if (!isDbConfigured() || !/^[\w-]{24}$/.test(token)) return null;
  const { orders } = await collections();
  const o = await orders.findOne({ token });
  if (!o) return null;
  return {
    number: o.number,
    status: o.status,
    placedAt: o.placedAt,
    items: o.items.map((i) => ({ id: i.id, name: i.name, sku: i.sku, image: i.image, qty: i.qty, price: i.price })),
    subtotal: o.subtotal,
    discount: o.discount,
    shipping: o.shipping,
    total: o.total,
    paid: o.paid,
    balance: o.balance,
    name: o.customer.name,
    address: o.address,
    courier: o.courier,
    tracking: o.tracking,
  };
}
