"use client";

import { Minus, PackageSearch, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { changeStock } from "@/app/admin/actions/catalog";
import { STOCK_REASONS } from "@/lib/admin/types";
import type { StockChangeInput } from "@/lib/server/schemas";
import { useSave } from "./AdminRoot";
import { Dialog, Spinner } from "./Dialog";
import { Choice, NumberField, TextField } from "./fields";
import { buttonClass, Empty, Notice, Pill, StockPill, Thumb } from "./ui";

export type StockRow = { id: string; name: string; sku: string; stock: number; lowStockAt: number; hidden: boolean; image: string | null };

export function StockTable({ rows }: { rows: StockRow[] }) {
  const [change, setChange] = useState<{ row: StockRow; sign: 1 | -1 } | null>(null);
  if (!rows.length) return <Empty icon={PackageSearch} title="Nothing here" detail="Try a different search or filter." />;
  return (
    <>
      <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
        {rows.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
            <Link href={`/admin/stock/history?product=${p.id}`} className="group flex min-w-0 flex-1 items-center gap-3">
              <Thumb src={p.image} size={44} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-medium text-ink group-hover:text-accent sm:line-clamp-1">{p.name}</span>
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  {p.sku} {p.hidden ? <Pill>Hidden</Pill> : null}
                </span>
              </span>
            </Link>
            <span className="hidden sm:block">
              <StockPill stock={p.stock} lowStockAt={p.lowStockAt} />
            </span>
            <div className="flex items-center gap-1 rounded-xl border border-line p-0.5">
              <button type="button" className={buttonClass("ghost", "icon")} disabled={p.stock === 0} aria-label={`Remove stock of ${p.name}`} onClick={() => setChange({ row: p, sign: -1 })}>
                <Minus size={15} />
              </button>
              <span className="w-8 text-center text-sm font-semibold tabular-nums">{p.stock}</span>
              <button type="button" className={buttonClass("ghost", "icon")} aria-label={`Add stock of ${p.name}`} onClick={() => setChange({ row: p, sign: 1 })}>
                <Plus size={15} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {change ? <StockDialog key={`${change.row.id}${change.sign}`} {...change} onClose={() => setChange(null)} /> : null}
    </>
  );
}

function StockDialog({ row, sign, onClose }: { row: StockRow; sign: 1 | -1; onClose: () => void }) {
  const reasons = STOCK_REASONS.filter((r) => r.sign === sign);
  const [qty, setQty] = useState<number | null>(1);
  const [reason, setReason] = useState<StockChangeInput["reason"]>(reasons[0].key);
  const [note, setNote] = useState("");
  const { save, pending, errors } = useSave();
  const after = row.stock + sign * (qty ?? 0);
  return (
    <Dialog
      open
      onClose={onClose}
      title={sign > 0 ? "Add stock" : "Remove stock"}
      detail={`${row.name} · ${row.stock} now`}
      width={440}
      footer={
        <>
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="stock-change"
            className={buttonClass()}
            disabled={pending || !qty || after < 0}
          >
            {pending ? <Spinner /> : null} {sign > 0 ? "Add" : "Remove"} {qty ?? ""}
          </button>
        </>
      }
    >
      <form
        id="stock-change"
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (qty && after >= 0) save(() => changeStock({ productId: row.id, qty, reason, note }), { success: ({ stock }) => `${row.name}: ${stock} in stock`, done: onClose });
        }}
      >
        <NumberField label="How many pieces" value={qty} onChange={setQty} error={errors.qty} autoFocus onFocus={(e) => e.target.select()} />
        <Choice label="Why" value={reason} onChange={setReason} options={reasons} />
        <TextField label="Note (optional)" value={note} onChange={setNote} error={errors.note} />
        {after < 0 ? <Notice tone="danger">There {row.stock === 1 ? "is" : "are"} only {row.stock} in stock.</Notice> : <Notice>Stock will be {after}.</Notice>}
      </form>
    </Dialog>
  );
}
