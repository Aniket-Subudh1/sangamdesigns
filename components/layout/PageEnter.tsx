"use client";

import { type ReactNode, useEffect, useState } from "react";

let hasMounted = false;

/**
 * Route enter transition (used by app/template.tsx): the new page is there at
 * once, with a short fade. Skipped on the very first load, where the preloader
 * runs instead.
 */
export function PageEnter({ children }: { children: ReactNode }) {
  const [fades] = useState(() => hasMounted);
  useEffect(() => {
    hasMounted = true;
  }, []);
  return <div className={fades ? "motion-safe:animate-page-enter" : undefined}>{children}</div>;
}
