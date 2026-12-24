/** Connects to the database as the server starts, so the first page doesn't have to wait for it. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { getClient, isDbConfigured } = await import("@/lib/server/db");
  /* A page that needs the database tries again and shows its own message. */
  if (isDbConfigured()) getClient().catch(() => {});
}
