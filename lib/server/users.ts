import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { AdminUser, Permission, Role } from "@/lib/admin/types";
import { collections, newId } from "./db";
import type { UserDoc } from "./docs";
import { UserError } from "./errors";
import { hashPassword, verifyPassword } from "./passwords";

/* Accounts and sessions, without anything that needs a web request. */

export const SESSION_DAYS = 14;
export const MIN_PASSWORD = 10;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function toAdminUser(u: UserDoc): AdminUser {
  return { id: u._id, name: u.name, email: u.email, role: u.role, permissions: u.permissions };
}

function checkPassword(password: string) {
  if (password.length < MIN_PASSWORD) throw new UserError(`Use a password of at least ${MIN_PASSWORD} characters.`, { password: `At least ${MIN_PASSWORD} characters` });
}

export async function createUser(input: { name: string; email: string; password: string; role: Role; permissions: Permission[] }) {
  checkPassword(input.password);
  const { users } = await collections();
  const email = input.email.trim().toLowerCase();
  if (await users.findOne({ email })) throw new UserError("Someone already has a login with that email.", { email: "Already in use" });
  const doc: UserDoc = {
    _id: newId(),
    name: input.name.trim(),
    email,
    role: input.role,
    permissions: input.role === "owner" ? [] : input.permissions,
    passwordHash: await hashPassword(input.password),
    active: true,
    createdAt: new Date(),
    lastLoginAt: null,
  };
  await users.insertOne(doc);
  return toAdminUser(doc);
}

/** Changing a password signs that person out everywhere. */
export async function setPassword(userId: string, password: string) {
  checkPassword(password);
  const { users, sessions } = await collections();
  const result = await users.updateOne({ _id: userId }, { $set: { passwordHash: await hashPassword(password) } });
  if (!result.matchedCount) throw new UserError("That login no longer exists.");
  await sessions.deleteMany({ userId });
}

export async function updateUser(userId: string, input: { name: string; role: Role; permissions: Permission[]; active: boolean }) {
  const { users, sessions } = await collections();
  const current = await users.findOne({ _id: userId });
  if (!current) throw new UserError("That login no longer exists.");
  const losesOwner = current.role === "owner" && current.active && (input.role !== "owner" || !input.active);
  if (losesOwner && (await users.countDocuments({ role: "owner", active: true })) <= 1) {
    throw new UserError("There must be at least one active owner.");
  }
  await users.updateOne(
    { _id: userId },
    { $set: { name: input.name.trim(), role: input.role, permissions: input.role === "owner" ? [] : input.permissions, active: input.active } },
  );
  if (!input.active) await sessions.deleteMany({ userId });
}

/* A real hash to compare against, so unknown emails take as long as known ones. */
let decoy: Promise<string> | undefined;

/** Returns the user, or null for any wrong combination. */
export async function checkLogin(email: string, password: string) {
  const { users } = await collections();
  const user = await users.findOne({ email: email.trim().toLowerCase() });
  decoy ??= hashPassword(randomBytes(12).toString("hex"));
  const valid = await verifyPassword(password, user?.passwordHash ?? (await decoy));
  return user && valid && user.active ? user : null;
}

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  const { sessions, users } = await collections();
  await sessions.insertOne({ _id: hashToken(token), userId, createdAt: now, expiresAt });
  await users.updateOne({ _id: userId }, { $set: { lastLoginAt: now } });
  return { token, expiresAt };
}

export async function findSessionUser(token: string): Promise<AdminUser | null> {
  /* Runs on every admin page, so the login and the person are read in one question. */
  const { sessions } = await collections();
  const [session] = await sessions
    .aggregate<{ user: UserDoc[] }>([
      { $match: { _id: hashToken(token), expiresAt: { $gt: new Date() } } },
      { $lookup: { from: "users", localField: "userId", foreignField: "_id", pipeline: [{ $match: { active: true } }, { $project: { passwordHash: 0 } }], as: "user" } },
      { $project: { user: 1 } },
    ])
    .toArray();
  return session?.user[0] ? toAdminUser(session.user[0]) : null;
}

export async function endSession(token: string) {
  await (await collections()).sessions.deleteOne({ _id: hashToken(token) });
}

/** Counts a hit and throws once `max` is passed within the window. */
export async function rateLimit(key: string, max: number, minutes: number, message: string) {
  const { rateLimits } = await collections();
  const now = new Date();
  const id = createHash("sha256").update(key).digest("hex");
  /* The TTL index clears old entries, but only about once a minute. */
  await rateLimits.deleteOne({ _id: id, resetAt: { $lte: now } });
  const doc = await rateLimits.findOneAndUpdate(
    { _id: id },
    { $inc: { count: 1 }, $setOnInsert: { resetAt: new Date(now.getTime() + minutes * 60_000) } },
    { upsert: true, returnDocument: "after" },
  );
  if (doc && doc.count > max) throw new UserError(message);
}

export async function clearRateLimit(key: string) {
  await (await collections()).rateLimits.deleteOne({ _id: createHash("sha256").update(key).digest("hex") });
}
