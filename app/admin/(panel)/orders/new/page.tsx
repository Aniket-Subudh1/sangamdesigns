import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { type DraftItem, OrderForm } from "@/components/admin/OrderForm";
import { can } from "@/lib/admin/types";
import { istDay } from "@/lib/dates";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { param } from "@/lib/server/lists";
import { moneyDue } from "@/lib/server/requests";

export const metadata: Metadata = { title: "New order" };

const noAddress = { line: "", city: "", state: "", pin: "" };

/** Can start from an enquiry, a past customer, or a return that's being exchanged. */
export const instant = false;

export default async function NewOrderPage({ searchParams }: PageProps<"/admin/orders/new">) {
  const user = await requireUser("orders");
  const params = await searchParams;
  const { enquiries, customers, orders, products, requests } = await collections();
  const [request, enquiry, customer] = await Promise.all([
    param(params.request) ? requests.findOne({ _id: param(params.request) }) : null,
    param(params.enquiry) && can(user, "enquiries") ? enquiries.findOne({ _id: param(params.enquiry), orderId: null }) : null,
    param(params.customer) ? customers.findOne({ _id: param(params.customer) }) : null,
  ]);
  const from = request && (await orders.findOne({ _id: request.orderId }));
  if (request && from && request.status !== "refund") redirect(`/admin/orders/${from._id}`);
  const amount = from ? Math.min(from.paid, Math.max(1, Math.floor(Number(param(params.amount))) || moneyDue(from))) : 0;
  const product = enquiry?.product ? await products.findOne({ slug: enquiry.product.slug }) : null;
  const items: DraftItem[] = product?.stock
    ? [{ key: product._id, productId: product._id, name: product.name, sku: product.skus[0] ?? "", image: product.images[0] ?? null, qty: 1, price: product.price, available: product.stock }]
    : [];
  return (
    <OrderForm
      today={istDay(new Date())}
      from={from ? { id: from._id, number: from.number } : undefined}
      initial={{
        id: null,
        channel: from ? from.channel : enquiry ? "website" : "instagram",
        items,
        discount: 0,
        shipping: 0,
        customer: from ? from.customer : enquiry ? { name: enquiry.name, phone: enquiry.phone, email: enquiry.email } : customer ? { name: customer.name, phone: customer.phone, email: customer.email } : { name: "", phone: "", email: "" },
        address: from?.address ?? customer?.address ?? noAddress,
        notes: "",
        privateNotes: from ? `Exchange for order ${from.number}.${request?.exchangeFor ? ` They asked for: ${request.exchangeFor}` : ""}` : enquiry ? `From their message: ${enquiry.message}`.slice(0, 2000) : "",
        placedOn: null,
        enquiryId: enquiry?._id ?? null,
        creditCode: "",
        exchange: request && from ? { requestId: request._id, amount } : null,
      }}
    />
  );
}
