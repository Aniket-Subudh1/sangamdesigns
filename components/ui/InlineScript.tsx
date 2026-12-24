"use client";

/** A script that runs while the page loads, before it's painted. In the browser React only sees inert text. */
export function InlineScript({ code }: { code: string }) {
  return <script type={typeof window === "undefined" ? "text/javascript" : "text/plain"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: code }} />;
}
