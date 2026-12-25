"use client";

import { Copy, ExternalLink, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { copyProduct, deleteProduct, saveProduct } from "@/app/admin/actions/catalog";
import { formatDateTime } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import type { FormChoices } from "@/lib/server/product-form";
import type { ProductFormInput } from "@/lib/server/schemas";
import { useSave } from "./AdminRoot";
import { ConfirmButton, Spinner } from "./Dialog";
import { AreaField, NumberField, SelectField, Switch, TagsField, TextField, useUnsavedWarning } from "./fields";
import { PhotoList } from "./photos";
import { buttonClass, Card, CardHead, cn, labelClass, Line, Page, PageHead, Pill } from "./ui";

type Saved = { slug: string; updatedAt: Date; sold: number; deletable: boolean; costLines?: { label: string; amount: number }[] };
const body = "grid gap-4 px-4 pb-5 sm:px-5";

/** "bodyFabric" in the old cost sheets reads as "Body fabric". */
function readable(label: string) {
  const words = label.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
  return words[0].toUpperCase() + words.slice(1);
}

export function ProductForm({ initial, choices, showCost, canStock, saved }: { initial: ProductFormInput; choices: FormChoices; showCost: boolean; canStock: boolean; saved?: Saved }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [onRequest, setOnRequest] = useState(Boolean(initial.id) && initial.price === null);
  const { save, pending, errors } = useSave();
  const other = useSave();
  const set = <K extends keyof ProductFormInput>(key: K, value: ProductFormInput[K]) => setV((now) => ({ ...now, [key]: value }));
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  useUnsavedWarning(dirty && !pending);
  const ids = useId();
  const profit = v.price !== null && v.cost ? v.price - v.cost : null;

  const submit = () => {
    /* Reads back a clear message instead of quietly saving "on request". */
    if (v.price === null && !onRequest) return save(async () => ({ ok: false, error: "Enter a price, or turn on “Price on request”.", fields: { price: "Enter a price" } }));
    save(() => saveProduct({ ...v, price: onRequest ? null : v.price }), {
      success: v.id ? "Saved. The shop is up to date." : "Product added",
      done: ({ id }) => {
        if (!v.id) router.push(`/admin/products/${id}`);
      },
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Page>
        <PageHead
          back={{ href: "/admin/products", label: "Products" }}
          title={saved ? initial.name : "Add product"}
          detail={saved ? `${initial.skus.join(", ")} · Last changed ${formatDateTime(saved.updatedAt)}` : "It shows in the shop as soon as you save, unless you hide it"}
        >
          {saved && !initial.hidden ? (
            <a href={`/product/${saved.slug}`} target="_blank" className={buttonClass("secondary")}>
              <ExternalLink size={15} /> View in shop
            </a>
          ) : null}
          <button type="submit" disabled={pending || (Boolean(saved) && !dirty)} className={buttonClass()}>
            {pending ? <Spinner /> : null} {saved ? "Save changes" : "Add product"}
          </button>
        </PageHead>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
          <div className="grid gap-4">
            <Card>
              <CardHead title="Photos" />
              <div className={body}>
                <PhotoList label="Drag to reorder. The first photo is the main one." value={v.images} onChange={(update) => setV((now) => ({ ...now, images: update(now.images) }))} />
              </div>
            </Card>
            <Card>
              <CardHead title="Details" />
              <div className={body}>
                <TextField label="Name" value={v.name} onChange={(x) => set("name", x)} error={errors.name} placeholder="Blue fish table mats" required />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TagsField label="Item codes" value={v.skus} onChange={(x) => set("skus", x.map((s) => s.toUpperCase()))} error={errors.skus ?? errors["skus.0"]} placeholder="TM12" hint="Press Enter after each. More than one means identical pieces." />
                  <SelectField label="Category" value={v.category} onChange={(x) => set("category", x)} options={choices.categories} placeholder="Choose a category" error={errors.category} required />
                </div>
                <AreaField label="Description" value={v.description} onChange={(x) => set("description", x)} error={errors.description} rows={5} />
              </div>
            </Card>
            <Card>
              <CardHead title="Size, colours and pattern" detail="Shoppers use these to filter and search" />
              <div className={body}>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <NumberField label="Width (inches)" value={v.dimensionsIn?.w || null} decimals onChange={(w) => set("dimensionsIn", w === null && !v.dimensionsIn?.l ? null : { w: w ?? 0, l: v.dimensionsIn?.l ?? 0 })} error={errors["dimensionsIn.w"]} />
                  <NumberField label="Length (inches)" value={v.dimensionsIn?.l || null} decimals onChange={(l) => set("dimensionsIn", l === null && !v.dimensionsIn?.w ? null : { w: v.dimensionsIn?.w ?? 0, l: l ?? 0 })} error={errors["dimensionsIn.l"]} />
                  <SelectField label="Bed size" className="col-span-2 sm:col-span-1" value={v.sizeLabel ?? ""} onChange={(x) => set("sizeLabel", (x || null) as ProductFormInput["sizeLabel"])} placeholder="Not a bed size" options={["Single", "Queen", "King"].map((s) => ({ key: s, label: s }))} />
                </div>
                <TextField label="What's in the set" value={v.setComposition} onChange={(x) => set("setComposition", x)} placeholder="Set of 6 mats" list={`${ids}-sets`} hint="Leave empty for a single piece" />
                <datalist id={`${ids}-sets`}>{choices.setNames.map((s) => <option key={s} value={s} />)}</datalist>
                <ColorsField value={v.colors} onChange={(x) => set("colors", x)} known={choices.colors} />
                <TagsField label="Patterns" value={v.patterns} onChange={(x) => set("patterns", x)} suggestions={choices.patterns} placeholder="Ajrakh" />
                <TagsField label="Clothing sizes" value={v.sizes} onChange={(x) => set("sizes", x)} placeholder="S, M, L" hint="Only for clothes" />
              </div>
            </Card>
            <Card>
              <CardHead title="Same design in other colours" detail="Pieces in the same group link to each other on the product page" />
              <div className={cn(body, "sm:grid-cols-2")}>
                <TextField label="Group name" value={v.variantGroup} onChange={(x) => set("variantGroup", x)} placeholder="fish-mats" list={`${ids}-groups`} />
                <datalist id={`${ids}-groups`}>{choices.groups.map((s) => <option key={s} value={s} />)}</datalist>
                <TextField label="This one is" value={v.variantLabel} onChange={(x) => set("variantLabel", x)} placeholder="Blue" />
              </div>
            </Card>
          </div>

          <div className="grid gap-4">
            <Card>
              <CardHead title="Price" />
              <div className={body}>
                <NumberField label="Price" prefix="₹" value={onRequest ? null : v.price} onChange={(x) => set("price", x)} disabled={onRequest} error={errors.price} />
                <Switch label="Price on request" detail="Shoppers message you instead of buying online" checked={onRequest} onChange={setOnRequest} />
                {showCost ? (
                  <div className="grid gap-3 border-t border-line pt-4">
                    <NumberField label="What it cost to make" prefix="₹" value={v.cost} onChange={(x) => set("cost", x)} error={errors.cost} hint="Private. Never shown in the shop." />
                    {profit !== null && !onRequest ? (
                      <Line label="Profit per piece">
                        {formatPrice(profit)} <span className="text-muted">({Math.round((profit / v.price!) * 100)}%)</span>
                      </Line>
                    ) : null}
                    {saved?.costLines?.length ? (
                      <details className="text-[13px]">
                        <summary className="-my-2 w-fit cursor-pointer py-2.5 text-accent">Cost sheet from the notebook</summary>
                        <div className="mt-2 grid gap-1">
                          {saved.costLines.map((l) => (
                            <Line key={l.label} label={readable(l.label)}>
                              {formatPrice(l.amount)}
                            </Line>
                          ))}
                        </div>
                      </details>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </Card>
            <Card>
              <CardHead title="Stock" detail={saved?.sold ? `${saved.sold} sold so far` : undefined}>
                {saved && canStock ? (
                  <Link href={`/admin/stock/history?product=${initial.id}`} className="-my-2.5 inline-flex min-h-10 shrink-0 items-center px-1 text-xs font-medium text-accent hover:underline">
                    History
                  </Link>
                ) : null}
              </CardHead>
              <div className={cn(body, "grid-cols-2")}>
                <NumberField label="Pieces in stock" value={v.stock} onChange={(x) => set("stock", x ?? 0)} error={errors.stock} disabled={!canStock} />
                <NumberField label="Warn me at" value={v.lowStockAt} onChange={(x) => set("lowStockAt", x ?? 0)} error={errors.lowStockAt} hint="0 = no warning" />
              </div>
            </Card>
            <Card>
              <CardHead title="In the shop">{initial.hidden ? <Pill>Hidden</Pill> : null}</CardHead>
              <div className={body}>
                <Switch label="Show in the shop" detail="Turn off to hide it without deleting" checked={!v.hidden} onChange={(on) => set("hidden", !on)} />
                <Switch label="Favourite piece" detail="Shown on the home page" checked={v.featured} onChange={(on) => set("featured", on)} />
              </div>
            </Card>
            <Card>
              <CardHead title="Private notes" detail="Only people with admin access see these" />
              <div className={body}>
                <AreaField label="Notes" value={v.privateNotes} onChange={(x) => set("privateNotes", x)} rows={3} />
              </div>
            </Card>
            {saved ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={buttonClass("secondary", "sm")} disabled={other.pending} onClick={() => other.save(() => copyProduct(initial.id!), { success: "Copied. The copy is hidden until you're ready.", done: ({ id }) => router.push(`/admin/products/${id}`) })}>
                  <Copy size={14} /> Make a copy
                </button>
                {saved.deletable ? (
                  <ConfirmButton
                    title="Delete this product?"
                    detail={
                      <>
                        <strong className="text-ink">{initial.name}</strong> will be removed from the shop and the admin. This can&apos;t be undone.
                      </>
                    }
                    confirmLabel="Delete product"
                    pending={other.pending}
                    onConfirm={() => other.save(() => deleteProduct(initial.id!), { success: "Product deleted", done: () => router.push("/admin/products") })}
                  >
                    <Trash2 size={14} /> Delete
                  </ConfirmButton>
                ) : (
                  <p className="m-0 self-center text-xs text-muted">It&apos;s on past orders, so it can be hidden but not deleted.</p>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </Page>
    </form>
  );
}

function ColorsField({ value, onChange, known }: { value: ProductFormInput["colors"]; onChange: (value: ProductFormInput["colors"]) => void; known: FormChoices["colors"] }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [hex, setHex] = useState("#0f7078");
  const has = (n: string) => value.some((c) => c.name.toLowerCase() === n.toLowerCase());
  const add = () => {
    if (!name.trim() || has(name.trim())) return;
    onChange([...value, { name: name.trim(), value: hex }]);
    setName("");
    setAdding(false);
  };
  const dot = "size-4 shrink-0 rounded-full border border-black/15";
  return (
    <div className="grid gap-1.5">
      <span className={labelClass}>Colours</span>
      {value.length ? (
        <div className="flex flex-wrap gap-1.5">
          {value.map((c, i) => (
            <span key={`${i}-${c.name}`} className="inline-flex items-center gap-2 rounded-lg bg-band pr-0.5 pl-2.5 text-[13px]">
              <span className={dot} style={{ background: c.value }} /> {c.name}
              <button type="button" onClick={() => onChange(value.filter((x) => x !== c))} aria-label={`Remove ${c.name}`} className="grid size-8 place-items-center text-muted hover:text-danger pointer-coarse:size-10">
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {known
          .filter((c) => !has(c.name))
          .map((c) => (
            <button key={c.name} type="button" title={`Add ${c.name}`} aria-label={`Add ${c.name}`} onClick={() => onChange([...value, c])} className="grid size-8 place-items-center rounded-full border border-line hover:border-accent pointer-coarse:size-10">
              <span className="size-5 rounded-full border border-black/15" style={{ background: c.value }} />
            </button>
          ))}
        <button type="button" onClick={() => setAdding(!adding)} aria-expanded={adding} aria-label="Add another colour" className="grid size-8 place-items-center rounded-full border border-dashed border-muted/60 text-muted hover:border-accent hover:text-accent pointer-coarse:size-10">
          <Plus size={13} />
        </button>
      </div>
      {adding ? (
        <div className="flex items-end gap-2">
          <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} aria-label="Colour" className="h-10 w-12 shrink-0 cursor-pointer rounded-xl border border-line bg-card p-1" />
          <TextField label="Colour name" value={name} onChange={setName} className="flex-1" />
          <button type="button" className={buttonClass("secondary")} onClick={add} disabled={!name.trim()}>
            Add
          </button>
        </div>
      ) : null}
    </div>
  );
}
