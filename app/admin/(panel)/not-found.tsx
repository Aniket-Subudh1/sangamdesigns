import { SearchX } from "lucide-react";
import Link from "next/link";
import { buttonClass, Card, Empty, Page } from "@/components/admin/ui";

export default function NotFound() {
  return (
    <Page narrow>
      <h1 className="sr-only">Page not found</h1>
      <Card>
        <Empty icon={SearchX} title="That page doesn't exist" detail="It may have been deleted, or the link is wrong.">
          <Link href="/admin" className={buttonClass("secondary", "sm")}>
            Back to overview
          </Link>
        </Empty>
      </Card>
    </Page>
  );
}
