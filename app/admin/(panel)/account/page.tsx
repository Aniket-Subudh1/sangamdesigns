import type { Metadata } from "next";
import { AccountForms } from "@/components/admin/AccountForms";
import { Page, PageHead } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "My account" };

export const instant = false;

export default async function AccountPage() {
  const user = await requireUser("any");
  return (
    <Page narrow>
      <PageHead title="My account" detail={user.email} />
      <AccountForms name={user.name} />
    </Page>
  );
}
