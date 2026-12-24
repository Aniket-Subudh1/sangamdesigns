"use server";

import { formatPrice } from "@/lib/format";
import { STOCK_REASONS } from "@/lib/admin/types";
import { run } from "@/lib/server/action";
import { logActivity } from "@/lib/server/activity";
import { collections } from "@/lib/server/db";
import { UserError } from "@/lib/server/errors";
import { bulkChange, deleteCategory as removeCategory, deleteProduct as removeProduct, duplicateProduct, saveCategory as storeCategory, saveProduct as storeProduct } from "@/lib/server/products";
import * as schemas from "@/lib/server/schemas";
import { adjustStock } from "@/lib/server/stock";

export async function saveProduct(input: schemas.ProductFormInput) {
  return run("products", schemas.product, input, async (data, { user, publish }) => {
    const saved = await storeProduct(data, user);
    await logActivity(user, `${data.id ? "Changed" : "Added"} product ${saved.name}`, `/admin/products/${saved.id}`);
    publish("catalog");
    return saved;
  });
}

export async function copyProduct(id: string) {
  return run("products", schemas.byId, { id }, async (data, { user }) => {
    const copy = await duplicateProduct(data.id);
    await logActivity(user, `Copied product ${copy.name}`, `/admin/products/${copy.id}`);
    return { id: copy.id };
  });
}

export async function deleteProduct(id: string) {
  return run("products", schemas.byId, { id }, async (data, { user, publish }) => {
    const name = await removeProduct(data.id);
    await logActivity(user, `Deleted product ${name}`);
    publish("catalog");
  });
}

export async function changeProducts(ids: string[], change: schemas.BulkChange) {
  return run("products", schemas.productBulk, { ids, change }, async (data, { user, publish }) => {
    const count = await bulkChange(data);
    const { change: c } = data;
    const what = {
      hidden: c.type === "hidden" ? (c.value ? "Hid" : "Showed") : "",
      featured: c.type === "featured" ? (c.value ? "Featured" : "Stopped featuring") : "",
      category: "Moved",
      price: c.type === "price" ? `Set the price to ${formatPrice(c.value)} for` : "",
      percent: c.type === "percent" ? `Changed prices by ${c.value}% for` : "",
      lowStockAt: "Set the low-stock level for",
    }[c.type];
    await logActivity(user, `${what} ${count} ${count === 1 ? "product" : "products"}`, "/admin/products");
    publish("catalog");
    return { count };
  });
}

export async function changeStock(input: schemas.StockChangeInput) {
  return run("stock", schemas.stockChange, input, async ({ productId, qty, reason, note }, { user, publish }) => {
    const sign = STOCK_REASONS.find((r) => r.key === reason)!.sign;
    const product = await adjustStock(productId, qty * sign, { reason, note }, user);
    await logActivity(user, `${sign > 0 ? "Added" : "Removed"} ${qty} of ${product.name} (${product.stock} left)`, `/admin/stock/history?product=${productId}`);
    publish("catalog");
    return { stock: product.stock };
  });
}

export async function saveCategory(input: schemas.CategoryFormInput) {
  return run("products", schemas.category, input, async (data, { user, publish }) => {
    const slug = await storeCategory(data);
    await logActivity(user, `${data.slug ? "Changed" : "Added"} category ${data.name}`, "/admin/categories");
    publish("catalog");
    return { slug };
  });
}

export async function deleteCategory(slug: string) {
  return run("products", schemas.categoryRef, { slug }, async (data, { user, publish }) => {
    const name = await removeCategory(data.slug);
    await logActivity(user, `Deleted category ${name}`, "/admin/categories");
    publish("catalog");
  });
}

export async function orderCategories(slugs: string[]) {
  return run("products", schemas.categoryOrder, { slugs }, async (data, { publish }) => {
    const { categories } = await collections();
    const result = await categories.bulkWrite(data.slugs.map((slug, i) => ({ updateOne: { filter: { _id: slug }, update: { $set: { sort: i * 10 } } } })));
    if (result.matchedCount !== data.slugs.length) throw new UserError("The categories changed while you were editing. Reload the page and try again.");
    publish("catalog");
  });
}
