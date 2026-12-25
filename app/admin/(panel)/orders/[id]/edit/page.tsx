import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { OrderForm } from "@/components/admin/OrderForm";
import { EDITABLE_STATUSES } from "@/lib/admin/types";
import { istDay } from "@/lib/dates";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { hasReturns } from "@/lib/server/orders";

export const metadata: Metadata = { title: "Edit order" };

export const instant = false;

export default async function EditOrderPage({ params }: PageProps<"/admin/orders/[id]/edit">) {
  await requireUser("orders");
  const { id } = await params;
  const { orders, products } = await collections();
  const order = await orders.findOne({ _id: id });
  if (!order) notFound();
  if (!EDITABLE_STATUSES.includes(order.status) || hasReturns(order)) redirect(`/admin/orders/${id}`);
  const docs = await products.find({ _id: { $in: order.items.flatMap((i) => (i.productId ? [i.productId] : [])) } }).toArray();
  const stock = new Map(docs.map((p) => [p._id, p.stock]));
  const held = new Map<string, number>();
  for (const i of order.items) if (i.productId) held.set(i.productId, (held.get(i.productId) ?? 0) + i.qty);

  return (
    <OrderForm
      number={order.number}
      paid={order.paid}
      today={istDay(new Date())}
      initial={{
        id: order._id,
        channel: order.channel,
        items: order.items.map((i) => ({ key: i.id, id: i.id, productId: i.productId, name: i.name, sku: i.sku, image: i.image, qty: i.qty, price: i.price, available: i.productId ? (stock.get(i.productId) ?? 0) + (held.get(i.productId) ?? 0) : null })),
        discount: order.discount,
        shipping: order.shipping,
        customer: order.customer,
        address: order.address,
        notes: order.notes,
        privateNotes: order.privateNotes,
        placedOn: istDay(order.placedAt),
        enquiryId: order.enquiryId,
        creditCode: "",
        exchange: null,
      }}
    />
  );
}
