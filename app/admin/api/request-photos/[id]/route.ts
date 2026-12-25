import { can } from "@/lib/admin/types";
import { getUser } from "@/lib/server/auth";
import { photoResponse } from "@/lib/server/request-photo-response";
import { readRequestPhoto } from "@/lib/server/requests";

/** A customer's photo of a problem, for people who can open orders. */
export async function GET(_request: Request, ctx: RouteContext<"/admin/api/request-photos/[id]">) {
  const user = await getUser();
  if (!user || !can(user, "orders")) return photoResponse(null);
  return photoResponse(await readRequestPhoto((await ctx.params).id));
}
