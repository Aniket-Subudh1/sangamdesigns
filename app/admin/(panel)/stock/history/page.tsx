import { History } from "lucide-react";
import type { Filter } from "mongodb";
import type { Metadata } from "next";
import Link from "next/link";
import { AreaTabs, Pager, SelectFilter } from "@/components/admin/Filters";
import { Card, cn, Empty, Page, PageHead } from "@/components/admin/ui";
import { can, STOCK_REASON_LABELS, type StockReason } from "@/lib/admin/types";
import { formatDateTime } from "@/lib/dates";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import type { StockMoveDoc } from "@/lib/server/docs";
import { paging, param } from "@/lib/server/lists";

export const metadata: Metadata = { title: "Stock history" };

const SIZE = 50;

export const instant = false;

export default async function StockHistoryPage({ searchParams }: PageProps<"/admin/stock/history">) {
  const user = await requireUser("stock");
  const params = await searchParams;
  const { stockMoves, products } = await collections();
  const productId = param(params.product);
  const reason = param(params.reason);
  const filter: Filter<StockMoveDoc> = { ...(productId && { productId }), ...(reason in STOCK_REASON_LABELS && { reason: reason as StockReason }) };
  const [total, product] = await Promise.all([stockMoves.countDocuments(filter), productId ? products.findOne({ _id: productId }) : null]);
  const { page, pages, skip } = paging(params.page, total, SIZE);
  const moves = await stockMoves.find(filter).sort({ at: -1, _id: -1 }).skip(skip).limit(SIZE).toArray();

  return (
    <Page>
      <PageHead title={product ? `Stock history: ${product.name}` : "Stock history"} detail={product ? `${product.stock} in stock now` : "Every change to stock, and who made it"} back={product ? { href: "/admin/stock/history", label: "All history" } : undefined} />
      <AreaTabs
        tabs={[
          { href: "/admin/stock", label: "Pieces" },
          { href: "/admin/stock/history", label: "History" },
        ]}
      />
      <Card className="overflow-hidden">
        <div className="flex p-4 sm:px-5">
          <SelectFilter name="reason" label="Every reason" options={Object.entries(STOCK_REASON_LABELS).map(([key, label]) => ({ key, label }))} />
        </div>
        {moves.length ? (
          <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
            {moves.map((m) => (
              <li key={m._id} className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5">
                <span className={cn("grid h-8 min-w-11 place-items-center rounded-lg px-2 text-sm font-semibold tabular-nums", m.delta > 0 ? "bg-success-tint text-success" : "bg-danger-tint text-danger")}>{m.delta > 0 ? `+${m.delta}` : `−${-m.delta}`}</span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-sm text-ink">{m.productName}</p>
                  <p className="m-0 truncate text-xs text-muted">
                    {m.sku} · {STOCK_REASON_LABELS[m.reason]}
                    {m.orderNumber ? <> · {can(user, "orders") ? <Link href={`/admin/orders/${m.orderId}`} className="text-accent hover:underline">{m.orderNumber}</Link> : m.orderNumber}</> : null}
                    {m.note ? ` · ${m.note}` : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right text-xs text-muted">
                  <p className="m-0 text-ink tabular-nums">{m.after} left</p>
                  <p className="m-0">
                    {formatDateTime(m.at)} · {m.by}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={History} title="No stock changes yet" />
        )}
        <Pager page={page} pages={pages} total={total} noun="changes" />
      </Card>
    </Page>
  );
}
