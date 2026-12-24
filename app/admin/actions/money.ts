"use server";

import { EXPENSE_CATEGORIES, labelOf } from "@/lib/admin/types";
import { istDay, istStart } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { run } from "@/lib/server/action";
import { logActivity } from "@/lib/server/activity";
import { collections, newId } from "@/lib/server/db";
import { UserError } from "@/lib/server/errors";
import * as schemas from "@/lib/server/schemas";

export async function saveExpense(input: schemas.ExpenseFormInput) {
  return run("money", schemas.expense, input, async ({ id, date, ...data }, { user }) => {
    if (date > istDay(new Date())) throw new UserError("The date can't be in the future.", { date: "In the future" });
    const { expenses } = await collections();
    const values = { ...data, date: istStart(date) };
    if (id) {
      const result = await expenses.updateOne({ _id: id }, { $set: values });
      if (!result.matchedCount) throw new UserError("That expense no longer exists.");
    } else await expenses.insertOne({ _id: newId(), ...values, by: user.name, createdAt: new Date() });
    await logActivity(user, `${id ? "Changed" : "Added"} an expense: ${formatPrice(data.amount)} for ${labelOf(EXPENSE_CATEGORIES, data.category).toLowerCase()}`, "/admin/money/expenses");
  });
}

export async function deleteExpense(id: string) {
  return run("money", schemas.byId, { id }, async (data, { user }) => {
    const { expenses } = await collections();
    const doc = await expenses.findOneAndDelete({ _id: data.id });
    if (!doc) throw new UserError("That expense was already deleted.");
    await logActivity(user, `Deleted an expense: ${formatPrice(doc.amount)} for ${labelOf(EXPENSE_CATEGORIES, doc.category).toLowerCase()}`, "/admin/money/expenses");
  });
}
