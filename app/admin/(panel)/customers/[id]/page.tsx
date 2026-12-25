import { IndianRupee, Mail, MapPin, MessageCircle, Phone, Plus, ShoppingBag, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/admin/CopyButton";
import { CustomerDialogButton } from "@/components/admin/CustomerDialog";
import { DeleteCustomerButton } from "@/components/admin/DeleteCustomerButton";
import { buttonClass, Card, CardHead, Empty, Kpi, KpiStrip, OrderPill, Page, PageHead, PaymentPill, Thumb } from "@/components/admin/ui";
import { can } from "@/lib/admin/types";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/india";
import { requireUser } from "@/lib/server/auth";
import { customerStats, NO_STATS } from "@/lib/server/customers";
import { collections } from "@/lib/server/db";

export const metadata: Metadata = { title: "Customer" };

export const instant = false;

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const user = await requireUser("customers");
  const { id } = await params;
  const { customers, orders, credits } = await collections();
  const [customer, stats, history, unspent] = await Promise.all([customers.findOne({ _id: id }), customerStats([id]).then((m) => m.get(id) ?? NO_STATS), orders.find({ customerId: id }).sort({ placedAt: -1 }).limit(100).toArray(), credits.find({ customerId: id, left: { $gt: 0 } }).sort({ createdAt: 1 }).toArray()]);
  if (!customer) notFound();
  const seesOrders = can(user, "orders");
  const line = "flex items-start gap-2.5 text-sm text-steel";
  const { address } = customer;

  return (
    <Page>
      <PageHead back={{ href: "/admin/customers", label: "Customers" }} title={customer.name} detail={`Customer since ${formatDate(customer.createdAt)}`}>
        {history.length === 0 ? <DeleteCustomerButton id={id} name={customer.name} /> : null}
        <CustomerDialogButton key={customer.updatedAt.getTime()} customer={{ id, name: customer.name, phone: customer.phone, email: customer.email, address, notes: customer.notes }} />
        {seesOrders ? (
          <Link href={`/admin/orders/new?customer=${id}`} className={buttonClass()}>
            <Plus size={16} /> New order
          </Link>
        ) : null}
      </PageHead>
      <KpiStrip count={3}>
        <Kpi icon={ShoppingBag} label="Orders" value={String(stats.orders)} detail={stats.lastOrderAt ? `Last on ${formatDate(stats.lastOrderAt)}` : undefined} />
        <Kpi icon={IndianRupee} label="Total spent" value={formatPrice(stats.spent)} detail={stats.orders ? `${formatPrice(Math.round(stats.spent / stats.orders))} per order` : undefined} />
        <Kpi icon={Wallet} label="Balance due" value={formatPrice(stats.balance)} />
      </KpiStrip>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
        <Card className="overflow-hidden">
          <CardHead title="Order history" />
          {history.length ? (
            <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
              {history.map((o) => (
                <li key={o._id} className="relative flex items-center gap-3 px-4 py-3 hover:bg-band sm:px-5">
                  <Thumb src={o.items[0]?.image} />
                  <div className="min-w-0 flex-1">
                    {seesOrders ? (
                      <Link href={`/admin/orders/${o._id}`} className="text-sm font-medium text-ink after:absolute after:inset-0">
                        {o.number}
                      </Link>
                    ) : (
                      <span className="text-sm font-medium">{o.number}</span>
                    )}
                    <p className="m-0 truncate text-xs text-muted">
                      {formatDate(o.placedAt)} · {o.items.map((i) => i.name).join(", ")}
                    </p>
                  </div>
                  <span className="hidden gap-1.5 sm:flex">
                    <PaymentPill order={o} />
                    <OrderPill status={o.status} />
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{formatPrice(o.total)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={ShoppingBag} title="No orders yet" />
          )}
        </Card>
        <div className="grid gap-4">
        {unspent.length ? (
          <Card>
            <CardHead title="Store credit" detail={`${formatPrice(unspent.reduce((n, c) => n + c.left, 0))} not spent yet`} />
            <ul className="m-0 grid list-none gap-1 px-4 pb-4 sm:px-5">
              {unspent.map((c) => (
                <li key={c._id} className="flex min-h-10 items-center gap-1 text-sm">
                  {/* Anyone with a code can spend it, so it needs access to orders. */}
                  {seesOrders ? <><span className="font-medium text-ink">{c.code}</span> <CopyButton text={c.code} label="Copy the code" /></> : <span className="text-steel">From order {c.fromOrderNumber}</span>}
                  <span className="ml-auto font-semibold tabular-nums">{formatPrice(c.left)}</span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        <Card>
          <CardHead title="Details" />
          <div className="grid gap-3 px-4 pb-5 pointer-coarse:gap-1 sm:px-5">
            {customer.phone ? (
              <a className={`${line} min-h-6 items-center! hover:text-accent pointer-coarse:min-h-10`} href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`}>
                <Phone size={15} className="shrink-0 text-muted" /> {customer.phone}
              </a>
            ) : null}
            {customer.email ? (
              <a className={`${line} min-h-6 items-center! hover:text-accent pointer-coarse:min-h-10`} href={`mailto:${customer.email}`}>
                <Mail size={15} className="shrink-0 text-muted" /> <span className="min-w-0 truncate">{customer.email}</span>
              </a>
            ) : null}
            {address.line || address.city ? (
              <p className={`${line} m-0`}>
                <MapPin size={15} className="mt-0.5 shrink-0 text-muted" />
                <span>
                  {[address.line, address.city, address.state].filter(Boolean).join(", ")} {address.pin}
                </span>
              </p>
            ) : null}
            {customer.notes ? <p className="m-0 rounded-xl bg-band p-3 text-[13px] whitespace-pre-line text-steel">{customer.notes}</p> : null}
            {customer.phone ? (
              <a href={whatsappLink(customer.phone, `Hi ${customer.name.split(" ")[0]}! `)} target="_blank" rel="noreferrer" className={`${buttonClass("secondary", "sm")} w-fit`}>
                <MessageCircle size={15} /> WhatsApp
              </a>
            ) : null}
          </div>
        </Card>
        </div>
      </div>
    </Page>
  );
}
