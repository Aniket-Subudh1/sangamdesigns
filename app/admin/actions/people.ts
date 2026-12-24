"use server";

import { ENQUIRY_STATUSES, labelOf } from "@/lib/admin/types";
import { phoneKey } from "@/lib/india";
import { run } from "@/lib/server/action";
import { logActivity } from "@/lib/server/activity";
import { collections, newId } from "@/lib/server/db";
import { UserError } from "@/lib/server/errors";
import * as schemas from "@/lib/server/schemas";

export async function saveCustomer(input: schemas.CustomerFormInput) {
  return run("customers", schemas.customer, input, async ({ id, ...data }, { user }) => {
    const { customers } = await collections();
    const key = phoneKey(data.phone);
    const email = data.email.toLowerCase();
    if (key) {
      const same = await customers.findOne({ phoneKey: key, ...(id && { _id: { $ne: id } }) });
      if (same) throw new UserError(`${same.name} already has that phone number.`, { phone: "Already used" });
    }
    const now = new Date();
    if (id) {
      const result = await customers.updateOne({ _id: id }, { $set: { ...data, email, ...(key && { phoneKey: key }), updatedAt: now }, ...(!key && { $unset: { phoneKey: "" as const } }) });
      if (!result.matchedCount) throw new UserError("That customer no longer exists.");
    }
    const customerId = id ?? newId();
    if (!id) await customers.insertOne({ _id: customerId, ...data, email, ...(key && { phoneKey: key }), createdAt: now, updatedAt: now });
    await logActivity(user, `${id ? "Changed" : "Added"} customer ${data.name}`, `/admin/customers/${customerId}`);
    return { id: customerId };
  });
}

export async function deleteCustomer(id: string) {
  return run("customers", schemas.byId, { id }, async (data, { user }) => {
    const { customers, orders } = await collections();
    if (await orders.findOne({ customerId: data.id }, { projection: { _id: 1 } })) throw new UserError("This customer has orders, so their record is kept for your accounts.");
    const doc = await customers.findOneAndDelete({ _id: data.id });
    if (!doc) throw new UserError("That customer was already deleted.");
    await logActivity(user, `Deleted customer ${doc.name}`);
  });
}

export async function updateEnquiry(input: { id: string; status: string; notes: string }) {
  return run("enquiries", schemas.enquiryUpdate, input, async ({ id, status, notes }, { user }) => {
    const { enquiries } = await collections();
    const before = await enquiries.findOneAndUpdate({ _id: id }, { $set: { status, notes, updatedAt: new Date() } });
    if (!before) throw new UserError("That message no longer exists.");
    if (before.status !== status) await logActivity(user, `Marked the message from ${before.name} as ${labelOf(ENQUIRY_STATUSES, status).toLowerCase()}`, `/admin/enquiries?open=${id}`);
  });
}

export async function deleteEnquiry(id: string) {
  return run("enquiries", schemas.byId, { id }, async (data, { user }) => {
    const { enquiries } = await collections();
    const doc = await enquiries.findOneAndDelete({ _id: data.id });
    if (!doc) throw new UserError("That message was already deleted.");
    await logActivity(user, `Deleted a message from ${doc.name}`);
  });
}
