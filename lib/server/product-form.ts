import "server-only";
import { COLOR_NAMES, swatch } from "@/data/build";
import { type AdminUser, can } from "@/lib/admin/types";
import { collections } from "./db";
import type { ProductDoc } from "./docs";
import { categoryOptions } from "./lists";
import type { ProductFormInput } from "./schemas";

/** Form values for a product. Cost is left out for people without money access. */
export function toFormValues(p: ProductDoc, user: AdminUser): ProductFormInput {
  return {
    id: p._id,
    name: p.name,
    skus: p.skus,
    category: p.category,
    description: p.description,
    price: p.price,
    cost: can(user, "money") ? p.cost : null,
    stock: p.stock,
    stockWas: p.stock,
    lowStockAt: p.lowStockAt,
    hidden: p.hidden,
    featured: p.featured,
    dimensionsIn: p.dimensionsIn ?? null,
    sizeLabel: p.sizeLabel ?? null,
    setComposition: p.setComposition ?? "",
    sizes: p.sizes ?? [],
    colors: p.colors,
    patterns: p.patterns,
    variantGroup: p.variantGroup ?? "",
    variantLabel: p.variantLabel ?? "",
    images: p.images,
    privateNotes: p.privateNotes,
  };
}

/** Choices offered while typing: existing patterns, groups and codes, plus the usual colours. */
export async function formChoices() {
  const { products } = await collections();
  const [categories, patterns, groups, setNames] = await Promise.all([categoryOptions(), products.distinct("patterns"), products.distinct("variantGroup"), products.distinct("setComposition")]);
  return {
    categories,
    patterns: patterns.sort(),
    groups: groups.filter((g): g is string => Boolean(g)).sort(),
    setNames: setNames.filter((g): g is string => Boolean(g)).sort(),
    colors: COLOR_NAMES.map(swatch),
  };
}
export type FormChoices = Awaited<ReturnType<typeof formChoices>>;
