import { after } from "next/server";
import { can } from "@/lib/admin/types";
import { getUser, isSameOrigin } from "@/lib/server/auth";
import { UserError } from "@/lib/server/errors";
import { MAX_UPLOAD_BYTES, saveUpload } from "@/lib/server/media";

const fail = (error: string, status: number) => Response.json({ error }, { status });

const TOO_BIG = "That file is over 4 MB. Please choose a smaller one.";

/** The whole body, or null as soon as it passes the limit. The size header can be missing or wrong. */
async function readBody(request: Request) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (let part = await reader?.read(); reader && part && !part.done; part = await reader.read()) {
    size += part.value.byteLength;
    if (size > MAX_UPLOAD_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(part.value);
  }
  return Buffer.concat(chunks);
}

/** Photo and video uploads. Files come one at a time as the request body. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Not allowed.", 403);
  const user = await getUser();
  if (!user) return fail("You've been signed out. Sign in again and retry.", 401);
  if (!can(user, "products") && !can(user, "website")) return fail("Your login can't add photos.", 403);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES) return fail(TOO_BIG, 413);
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") === "video" ? "video" : "image";
  try {
    const body = await readBody(request);
    if (!body) return fail(TOO_BIG, 413);
    const { finish, ...saved } = await saveUpload(body, url.searchParams.get("name") ?? "", kind, user);
    after(finish);
    return Response.json(saved);
  } catch (error) {
    if (error instanceof UserError) return fail(error.message, 400);
    console.error(error);
    return fail("The upload didn't work. Please try again.", 500);
  }
}
