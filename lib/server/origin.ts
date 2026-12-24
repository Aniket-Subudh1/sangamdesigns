import "server-only";
import { headers } from "next/headers";

/** This site's own address, for links sent to customers. */
export async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const protocol = h.get("x-forwarded-proto")?.split(",")[0] ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${protocol}://${host}`;
}
