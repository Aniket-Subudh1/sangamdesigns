import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { type Access, type AdminUser, can } from "@/lib/admin/types";
import { isDbConfigured } from "./db";
import { findSessionUser } from "./users";

export const SESSION_COOKIE = "sangam_admin";

export async function readSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** The signed-in person, looked up once per request. */
export const getUser = cache(async (): Promise<AdminUser | null> => {
  if (!isDbConfigured()) return null;
  /* Links are fetched ahead of a click; don't check logins or run reports for those. */
  await connection();
  const token = await readSessionToken();
  return token ? findSessionUser(token) : null;
});

/** For pages: sends people without access somewhere useful. */
export async function requireUser(access: Access): Promise<AdminUser> {
  const user = await getUser();
  if (!user) redirect("/admin/login");
  if (!can(user, access)) redirect("/admin/no-access");
  return user;
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}

/** Route handlers don't get the origin check that server actions have built in. */
export function isSameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  return Boolean(origin) && new URL(origin!).host === request.headers.get("host");
}
