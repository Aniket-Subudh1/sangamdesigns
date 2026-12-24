import type { Metadata } from "next";
import { type DraftItem, OrderForm } from "@/components/admin/OrderForm";
import { can } from "@/lib/admin/types";
import { istDay } from "@/lib/dates";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { param } from "@/lib/server/lists";

export const metadata: Metadata = { title: "New order" };

const noAddress = { line: "", city: "", state: "", pin: "" };

/** Can start from an enquiry or from a past customer. */
export const instant = false;

export default async function NewOrderPage({ searchParams }: PageProps<"/admin/orders/new">) {
  const user = await requireUser("orders");
  const params = await searchParams;
  const { enquiries, customers, products } = await collections();
  const [enquiry, customer] = await Promise.all([
    param(params.enquiry) && can(user, "enquiries") ? enquiries.findOne({ _id: param(params.enquiry), orderId: null }) : null,
    param(params.customer) ? customers.findOne({ _id: param(params.customer) }) : null,
  ]);
  const product = enquiry?.product ? await products.findOne({ slug: enquiry.product.slug }) : null;
  const items: DraftItem[] = product?.stock
    ? [{ key: product._id, productId: product._id, name: product.name, sku: product.skus[0] ?? "", image: product.images[0] ?? null, qty: 1, price: product.price, available: product.stock }]
    : [];
  return (
    <OrderForm
      today={istDay(new Date())}
      initial={{
        id: null,
        channel: enquiry ? "website" : "instagram",
        items,
        discount: 0,
        shipping: 0,
        customer: enquiry ? { name: enquiry.name, phone: enquiry.phone, email: enquiry.email } : customer ? { name: customer.name, phone: customer.phone, email: customer.email } : { name: "", phone: "", email: "" },
        address: customer?.address ?? noAddress,
        notes: "",
        privateNotes: enquiry ? `From their message: ${enquiry.message}`.slice(0, 2000) : "",
        placedOn: null,
        enquiryId: enquiry?._id ?? null,
      }}
    />
  );
}
