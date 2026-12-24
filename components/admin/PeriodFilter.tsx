import { DateFilter, SelectFilter } from "./Filters";

/** Dates for the money pages. The two date boxes appear only for "Choose dates". */
export function PeriodFilter({ periods, current }: { periods: { key: string; label: string }[]; current: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SelectFilter name="period" label={periods[0].label} options={periods.slice(1)} />
      {current === "custom" ? (
        <>
          <DateFilter name="from" label="From" />
          <DateFilter name="to" label="to" />
        </>
      ) : null}
    </div>
  );
}

export const MONEY_TABS = [
  { href: "/admin/money", label: "Reports" },
  { href: "/admin/money/payments", label: "Payments" },
  { href: "/admin/money/expenses", label: "Expenses" },
];
