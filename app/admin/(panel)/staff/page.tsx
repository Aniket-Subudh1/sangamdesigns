import type { Metadata } from "next";
import { StaffManager } from "@/components/admin/StaffManager";
import { Page } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";

export const metadata: Metadata = { title: "Staff" };

export const instant = false;

export default async function StaffPage() {
  const user = await requireUser("owner");
  const { users } = await collections();
  /* Password hashes stay in the database. */
  const docs = await users.find({}, { projection: { passwordHash: 0 } }).sort({ role: 1, name: 1 }).toArray();
  return (
    <Page>
      <StaffManager me={user.id} people={docs.map((u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, permissions: u.permissions, active: u.active, lastLoginAt: u.lastLoginAt }))} />
    </Page>
  );
}
