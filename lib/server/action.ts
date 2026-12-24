import "server-only";
import { refresh } from "next/cache";
import { z } from "zod";
import { type Access, type ActionResult, type AdminUser, can } from "@/lib/admin/types";
import { getUser } from "./auth";
import { UserError } from "./errors";
import { publish } from "./publish";

type Context = {
  user: AdminUser;
  /** Makes the change show on the public site straight away. */
  publish: (what: "catalog" | "site") => void;
};

/** Turns any failure into a message for the person, and keeps unexpected details in the server log. */
export function toFailure(error: unknown): { ok: false; error: string; fields?: Record<string, string> } {
  if (error instanceof UserError) return { ok: false, error: error.message, fields: error.fields };
  console.error(error);
  return { ok: false, error: "Something went wrong and nothing was saved. Please try again." };
}

export function checkInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) fields[issue.path.join(".")] ??= issue.message;
  throw new UserError(parsed.error.issues[0]?.message ?? "Please check the form.", fields);
}

/**
 * Every admin action goes through here: it checks the login and access again
 * on the server, checks the input, runs the work, and refreshes the screen.
 */
export async function run<S extends z.ZodType, T>(access: Access, schema: S, input: unknown, work: (data: z.output<S>, context: Context) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const user = await getUser();
    if (!user) throw new UserError("You've been signed out. Sign in again in another tab, then come back and retry.");
    if (!can(user, access)) throw new UserError("Your login doesn't have access to do this. Ask the owner.");
    const data = await work(checkInput(schema, input), { user, publish });
    refresh();
    return { ok: true, data };
  } catch (error) {
    return toFailure(error);
  }
}
