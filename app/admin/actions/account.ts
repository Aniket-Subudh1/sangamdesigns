"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/admin/types";
import { checkInput, run, toFailure } from "@/lib/server/action";
import { clientIp, readSessionToken, SESSION_COOKIE } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { UserError } from "@/lib/server/errors";
import * as schemas from "@/lib/server/schemas";
import { checkLogin, clearRateLimit, endSession, rateLimit, setPassword, startSession } from "@/lib/server/users";

async function setSessionCookie(userId: string) {
  const { token, expiresAt } = await startSession(userId);
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/admin", expires: expiresAt });
}

export async function signIn(input: { email: string; password: string; next?: string }): Promise<ActionResult> {
  let next = "/admin";
  try {
    const data = checkInput(schemas.login, input);
    const email = data.email.toLowerCase();
    const wait = "Too many tries. Please wait 15 minutes and try again.";
    /* Per person and per address, so guessing is slow from either direction. */
    await rateLimit(`login-ip:${await clientIp()}`, 30, 15, wait);
    await rateLimit(`login:${email}`, 8, 15, wait);
    const user = await checkLogin(email, data.password);
    if (!user) throw new UserError("That email and password don't match.");
    await clearRateLimit(`login:${email}`);
    await setSessionCookie(user._id);
    /* Only ever continue to a page inside the admin panel. */
    if (data.next && /^\/admin(\/|\?|$)/.test(data.next) && !data.next.includes("\\")) next = data.next;
  } catch (error) {
    return toFailure(error);
  }
  redirect(next);
}

export async function signOut() {
  const token = await readSessionToken();
  if (token) await endSession(token);
  (await cookies()).set(SESSION_COOKIE, "", { path: "/admin", maxAge: 0 });
  redirect("/admin/login");
}

export async function changeOwnName(input: { name: string }) {
  return run("any", schemas.ownName, input, async ({ name }, { user }) => {
    await (await collections()).users.updateOne({ _id: user.id }, { $set: { name } });
  });
}

export async function changeOwnPassword(input: { current: string; password: string }) {
  return run("any", schemas.ownPassword, input, async ({ current, password }, { user }) => {
    await rateLimit(`password:${user.id}`, 8, 15, "Too many tries. Please wait 15 minutes and try again.");
    if (!(await checkLogin(user.email, current))) throw new UserError("Your current password isn't right.", { current: "Not right" });
    await setPassword(user.id, password);
    /* Every device was signed out; keep this one in. */
    await setSessionCookie(user.id);
  });
}
