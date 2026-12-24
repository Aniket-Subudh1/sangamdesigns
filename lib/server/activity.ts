import "server-only";
import type { AdminUser } from "@/lib/admin/types";
import { collections, newId } from "./db";

/** Adds a line to the owner's activity log. */
export async function logActivity(user: Pick<AdminUser, "id" | "name">, text: string, href: string | null = null) {
  const { activity } = await collections();
  await activity.insertOne({ _id: newId(), at: new Date(), by: user.name, userId: user.id, text, href });
}
