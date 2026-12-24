"use client";

import { useEffect, useState } from "react";

/** Searches as the person types. Returns null until the first answer arrives. */
export function useLookup<T>(url: string | null, read: (body: unknown) => T[]): T[] | null {
  const [found, setFound] = useState<{ url: string; rows: T[] } | null>(null);
  useEffect(() => {
    if (!url) return;
    const stop = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(url, { signal: stop.signal });
        if (response.ok) setFound({ url, rows: read(await response.json()) });
      } catch {
        /* Replaced by a newer search. */
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
    // `read` only picks a field out of the answer, so a new copy of it doesn't need a new search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  return url ? (found?.rows ?? null) : null;
}
