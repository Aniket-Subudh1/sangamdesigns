import type { MetadataRoute } from "next";
import { getCategories, getProductSlugs } from "@/lib/data";
import { SITE_URL } from "@/lib/site-url";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, slugs] = await Promise.all([getCategories(), getProductSlugs()]);
  return ["", "/shop", "/gallery", "/zero-waste", "/about", "/contact", "/returns", "/order", ...categories.map((c) => `/shop/${c.slug}`), ...slugs.map((slug) => `/product/${slug}`)].map((path) => ({ url: `${SITE_URL}${path}` }));
}
