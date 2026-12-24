import "server-only";
import type { ClientSession } from "mongodb";
import type { StockReason } from "@/lib/admin/types";
import { collections, inTransaction, newId } from "./db";
import type { Actor, ProductDoc } from "./docs";
import { UserError } from "./errors";

type MoveInfo = { reason: StockReason; note?: string; orderId?: string; orderNumber?: string };

/**
 * The only place stock changes. The update and its history entry share one
 * transaction, and stock is never allowed below zero, so two buyers can't both
 * take the last piece.
 */
export async function moveStock(tx: ClientSession, productId: string, delta: number, info: MoveInfo, actor: Actor): Promise<ProductDoc> {
  const { products, stockMoves } = await collections();
  if (!Number.isInteger(delta) || delta === 0) throw new UserError("Enter a whole number of pieces.");
  const product = await products.findOneAndUpdate(
    { _id: productId, ...(delta < 0 && { stock: { $gte: -delta } }) },
    { $inc: { stock: delta }, $set: { updatedAt: new Date() } },
    { session: tx, returnDocument: "after" },
  );
  if (!product) {
    const current = await products.findOne({ _id: productId }, { session: tx });
    if (!current) throw new UserError("That product no longer exists.");
    throw new UserError(current.stock === 0 ? `${current.name} is sold out.` : `Only ${current.stock} left of ${current.name}.`);
  }
  await stockMoves.insertOne(
    {
      _id: newId(),
      productId,
      productName: product.name,
      sku: product.skus[0] ?? "",
      delta,
      after: product.stock,
      reason: info.reason,
      note: info.note ?? "",
      orderId: info.orderId ?? null,
      orderNumber: info.orderNumber ?? null,
      by: actor.name,
      at: new Date(),
    },
    { session: tx },
  );
  return product;
}

export function adjustStock(productId: string, delta: number, info: MoveInfo, actor: Actor) {
  return inTransaction((tx) => moveStock(tx, productId, delta, info, actor));
}
