import { Banknote, ChartNoAxesColumn, CircleCheck, Globe, type LucideIcon, MessageCircle, Package, PackagePlus, Plus, Receipt, ShoppingBag, TriangleAlert, Undo2, Wallet } from "lucide-react";
import Link from "next/link";
import { type Ring, Rings, TimeChart } from "@/components/admin/charts";
import { Greeting } from "@/components/admin/Greeting";
import { buttonClass, Card, CardHead, deltaOf, Empty, Kpi, KpiStrip, OrderPill, Page, PaymentPill, plural, Thumb } from "@/components/admin/ui";
import { type Access, can, CHANNELS, labelOf } from "@/lib/admin/types";
import { formatDateTime } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { requireUser } from "@/lib/server/auth";
import { moneyOverview, workOverview } from "@/lib/server/dashboard";

const QUICK: { title: string; detail: string; href: string; icon: LucideIcon; access: Access }[] = [
  { title: "New order", detail: "From Instagram, phone or a stall", href: "/admin/orders/new", icon: ShoppingBag, access: "orders" },
  { title: "Add a product", detail: "Photos, price and stock", href: "/admin/products/new", icon: PackagePlus, access: "products" },
  { title: "Update stock", detail: "Add pieces you've made", href: "/admin/stock", icon: Package, access: "stock" },
  { title: "Add an expense", detail: "Fabric, courier, wages", href: "/admin/money/expenses?new=1", icon: Receipt, access: "money" },
  { title: "Read messages", detail: "From the website", href: "/admin/enquiries", icon: MessageCircle, access: "enquiries" },
  { title: "Change the website", detail: "Home page, gallery, contact", href: "/admin/website", icon: Globe, access: "website" },
];

export const instant = false;

export default async function OverviewPage() {
  const user = await requireUser("any");
  const seesMoney = can(user, "money");
  const seesOrders = can(user, "orders");
  const [work, money] = await Promise.all([workOverview(user), seesMoney ? moneyOverview() : null]);

  const todo = [
    { n: work.status.new, text: (n: number) => `${plural(n, "new order")} to confirm`, href: "/admin/orders?status=new", icon: ShoppingBag },
    { n: work.toAnswer, text: (n: number) => `${plural(n, "cancellation or return", "cancellations or returns")} to answer`, href: "/admin/orders/requests?status=new", icon: Undo2 },
    { n: work.refunds, text: (n: number) => `${plural(n, "refund")} to send`, href: "/admin/orders/requests?status=refund", icon: Banknote },
    { n: work.status.confirmed, text: (n: number) => `${plural(n, "order")} to pack`, href: "/admin/orders?status=confirmed", icon: Package },
    { n: work.status.packed, text: (n: number) => `${plural(n, "order")} to ship`, href: "/admin/orders?status=packed", icon: Package },
    { n: work.shippedLong, text: (n: number) => `${plural(n, "order")} shipped over a week ago: check delivery`, href: "/admin/orders?status=shipped", icon: TriangleAlert },
    { n: work.newEnquiries, text: (n: number) => `${plural(n, "message")} to answer`, href: "/admin/enquiries?status=new", icon: MessageCircle },
    { n: work.low, text: (n: number) => `${plural(n, "product")} running low`, href: "/admin/stock?view=low", icon: TriangleAlert },
    { n: work.unpriced, text: (n: number) => `${plural(n, "product")} in stock without a price`, href: "/admin/products?view=unpriced", icon: Banknote },
    { n: work.noPhoto, text: (n: number) => `${plural(n, "product")} without a photo`, href: "/admin/products", icon: Package },
  ].filter((t) => t.n > 0);

  const percent = (part: number, whole: number) => (whole > 0 ? Math.min(100, (part / whole) * 100) : null);
  const rings: Ring[] = [
    ...(seesOrders
      ? ([
          { label: "Payments collected", detail: `${formatPrice(work.month.paid)} of ${formatPrice(work.month.total)}`, percent: percent(work.month.paid, work.month.total), color: "chart-1" },
          { label: "Orders delivered", detail: `${work.month.delivered} of ${work.month.orders}`, percent: percent(work.month.delivered, work.month.orders), color: "chart-2" },
        ] as Ring[])
      : []),
    ...(can(user, "stock") ? ([{ label: "Products available", detail: `${work.inShop - work.soldOut} of ${work.inShop} in the shop`, percent: percent(work.inShop - work.soldOut, work.inShop), color: "chart-3" }] as Ring[]) : []),
  ];
  const quick = QUICK.filter((a) => can(user, a.access));
  const tiles = [
    ...(money
      ? [
          <Kpi key="sales" icon={ChartNoAxesColumn} label="Sales this month" value={formatPrice(money.sales.sales)} delta={deltaOf(money.sales.sales, money.salesBefore.sales)} detail={`${plural(money.sales.orders, "order")} since ${money.since}`} href="/admin/money" />,
          <Kpi key="received" icon={Wallet} label="Money received" value={formatPrice(money.received.net)} detail={money.spent ? `${formatPrice(money.spent)} spent` : "This month"} href="/admin/money/payments" />,
        ]
      : []),
    ...(seesOrders
      ? [
          <Kpi key="process" icon={ShoppingBag} label="Orders to process" value={String(work.toProcess)} detail={work.status.new ? `${work.status.new} new` : "None new"} href="/admin/orders?status=open" />,
          <Kpi key="owed" icon={Banknote} label="Payment pending" value={formatPrice(work.owed.amount)} detail={`From ${plural(work.owed.orders, "order")}`} href="/admin/orders?payment=due" />,
        ]
      : []),
    ...(can(user, "stock") ? [<Kpi key="stock" icon={TriangleAlert} label="Low stock" value={String(work.low)} detail={`${work.soldOut} sold out`} href="/admin/stock?view=low" />] : []),
    ...(can(user, "enquiries") ? [<Kpi key="enquiries" icon={MessageCircle} label="New messages" value={String(work.newEnquiries)} detail="From the website" href="/admin/enquiries?status=new" />] : []),
  ];

  return (
    <Page>
      <Greeting name={user.name}>
        {seesOrders ? (
          <Link href="/admin/orders/new" className={buttonClass()}>
            <Plus size={16} /> New order
          </Link>
        ) : null}
      </Greeting>
      {tiles.length ? <KpiStrip count={tiles.length}>{tiles}</KpiStrip> : null}

      <div className="grid items-start gap-4 lg:grid-cols-12 [&>*]:min-w-0">
        <div className="grid gap-4 lg:col-span-8">
          {money ? (
            <Card>
              <CardHead title="Sales this month" detail="Running total by day, compared with last month" href="/admin/money" hrefLabel="Reports" />
              <div className="px-4 pb-4 sm:px-5">
                <TimeChart
                  title="Sales this month and last month"
                  kind="line"
                  labels={money.chart.labels}
                  tickLabels={money.chart.ticks}
                  series={[
                    { key: "now", label: "This month", color: "chart-1", values: money.chart.now },
                    { key: "before", label: "Last month", color: "muted", values: money.chart.before },
                  ]}
                />
              </div>
            </Card>
          ) : null}
          {seesOrders ? (
            <Card className="overflow-hidden">
              <CardHead title="Latest orders" href="/admin/orders" />
              {work.recent.length ? (
                <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
                  {work.recent.map((o) => (
                    <li key={o._id} className="relative flex items-center gap-3 px-4 py-2.5 hover:bg-band sm:px-5">
                      <Thumb src={o.items[0]?.image} size={40} />
                      <div className="min-w-0 flex-1">
                        <Link href={`/admin/orders/${o._id}`} className="block truncate text-sm font-medium text-ink after:absolute after:inset-0">
                          {o.customer.name}
                        </Link>
                        <p className="m-0 truncate text-xs text-muted">
                          {o.number} · {labelOf(CHANNELS, o.channel)} · {formatDateTime(o.placedAt)}
                        </p>
                      </div>
                      <span className="hidden gap-1.5 sm:flex">
                        <PaymentPill order={o} />
                        <OrderPill status={o.status} />
                      </span>
                      <span className="grid justify-items-end gap-1 text-right">
                        <span className="text-sm font-semibold tabular-nums">{formatPrice(o.total)}</span>
                        <span className="sm:hidden">
                          <OrderPill status={o.status} />
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon={ShoppingBag} title="No orders yet" detail="Website orders appear here by themselves." />
              )}
            </Card>
          ) : null}
        </div>

        <div className="grid gap-4 lg:col-span-4">
          <Card className="overflow-hidden">
            <CardHead title="To do" />
            {todo.length ? (
              <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
                {todo.map((t) => (
                  <li key={t.href + t.text(1)}>
                    <Link href={t.href} className="flex items-center gap-3 px-4 py-3 text-sm text-ink hover:bg-band sm:px-5">
                      <t.icon size={16} className="shrink-0 text-accent" /> {t.text(t.n)}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 flex items-center gap-2 px-4 pb-5 text-sm text-muted sm:px-5">
                <CircleCheck size={16} className="text-success" /> Nothing waiting. You&apos;re all caught up.
              </p>
            )}
          </Card>
          {rings.length > 1 ? (
            <Card>
              <CardHead title="Progress" detail={seesOrders ? "Orders from the last 30 days" : undefined} />
              <div className="px-4 pb-5 sm:px-5">
                <Rings rings={rings} />
              </div>
            </Card>
          ) : null}
          {quick.length ? (
            <Card className="overflow-hidden">
              <CardHead title="Quick actions" />
              <div className="grid grid-cols-2 gap-px border-t border-line bg-line">
                {quick.map((a) => (
                  <Link key={a.href} href={a.href} className="flex flex-col gap-2 bg-card px-4 py-3.5 last:odd:col-span-2 hover:bg-band">
                    <span className="grid size-8 place-items-center rounded-lg bg-accent-soft text-accent-deep">
                      <a.icon size={16} />
                    </span>
                    <span>
                      <span className="block text-[13px] font-medium text-ink">{a.title}</span>
                      <span className="block text-xs leading-4 text-muted">{a.detail}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </Page>
  );
}
