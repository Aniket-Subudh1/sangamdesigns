import { cacheLife, cacheTag } from "next/cache";
import { loadCatalog, loadHome, loadSite, withPhotos } from "@/lib/server/catalog";
import type {
  Category,
  CategoryNode,
  GalleryImage,
  Product,
  ProductSummary,
} from "@/lib/types";

/*
 * Storefront data access. Reads the database through lib/server/catalog, which
 * falls back to the seed files in data/ until a database is configured.
 */

/** Slugs of a category and all its descendants. */
function categoryScope(categories: Category[], slug: string) {
  return [slug, ...categories.filter((c) => c.parent === slug).map((c) => c.slug)];
}

function firstImage(list: Product[]) {
  return list.find((p) => p.images.length)?.images[0] ?? null;
}

export function toSummary(p: Product): ProductSummary {
  return {
    slug: p.slug,
    skus: p.skus,
    name: p.name,
    category: p.category,
    categoryName: p.categoryName,
    price: p.price,
    status: p.status,
    stock: p.stock,
    colors: p.colors,
    patterns: p.patterns,
    image: p.images[0] ?? null,
    hoverImage: p.images[1] ?? null,
    rootCategory: p.rootCategory,
  };
}

/** Available first, then pieces with photos, then sold. */
function storefrontOrder(a: Product, b: Product) {
  const rank = (p: Product) =>
    (p.status === "sold" ? 2 : 0) + (p.images.length ? 0 : 1);
  return rank(a) - rank(b);
}

export { loadHome as getHome, loadSite as getSite, withPhotos };

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { categories } = await loadCatalog();
  return categories;
}

export async function getCategoryTree(): Promise<CategoryNode[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { categories, products } = await loadCatalog();
  return categories
    .filter((c) => !c.parent)
    .map((root) => {
      const scope = categoryScope(categories, root.slug);
      const scoped = products.filter((p) => scope.includes(p.category));
      return {
        ...root,
        children: categories.filter((c) => c.parent === root.slug),
        productCount: scoped.length,
        image: root.image ?? firstImage(scoped),
      };
    });
}

export async function getCategory(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { categories } = await loadCatalog();
  const category = categories.find((c) => c.slug === slug);
  if (!category) return null;
  const parent = category.parent
    ? (categories.find((c) => c.slug === category.parent) ?? null)
    : null;
  const children = categories.filter((c) => c.parent === slug);
  return { category, parent, children };
}

export async function getProducts(opts: { category?: string } = {}) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { categories, products } = await loadCatalog();
  const scope = opts.category ? categoryScope(categories, opts.category) : null;
  return products
    .filter((p) => !scope || scope.includes(p.category))
    .sort(storefrontOrder);
}

export async function getFeaturedProducts() {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { products } = await loadCatalog();
  return products.filter((p) => p.featured && p.images.length);
}

export async function getProduct(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { products } = await loadCatalog();
  return products.find((p) => p.slug === slug) ?? null;
}

export async function getProductSlugs() {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { products } = await loadCatalog();
  return products.map((p) => p.slug);
}

export async function getVariantSiblings(product: Product) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { products } = await loadCatalog();
  if (!product.variantGroup) return [];
  return products.filter((p) => p.variantGroup === product.variantGroup);
}

export async function getRelatedProducts(product: Product, limit = 4) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { products } = await loadCatalog();
  const sharesPattern = (p: Product) =>
    p.patterns.some((pattern) => product.patterns.includes(pattern));
  return products
    .filter(
      (p) =>
        p.slug !== product.slug &&
        !(product.variantGroup && p.variantGroup === product.variantGroup) &&
        p.images.length > 0 &&
        p.status === "available",
    )
    .sort(
      (a, b) =>
        Number(b.category === product.category) * 2 +
        Number(sharesPattern(b)) -
        (Number(a.category === product.category) * 2 + Number(sharesPattern(a))),
    )
    .slice(0, limit);
}

export async function getSearchIndex(): Promise<ProductSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { products } = await loadCatalog();
  return [...products].sort(storefrontOrder).map(toSummary);
}

export async function getPatterns() {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { products } = await loadCatalog();
  const counts = new Map<string, { count: number; image: string | null }>();
  for (const p of products) {
    for (const pattern of p.patterns) {
      const entry = counts.get(pattern) ?? { count: 0, image: null };
      entry.count += 1;
      entry.image ??= p.images[0] ?? null;
      counts.set(pattern, entry);
    }
  }
  return [...counts.entries()]
    .map(([name, v]) => ({ name, ...v }))
    .filter((p) => p.count > 1 && p.image)
    .sort((a, b) => b.count - a.count);
}

export async function getGallery(): Promise<GalleryImage[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const { categories, gallery, products } = await loadCatalog();
  const rootName = new Map(categories.map((c) => [c.slug, c.name]));
  const fromProducts: GalleryImage[] = products.flatMap((p) =>
    p.images.slice(0, 2).map((src) => ({
      src,
      alt: `${p.name} — ${p.categoryName}`,
      tag: rootName.get(p.rootCategory) ?? p.rootCategory,
      href: `/product/${p.slug}`,
    })),
  );
  /* Pieces can share a photo, and a gallery photo can also belong to a product. Show each once. */
  const seen = new Set<string>();
  return [...fromProducts, ...gallery].filter(({ src }) => !seen.has(src) && seen.add(src));
}
