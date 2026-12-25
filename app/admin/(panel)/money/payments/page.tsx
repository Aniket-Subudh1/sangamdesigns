import { Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AreaTabs, Pager, SelectFilter } from "@/components/admin/Filters";
import { MONEY_TABS, PeriodFilter } from "@/components/admin/PeriodFilter";
import { Card, Empty, Page, PageHead } from "@/components/admin/ui";
import { can, CREDIT, paidByLabel, PAYMENT_METHODS } from "@/lib/admin/types";
import { addDays, formatDate, istStart } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import type { Payment } from "@/lib/server/docs";
import { param, readPage } from "@/lib/server/lists";
import { PERIODS, readPeriod } from "@/lib/server/periods";

export const metadata: Metadata = { title: "Payments" };

const SIZE = 50;
type Row = { _id: string; number: string; name: string; payment: Payment };

export const instant = false;

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/money/payments">) {
  const user = await requireUser("money");
  const params = await searchParams;
  const period = readPeriod(params);
  const method = PAYMENT_METHODS.find((m) => m.key === param(params.method))?.key;
  const { orders } = await collections();
  const inPeriod = { "payments.at": { $gte: istStart(period.from), $lt: istStart(addDays(period.to, 1)) } };
  /* Store credit isn't money, so it's left out here as in the reports. */
  const pipeline = [{ $match: inPeriod }, { $unwind: "$payments" }, { $match: { ...inPeriod, "payments.method": method ?? { $ne: CREDIT } } }];
  const adding = orders.aggregate<{ n: number; amount: number }>([...pipeline, { $group: { _id: null, n: { $sum: 1 }, amount: { $sum: "$payments.amount" } } }]).next();
  const { rows, total, page, pages } = await readPage(
    params.page,
    SIZE,
    adding.then((t) => t?.n ?? 0),
    (skip) =>
      orders
        .aggregate<Row>([...pipeline, { $sort: { "payments.at": -1, "payments.id": -1 } }, { $skip: skip }, { $limit: SIZE }, { $project: { number: 1, name: "$customer.name", payment: "$payments" } }])
        .toArray(),
  );
  const totals = await adding;
  const seesOrders = can(user, "orders");

  return (
    <Page>
      <PageHead title="Payments" detail={period.text}>
        <PeriodFilter periods={PERIODS} current={period.key} />
      </PageHead>
      <AreaTabs tabs={MONEY_TABS} />
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
          <SelectFilter name="method" label="Any method" options={PAYMENT_METHODS} />
          <p className="m-0 text-sm text-muted">
            Total <strong className="text-base font-semibold text-ink tabular-nums">{formatPrice(totals?.amount ?? 0)}</strong>
          </p>
        </div>
        {rows.length ? (
          <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
            {rows.map(({ _id, number, name, payment: p }) => (
              <li key={p.id} className="relative flex items-center gap-3 px-4 py-3 hover:bg-band sm:px-5">
                <div className="min-w-0 flex-1">
                  {seesOrders ? (
                    <Link href={`/admin/orders/${_id}`} className="block truncate text-sm font-medium text-ink after:absolute after:inset-0">
                      {name}
                    </Link>
                  ) : (
                    <span className="block truncate text-sm font-medium">{name}</span>
                  )}
                  <p className="m-0 truncate text-xs text-muted">
                    {number} · {paidByLabel(p.method)}
                    {p.reference ? ` · ${p.reference}` : ""}
                  </p>
                </div>
                <span className="text-xs text-muted">{formatDate(p.at)}</span>
                <span className={`w-24 text-right text-sm font-semibold tabular-nums ${p.amount < 0 ? "text-danger" : ""}`}>
                  {p.amount < 0 ? "−" : ""}
                  {formatPrice(Math.abs(p.amount))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={Wallet} title="No payments in this period" detail="Record payments on an order and they show here." />
        )}
        <Pager page={page} pages={pages} total={total} noun="payments" />
      </Card>
    </Page>
  );
}
