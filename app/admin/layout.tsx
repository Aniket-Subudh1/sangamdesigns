import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { AdminRoot, type Theme } from "@/components/admin/AdminRoot";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Sangam admin", template: "%s · Sangam admin" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { colorScheme: "light dark" };

/* Everything here depends on who is signed in, so there is no static page to show first. */
export const instant = false;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const saved = (await cookies()).get("sangam_theme")?.value;
  const theme: Theme = saved === "dark" || saved === "system" ? saved : "light";
  return <AdminRoot theme={theme}>{children}</AdminRoot>;
}
