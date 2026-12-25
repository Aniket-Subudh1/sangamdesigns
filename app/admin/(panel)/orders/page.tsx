import { Download, Plus, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AreaTabs, DateFilter, Pager, SearchFilter, SelectFilter, TabFilter } from "@/components/admin/Filters";
import { ORDER_TABS as AREA_TABS } from "@/components/admin/tabs";
import { buttonClass, Card, Empty, OrderPill, Page, PageHead, PaymentPill, plural, Thumb } from "@/components/admin/ui";
import { CHANNELS, labelOf, PAYMENT_STATES } from "@/lib/admin/types";
import { formatDateTime } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { countTabs, readPage } from "@/lib/server/lists";
import { ORDER_TABS, orderFilter, orderTab } from "@/lib/server/order-list";
import { NEEDS_US } from "@/lib/server/request-list";

export const metadata: Metadata = { title: "Orders" };

const SIZE = 30;
const COLUMNS = "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)_7rem_6.5rem_6.5rem]";

export const instant = false;

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requireUser("orders");
  const params = await searchParams;
  const { orders, requests } = await collections();
  const askingUs = requests.countDocuments({ status: { $in: NEEDS_US } });
  const base = orderFilter(params);
  const tab = orderTab(params);
  const counting = countTabs(orders, base, ORDER_TABS);
  const { rows: docs, total, page, pages } = await readPage(
    params.page,
    SIZE,
    counting.then((n) => n[ORDER_TABS.indexOf(tab)]),
    (skip) =>
      orders
        .find({ $and: [base, tab.filter] })
        .sort({ placedAt: -1, _id: -1 })
        .skip(skip)
        .limit(SIZE)
        .toArray(),
  );
  const [counts, waiting] = await Promise.all([counting, askingUs]);
  const filtered = Object.keys(base).length > 0 || tab.key !== "";
  const query = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" && k !== "page" ? [[k, v]] : []))).toString();

  return (
    <Page>
      <PageHead title="Orders" detail="From the website, Instagram, phone and stalls, all in one place">
        {total ? (
          <a href={`/admin/api/export/orders${query ? `?${query}` : ""}`} className={buttonClass("secondary")} download>
            <Download size={15} /> Export
          </a>
        ) : null}
        <Link href="/admin/orders/new" className={buttonClass()}>
          <Plus size={16} /> New order
        </Link>
      </PageHead>
      <AreaTabs tabs={AREA_TABS} counts={{ "/admin/orders/requests": waiting }} />
      <Card className="overflow-hidden">
        <div className="grid gap-3 p-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <SearchFilter placeholder="Order, name, phone or item" />
            <SelectFilter name="payment" label="Any payment" options={[{ key: "due", label: "Money due" }, ...PAYMENT_STATES]} />
            <SelectFilter name="channel" label="Any channel" options={CHANNELS} />
            <span className="flex w-full gap-2 sm:w-auto">
              <DateFilter name="from" label="From" />
              <DateFilter name="to" label="to" />
            </span>
          </div>
          <TabFilter name="status" tabs={ORDER_TABS.map((t, i) => ({ key: t.key, label: t.label, count: counts[i] }))} />
        </div>
        {docs.length ? (
          <>
            <div className={`hidden items-center gap-4 border-t border-line px-5 py-2 text-xs font-medium text-muted lg:grid ${COLUMNS}`}>
              <span>Order</span>
              <span>Items</span>
              <span>Status</span>
              <span>Payment</span>
              <span className="text-right">Total</span>
            </div>
            <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
              {docs.map((o) => {
                const pieces = o.items.reduce((n, i) => n + i.qty, 0);
                return (
                  <li key={o._id} className={`relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-band sm:px-5 ${COLUMNS}`}>
                    <div className="min-w-0">
                      <Link href={`/admin/orders/${o._id}`} className="block truncate text-sm font-medium text-ink after:absolute after:inset-0">
                        {o.customer.name}
                      </Link>
                      <p className="m-0 truncate text-xs text-muted">
                        {o.number} · {labelOf(CHANNELS, o.channel)} · {formatDateTime(o.placedAt)}
                      </p>
                    </div>
                    <div className="hidden min-w-0 items-center gap-2.5 lg:flex">
                      <span className="flex -space-x-2">
                        {o.items.slice(0, 3).map((i) => (
                          <Thumb key={i.id} src={i.image} size={34} className="ring-2 ring-card" />
                        ))}
                      </span>
                      <span className="min-w-0 text-xs text-muted">
                        <span className="block truncate text-[13px] text-steel">{o.items[0]?.name}</span>
                        {plural(pieces, "piece")}
                      </span>
                    </div>
                    <span className="text-right text-sm font-semibold tabular-nums lg:order-last">{formatPrice(o.total)}</span>
                    <span>
                      <OrderPill status={o.status} />
                    </span>
                    <span className="justify-self-end lg:justify-self-start">
                      <PaymentPill order={o} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <Empty icon={ShoppingBag} title={filtered ? "No orders match" : "No orders yet"} detail={filtered ? "Try a different search or filter." : "Website orders appear here by themselves. You can also add one you took on Instagram or by phone."}>
            {filtered ? null : (
              <Link href="/admin/orders/new" className={buttonClass("primary", "sm")}>
                Create an order
              </Link>
            )}
          </Empty>
        )}
        <Pager page={page} pages={pages} total={total} noun="orders" />
      </Card>
    </Page>
  );
}
