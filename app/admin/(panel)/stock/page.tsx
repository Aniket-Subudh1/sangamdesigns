import type { Filter } from "mongodb";
import type { Metadata } from "next";
import { Boxes, PackageX, TriangleAlert } from "lucide-react";
import { AreaTabs, Pager, SearchFilter, SelectFilter, TabFilter } from "@/components/admin/Filters";
import { StockTable } from "@/components/admin/StockTable";
import { Card, Kpi, KpiStrip, Page, PageHead } from "@/components/admin/ui";
import { can } from "@/lib/admin/types";
import { formatPrice } from "@/lib/format";
import { requireUser } from "@/lib/server/auth";
import { LOW_STOCK } from "@/lib/server/badges";
import { collections } from "@/lib/server/db";
import type { ProductDoc } from "@/lib/server/docs";
import { categoryOptions, countTabs, param, readPage } from "@/lib/server/lists";
import { contains } from "@/lib/server/search";

export const metadata: Metadata = { title: "Stock" };

const SIZE = 50;
const VIEWS: { key: string; label: string; filter: Filter<ProductDoc> }[] = [
  { key: "", label: "All", filter: {} },
  { key: "low", label: "Low", filter: LOW_STOCK },
  { key: "out", label: "Sold out", filter: { stock: 0 } },
  { key: "in", label: "In stock", filter: { stock: { $gt: 0 } } },
];

export const instant = false;

export default async function StockPage({ searchParams }: PageProps<"/admin/stock">) {
  const user = await requireUser("stock");
  const params = await searchParams;
  const { products } = await collections();
  const q = param(params.q);
  const category = param(params.category);
  const base: Filter<ProductDoc> = { ...(q && { $or: [{ name: contains(q) }, { skus: contains(q) }] }), ...(category && { category }) };
  const view = VIEWS.find((v) => v.key === param(params.view)) ?? VIEWS[0];
  const counting = countTabs(products, base, VIEWS);
  const [categories, counts, [low], { rows: docs, total, page, pages }, totals] = await Promise.all([
    categoryOptions(),
    counting,
    countTabs(products, {}, [{ filter: LOW_STOCK }]),
    readPage(
      params.page,
      SIZE,
      counting.then((n) => n[VIEWS.indexOf(view)]),
      (skip) =>
        products
          .find({ $and: [base, view.filter] })
          .sort({ sort: 1, _id: 1 })
          .skip(skip)
          .limit(SIZE)
          .toArray(),
    ),
    products
      .aggregate<{ pieces: number; value: number; out: number }>([
        { $group: { _id: null, pieces: { $sum: "$stock" }, value: { $sum: { $multiply: ["$stock", { $ifNull: ["$price", 0] }] } }, out: { $sum: { $cond: [{ $eq: ["$stock", 0] }, 1, 0] } } } },
      ])
      .next(),
  ]);

  return (
    <Page>
      <PageHead title="Stock" detail="Add pieces you make and record ones that leave outside an order. Orders update stock by themselves." />
      <AreaTabs
        tabs={[
          { href: "/admin/stock", label: "Pieces" },
          { href: "/admin/stock/history", label: "History" },
        ]}
      />
      <KpiStrip count={3}>
        <Kpi icon={Boxes} label="Pieces in stock" value={(totals?.pieces ?? 0).toLocaleString("en-IN")} detail={can(user, "money") ? `Worth ${formatPrice(totals?.value ?? 0)} at shop prices` : undefined} />
        <Kpi icon={PackageX} label="Sold out" value={String(totals?.out ?? 0)} href="/admin/stock?view=out" detail="Products with none left" />
        <Kpi icon={TriangleAlert} label="Running low" value={String(low)} href="/admin/stock?view=low" detail="At or below your warning level" />
      </KpiStrip>
      <Card className="overflow-hidden">
        <div className="grid gap-3 p-4 sm:px-5">
          <div className="flex flex-wrap gap-2">
            <SearchFilter placeholder="Name or item code" />
            <SelectFilter name="category" label="All categories" options={categories} />
          </div>
          <TabFilter name="view" tabs={VIEWS.map((v, i) => ({ key: v.key, label: v.label, count: counts[i] }))} />
        </div>
        <StockTable rows={docs.map((p) => ({ id: p._id, name: p.name, sku: p.skus.join(", "), stock: p.stock, lowStockAt: p.lowStockAt, hidden: p.hidden, image: p.images[0] ?? null }))} />
        <Pager page={page} pages={pages} total={total} noun="products" />
      </Card>
    </Page>
  );
}
