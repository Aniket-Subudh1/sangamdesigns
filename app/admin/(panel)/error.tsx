"use client";

import { CloudOff } from "lucide-react";
import { buttonClass, Card, Empty, Page } from "@/components/admin/ui";

export default function PanelError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Page narrow>
      <Card>
        <Empty icon={CloudOff} title="This page couldn't load" detail="The database may be unreachable for a moment. Nothing you saved is lost.">
          <button type="button" onClick={reset} className={buttonClass("secondary", "sm")}>
            Try again
          </button>
        </Empty>
      </Card>
    </Page>
  );
}
