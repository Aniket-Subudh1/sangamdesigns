"use server";

import { run } from "@/lib/server/action";
import { logActivity } from "@/lib/server/activity";
import { collections } from "@/lib/server/db";
import { UserError } from "@/lib/server/errors";
import * as schemas from "@/lib/server/schemas";
import { saveSetting } from "@/lib/server/settings";
import { createUser, setPassword, updateUser } from "@/lib/server/users";

/* Owner only. */

export async function addStaff(input: { name: string; email: string; password: string; role: string; permissions: string[] }) {
  return run("owner", schemas.staffCreate, input, async (data, { user }) => {
    const created = await createUser(data);
    await logActivity(user, `Added a login for ${created.name}`, "/admin/staff");
  });
}

export async function changeStaff(input: { id: string; name: string; role: string; permissions: string[]; active: boolean }) {
  return run("owner", schemas.staffUpdate, input, async ({ id, ...data }, { user }) => {
    if (id === user.id && (!data.active || data.role !== "owner")) throw new UserError("You can't remove your own owner access. Ask another owner to do it.");
    await updateUser(id, data);
    await logActivity(user, `${data.active ? "Changed" : "Turned off"} ${data.name}'s login`, "/admin/staff");
  });
}

export async function resetStaffPassword(input: { id: string; password: string }) {
  return run("owner", schemas.staffPassword, input, async ({ id, password }, { user }) => {
    if (id === user.id) throw new UserError("Change your own password under My account.");
    const person = await (await collections()).users.findOne({ _id: id });
    await setPassword(id, password);
    await logActivity(user, `Reset ${person?.name ?? "a staff member"}'s password`, "/admin/staff");
  });
}

export async function saveBusiness(input: schemas.BusinessFormInput) {
  return run("owner", schemas.business, input, async (data, { user }) => {
    await saveSetting("business", data);
    await logActivity(user, "Changed the invoice and order settings", "/admin/settings");
  });
}
