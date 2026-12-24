import type { NextRequest } from "next/server";
import { getUser } from "@/lib/server/auth";
import { searchAll } from "@/lib/server/search";

export async function GET(request: NextRequest) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Please sign in." }, { status: 401 });
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  return Response.json({ hits: q.length >= 2 ? await searchAll(q, user) : [] }, { headers: { "Cache-Control": "no-store" } });
}
