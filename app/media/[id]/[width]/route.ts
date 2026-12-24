import { after, type NextRequest } from "next/server";
import { ORIGINAL_WIDTH, PHOTO_WIDTHS } from "@/lib/photo-sizes";
import { readSized } from "@/lib/server/media";
import { GET as original } from "../route";

/** A photo in one of the ready-made widths. The address never changes content, so browsers and the CDN keep it. */
export async function GET(request: NextRequest, ctx: RouteContext<"/media/[id]/[width]">) {
  const { id, width } = await ctx.params;
  if (width === String(ORIGINAL_WIDTH)) return original(request, { params: Promise.resolve({ id }) });
  const size = PHOTO_WIDTHS.find((w) => String(w) === width);
  try {
    const photo = size ? await readSized(id, size) : null;
    if (!photo) return new Response("Not found", { status: 404 });
    if (photo.save) after(photo.save);
    return new Response(photo.bytes, {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(photo.bytes.byteLength),
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(`Couldn't read photo ${id} at ${width}px:`, error);
    return new Response("This photo can't be loaded right now.", { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
