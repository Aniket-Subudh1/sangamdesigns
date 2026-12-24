import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { categories as seedCategories } from "@/data/categories";
import { galleryExtras } from "@/data/gallery";
import { home as defaultHome } from "@/data/home";
import { products as seedProducts } from "@/data/products";
import { site as defaultSite } from "@/data/site";
import type { SeedProduct } from "@/data/build";
import type { Category, GalleryImage, HomeContent, Product, SiteContent } from "@/lib/types";
import { collections, isDbConfigured } from "./db";
import type { ProductDoc } from "./docs";
import { readPhotoMap, swapPhotos } from "./photos";

/*
 * Cached storefront reads. Actions call publish("catalog") or
 * publish("site") after a change, so edits show straight away; the hourly
 * refresh is only a safety net for changes made outside the admin panel.
 */

/** The imported descriptions mention stock. Leaves those lines out once they stop being true. */
function currentDescription(p: ProductDoc) {
  if (p.descriptionSource === "admin") return p.description;
  let text = p.description;
  if (p.stock > 1) text = text.replace("A single, one-of-a-kind piece.", "");
  if (p.stock > 0) text = text.replace("This piece has found its home — ask us about making a similar one for you.", "");
  return text.trim();
}

/** Copies only the public fields: cost and private notes never leave here. */
function toPublic(p: ProductDoc): SeedProduct {
  return {
    slug: p.slug,
    skus: p.skus,
    name: p.name,
    category: p.category,
    patterns: p.patterns,
    description: currentDescription(p),
    descriptionSource: p.descriptionSource === "admin" ? "instagram" : p.descriptionSource,
    price: p.price,
    status: p.stock > 0 ? "available" : "sold",
    stock: p.stock,
    dimensionsIn: p.dimensionsIn,
    sizeLabel: p.sizeLabel,
    setComposition: p.setComposition,
    sizes: p.sizes,
    colors: p.colors,
    variantGroup: p.variantGroup,
    variantLabel: p.variantLabel,
    images: p.images,
    featured: p.featured,
  };
}

function withCategoryNames(products: SeedProduct[], categories: Category[]): Product[] {
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  return products.map((p) => {
    const category = bySlug.get(p.category);
    return { ...p, categoryName: category?.name ?? p.category, rootCategory: category?.parent ?? p.category };
  });
}

async function loadPhotoMap() {
  "use cache";
  cacheLife("hours");
  cacheTag("site");
  return readPhotoMap();
}

/** For photos named in code: gives their current address. */
export async function withPhotos<T>(value: T): Promise<T> {
  return swapPhotos(value, await loadPhotoMap());
}

export async function loadCatalog(): Promise<{ products: Product[]; categories: Category[]; gallery: GalleryImage[] }> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  if (!isDbConfigured()) {
    return { products: withCategoryNames(seedProducts, seedCategories), categories: seedCategories, gallery: galleryExtras };
  }
  const c = await collections();
  const [products, categoryDocs, gallery] = await Promise.all([
    c.products.find({ hidden: { $ne: true } }).sort({ sort: 1, _id: 1 }).toArray(),
    c.categories.find().sort({ sort: 1, _id: 1 }).toArray(),
    c.gallery.find().sort({ sort: 1, _id: 1 }).toArray(),
  ]);
  const categories = categoryDocs.map(({ _id, sort: _sort, ...rest }): Category => {
    void _sort;
    return { ...rest, slug: _id };
  });
  return {
    products: withCategoryNames(products.map(toPublic), categories),
    categories,
    gallery: gallery.map((g) => ({ id: g._id, src: g.src, alt: g.alt, tag: g.tag })),
  };
}

export async function loadSite(): Promise<SiteContent> {
  "use cache";
  cacheLife("hours");
  cacheTag("site");
  if (!isDbConfigured()) return defaultSite;
  const doc = await (await collections()).settings.findOne({ _id: "site" });
  return { ...defaultSite, ...(doc?.value as Partial<SiteContent> | undefined) };
}

export async function loadHome(): Promise<HomeContent> {
  "use cache";
  cacheLife("hours");
  cacheTag("site");
  if (!isDbConfigured()) return defaultHome;
  const doc = await (await collections()).settings.findOne({ _id: "home" });
  const saved = (doc?.value ?? {}) as Partial<HomeContent>;
  return withPhotos({ ...defaultHome, ...saved, sections: { ...defaultHome.sections, ...saved.sections } });
}
