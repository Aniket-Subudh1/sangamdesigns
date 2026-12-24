import type { Metadata } from "next";
import { CategoryManager, type CategoryRow } from "@/components/admin/CategoryManager";
import { Page } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";

export const metadata: Metadata = { title: "Categories" };

export const instant = false;

export default async function CategoriesPage() {
  await requireUser("products");
  const { categories, products } = await collections();
  const [docs, counts] = await Promise.all([
    categories.find().sort({ sort: 1 }).toArray(),
    products.aggregate<{ _id: string; n: number; image: string | null }>([{ $group: { _id: "$category", n: { $sum: 1 }, image: { $first: { $arrayElemAt: ["$images", 0] } } } }]).toArray(),
  ]);
  const byCategory = new Map(counts.map((c) => [c._id, c]));
  const rows = docs.map((c): CategoryRow => ({
    slug: c._id,
    name: c.name,
    parent: c.parent ?? null,
    tagline: c.tagline,
    description: c.description,
    image: c.image ?? null,
    fallbackImage: byCategory.get(c._id)?.image ?? null,
    sizes: c.sizes ?? [],
    products: byCategory.get(c._id)?.n ?? 0,
  }));
  return (
    <Page>
      <CategoryManager
        /* Starts again from the saved list whenever it changes. */
        key={JSON.stringify(rows)}
        rows={rows}
      />
    </Page>
  );
}
