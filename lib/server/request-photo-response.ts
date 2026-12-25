import "server-only";

/** Customers' photos stay private: no shared cache keeps a copy. */
export function photoResponse(bytes: Uint8Array<ArrayBuffer> | null) {
  if (!bytes) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(bytes, { headers: { "Content-Type": "image/webp", "Content-Length": String(bytes.byteLength), "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" } });
}
