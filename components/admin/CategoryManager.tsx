"use client";

import { ChevronDown, ChevronUp, FolderPlus, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { deleteCategory, orderCategories, saveCategory } from "@/app/admin/actions/catalog";
import type { CategoryFormInput } from "@/lib/server/schemas";
import { useSave } from "./AdminRoot";
import { ConfirmButton, Dialog, Spinner } from "./Dialog";
import { AreaTabs } from "./Filters";
import { AreaField, SelectField, TagsField, TextField } from "./fields";
import { moveItem, PhotoInput } from "./photos";
import { PRODUCT_TABS } from "./tabs";
import { buttonClass, Card, cn, Empty, PageHead, plural, Thumb } from "./ui";

export type CategoryRow = Required<CategoryFormInput> & { slug: string; fallbackImage: string | null; products: number };
const blank: CategoryFormInput = { slug: null, name: "", parent: null, tagline: "", description: "", image: null, sizes: [] };

export function CategoryManager({ rows }: { rows: CategoryRow[] }) {
  const [editing, setEditing] = useState<CategoryFormInput | null>(null);
  const { save, pending } = useSave();
  const roots = rows.filter((c) => !c.parent);
  const childrenOf = (slug: string) => rows.filter((c) => c.parent === slug);

  /** Moves one category among its neighbours, then saves the whole order. */
  const move = (row: CategoryRow, by: number) => {
    const siblings = row.parent ? childrenOf(row.parent) : roots;
    const at = siblings.indexOf(row);
    const moved = moveItem(siblings, at, at + by);
    const order = (row.parent ? roots : moved).flatMap((root) => [root, ...(row.parent === root.slug ? moved : childrenOf(root.slug))]);
    save(() => orderCategories(order.map((c) => c.slug)), { success: "Order saved" });
  };

  const line = (c: CategoryRow, siblings: CategoryRow[]) => {
    const at = siblings.indexOf(c);
    const nested = childrenOf(c.slug);
    return (
      <div className={cn("flex items-center gap-3 px-4 py-2.5 sm:px-5", c.parent && "pl-7 sm:pl-14")}>
        <Thumb src={c.image ?? c.fallbackImage} size={c.parent ? 36 : 44} />
        <div className="min-w-0 flex-1">
          <p className={cn("m-0 line-clamp-2 text-sm text-ink", !c.parent && "font-semibold")}>{c.name}</p>
          <p className="m-0 truncate text-xs text-muted">
            <Link href={`/admin/products?category=${c.slug}`} className="text-accent hover:underline">
              {plural(c.products + nested.reduce((n, x) => n + x.products, 0), "product")}
            </Link>
            {c.tagline ? ` · ${c.tagline}` : ""}
          </p>
        </div>
        <div className="flex shrink-0">
          <button type="button" className={buttonClass("ghost", "icon")} disabled={at === 0 || pending} aria-label={`Move ${c.name} up`} onClick={() => move(c, -1)}>
            <ChevronUp size={16} />
          </button>
          <button type="button" className={buttonClass("ghost", "icon")} disabled={at === siblings.length - 1 || pending} aria-label={`Move ${c.name} down`} onClick={() => move(c, 1)}>
            <ChevronDown size={16} />
          </button>
          <button type="button" className={buttonClass("ghost", "icon")} aria-label={`Edit ${c.name}`} onClick={() => setEditing({ slug: c.slug, name: c.name, parent: c.parent, tagline: c.tagline, description: c.description, image: c.image, sizes: c.sizes })}>
            <Pencil size={15} />
          </button>
          <span className="contents max-sm:hidden">
            <DeleteButton slug={c.slug} name={c.name} />
          </span>
        </div>
      </div>
    );
  };

  return (
    <>
      <PageHead title="Categories" detail="How products are grouped in the shop menu">
        <button type="button" className={buttonClass()} onClick={() => setEditing(blank)}>
          <Plus size={16} /> Add category
        </button>
      </PageHead>
      <AreaTabs tabs={PRODUCT_TABS} />
      <Card className="overflow-hidden">
        {roots.length ? (
          <ul className="m-0 list-none divide-y divide-line p-0">
            {roots.map((root) => (
              <li key={root.slug}>
                {line(root, roots)}
                {childrenOf(root.slug).map((child, _, siblings) => (
                  <div key={child.slug}>{line(child, siblings)}</div>
                ))}
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={FolderPlus} title="No categories yet" detail="Add one, then put products in it." />
        )}
      </Card>
      {editing ? <CategoryDialog key={editing.slug ?? "new"} initial={editing} onClose={() => setEditing(null)} parents={roots.filter((r) => r.slug !== editing.slug)} /> : null}
    </>
  );
}

function DeleteButton({ slug, name, onDone }: { slug: string; name: string; onDone?: () => void }) {
  const { save, pending } = useSave();
  return (
    <ConfirmButton
      title={`Delete ${name}?`}
      detail="The category disappears from the shop menu. Categories that still have products can't be deleted."
      confirmLabel="Delete category"
      className={buttonClass("ghost", "icon")}
      aria-label={`Delete ${name}`}
      pending={pending}
      onConfirm={(close) => save(() => deleteCategory(slug), { success: "Category deleted", done: () => { close(); onDone?.(); }, failed: close })}
    >
      <Trash2 size={15} />
    </ConfirmButton>
  );
}

function CategoryDialog({ initial, onClose, parents }: { initial: CategoryFormInput; onClose: () => void; parents: CategoryRow[] }) {
  const [v, setV] = useState(initial);
  const { save, pending, errors } = useSave();
  const set = <K extends keyof CategoryFormInput>(key: K, value: CategoryFormInput[K]) => setV((now) => ({ ...now, [key]: value }));
  return (
    <Dialog
      open
      onClose={onClose}
      title={initial.slug ? `Edit ${initial.name}` : "Add category"}
      footer={
        <>
          {/* Phones have no room for this in the list. */}
          {initial.slug ? (
            <span className="mr-auto sm:hidden">
              <DeleteButton slug={initial.slug} name={initial.name} onDone={onClose} />
            </span>
          ) : null}
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={buttonClass()} disabled={pending} onClick={() => save(() => saveCategory(v), { success: "Category saved", done: onClose })}>
            {pending ? <Spinner /> : null} Save
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <TextField label="Name" value={v.name} onChange={(x) => set("name", x)} error={errors.name} />
        <SelectField label="Inside" value={v.parent ?? ""} onChange={(x) => set("parent", x || null)} placeholder="Main category" options={parents.map((p) => ({ key: p.slug, label: p.name }))} error={errors.parent} />
        <TextField label="Short line" value={v.tagline} onChange={(x) => set("tagline", x)} error={errors.tagline} hint="Shown on category cards" />
        <AreaField label="Description" value={v.description} onChange={(x) => set("description", x)} error={errors.description} />
        <PhotoInput label="Photo" value={v.image} onChange={(x) => set("image", x)} clearable hint="Leave empty to use a photo from its products" />
        <TagsField label="Clothing sizes" value={v.sizes} onChange={(x) => set("sizes", x)} placeholder="S, M, L" hint="Only for clothes" />
      </div>
    </Dialog>
  );
}
