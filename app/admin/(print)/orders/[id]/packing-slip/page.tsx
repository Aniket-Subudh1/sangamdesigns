import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Thumb } from "@/components/admin/ui";
import { labelOf, ORDER_STATUSES, VOID_STATUSES } from "@/lib/admin/types";
import { formatDate } from "@/lib/dates";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { getBusiness, getSiteSettings } from "@/lib/server/settings";

export const metadata: Metadata = { title: { absolute: "Packing slip" } };

/** For the parcel: a big address, what's inside, and no prices. */
export const instant = false;

export default async function PackingSlipPage({ params }: PageProps<"/admin/orders/[id]/packing-slip">) {
  await requireUser("orders");
  const { id } = await params;
  const [order, business, site] = await Promise.all([collections().then((c) => c.orders.findOne({ _id: id })), getBusiness(), getSiteSettings()]);
  if (!order) notFound();
  const { customer, address } = order;
  return (
    <>
      {VOID_STATUSES.includes(order.status) ? (
        <p role="alert" className="m-0 mb-5 rounded-xl border-2 border-danger p-4 text-lg font-semibold text-danger">
          This order is {labelOf(ORDER_STATUSES, order.status).toLowerCase()}. Don&apos;t send it.
        </p>
      ) : null}
      <div className="grid gap-6 border-b border-line pb-6 sm:grid-cols-[1.5fr_1fr]">
        <div className="rounded-xl border-2 border-ink p-5">
          <p className="m-0 mb-1 text-xs font-medium text-muted">Deliver to</p>
          <p className="m-0 text-xl font-semibold">{customer.name}</p>
          <p className="m-0 mt-1 text-base leading-relaxed">
            {address.line}
            <br />
            {[address.city, address.state].filter(Boolean).join(", ")}
          </p>
          <p className="m-0 mt-1 text-lg font-semibold">{address.pin}</p>
          <p className="m-0 mt-1 text-base">Phone: {customer.phone || "–"}</p>
        </div>
        <div>
          <p className="m-0 mb-1 text-xs font-medium text-muted">From</p>
          <p className="m-0 font-semibold">{business.legalName}</p>
          <p className="m-0 whitespace-pre-line text-steel">{business.address}</p>
          <p className="m-0 text-steel">{site.phone || site.email}</p>
          <p className="m-0 mt-4">
            Order <strong>{order.number}</strong> · {formatDate(order.placedAt)}
          </p>
          {order.courier || order.tracking ? <p className="m-0">{[order.courier, order.tracking].filter(Boolean).join(" · ")}</p> : null}
        </div>
      </div>
      <h1 className="mt-6 mb-2 text-base font-semibold">In this parcel</h1>
      <ul className="m-0 list-none divide-y divide-line p-0">
        {order.items.map((i) => (
          <li key={i.id} className="flex break-inside-avoid items-center gap-4 py-3">
            <span className="size-5 shrink-0 rounded border-2 border-ink/60" aria-hidden />
            <Thumb src={i.image} size={48} />
            <span className="flex-1">
              {i.name}
              <span className="block text-xs text-muted">{i.sku}</span>
            </span>
            <strong className="text-lg">× {i.qty}</strong>
          </li>
        ))}
      </ul>
      {order.notes ? (
        <p className="mt-6 rounded-xl border border-line p-4 whitespace-pre-line">
          <strong>Note from the customer:</strong> {order.notes}
        </p>
      ) : null}
    </>
  );
}
