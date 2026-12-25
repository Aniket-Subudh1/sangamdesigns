import { isDbConfigured } from "@/lib/server/db";
import { photoResponse } from "@/lib/server/request-photo-response";
import { readRequestPhoto } from "@/lib/server/requests";

/** Only opens with the link of the order the photo belongs to. */
export async function GET(_request: Request, ctx: RouteContext<"/order/[token]/photos/[id]">) {
  const { token, id } = await ctx.params;
  return photoResponse(isDbConfigured() ? await readRequestPhoto(id, token) : null);
}
