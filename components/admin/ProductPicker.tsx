"use client";

import { Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { ProductChoice } from "@/app/admin/api/pick-products/route";
import { formatPrice } from "@/lib/format";
import { Dialog, Spinner } from "./Dialog";
import { SearchBox } from "./fields";
import { buttonClass, StockPill, Thumb } from "./ui";
import { useLookup } from "./useLookup";

const readProducts = (body: unknown) => (body as { products: ProductChoice[] }).products;

/** Search the catalogue and pick products. Stays open so several can be added. */
export function ProductPicker({ open, onClose, onPick, title = "Add items", soldOutAllowed, footer, picked }: { open: boolean; onClose: () => void; onPick: (product: ProductChoice) => void; title?: string; soldOutAllowed?: boolean; footer?: ReactNode; picked?: Map<string, number> }) {
  return (
    <Dialog open={open} onClose={onClose} title={title} width={620} footer={footer}>
      <Results onPick={onPick} soldOutAllowed={soldOutAllowed} picked={picked} />
    </Dialog>
  );
}

function Results({ onPick, soldOutAllowed, picked }: { onPick: (product: ProductChoice) => void; soldOutAllowed?: boolean; picked?: Map<string, number> }) {
  const [q, setQ] = useState("");
  const rows = useLookup(`/admin/api/pick-products?q=${encodeURIComponent(q.trim())}`, readProducts);
  return (
    <div className="grid gap-3">
      <SearchBox value={q} onChange={setQ} placeholder="Product name or item code" autoFocus />
      {rows === null ? (
        <div className="grid h-40 place-items-center text-muted">
          <Spinner />
        </div>
      ) : rows.length ? (
        <ul className="-mx-2 my-0 list-none p-0">
          {rows.map((p) => {
            const added = picked?.get(p.id) ?? 0;
            const full = !soldOutAllowed && added >= p.stock;
            return (
              <li key={p.id}>
                <button type="button" disabled={full} onClick={() => onPick(p)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-band disabled:opacity-50 disabled:hover:bg-transparent">
                  <Thumb src={p.image} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{p.name}</span>
                    <span className="block text-xs text-muted">
                      {p.sku} · {p.price === null ? "Price on request" : formatPrice(p.price)}
                    </span>
                  </span>
                  {added ? <span className="text-xs font-medium text-accent">{added} added</span> : <StockPill stock={p.stock} lowStockAt={0} />}
                  <span className={buttonClass("secondary", "icon")}>
                    <Plus size={15} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="m-0 py-10 text-center text-sm text-muted">No products match.</p>
      )}
    </div>
  );
}
