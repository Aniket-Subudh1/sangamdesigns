import type { Metadata } from "next";
import { HomeEditor, type PickInfo } from "@/components/admin/HomeEditor";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import type { ProductDoc } from "@/lib/server/docs";
import { getHomeSettings } from "@/lib/server/settings";

export const metadata: Metadata = { title: "Website" };

export const instant = false;

export default async function WebsitePage() {
  await requireUser("website");
  const { products } = await collections();
  /* Which pieces are picked isn't known yet, so a few details of every piece are read at the same time. */
  const [home, all] = await Promise.all([
    getHomeSettings(),
    products.find().project<Pick<ProductDoc, "slug" | "name" | "skus" | "images" | "hidden">>({ _id: 0, slug: 1, name: 1, skus: 1, images: 1, hidden: 1 }).toArray(),
  ]);
  const slugs = new Set([home.hero.featureSlug, ...home.film.pieces.map((p) => p.slug), ...home.studio.picks.map((p) => p.slug)]);
  const docs = all.filter((p) => slugs.has(p.slug));
  const picks: Record<string, PickInfo> = Object.fromEntries(docs.map((p) => [p.slug, { name: p.name, sku: p.skus[0] ?? "", image: p.images[0] ?? null, photos: p.images.length, hidden: p.hidden }]));
  return <HomeEditor key={JSON.stringify(home)} initial={home} picks={picks} />;
}
