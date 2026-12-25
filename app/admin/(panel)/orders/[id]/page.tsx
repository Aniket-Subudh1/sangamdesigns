import { ExternalLink, FileText, Mail, MapPin, MessageCircle, Package, Pencil, Phone, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderNote } from "@/components/admin/OrderNote";
import { OrderPayments } from "@/components/admin/OrderPayments";
import { OrderProgress } from "@/components/admin/OrderProgress";
import { RequestCard } from "@/components/admin/RequestCard";
import { buttonClass, Card, CardHead, Line, OrderPill, Page, PageHead, PaymentPill, Thumb } from "@/components/admin/ui";
import { orderMessage, requestMessage } from "@/lib/admin/order-messages";
import { can, CHANNELS, EDITABLE_STATUSES, keptQty, labelOf, VOID_STATUSES } from "@/lib/admin/types";
import { formatDateTime, istDay } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/india";
import { requireUser } from "@/lib/server/auth";
import { creditHeld } from "@/lib/server/credits";
import { collections } from "@/lib/server/db";
import type { RequestDoc } from "@/lib/server/docs";
import { hasReturns } from "@/lib/server/orders";
import { siteOrigin } from "@/lib/server/origin";
import { askable, moneyDue, returnValue } from "@/lib/server/requests";
import { getBusiness, getSiteSettings } from "@/lib/server/settings";

export const metadata: Metadata = { title: "Order" };

export const instant = false;

export default async function OrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  const user = await requireUser("orders");
  const { id } = await params;
  const { orders, requests } = await collections();
  const [order, asked, origin, site, business] = await Promise.all([orders.findOne({ _id: id }), requests.find({ orderId: id }).sort({ createdAt: -1 }).toArray(), siteOrigin(), getSiteSettings(), getBusiness()]);
  if (!order) notFound();
  const link = `${origin}/order/${order.token}`;
  const { customer, address } = order;
  const seesMoney = can(user, "money");
  const closed = VOID_STATUSES.includes(order.status);
  const returnedValue = order.returnedValue ?? 0;
  /* Pieces back in stock cost nothing; ones that came back damaged still do. */
  const cost = order.items.every((i) => i.cost !== null) ? order.items.reduce((n, i) => n + (i.cost ?? 0) * (i.qty - (i.restocked ?? 0)), 0) : null;
  const today = istDay(new Date());
  const open = asked.find((r) => r.open);
  const due = moneyDue(order);
  const creditPaid = Math.min(order.paid, [...creditHeld(order.payments).values()].reduce((sum, n) => sum + n, 0));
  const left = askable(order);
  const pieces = order.items.reduce((n, i) => n + (i.productId ? keptQty(i) : 0), 0);
  const returnTo = business.address ? `${business.legalName}\n${business.address}` : "";
  const card = (request: RequestDoc) => (
    <RequestCard
      key={request._id}
      request={request}
      order={{ id, number: order.number, due, paid: order.paid, creditPaid, value: returnValue(order, request.items), pieces, stocked: order.items.flatMap((i) => (i.productId ? [i.id] : [])) }}
      returnTo={returnTo}
      whatsapp={customer.phone && request._id === asked[0]._id && request.status !== "withdrawn" && !(request.kind === "cancel" && request.outcome?.how === "none") ? whatsappLink(customer.phone, requestMessage(asked[0], link, due)) : null}
      today={today}
    />
  );
  const contact = "flex items-center gap-2.5 min-h-6 text-sm text-steel pointer-coarse:min-h-10";

  return (
    <Page>
      <PageHead
        back={{ href: "/admin/orders", label: "Orders" }}
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            {order.number} <OrderPill status={order.status} /> <PaymentPill order={order} />
          </span>
        }
        detail={`${labelOf(CHANNELS, order.channel)} · ${formatDateTime(order.placedAt)} · by ${order.createdBy}`}
      >
        <a href={`/admin/orders/${id}/invoice`} target="_blank" className={buttonClass("secondary", "sm")}>
          <FileText size={15} /> Invoice
        </a>
        <a href={`/admin/orders/${id}/packing-slip`} target="_blank" className={buttonClass("secondary", "sm")}>
          <Package size={15} /> Packing slip
        </a>
        {EDITABLE_STATUSES.includes(order.status) && !hasReturns(order) ? (
          <Link href={`/admin/orders/${id}/edit`} className={buttonClass("secondary", "sm")}>
            <Pencil size={14} /> Edit
          </Link>
        ) : null}
      </PageHead>

      <OrderProgress id={id} number={order.number} status={order.status} courier={order.courier} tracking={order.tracking} cashPaid={order.paid - creditPaid} creditPaid={creditPaid} balance={order.balance} pieces={pieces} returnable={open ? [] : order.items.flatMap((i) => (left.get(i.id) ? [{ itemId: i.id, name: i.name, image: i.image, max: left.get(i.id) ?? 0, stocked: i.productId !== null }] : []))} />
      {open ? card(open) : null}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
        <div className="grid gap-4">
          <Card>
            <CardHead title="Items" />
            <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
              {order.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <Thumb src={i.image} size={52} />
                  <div className="min-w-0 flex-1">
                    <p className="m-0 text-sm font-medium text-ink">{i.productId && can(user, "products") ? <Link href={`/admin/products/${i.productId}`} className="inline-flex min-h-6 items-center hover:text-accent pointer-coarse:min-h-10">{i.name}</Link> : i.name}</p>
                    <p className="m-0 text-xs text-muted">
                      {i.sku} · {i.qty} × {formatPrice(i.price)}
                      {i.returned ? <span className="text-danger"> · {i.returned === i.qty ? "came back" : `${i.returned} came back`}</span> : null}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">{formatPrice(i.qty * i.price)}</span>
                </li>
              ))}
            </ul>
            <div className="grid gap-1.5 border-t border-line px-4 py-4 sm:px-5">
              <Line label="Items">{formatPrice(order.subtotal)}</Line>
              {order.discount ? <Line label="Discount">−{formatPrice(order.discount)}</Line> : null}
              <Line label="Shipping">{order.shipping ? formatPrice(order.shipping) : "Not added"}</Line>
              {returnedValue ? <Line label="Returned">−{formatPrice(returnedValue)}</Line> : null}
              <Line label="Total" strong>
                {formatPrice(order.total)}
              </Line>
              {seesMoney && cost !== null && !closed ? (
                <Line label="Profit after making cost">
                  <span className="text-muted">{formatPrice(order.subtotal - order.discount - returnedValue - cost)}</span>
                </Line>
              ) : null}
            </div>
          </Card>
          <OrderPayments id={id} payments={order.payments} total={order.total} paid={order.paid} balance={order.balance} closed={closed} refundWaiting={open?.status === "refund"} today={today} />
          {asked.filter((r) => !r.open).map(card)}
          <Card>
            <CardHead title="History" />
            <ol className="m-0 grid list-none gap-0 px-4 pt-1 pb-5 sm:px-5">
              {[...order.timeline].reverse().map((e, i, all) => (
                <li key={`${e.at.getTime()}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < all.length - 1 ? <span className="absolute top-3 bottom-0 left-[4px] w-px bg-line" /> : null}
                  <span className={`relative mt-1.5 size-[9px] shrink-0 rounded-full ${i === 0 ? "bg-accent" : "bg-line"}`} />
                  <div>
                    <p className="m-0 text-sm text-ink">{e.text}</p>
                    <p className="m-0 text-xs text-muted">
                      {formatDateTime(e.at)} · {e.by}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="grid gap-4">
          <Card>
            <CardHead title="Customer" href={order.customerId && can(user, "customers") ? `/admin/customers/${order.customerId}` : undefined} hrefLabel="Open" />
            <div className="grid gap-2.5 px-4 pb-5 pointer-coarse:gap-1 sm:px-5">
              <p className="m-0 text-sm font-medium text-ink">{customer.name}</p>
              {customer.phone ? (
                <a href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`} className={`${contact} hover:text-accent`}>
                  <Phone size={15} className="shrink-0 text-muted" /> {customer.phone}
                </a>
              ) : null}
              {customer.email ? (
                <a href={`mailto:${customer.email}?subject=${encodeURIComponent(`Your order ${order.number}`)}`} className={`${contact} min-w-0 hover:text-accent`}>
                  <Mail size={15} className="shrink-0 text-muted" /> <span className="truncate">{customer.email}</span>
                </a>
              ) : null}
              {address.line || address.city ? (
                <p className={`${contact} m-0 items-start!`}>
                  <MapPin size={15} className="mt-0.5 shrink-0 text-muted" />
                  <span>
                    {[address.line, address.city, address.state].filter(Boolean).join(", ")} {address.pin}
                  </span>
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-2">
                {customer.phone ? (
                  <a href={whatsappLink(customer.phone, orderMessage(order, link, site.upiId))} target="_blank" rel="noreferrer" className={buttonClass("primary", "sm")}>
                    <MessageCircle size={15} /> Send update on WhatsApp
                  </a>
                ) : null}
                <a href={link} target="_blank" className={buttonClass("secondary", "sm")}>
                  <ExternalLink size={14} /> Customer&apos;s page
                </a>
              </div>
            </div>
          </Card>
          {order.courier || order.tracking ? (
            <Card>
              <CardHead title="Delivery" />
              <div className="px-4 pb-5 sm:px-5">
                <p className={`${contact} m-0`}>
                  <Truck size={16} className="shrink-0 text-muted" /> {[order.courier, order.tracking].filter(Boolean).join(" · ")}
                </p>
              </div>
            </Card>
          ) : null}
          {order.notes ? (
            <Card>
              <CardHead title="Customer's note" />
              <p className="m-0 px-4 pb-5 text-sm whitespace-pre-line text-steel sm:px-5">{order.notes}</p>
            </Card>
          ) : null}
          <OrderNote key={order.privateNotes} id={id} note={order.privateNotes} />
        </div>
      </div>
    </Page>
  );
}
