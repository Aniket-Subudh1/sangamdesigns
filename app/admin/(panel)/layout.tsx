import { cookies } from "next/headers";
import { Shell } from "@/components/admin/Shell";
import { requireUser } from "@/lib/server/auth";
import { readBadges } from "@/lib/server/badges";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("any");
  const [badges, jar] = await Promise.all([readBadges(user), cookies()]);
  return (
    <Shell user={user} badges={badges} collapsed={jar.get("sangam_menu")?.value === "closed"}>
      {children}
    </Shell>
  );
}
