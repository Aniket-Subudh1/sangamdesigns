"use client";

import { ChartColumn, ImagePlus, type LucideIcon, Package, PackagePlus, PlusCircle, Receipt, Search, ShoppingBag, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type Access, type AdminUser, can } from "@/lib/admin/types";
import type { SearchHit } from "@/lib/server/search";
import { Dialog, Spinner } from "./Dialog";
import { startMoving } from "./moving";
import { cn, Thumb } from "./ui";

const ACTIONS: { title: string; href: string; icon: LucideIcon; access: Access; words: string }[] = [
  { title: "Create an order", href: "/admin/orders/new", icon: PlusCircle, access: "orders", words: "new add sale" },
  { title: "Add a product", href: "/admin/products/new", icon: PackagePlus, access: "products", words: "new create piece" },
  { title: "Update stock", href: "/admin/stock", icon: Package, access: "stock", words: "add remove quantity" },
  { title: "Add an expense", href: "/admin/money/expenses?new=1", icon: Receipt, access: "money", words: "new spend cost" },
  { title: "See reports", href: "/admin/money", icon: ChartColumn, access: "money", words: "profit sales month" },
  { title: "Change home page", href: "/admin/website", icon: ImagePlus, access: "website", words: "edit photo video banner" },
];

const KIND_ICON: Record<SearchHit["kind"], LucideIcon> = { Order: ShoppingBag, Product: Package, Customer: UserRound };

/** One search across everything the person can see. Opens with ⌘K or Ctrl+K. */
export function CommandSearch({ open, onClose, user }: { open: boolean; onClose: () => void; user: AdminUser }) {
  return (
    <Dialog open={open} onClose={onClose} title="Search" width={600} top hideTitle>
      <Panel onClose={onClose} user={user} />
    </Dialog>
  );
}

function Panel({ onClose, user }: { onClose: () => void; user: AdminUser }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ q: string; hits: SearchHit[] }>({ q: "", hits: [] });
  const [at, setAt] = useState(0);
  const q = text.trim();

  useEffect(() => {
    if (q.length < 2) return;
    const stop = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/admin/api/search?q=${encodeURIComponent(q)}`, { signal: stop.signal });
        if (response.ok) setFound({ q, hits: ((await response.json()) as { hits: SearchHit[] }).hits });
      } catch {
        /* Replaced by a newer search. */
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
  }, [q]);

  const searching = q.length >= 2;
  const actions = ACTIONS.filter((a) => can(user, a.access) && (!q || `${a.title} ${a.words}`.toLowerCase().includes(q.toLowerCase())));
  const hits = searching ? found.hits : [];
  const rows = [
    ...hits.map((h) => ({ key: h.href, href: h.href, title: h.title, detail: h.detail, image: h.image, icon: KIND_ICON[h.kind], kind: h.kind as string })),
    ...actions.map((a) => ({ key: a.href, href: a.href, title: a.title, detail: "", image: undefined, icon: a.icon, kind: "" })),
  ];
  const current = Math.min(at, Math.max(0, rows.length - 1));
  const go = (href: string) => {
    onClose();
    startMoving(href);
    router.push(href);
  };

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search size={18} className="shrink-0 text-muted" />
        <input
          autoFocus
          value={text}
          role="combobox"
          aria-expanded="true"
          aria-controls="search-results"
          aria-activedescendant={rows[current] ? `hit-${current}` : undefined}
          aria-label="Search orders, products and customers"
          placeholder="Order number, name, phone, item code…"
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
          onChange={(e) => {
            setText(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setAt((current + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % Math.max(1, rows.length));
            } else if (e.key === "Enter" && rows[current]) {
              e.preventDefault();
              go(rows[current].href);
            }
          }}
        />
        {searching && found.q !== q ? <Spinner /> : null}
      </div>
      <ul id="search-results" role="listbox" aria-label="Results" className="m-0 max-h-[min(60dvh,440px)] list-none overflow-y-auto p-2">
        {rows.map((row, i) => (
          <li key={row.key} id={`hit-${i}`} role="option" aria-selected={i === current} onMouseMove={() => setAt(i)} onClick={() => go(row.href)} className={cn("flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2", i === current && "bg-band")}>
            {row.image !== undefined ? (
              <Thumb src={row.image} size={36} />
            ) : (
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-deep">
                <row.icon size={16} />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-ink">{row.title}</span>
              {row.detail ? <span className="block truncate text-xs text-muted">{row.detail}</span> : null}
            </span>
            <span className="shrink-0 text-xs text-muted">{row.kind}</span>
          </li>
        ))}
        {searching && found.q === q && !hits.length ? <li className="px-3 py-6 text-center text-sm text-muted">Nothing matches “{q}”.</li> : null}
      </ul>
    </div>
  );
}
