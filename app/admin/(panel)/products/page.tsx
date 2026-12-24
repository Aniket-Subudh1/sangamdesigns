import { Plus } from "lucide-react";
import type { Filter } from "mongodb";
import type { Metadata } from "next";
import Link from "next/link";
import { AreaTabs, Pager, SearchFilter, SelectFilter, TabFilter } from "@/components/admin/Filters";
import { ProductTable, type ProductRow } from "@/components/admin/ProductTable";
import { PRODUCT_TABS } from "@/components/admin/tabs";
import { buttonClass, Card, Page, PageHead, plural } from "@/components/admin/ui";
import { can } from "@/lib/admin/types";
import { requireUser } from "@/lib/server/auth";
import { LOW_STOCK } from "@/lib/server/badges";
import { collections } from "@/lib/server/db";
import type { ProductDoc } from "@/lib/server/docs";
import { categoryOptions, countTabs, param, readPage } from "@/lib/server/lists";
import { contains } from "@/lib/server/search";

export const metadata: Metadata = { title: "Products" };

const SIZE = 50;
const VIEWS: { key: string; label: string; filter: Filter<ProductDoc> }[] = [
  { key: "", label: "All", filter: {} },
  { key: "live", label: "In the shop", filter: { hidden: { $ne: true }, stock: { $gt: 0 } } },
  { key: "sold", label: "Sold out", filter: { hidden: { $ne: true }, stock: 0 } },
  { key: "low", label: "Low stock", filter: LOW_STOCK },
  { key: "unpriced", label: "No price", filter: { price: null } },
  { key: "featured", label: "Favourites", filter: { featured: true } },
  { key: "hidden", label: "Hidden", filter: { hidden: true } },
];
const SORTS = {
  name: { name: 1 },
  "price-low": { price: 1 },
  "price-high": { price: -1 },
  stock: { stock: 1 },
  recent: { updatedAt: -1 },
} as const;

export const instant = false;

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  const user = await requireUser("products");
  const params = await searchParams;
  const { products } = await collections();
  const q = param(params.q);
  const categories = await categoryOptions();

  /* Picking a main category includes everything inside it. */
  const chosen = categories.findIndex((c) => c.key === param(params.category));
  const inside = chosen < 0 ? [] : [categories[chosen].key];
  if (chosen >= 0 && !categories[chosen].indent) for (let i = chosen + 1; categories[i]?.indent; i++) inside.push(categories[i].key);

  const base: Filter<ProductDoc> = { ...(q && { $or: [{ name: contains(q) }, { skus: contains(q) }] }), ...(inside.length && { category: { $in: inside } }) };
  const view = VIEWS.find((v) => v.key === param(params.view)) ?? VIEWS[0];
  const filter = { $and: [base, view.filter] };
  const sort = SORTS[param(params.sort) as keyof typeof SORTS] ?? { sort: 1 };
  const counting = countTabs(products, base, VIEWS);
  const { rows: docs, total, page, pages } = await readPage(
    params.page,
    SIZE,
    counting.then((n) => n[VIEWS.indexOf(view)]),
    (skip) =>
      products
        .find(filter)
        .sort({ ...sort, _id: 1 })
        .skip(skip)
        .limit(SIZE)
        .toArray(),
  );
  const counts = await counting;
  const names = new Map(categories.map((c) => [c.key, c.label]));
  const rows = docs.map((p): ProductRow => ({
    id: p._id,
    slug: p.slug,
    name: p.name,
    sku: p.skus.join(", "),
    category: names.get(p.category) ?? p.category,
    price: p.price,
    stock: p.stock,
    lowStockAt: p.lowStockAt,
    hidden: p.hidden,
    featured: p.featured,
    image: p.images[0] ?? null,
    ...(can(user, "money") && { cost: p.cost }),
  }));

  return (
    <Page>
      <PageHead title="Products" detail={`${plural(counts[0], "product")}${q || inside.length ? " match" : ""}`}>
        <Link href="/admin/products/new" className={buttonClass()}>
          <Plus size={16} /> Add product
        </Link>
      </PageHead>
      <AreaTabs tabs={PRODUCT_TABS} />
      <Card className="overflow-hidden">
        <div className="grid gap-3 p-4 sm:px-5">
          <div className="flex flex-wrap gap-2">
            <SearchFilter placeholder="Name or item code" />
            <SelectFilter name="category" label="All categories" options={categories} />
            <SelectFilter
              name="sort"
              label="Shop order"
              options={[
                { key: "recent", label: "Recently changed" },
                { key: "name", label: "Name" },
                { key: "price-low", label: "Price: low first" },
                { key: "price-high", label: "Price: high first" },
                { key: "stock", label: "Stock: low first" },
              ]}
            />
          </div>
          <TabFilter name="view" tabs={VIEWS.map((v, i) => ({ key: v.key, label: v.label, count: counts[i] }))} />
        </div>
        <ProductTable key={`${view.key}-${page}-${q}-${param(params.category)}`} rows={rows} categories={categories} showCost={can(user, "money")} />
        <Pager page={page} pages={pages} total={total} noun="products" />
      </Card>
    </Page>
  );
}
