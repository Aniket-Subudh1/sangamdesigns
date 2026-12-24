"use client";

import { EyeOff, Search, Star } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { changeProducts } from "@/app/admin/actions/catalog";
import { formatPrice } from "@/lib/format";
import type { Option } from "@/lib/server/lists";
import type { BulkChange } from "@/lib/server/schemas";
import { useSave } from "./AdminRoot";
import { Dialog, Spinner } from "./Dialog";
import { CheckBox, Choice, NumberField, SelectField } from "./fields";
import { buttonClass, cn, Empty, Notice, Pill, plural, StockPill, Thumb } from "./ui";

export type ProductRow = {
  id: string;
  slug: string;
  name: string;
  sku: string;
  category: string;
  price: number | null;
  stock: number;
  lowStockAt: number;
  hidden: boolean;
  featured: boolean;
  image: string | null;
  cost?: number | null;
};

const COLUMNS = "md:grid-cols-[auto_minmax(0,1fr)_9rem_6.5rem_6.5rem_6rem]";
const COLUMNS_NO_COST = "md:grid-cols-[auto_minmax(0,1fr)_9rem_6.5rem_6.5rem]";

export function ProductTable({ rows, categories, showCost }: { rows: ProductRow[]; categories: Option[]; showCost: boolean }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState(false);
  const { save, pending } = useSave();
  const all = rows.length > 0 && picked.size === rows.length;
  const toggle = (id: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
  };
  const apply = (change: BulkChange) =>
    save(() => changeProducts([...picked], change), {
      success: ({ count }) => `${plural(count, "product")} changed`,
      done: () => {
        setPicked(new Set());
        setEditing(false);
      },
    });

  if (!rows.length) return <Empty icon={Search} title="No products here" detail="Try a different search or filter." />;
  const columns = showCost ? COLUMNS : COLUMNS_NO_COST;
  return (
    <>
      {picked.size ? (
        <div className="sticky top-14 z-10 flex flex-wrap items-center gap-2 border-y border-line bg-accent-soft px-4 py-2.5 sm:px-5 md:top-0">
          <span className="mr-auto text-[13px] font-medium text-accent-deep">{picked.size} selected</span>
          <button type="button" className={buttonClass("secondary", "sm")} disabled={pending} onClick={() => apply({ type: "hidden", value: false })}>
            Show
          </button>
          <button type="button" className={buttonClass("secondary", "sm")} disabled={pending} onClick={() => apply({ type: "hidden", value: true })}>
            Hide
          </button>
          <button type="button" className={buttonClass("primary", "sm")} disabled={pending} onClick={() => setEditing(true)}>
            {pending ? <Spinner size={14} /> : null} Change…
          </button>
        </div>
      ) : null}
      <div className={cn("hidden items-center gap-4 border-t border-line px-5 py-2 text-xs font-medium text-muted md:grid", columns)}>
        <CheckBox label="Select all" hideLabel checked={all} onChange={(on) => setPicked(on ? new Set(rows.map((r) => r.id)) : new Set())} />
        <span>Product</span>
        <span>Category</span>
        <span className="text-right">Price</span>
        {showCost ? <span className="text-right">Cost</span> : null}
        <span className="text-right">Stock</span>
      </div>
      <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
        {rows.map((p) => (
          <li key={p.id} className={cn("relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 transition-colors hover:bg-band sm:px-5 md:gap-4", columns, picked.has(p.id) && "bg-accent-soft/50")}>
            <span className="relative z-[1]">
              <CheckBox label={`Select ${p.name}`} hideLabel checked={picked.has(p.id)} onChange={(on) => toggle(p.id, on)} />
            </span>
            <span className="flex min-w-0 items-center gap-3">
              <Thumb src={p.image} size={44} className={p.hidden ? "opacity-50" : undefined} />
              <span className="min-w-0">
                <Link href={`/admin/products/${p.id}`} className="line-clamp-2 text-sm font-medium text-ink after:absolute after:inset-0 sm:line-clamp-1">
                  {p.name}
                </Link>
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  <span className="truncate">{p.sku}</span>
                  {p.featured ? <Star size={12} className="shrink-0 fill-current text-warning" aria-label="Favourite" /> : null}
                  {p.hidden ? (
                    <Pill>
                      <EyeOff size={11} /> Hidden
                    </Pill>
                  ) : null}
                </span>
              </span>
            </span>
            <span className="hidden truncate text-[13px] text-steel md:block">{p.category}</span>
            <span className="hidden text-right text-sm tabular-nums md:block">{p.price === null ? <span className="text-xs text-muted">On request</span> : formatPrice(p.price)}</span>
            {showCost ? <span className="hidden text-right text-[13px] text-muted tabular-nums md:block">{p.cost == null ? "–" : formatPrice(p.cost)}</span> : null}
            <span className="grid justify-items-end gap-1">
              <span className="text-[13px] font-medium tabular-nums md:hidden">{p.price === null ? "On request" : formatPrice(p.price)}</span>
              <StockPill stock={p.stock} lowStockAt={p.lowStockAt} />
            </span>
          </li>
        ))}
      </ul>
      <BulkDialog open={editing} onClose={() => setEditing(false)} count={picked.size} categories={categories} apply={apply} pending={pending} />
    </>
  );
}

type Kind = "percent" | "price" | "category" | "featured" | "lowStockAt";
const KINDS: { key: Kind; label: string }[] = [
  { key: "percent", label: "Change prices by %" },
  { key: "price", label: "Set one price" },
  { key: "category", label: "Move category" },
  { key: "featured", label: "Favourites" },
  { key: "lowStockAt", label: "Low-stock level" },
];

function BulkDialog({ open, onClose, count, categories, apply, pending }: { open: boolean; onClose: () => void; count: number; categories: Option[]; apply: (change: BulkChange) => void; pending: boolean }) {
  const [kind, setKind] = useState<Kind>("percent");
  const [number, setNumber] = useState<number | null>(null);
  const [category, setCategory] = useState("");
  const [featured, setFeatured] = useState<"yes" | "no">("yes");
  const change: BulkChange | null =
    kind === "category" ? (category ? { type: kind, value: category } : null) : kind === "featured" ? { type: kind, value: featured === "yes" } : number === null ? null : { type: kind, value: number };
  let body: ReactNode;
  if (kind === "category") body = <SelectField label="Move to" value={category} onChange={setCategory} options={categories} placeholder="Choose a category" />;
  else if (kind === "featured")
    body = (
      <Choice
        label="Show in Favourite pieces on the home page"
        value={featured}
        onChange={setFeatured}
        options={[
          { key: "yes", label: "Yes" },
          { key: "no", label: "No" },
        ]}
      />
    );
  else if (kind === "percent")
    body = (
      <>
        <NumberField label="Raise or lower by" value={number} onChange={setNumber} suffix="%" negative decimals placeholder="10" />
        <Notice>{number ? `A ₹2,000 piece becomes ${formatPrice(Math.max(10, Math.round((2000 * (1 + number / 100)) / 10) * 10))}. ` : "Use a minus sign to lower prices. "}Prices are rounded to the nearest ₹10. “On request” pieces don&apos;t change.</Notice>
      </>
    );
  else if (kind === "price") body = <NumberField label="New price" value={number} onChange={setNumber} prefix="₹" />;
  else body = <NumberField label="Warn when stock reaches" value={number} onChange={setNumber} hint="0 turns the warning off" />;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Change ${plural(count, "product")}`}
      footer={
        <>
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={buttonClass()} disabled={!change || pending} onClick={() => change && apply(change)}>
            {pending ? <Spinner /> : null} Apply to {count}
          </button>
        </>
      }
    >
      <div className="grid gap-5">
        <Choice
          label="What to change"
          value={kind}
          onChange={(k) => {
            setKind(k);
            setNumber(null);
          }}
          options={KINDS}
        />
        {body}
      </div>
    </Dialog>
  );
}
