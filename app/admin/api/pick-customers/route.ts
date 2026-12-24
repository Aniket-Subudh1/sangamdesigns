import type { NextRequest } from "next/server";
import { can } from "@/lib/admin/types";
import { getUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import type { OrderAddress } from "@/lib/server/docs";
import { contains, phoneMatch } from "@/lib/server/search";

export type CustomerChoice = { id: string; name: string; phone: string; email: string; address: OrderAddress };

/** Past customers, to fill in an order quickly. */
export async function GET(request: NextRequest) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Please sign in." }, { status: 401 });
  if (!can(user, "orders")) return Response.json({ error: "Not allowed." }, { status: 403 });
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return Response.json({ customers: [] });
  const { customers } = await collections();
  const phone = phoneMatch(q);
  const docs = await customers
    .find({ $or: [{ name: contains(q) }, { email: contains(q) }, ...(phone ? [{ phone }] : [])] })
    .sort({ updatedAt: -1 })
    .limit(6)
    .toArray();
  const choices = docs.map((c): CustomerChoice => ({ id: c._id, name: c.name, phone: c.phone, email: c.email, address: c.address }));
  return Response.json({ customers: choices }, { headers: { "Cache-Control": "no-store" } });
}
