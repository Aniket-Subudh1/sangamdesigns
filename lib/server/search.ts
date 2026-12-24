import "server-only";
import { type AdminUser, can, labelOf, ORDER_STATUSES } from "@/lib/admin/types";
import { formatPrice } from "@/lib/format";
import { collections } from "./db";

export type SearchHit = { kind: "Order" | "Product" | "Customer"; title: string; detail: string; href: string; image?: string | null };

/** Safe to put inside a database pattern, whatever was typed. */
export function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
export function contains(text: string) {
  return { $regex: escapeRegex(text.slice(0, 100)), $options: "i" };
}
/** Phone numbers are saved as typed, so match the digits with anything between them. */
export function phoneMatch(text: string) {
  const digits = text.replace(/\D/g, "");
  return digits.length >= 4 && /^[\d\s+()-]+$/.test(text) ? { $regex: digits.slice(0, 15).split("").join("\\D*") } : null;
}

/** Only looks in the areas this person can open. */
export async function searchAll(q: string, user: AdminUser): Promise<SearchHit[]> {
  const c = await collections();
  const match = contains(q);
  const phone = phoneMatch(q);
  const [orders, products, customers] = await Promise.all([
    can(user, "orders")
      ? c.orders
          .find({ $or: [{ number: match }, { "customer.name": match }, ...(phone ? [{ "customer.phone": phone }] : []), { tracking: match }] })
          .sort({ placedAt: -1 })
          .limit(6)
          .toArray()
      : [],
    can(user, "products") || can(user, "stock")
      ? c.products
          .find({ $or: [{ name: match }, { skus: match }] })
          .limit(6)
          .toArray()
      : [],
    can(user, "customers")
      ? c.customers
          .find({ $or: [{ name: match }, { email: match }, ...(phone ? [{ phone }] : [])] })
          .limit(5)
          .toArray()
      : [],
  ]);
  return [
    ...orders.map((o): SearchHit => ({ kind: "Order", title: `${o.number} · ${o.customer.name}`, detail: `${labelOf(ORDER_STATUSES, o.status)} · ${formatPrice(o.total)}`, href: `/admin/orders/${o._id}` })),
    ...products.map((p): SearchHit => ({
      kind: "Product",
      title: p.name,
      detail: `${p.skus.join(", ")} · ${p.stock} in stock${p.hidden ? " · Hidden" : ""}`,
      href: can(user, "products") ? `/admin/products/${p._id}` : `/admin/stock?q=${encodeURIComponent(p.skus[0] ?? p.name)}`,
      image: p.images[0] ?? null,
    })),
    ...customers.map((p): SearchHit => ({ kind: "Customer", title: p.name, detail: [p.phone, p.address.city].filter(Boolean).join(" · "), href: `/admin/customers/${p._id}` })),
  ];
}
