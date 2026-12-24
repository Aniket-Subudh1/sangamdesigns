import "server-only";
import { slugify } from "@/lib/format";
import { type AdminUser, can } from "@/lib/admin/types";
import type { z } from "zod";
import { collections, inTransaction, newId } from "./db";
import type { ProductDoc } from "./docs";
import { UserError } from "./errors";
import type * as schemas from "./schemas";
import { moveStock } from "./stock";

type ProductInput = z.output<typeof schemas.product>;

/** Empty optional details are removed from the document instead of stored blank. */
function splitOptional<T extends Record<string, unknown>>(fields: T) {
  const present: Partial<T> = {};
  const absent: Record<string, ""> = {};
  for (const key of Object.keys(fields) as (keyof T & string)[]) {
    if (fields[key] === undefined) absent[key] = "";
    else present[key] = fields[key];
  }
  return { present, unset: Object.keys(absent).length ? { $unset: absent } : {} };
}

/** Item codes identify pieces on orders and invoices, so each belongs to one product. */
async function checkSkus(skus: string[], exceptId: string | null) {
  if (new Set(skus.map((s) => s.toUpperCase())).size !== skus.length) throw new UserError("The same item code is listed twice.", { skus: "Listed twice" });
  const { products } = await collections();
  const clash = await products.findOne({ skus: { $in: skus }, ...(exceptId && { _id: { $ne: exceptId } }) });
  if (clash) throw new UserError(`${clash.skus.find((s) => skus.includes(s))} is already used by ${clash.name}.`, { skus: "Already used" });
}

async function freeSlug(name: string, sku: string) {
  const { products } = await collections();
  const base = slugify(`${name} ${sku}`) || "piece";
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!(await products.findOne({ slug: candidate }, { projection: { _id: 1 } }))) return candidate;
  }
}

/** Saves a new or existing product. The web address never changes on rename, so shared links keep working. */
export async function saveProduct(input: ProductInput, user: AdminUser) {
  const { products, categories } = await collections();
  if (!(await categories.findOne({ _id: input.category }))) throw new UserError("Choose a category.", { category: "Choose a category" });
  await checkSkus(input.skus, input.id);

  const { id, stock, stockWas, cost, dimensionsIn, sizeLabel, setComposition, sizes, variantGroup, variantLabel, ...rest } = input;
  const { present, unset } = splitOptional({
    dimensionsIn: dimensionsIn ?? undefined,
    sizeLabel: sizeLabel ?? undefined,
    setComposition: setComposition || undefined,
    sizes: sizes.length ? sizes : undefined,
    variantGroup: variantGroup || undefined,
    variantLabel: variantLabel || undefined,
  });
  const now = new Date();

  if (!id) {
    const first = await products.find().sort({ sort: 1 }).limit(1).next();
    const doc: ProductDoc = {
      ...rest,
      ...present,
      _id: newId(),
      slug: await freeSlug(input.name, input.skus[0]),
      descriptionSource: "admin",
      stock: 0,
      /* New pieces show first. */
      sort: (first?.sort ?? 0) - 10,
      cost: can(user, "money") ? cost : null,
      createdAt: now,
      updatedAt: now,
    };
    await inTransaction(async (tx) => {
      await products.insertOne(doc, { session: tx });
      if (stock > 0) await moveStock(tx, doc._id, stock, { reason: "made", note: "Added with the product" }, user);
    });
    return { id: doc._id, slug: doc.slug, name: doc.name };
  }

  const current = await products.findOne({ _id: id });
  if (!current) throw new UserError("That product no longer exists.");
  const delta = stock - stockWas;
  if (delta !== 0 && !can(user, "stock")) throw new UserError("Your login can't change stock.", { stock: "No access" });
  await inTransaction(async (tx) => {
    await products.updateOne(
      { _id: id },
      {
        $set: { ...rest, ...present, ...(can(user, "money") && { cost }), ...(input.description !== current.description && { descriptionSource: "admin" as const }), updatedAt: now },
        ...unset,
      },
      { session: tx },
    );
    if (delta !== 0) await moveStock(tx, id, delta, { reason: "edit" }, user);
  });
  return { id, slug: current.slug, name: input.name };
}

/** A hidden copy with no photos sold or stock, ready to edit. */
export async function duplicateProduct(id: string) {
  const { products } = await collections();
  const source = await products.findOne({ _id: id });
  if (!source) throw new UserError("That product no longer exists.");
  let sku = "";
  for (let n = 2; ; n++) {
    sku = `${source.skus[0]}-${n}`;
    if (!(await products.findOne({ skus: sku }, { projection: { _id: 1 } }))) break;
  }
  const now = new Date();
  const name = `${source.name} (copy)`;
  const doc: ProductDoc = { ...source, _id: newId(), name, skus: [sku], slug: await freeSlug(source.name, sku), stock: 0, hidden: true, featured: false, sort: source.sort + 1, createdAt: now, updatedAt: now };
  await products.insertOne(doc);
  return { id: doc._id, name: source.name };
}

/** Products on past orders stay, so order history keeps working. */
export async function deleteProduct(id: string) {
  const { products, orders } = await collections();
  const product = await products.findOne({ _id: id });
  if (!product) throw new UserError("That product was already deleted.");
  if (await orders.findOne({ "items.productId": id }, { projection: { _id: 1 } })) {
    throw new UserError(`${product.name} is on past orders, so it can't be deleted. Hide it from the shop instead.`);
  }
  await products.deleteOne({ _id: id });
  return product.name;
}

export async function bulkChange({ ids, change }: z.output<typeof schemas.productBulk>) {
  const { products, categories } = await collections();
  const filter = { _id: { $in: ids } };
  const updatedAt = new Date();
  if (change.type === "percent") {
    /* Rounded to the nearest ₹10, and never below ₹10. */
    const result = await products.updateMany({ ...filter, price: { $ne: null } }, [
      { $set: { price: { $max: [10, { $multiply: [{ $round: [{ $divide: [{ $multiply: ["$price", 1 + change.value / 100] }, 10] }, 0] }, 10] }] }, updatedAt } },
    ]);
    return result.matchedCount;
  }
  if (change.type === "category" && !(await categories.findOne({ _id: change.value }))) throw new UserError("Choose a category.");
  const result = await products.updateMany(filter, { $set: { [change.type]: change.value, updatedAt } });
  return result.matchedCount;
}

type CategoryInput = z.output<typeof schemas.category>;

export async function saveCategory(input: CategoryInput) {
  const { categories } = await collections();
  const { slug, parent, image, sizes, ...rest } = input;
  if (parent) {
    if (parent === slug) throw new UserError("A category can't be inside itself.", { parent: "Choose another" });
    const parentDoc = await categories.findOne({ _id: parent });
    if (!parentDoc) throw new UserError("Choose another main category.", { parent: "No longer exists" });
    if (parentDoc.parent) throw new UserError("Categories can only be one level deep.", { parent: "Choose a main category" });
    if (slug && (await categories.findOne({ parent: slug }))) throw new UserError("This category has categories inside it, so it has to stay a main category.", { parent: "Has sub-categories" });
  }
  const { present, unset } = splitOptional({ parent: parent ?? undefined, image: image ?? undefined, sizes: sizes.length ? sizes : undefined });
  if (slug) {
    const result = await categories.updateOne({ _id: slug }, { $set: { ...rest, ...present }, ...unset });
    if (!result.matchedCount) throw new UserError("That category no longer exists.");
    return slug;
  }
  const newSlug = slugify(input.name);
  if (!newSlug) throw new UserError("Use some letters in the name.", { name: "Needs letters" });
  if (await categories.findOne({ _id: newSlug })) throw new UserError("There's already a category with that name.", { name: "Already used" });
  const last = await categories.find().sort({ sort: -1 }).limit(1).next();
  await categories.insertOne({ _id: newSlug, ...rest, ...present, sort: (last?.sort ?? 0) + 10 });
  return newSlug;
}

export async function deleteCategory(slug: string) {
  const { categories, products } = await collections();
  const [inside, children] = await Promise.all([products.countDocuments({ category: slug }), categories.countDocuments({ parent: slug })]);
  if (children) throw new UserError("Move or delete the categories inside this one first.");
  if (inside) throw new UserError(`${inside} ${inside === 1 ? "product is" : "products are"} in this category. Move ${inside === 1 ? "it" : "them"} first.`);
  const doc = await categories.findOneAndDelete({ _id: slug });
  if (!doc) throw new UserError("That category was already deleted.");
  return doc.name;
}
