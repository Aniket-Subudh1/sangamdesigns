"use client";

import { Minus, Plus } from "lucide-react";
import { CheckBox } from "./fields";
import { Thumb } from "./ui";

export type PickPiece = { itemId: string; name: string; image: string | null; /** Most that can come back. */ max: number; /** False for made-to-order pieces, which aren't in stock. */ stocked: boolean };

const step = "grid size-10 place-items-center rounded-lg text-steel hover:bg-band disabled:opacity-30";

/** Which pieces of an order, and how many of each. */
export function PiecePicker({ pieces, picked, onChange }: { pieces: PickPiece[]; picked: Record<string, number>; onChange: (picked: Record<string, number>) => void }) {
  return (
    <ul className="m-0 list-none divide-y divide-line rounded-xl border border-line p-0">
      {pieces.map((p) => {
        const qty = picked[p.itemId] ?? 0;
        const set = (n: number) => onChange({ ...picked, [p.itemId]: n });
        return (
          <li key={p.itemId} className="flex items-center gap-3 px-3 py-2">
            <CheckBox checked={qty > 0} onChange={(on) => set(on ? p.max : 0)} label={p.name} hideLabel />
            <Thumb src={p.image} size={36} />
            <span className="min-w-0 flex-1 text-sm wrap-anywhere text-ink">{p.name}</span>
            {p.max > 1 && qty > 0 ? (
              <span className="flex items-center rounded-xl border border-line">
                <button type="button" className={step} aria-label={`One less of ${p.name}`} disabled={qty <= 1} onClick={() => set(qty - 1)}><Minus size={13} /></button>
                <span className="w-6 text-center text-sm font-medium tabular-nums">{qty}</span>
                <button type="button" className={step} aria-label={`One more of ${p.name}`} disabled={qty >= p.max} onClick={() => set(qty + 1)}><Plus size={13} /></button>
              </span>
            ) : p.max > 1 ? <span className="text-xs text-muted">{p.max} sold</span> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Ticks for the pieces that can be sold again. Shown when they're back in your hands. */
export function RestockPicker({ pieces, restock, onChange }: { pieces: { itemId: string; name: string; qty: number }[]; restock: string[]; onChange: (restock: string[]) => void }) {
  if (!pieces.length) return <p className="m-0 text-sm text-steel">Made-to-order pieces aren&apos;t in stock, so nothing is put back.</p>;
  return (
    <fieldset className="m-0 grid gap-1 border-0 p-0">
      <legend className="mb-1.5 text-[13px] font-medium text-steel">Which can be sold again?</legend>
      {pieces.map((p) => (
        <CheckBox key={p.itemId} checked={restock.includes(p.itemId)} onChange={(on) => onChange(on ? [...restock, p.itemId] : restock.filter((id) => id !== p.itemId))} label={p.qty > 1 ? `${p.qty} × ${p.name}` : p.name} />
      ))}
      <p className="m-0 mt-1 text-xs text-muted">Ticked pieces go back into stock. Leave damaged ones unticked.</p>
    </fieldset>
  );
}
