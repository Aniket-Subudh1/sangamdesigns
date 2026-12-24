import type { NextRequest } from "next/server";
import { isDbConfigured } from "@/lib/server/db";
import { findMedia, mediaBody, parseRange } from "@/lib/server/media";

/** Serves photos and videos. Ids never change content, so browsers and the CDN keep them. */
export async function GET(request: NextRequest, ctx: RouteContext<"/media/[id]">) {
  const { id } = await ctx.params;
  const doc = isDbConfigured() ? await findMedia(id) : null;
  if (!doc) return new Response("Not found", { status: 404 });

  /* Safari only plays video from servers that answer range requests. */
  const range = parseRange(request.headers.get("range"), doc.bytes);
  if (range === "invalid") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${doc.bytes}` } });

  const headers = new Headers({
    "Content-Type": doc.type,
    "Content-Length": String(range ? range.end - range.start + 1 : doc.bytes),
    "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  });
  if (range) headers.set("Content-Range", `bytes ${range.start}-${range.end}/${doc.bytes}`);
  try {
    return new Response(await mediaBody(doc, range), { status: range ? 206 : 200, headers });
  } catch (error) {
    console.error(`Couldn't read photo ${id}:`, error);
    return new Response("This photo can't be loaded right now.", { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
