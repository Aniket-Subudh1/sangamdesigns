import type { NextRequest } from "next/server";
import { can } from "@/lib/admin/types";
import { getUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { contains } from "@/lib/server/search";

export type ProductChoice = { id: string; slug: string; name: string; sku: string; price: number | null; stock: number; image: string | null; photos: number; hidden: boolean };

/** Product search for order lines and home page picks. Never includes costs. */
export async function GET(request: NextRequest) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Please sign in." }, { status: 401 });
  if (!can(user, "orders") && !can(user, "website")) return Response.json({ error: "Not allowed." }, { status: 403 });
  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q")?.trim() ?? "";
  const slugs = searchParams.getAll("slug").slice(0, 40);
  const { products } = await collections();
  const docs = await products
    .find(slugs.length ? { slug: { $in: slugs } } : q ? { $or: [{ name: contains(q) }, { skus: contains(q) }] } : { stock: { $gt: 0 }, hidden: { $ne: true } })
    .sort({ sort: 1 })
    .limit(40)
    .toArray();
  const choices = docs.map((p): ProductChoice => ({ id: p._id, slug: p.slug, name: p.name, sku: p.skus[0] ?? "", price: p.price, stock: p.stock, image: p.images[0] ?? null, photos: p.images.length, hidden: p.hidden }));
  return Response.json({ products: choices }, { headers: { "Cache-Control": "no-store" } });
}
