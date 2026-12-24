import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass, Card, Empty, Page } from "@/components/admin/ui";

export const metadata: Metadata = { title: "No access" };

export const instant = false;

export default function NoAccessPage() {
  return (
    <Page narrow>
      <h1 className="sr-only">No access</h1>
      <Card>
        <Empty icon={Lock} title="Your login can't open this page" detail="Ask the owner to give you access to this area under Staff.">
          <Link href="/admin" className={buttonClass("secondary", "sm")}>
            Back to overview
          </Link>
        </Empty>
      </Card>
    </Page>
  );
}
