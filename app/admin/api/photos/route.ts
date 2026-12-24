import type { NextRequest } from "next/server";
import { can } from "@/lib/admin/types";
import { getUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { contains } from "@/lib/server/search";

export type PhotoChoice = { src: string; label: string };

/** Photos already on the site, for picking one without uploading it again. */
export async function GET(request: NextRequest) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Please sign in." }, { status: 401 });
  if (!can(user, "website") && !can(user, "products")) return Response.json({ error: "Not allowed." }, { status: 403 });
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const { products, gallery } = await collections();
  const [items, extras] = await Promise.all([
    products
      .find({ "images.0": { $exists: true }, ...(q && { $or: [{ name: contains(q) }, { skus: contains(q) }] }) })
      .sort({ sort: 1 })
      .limit(40)
      .toArray(),
    gallery
      .find(q ? { alt: contains(q) } : {})
      .sort({ sort: 1 })
      .limit(40)
      .toArray(),
  ]);
  const photos: PhotoChoice[] = [...items.flatMap((p) => p.images.map((src) => ({ src, label: `${p.skus[0]} · ${p.name}` }))), ...extras.map((g) => ({ src: g.src, label: g.alt }))];
  return Response.json({ photos: photos.slice(0, 120) }, { headers: { "Cache-Control": "no-store" } });
}
