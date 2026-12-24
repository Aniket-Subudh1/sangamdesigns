/*
 * Copies the products, categories and gallery in data/ into the database.
 * Safe to run again: it only adds what's missing and never changes or
 * restores anything edited or deleted in the admin panel.
 */
import { categories } from "@/data/categories";
import { notebookMarks, quiltCostSheets } from "@/data/admin/costing";
import { galleryExtras } from "@/data/gallery";
import { products } from "@/data/products";
import { collections, ensureIndexes, getClient, newId } from "@/lib/server/db";
import type { ProductDoc, StockMoveDoc } from "@/lib/server/docs";

export async function runImport() {
  await ensureIndexes();
  const c = await collections();
  const done = await c.counters.findOne({ _id: "import" });
  if (done) return { alreadyDone: true, products: 0, categories: 0, gallery: 0 };

  const now = new Date();
  const costs = quiltCostSheets as Record<string, Record<string, string | number | boolean>>;
  const productDocs = products.map((p, index): ProductDoc => {
    const sku = p.skus[0];
    const sheet = costs[sku];
    const marks = notebookMarks[sku]?.length ? `Notebook marks: ${notebookMarks[sku].join(", ")}` : "";
    const { status: _status, ...rest } = p;
    void _status;
    return {
      ...rest,
      _id: newId(),
      lowStockAt: 0,
      hidden: false,
      featured: p.featured ?? false,
      sort: index * 10,
      cost: sheet ? Number(sheet.total) : null,
      ...(sheet && {
        costLines: Object.entries(sheet)
          .filter(([key, value]) => typeof value === "number" && key !== "total")
          .map(([label, amount]) => ({ label, amount: Number(amount) })),
      }),
      privateNotes: marks,
      createdAt: now,
      updatedAt: now,
    };
  });
  const moves = productDocs
    .filter((p) => p.stock > 0)
    .map((p): StockMoveDoc => ({ _id: newId(), productId: p._id, productName: p.name, sku: p.skus[0], delta: p.stock, after: p.stock, reason: "import", note: "", orderId: null, orderNumber: null, by: "Import", at: now }));

  /* Upserts, so a run that was interrupted half way can simply be repeated. */
  const p = await c.products.bulkWrite(productDocs.map((doc) => ({ updateOne: { filter: { slug: doc.slug }, update: { $setOnInsert: doc }, upsert: true } })));
  const inserted = new Set(Object.values(p.upsertedIds).map(String));
  const newMoves = moves.filter((m) => inserted.has(m.productId));
  if (newMoves.length) await c.stockMoves.insertMany(newMoves);
  const cat = await c.categories.bulkWrite(categories.map(({ slug, ...rest }, i) => ({ updateOne: { filter: { _id: slug }, update: { $setOnInsert: { ...rest, sort: i * 10 } }, upsert: true } })));
  const g = await c.gallery.bulkWrite(galleryExtras.map((image, i) => ({ updateOne: { filter: { src: image.src }, update: { $setOnInsert: { _id: newId(), src: image.src, alt: image.alt, tag: image.tag, sort: i * 10 } }, upsert: true } })));
  await c.counters.insertOne({ _id: "import", value: 1 });
  return { alreadyDone: false, products: p.upsertedCount, categories: cat.upsertedCount, gallery: g.upsertedCount };
}

if (process.argv[1]?.endsWith("import.ts")) {
  runImport()
    .then((r) => {
      console.log(r.alreadyDone ? "Already imported. Nothing was changed." : `Added ${r.products} products, ${r.categories} categories and ${r.gallery} gallery photos to ${process.env.MONGODB_DB}.`);
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(async () => (await getClient()).close());
}
