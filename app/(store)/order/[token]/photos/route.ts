import { clientIp, isSameOrigin } from "@/lib/server/auth";
import { isDbConfigured } from "@/lib/server/db";
import { UserError } from "@/lib/server/errors";
import { readBody } from "@/lib/server/read-body";
import { saveRequestPhoto } from "@/lib/server/requests";
import { rateLimit } from "@/lib/server/users";

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** A customer's photo of a problem, sent one at a time as the request body. It only counts once the return is sent. */
export async function POST(request: Request, ctx: RouteContext<"/order/[token]/photos">) {
  if (!isSameOrigin(request) || !isDbConfigured()) return fail("Not allowed.", 403);
  const { token } = await ctx.params;
  try {
    await rateLimit(`request-photo:${await clientIp()}`, 40, 60, "That's a lot of photos in a short time. Please try again later, or send them to us in a message.");
    const body = await readBody(request);
    if (!body) return fail("That photo is over 4 MB. Please choose a smaller one.", 413);
    return Response.json({ id: await saveRequestPhoto(token, body) });
  } catch (error) {
    if (error instanceof UserError) return fail(error.message, 400);
    console.error(error);
    return fail("The upload didn't work. Please try again.", 500);
  }
}
