import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/admin/ProductForm";
import { can } from "@/lib/admin/types";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { formChoices, toFormValues } from "@/lib/server/product-form";

export const metadata: Metadata = { title: "Edit product" };

export const instant = false;

export default async function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  const user = await requireUser("products");
  const { id } = await params;
  const { products, orders } = await collections();
  const product = await products.findOne({ _id: id });
  if (!product) notFound();
  const [choices, onOrders, sold] = await Promise.all([
    formChoices(),
    orders.findOne({ "items.productId": id }, { projection: { _id: 1 } }),
    orders
      .aggregate<{ pieces: number }>([{ $match: { "items.productId": id, status: { $nin: ["cancelled", "returned"] } } }, { $unwind: "$items" }, { $match: { "items.productId": id } }, { $group: { _id: null, pieces: { $sum: "$items.qty" } } }])
      .toArray(),
  ]);
  return (
    <ProductForm
      /* A fresh form after each save, so it always starts from what's stored. */
      key={product.updatedAt.getTime()}
      choices={choices}
      showCost={can(user, "money")}
      canStock={can(user, "stock")}
      initial={toFormValues(product, user)}
      saved={{
        slug: product.slug,
        updatedAt: product.updatedAt,
        sold: sold[0]?.pieces ?? 0,
        deletable: !onOrders,
        ...(can(user, "money") && product.costLines && { costLines: product.costLines }),
      }}
    />
  );
}
