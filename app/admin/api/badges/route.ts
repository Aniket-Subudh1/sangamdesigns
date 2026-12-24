import { getUser } from "@/lib/server/auth";
import { readBadges } from "@/lib/server/badges";

export async function GET() {
  const user = await getUser();
  if (!user) return Response.json({ error: "Please sign in." }, { status: 401 });
  return Response.json(await readBadges(user), { headers: { "Cache-Control": "no-store" } });
}
