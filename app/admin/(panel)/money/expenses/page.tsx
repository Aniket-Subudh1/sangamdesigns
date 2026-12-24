import type { Metadata } from "next";
import { ExpenseList } from "@/components/admin/ExpenseList";
import { AreaTabs, Pager, SelectFilter } from "@/components/admin/Filters";
import { MONEY_TABS, PeriodFilter } from "@/components/admin/PeriodFilter";
import { Card, Page, PageHead } from "@/components/admin/ui";
import { EXPENSE_CATEGORIES } from "@/lib/admin/types";
import { addDays, istDay, istStart } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { param, readPage } from "@/lib/server/lists";
import { PERIODS, readPeriod } from "@/lib/server/periods";

export const metadata: Metadata = { title: "Expenses" };

const SIZE = 50;

export const instant = false;

export default async function ExpensesPage({ searchParams }: PageProps<"/admin/money/expenses">) {
  await requireUser("money");
  const params = await searchParams;
  const period = readPeriod(params);
  const category = EXPENSE_CATEGORIES.find((c) => c.key === param(params.type))?.key;
  const { expenses } = await collections();
  const filter = { date: { $gte: istStart(period.from), $lt: istStart(addDays(period.to, 1)) }, ...(category && { category }) };
  const adding = expenses.aggregate<{ n: number; amount: number }>([{ $match: filter }, { $group: { _id: null, n: { $sum: 1 }, amount: { $sum: "$amount" } } }]).next();
  const { rows: docs, page, pages } = await readPage(
    params.page,
    SIZE,
    adding.then((t) => t?.n ?? 0),
    (skip) => expenses.find(filter).sort({ date: -1, createdAt: -1 }).skip(skip).limit(SIZE).toArray(),
  );
  const totals = await adding;

  return (
    <Page>
      <PageHead title="Expenses" detail={period.text}>
        <PeriodFilter periods={PERIODS} current={period.key} />
      </PageHead>
      <AreaTabs tabs={MONEY_TABS} />
      <Card className="overflow-hidden">
        <ExpenseList
          today={istDay(new Date())}
          startNew={param(params.new) === "1"}
          rows={docs.map((e) => ({ id: e._id, date: istDay(e.date), category: e.category, amount: e.amount, paidTo: e.paidTo, method: e.method, note: e.note, by: e.by }))}
          filter={<SelectFilter key="type" name="type" label="Every type" options={EXPENSE_CATEGORIES} />}
          total={formatPrice(totals?.amount ?? 0)}
        />
        <Pager page={page} pages={pages} total={totals?.n ?? 0} noun="expenses" />
      </Card>
    </Page>
  );
}
