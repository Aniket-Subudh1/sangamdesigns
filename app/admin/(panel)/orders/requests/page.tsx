import { Undo2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AreaTabs, Pager, SearchFilter, SelectFilter, TabFilter } from "@/components/admin/Filters";
import { ORDER_TABS } from "@/components/admin/tabs";
import { Card, Empty, Page, PageHead, Pill, Thumb } from "@/components/admin/ui";
import { labelOf, REQUEST_STATUSES, WANTS } from "@/lib/admin/types";
import { formatDateTime } from "@/lib/dates";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { countTabs, readPage } from "@/lib/server/lists";
import { REQUEST_TABS, requestFilter, requestSummary, requestTab } from "@/lib/server/request-list";

export const metadata: Metadata = { title: "Cancellations and returns" };

const SIZE = 30;

export const instant = false;

export default async function RequestsPage({ searchParams }: PageProps<"/admin/orders/requests">) {
  await requireUser("orders");
  const params = await searchParams;
  const { requests } = await collections();
  const base = requestFilter(params);
  const tab = requestTab(params);
  const counting = countTabs(requests, base, REQUEST_TABS);
  const { rows, total, page, pages } = await readPage(
    params.page,
    SIZE,
    counting.then((n) => n[REQUEST_TABS.indexOf(tab)]),
    (skip) =>
      requests
        .find({ $and: [base, tab.filter] })
        /* The longest wait comes first while it's open; the latest first once it's closed. */
        .sort(tab.key === "done" || tab.key === "declined" ? { updatedAt: -1, _id: -1 } : { createdAt: 1, _id: 1 })
        .skip(skip)
        .limit(SIZE)
        .toArray(),
  );
  const counts = await counting;
  const filtered = Object.keys(base).length > 0 || tab.key !== "";

  return (
    <Page>
      <PageHead title="Orders" detail="What customers want to cancel or send back, and the money still to return" />
      <AreaTabs tabs={ORDER_TABS} />
      <Card className="overflow-hidden">
        <div className="grid gap-3 p-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <SearchFilter placeholder="Order, name, phone or item" />
            <SelectFilter name="kind" label="All requests" options={[{ key: "cancel", label: "Cancellations" }, { key: "return", label: "Returns" }]} />
          </div>
          <TabFilter name="status" tabs={REQUEST_TABS.map((t, i) => ({ key: t.key, label: t.label, count: counts[i] }))} />
        </div>
        {rows.length ? (
          <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
            {rows.map((r) => {
              const status = REQUEST_STATUSES.find((s) => s.key === r.status);
              return (
                <li key={r._id} className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors hover:bg-band sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-5">
                  <Thumb src={r.items[0]?.image} size={40} />
                  <div className="min-w-0">
                    <Link href={`/admin/orders/${r.orderId}`} className="flex gap-1 text-sm font-medium text-ink after:absolute after:inset-0">
                      <span className="truncate">{r.customer.name}</span> <span className="shrink-0 font-normal text-muted">· {r.orderNumber}</span>
                    </Link>
                    <p className="m-0 truncate text-[13px] text-steel">{requestSummary(r)}</p>
                    <p className="m-0 text-xs text-muted">{formatDateTime(r.createdAt)}{r.open ? ` · would like ${labelOf(WANTS, r.wants).toLowerCase()}` : ""}</p>
                  </div>
                  <span className="max-sm:col-start-2"><Pill tone={status?.tone}>{status?.label}</Pill></span>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty icon={Undo2} title={filtered ? "Nothing here" : "Nothing waiting"} detail={filtered ? "Try another tab or a different search." : "When a customer asks to cancel or return something, it shows here."} />
        )}
        <Pager page={page} pages={pages} total={total} noun="requests" />
      </Card>
    </Page>
  );
}
