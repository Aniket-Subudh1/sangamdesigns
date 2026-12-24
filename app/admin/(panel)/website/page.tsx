import type { Metadata } from "next";
import { HomeEditor, type PickInfo } from "@/components/admin/HomeEditor";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { getHomeSettings } from "@/lib/server/settings";

export const metadata: Metadata = { title: "Website" };

export const instant = false;

export default async function WebsitePage() {
  await requireUser("website");
  const home = await getHomeSettings();
  const { products } = await collections();
  const slugs = [home.hero.featureSlug, ...home.film.pieces.map((p) => p.slug), ...home.studio.picks.map((p) => p.slug)];
  const docs = await products.find({ slug: { $in: slugs } }).toArray();
  const picks: Record<string, PickInfo> = Object.fromEntries(docs.map((p) => [p.slug, { name: p.name, sku: p.skus[0] ?? "", image: p.images[0] ?? null, photos: p.images.length, hidden: p.hidden }]));
  return <HomeEditor key={JSON.stringify(home)} initial={home} picks={picks} />;
}
