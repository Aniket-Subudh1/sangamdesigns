import { ChartNoAxesColumn, PiggyBank, Receipt, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { BarList, TimeChart } from "@/components/admin/charts";
import { AreaTabs } from "@/components/admin/Filters";
import { MONEY_TABS, PeriodFilter } from "@/components/admin/PeriodFilter";
import { Card, CardHead, deltaOf, Kpi, KpiStrip, Line, Page, PageHead, plural } from "@/components/admin/ui";
import { can, CHANNELS, EXPENSE_CATEGORIES, labelOf } from "@/lib/admin/types";
import { formatDay, formatMonth } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { requireUser } from "@/lib/server/auth";
import { unusedCredit } from "@/lib/server/credits";
import { periodBefore, PERIODS, readPeriod } from "@/lib/server/periods";
import { categoryOptions } from "@/lib/server/lists";
import { cashSeries, expensesIn, moneyIn, salesByDay, salesIn, salesReport, summarise, within } from "@/lib/server/reports";

export const metadata: Metadata = { title: "Money" };

export const instant = false;

export default async function MoneyPage({ searchParams }: PageProps<"/admin/money">) {
  const user = await requireUser("money");
  const period = readPeriod(await searchParams);
  const earlier = periodBefore(period);
  const [rows, categories, received, receivedBefore, spent, spentBefore, cash, credit] = await Promise.all([
    /* The earlier period ends the day before this one starts, so both are read together. */
    salesIn({ from: earlier.from, to: period.to }),
    categoryOptions(),
    moneyIn(period),
    moneyIn(earlier),
    expensesIn(period),
    expensesIn(earlier),
    cashSeries(period),
    unusedCredit(),
  ]);
  const sold = within(rows, period);
  const report = salesReport(sold, new Map(categories.map((c) => [c.key, c.label])));
  const before = summarise(within(rows, earlier));
  const sales = salesByDay(sold, period);
  const name = sales.unit === "day" ? formatDay : formatMonth;
  const labels = sales.points.map((p) => name(p.key));
  const ticks = sales.unit === "day" ? sales.points.map((p) => (labels.length > 31 ? formatDay(p.key) : String(Number(p.key.slice(8))))) : labels;
  const left = received.net - spent.total;
  const empty = <p className="m-0 pb-1 text-sm text-muted">Nothing in this period.</p>;
  const { margin } = report;

  return (
    <Page>
      <PageHead title="Money" detail={period.text}>
        <PeriodFilter periods={PERIODS} current={period.key} />
      </PageHead>
      <AreaTabs tabs={MONEY_TABS} />
      <KpiStrip count={4}>
        <Kpi icon={ChartNoAxesColumn} label="Sales" value={formatPrice(report.sales)} delta={deltaOf(report.sales, before.sales)} detail={`${plural(report.orders, "order")} placed`} href="/admin/orders" />
        <Kpi icon={Wallet} label="Money received" value={formatPrice(received.net)} delta={deltaOf(received.net, receivedBefore.net)} detail={received.refunded ? `After ${formatPrice(received.refunded)} refunded` : "Payments that came in"} href="/admin/money/payments" />
        <Kpi icon={Receipt} label="Expenses" value={formatPrice(spent.total)} delta={deltaOf(spent.total, spentBefore.total, false)} detail="Money that went out" href="/admin/money/expenses" />
        <Kpi icon={PiggyBank} label={left < 0 ? "Short by" : "Left over"} value={formatPrice(Math.abs(left))} detail="Received minus expenses" />
      </KpiStrip>

      <div className="grid items-start gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card className="lg:col-span-2">
          <CardHead title="Sales" detail={`Order totals by ${sales.unit}. Cancelled and returned orders are left out.`} />
          <div className="px-4 pb-4 sm:px-5">
            <TimeChart title="Sales" kind="column" labels={labels} tickLabels={ticks} series={[{ key: "sales", label: "Sales", color: "chart-1", values: sales.points.map((p) => p.value) }]} />
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHead title="Money in and out" detail="Payments received beside expenses" />
          <div className="px-4 pb-4 sm:px-5">
            <TimeChart
              title="Money received and expenses"
              kind="column"
              labels={labels}
              tickLabels={ticks}
              series={[
                { key: "in", label: "Received", color: "chart-1", values: cash.received },
                { key: "out", label: "Expenses", color: "chart-2", values: cash.spent },
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardHead title="By category" />
          <div className="px-4 pb-5 sm:px-5">{report.categories.length ? <BarList rows={report.categories.map((c) => ({ ...c, detail: plural(c.count, "piece") }))} /> : empty}</div>
        </Card>
        <Card>
          <CardHead title="By sales channel" />
          <div className="px-4 pb-5 sm:px-5">{report.channels.length ? <BarList rows={report.channels.map((c) => ({ ...c, label: labelOf(CHANNELS, c.key), detail: plural(c.count, "order") }))} /> : empty}</div>
        </Card>
        <Card>
          <CardHead title="Best sellers" />
          <div className="px-4 pb-5 sm:px-5">
            {report.pieces.length ? <BarList rows={report.pieces.map((p) => ({ ...p, detail: `${p.count} sold`, href: can(user, "products") && !p.key.startsWith("custom:") ? `/admin/products/${p.key}` : undefined }))} /> : empty}
          </div>
        </Card>
        <div className="grid gap-4">
          <Card>
            <CardHead title="Expenses by type" />
            <div className="px-4 pb-5 sm:px-5">{spent.byCategory.length ? <BarList color="chart-2" rows={spent.byCategory.map((c) => ({ key: c.key, label: labelOf(EXPENSE_CATEGORIES, c.key), value: c.value }))} /> : empty}</div>
          </Card>
          <Card>
            <CardHead title="Profit on pieces sold" detail="Price minus making cost, for pieces with a cost filled in. Before discounts and shipping." />
            <div className="grid gap-1.5 px-4 pb-5 sm:px-5">
              {margin.sold ? (
                <>
                  <Line label="Sold for">{formatPrice(margin.sold)}</Line>
                  <Line label="Cost to make">−{formatPrice(margin.cost)}</Line>
                  <Line label="Profit" strong>
                    {formatPrice(margin.profit)} ({Math.round((margin.profit / margin.sold) * 100)}%)
                  </Line>
                </>
              ) : (
                <p className="m-0 text-sm text-muted">Add what each piece cost to make on its product page to see this.</p>
              )}
              {margin.withoutCost ? <p className="m-0 mt-2 text-xs text-muted">{plural(margin.withoutCost, "piece")} sold without a cost filled in, so not counted here.</p> : null}
            </div>
          </Card>
          {credit.amount ? (
            <Card>
              <CardHead title="Store credit not spent yet" detail="Given for returns, and still owed to customers. Not part of money received." />
              <div className="px-4 pb-5 sm:px-5">
                <Line label={plural(credit.codes, "code")} strong>
                  {formatPrice(credit.amount)}
                </Line>
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </Page>
  );
}
