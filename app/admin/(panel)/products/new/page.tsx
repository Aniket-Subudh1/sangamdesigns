import type { Metadata } from "next";
import { ProductForm } from "@/components/admin/ProductForm";
import { can } from "@/lib/admin/types";
import { requireUser } from "@/lib/server/auth";
import { param } from "@/lib/server/lists";
import { formChoices } from "@/lib/server/product-form";
import { getBusiness } from "@/lib/server/settings";

export const metadata: Metadata = { title: "Add product" };

export const instant = false;

export default async function NewProductPage({ searchParams }: PageProps<"/admin/products/new">) {
  const user = await requireUser("products");
  const [choices, business, params] = await Promise.all([formChoices(), getBusiness(), searchParams]);
  const category = param(params.category);
  return (
    <ProductForm
      choices={choices}
      showCost={can(user, "money")}
      canStock
      initial={{
        id: null,
        name: "",
        skus: [],
        category: choices.categories.some((c) => c.key === category) ? category : "",
        description: "",
        price: null,
        cost: null,
        stock: 1,
        stockWas: 0,
        lowStockAt: business.lowStockAt,
        hidden: false,
        featured: false,
        dimensionsIn: null,
        sizeLabel: null,
        setComposition: "",
        sizes: [],
        colors: [],
        patterns: [],
        variantGroup: "",
        variantLabel: "",
        images: [],
        privateNotes: "",
      }}
    />
  );
}
