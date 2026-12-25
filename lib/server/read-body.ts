import "server-only";
import { MAX_UPLOAD_BYTES } from "./media";

/** The whole body, or null as soon as it passes the limit. The size header can be missing or wrong. */
export async function readBody(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES) return null;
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
