import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { CREDIT, paidByLabel, VOID_STATUSES } from "@/lib/admin/types";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { getBusiness, getSiteSettings } from "@/lib/server/settings";

export async function generateMetadata({ params }: PageProps<"/admin/orders/[id]/invoice">): Promise<Metadata> {
  /* The page title becomes the file name when saved as a PDF. */
  await requireUser("orders");
  const { id } = await params;
  const order = await (await collections()).orders.findOne({ _id: id }, { projection: { number: 1 } });
  return { title: { absolute: `Invoice ${order?.number ?? ""}` } };
}

const head = "m-0 mb-1 text-xs font-medium text-muted";

export const instant = false;

export default async function InvoicePage({ params }: PageProps<"/admin/orders/[id]/invoice">) {
  await requireUser("orders");
  const { id } = await params;
  const [order, business, site] = await Promise.all([collections().then((c) => c.orders.findOne({ _id: id })), getBusiness(), getSiteSettings()]);
  if (!order) notFound();
  const closed = VOID_STATUSES.includes(order.status);
  const due = !closed && order.balance > 0;
  return (
    <>
      <header className="flex items-start justify-between gap-6 border-b border-line pb-6">
        <div className="flex min-w-0 items-start gap-4">
          <span className="relative size-16 shrink-0 overflow-hidden rounded-full ring-1 ring-line">
            <Image src="/brand/logo.jpg" alt="" fill sizes="128px" className="object-cover" preload />
          </span>
          <div className="min-w-0 wrap-anywhere">
            <p className="m-0 text-base font-semibold">{business.legalName}</p>
            <p className="m-0 whitespace-pre-line text-steel">{business.address}</p>
            <p className="m-0 text-steel">{[site.phone, site.email].filter(Boolean).join(" · ")}</p>
            {business.gstin ? <p className="m-0 text-steel">GSTIN: {business.gstin}</p> : null}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <h1 className="m-0 text-xl font-semibold">Invoice</h1>
          <p className="m-0 text-steel">{order.number}</p>
          <p className="m-0 text-steel">{formatDate(order.placedAt)}</p>
          {closed ? <p className="m-0 mt-1 font-semibold text-danger uppercase">{order.status}</p> : null}
        </div>
      </header>
      <section className="py-6">
        <p className={head}>Bill to</p>
        <p className="m-0 font-semibold">{order.customer.name}</p>
        <p className="m-0 text-steel">{[order.address.line, order.address.city, order.address.state, order.address.pin].filter(Boolean).join(", ")}</p>
        <p className="m-0 text-steel">{[order.customer.phone, order.customer.email].filter(Boolean).join(" · ")}</p>
      </section>
      <table className="w-full border-collapse text-left tabular-nums [&_td]:border-b [&_td]:border-line [&_td]:py-2.5 [&_th]:border-b [&_th]:border-ink/40 [&_th]:py-2 [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted">
        <thead>
          <tr>
            <th>Item</th>
            <th className="text-right">Price</th>
            <th className="text-right">Qty</th>
            <th className="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((i) => (
            <tr key={i.id} className="break-inside-avoid">
              <td>
                {i.name}
                <span className="block text-xs text-muted">{i.sku}{i.returned ? ` · ${i.returned} returned` : ""}</span>
              </td>
              <td className="text-right">{formatPrice(i.price)}</td>
              <td className="text-right">{i.qty}</td>
              <td className="text-right">{formatPrice(i.qty * i.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 ml-auto grid w-full max-w-64 gap-1.5 break-inside-avoid tabular-nums [&>p]:m-0 [&>p]:flex [&>p]:justify-between">
        <p>
          <span className="text-steel">Items</span> {formatPrice(order.subtotal)}
        </p>
        {order.discount ? (
          <p>
            <span className="text-steel">Discount</span> −{formatPrice(order.discount)}
          </p>
        ) : null}
        {order.shipping ? (
          <p>
            <span className="text-steel">Shipping</span> {formatPrice(order.shipping)}
          </p>
        ) : null}
        {order.returnedValue ? (
          <p>
            <span className="text-steel">Returned</span> −{formatPrice(order.returnedValue)}
          </p>
        ) : null}
        <p className="border-t border-ink/40 pt-2 text-base font-semibold">
          <span>Total</span> {formatPrice(order.total)}
        </p>
        <p>
          <span className="text-steel">Paid</span> {formatPrice(order.paid)}
        </p>
        {due ? (
          <p className="font-semibold">
            <span>Balance due</span> {formatPrice(order.balance)}
          </p>
        ) : null}
      </div>
      <footer className="mt-8 grid gap-4 border-t border-line pt-5 text-steel sm:grid-cols-2">
        {order.payments.length ? (
          <div>
            <p className={head}>Payments</p>
            {order.payments.map((p) => (
              <p key={p.id} className="m-0">
                {formatDate(p.at)} · {p.amount < 0 ? (p.method === CREDIT ? "Moved to store credit" : `Refund, ${paidByLabel(p.method)}`) : paidByLabel(p.method)} · {p.amount < 0 ? "−" : ""}
                {formatPrice(Math.abs(p.amount))}
              </p>
            ))}
          </div>
        ) : null}
        {due && (site.upiId || site.bankDetails) ? (
          <div>
            <p className={head}>How to pay</p>
            {site.upiId ? <p className="m-0">UPI: {site.upiId}</p> : null}
            <p className="m-0 whitespace-pre-line">{site.bankDetails}</p>
          </div>
        ) : null}
        {business.invoiceNote ? <p className="m-0 sm:col-span-2">{business.invoiceNote}</p> : null}
      </footer>
    </>
  );
}
