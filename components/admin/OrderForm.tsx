"use client";

import { Minus, PackagePlus, PencilLine, Plus, Trash2, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { CustomerChoice } from "@/app/admin/api/pick-customers/route";
import { saveOrder } from "@/app/admin/actions/orders";
import { lookUpCredit } from "@/app/admin/actions/requests";
import { type Channel, CHANNELS, labelOf, PAYMENT_METHODS, type PaymentMethod } from "@/lib/admin/types";
import { formatPrice } from "@/lib/format";
import { INDIAN_STATES } from "@/lib/india";
import type { OrderFormInput } from "@/lib/server/schemas";
import { useSave } from "./AdminRoot";
import { Spinner } from "./Dialog";
import { AreaField, NumberField, NumberInput, SelectField, Switch, TextField, useUnsavedWarning } from "./fields";
import { ProductPicker } from "./ProductPicker";
import { buttonClass, Card, CardHead, cn, inputClass, Line, Notice, Page, PageHead, Thumb } from "./ui";
import { useLookup } from "./useLookup";

export type DraftItem = { key: string; id?: string; productId: string | null; name: string; sku: string; image: string | null; qty: number; price: number | null; /** Most that can be sold; null for made-to-order lines. */ available: number | null };
export type OrderDraft = Omit<OrderFormInput, "items" | "payment"> & { items: DraftItem[] };

const readCustomers = (body: unknown) => (body as { customers: CustomerChoice[] }).customers;
const body = "grid gap-4 px-4 pb-5 sm:px-5";

export function OrderForm({ initial, number, paid = 0, today, from }: { initial: OrderDraft; number?: string; paid?: number; today: string; /** The order whose pieces this one replaces. */ from?: { id: string; number: string } }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [picking, setPicking] = useState(false);
  const [suggest, setSuggest] = useState(false);
  const [takePayment, setTakePayment] = useState(false);
  const [amount, setAmount] = useState<number | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [reference, setReference] = useState("");
  const { save, pending, errors } = useSave();
  const [problem, setProblem] = useState<string | null>(null);
  const states = useId();
  const set = <K extends keyof OrderDraft>(key: K, value: OrderDraft[K]) => setV((now) => ({ ...now, [key]: value }));
  const setItem = (key: string, change: Partial<DraftItem>) => set("items", v.items.map((i) => (i.key === key ? { ...i, ...change } : i)));
  const setCustomer = (change: Partial<OrderDraft["customer"]>) => set("customer", { ...v.customer, ...change });
  const setAddress = (change: Partial<OrderDraft["address"]>) => set("address", { ...v.address, ...change });
  useUnsavedWarning(!pending && JSON.stringify(v) !== JSON.stringify(initial));

  const lookFor = suggest ? (v.customer.name.trim().length >= 2 ? v.customer.name.trim() : "") : "";
  const matches = useLookup(lookFor ? `/admin/api/pick-customers?q=${encodeURIComponent(lookFor)}` : null, readCustomers);

  const subtotal = v.items.reduce((sum, i) => sum + i.qty * (i.price ?? 0), 0);
  const total = subtotal - v.discount + v.shipping;
  const [credit, setCredit] = useState<{ code: string; left: number } | null>(null);
  const [code, setCode] = useState("");
  const looking = useSave();
  const carried = v.exchange?.amount ?? credit?.left ?? 0;
  const covered = Math.min(carried, Math.max(0, total));
  const toPay = total - covered;
  const picked = new Map<string, number>();
  for (const i of v.items) if (i.productId) picked.set(i.productId, (picked.get(i.productId) ?? 0) + i.qty);

  const submit = () => {
    const unpriced = v.items.find((i) => i.price === null || !i.name.trim());
    const message = !v.items.length ? "Add at least one item." : unpriced ? (unpriced.name.trim() ? `Enter a price for ${unpriced.name}.` : "Give each custom item a name.") : total < 0 ? "The discount is more than the items cost." : null;
    setProblem(message);
    if (message) return;
    save(
      () =>
        saveOrder({
          ...v,
          items: v.items.map((i) => ({ id: i.id, productId: i.productId, name: i.name, sku: i.sku, qty: i.qty, price: i.price ?? undefined })),
          creditCode: credit?.code ?? "",
          payment: !v.id && takePayment && amount ? { amount, method, reference, note: "", at: v.placedOn ?? undefined } : null,
        }),
      { success: ({ number: n }) => (v.id ? `Order ${n} saved` : `Order ${n} created`), done: ({ id }) => router.push(`/admin/orders/${id}`) },
    );
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Page>
        <PageHead back={v.id ? { href: `/admin/orders/${v.id}`, label: `Order ${number}` } : from ? { href: `/admin/orders/${from.id}`, label: `Order ${from.number}` } : { href: "/admin/orders", label: "Orders" }} title={v.id ? `Edit order ${number}` : from ? "Exchange order" : "New order"} detail={v.id ? "Stock changes with the items you add or remove" : from ? `Replaces what came back from ${from.number}. Saving takes the new pieces out of stock.` : "Saving takes the pieces out of stock"} />
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
          <div className="grid gap-4">
            <Card>
              <CardHead title="Items" />
              <div className="px-4 pb-5 sm:px-5">
                {v.items.length ? (
                  <ul className="m-0 mb-4 list-none divide-y divide-line p-0">
                    {v.items.map((i) => (
                      <li key={i.key} className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 first:pt-0 sm:grid-cols-[44px_minmax(0,1fr)_auto_8rem_auto]">
                        <Thumb src={i.image} size={44} />
                        <div className="min-w-0">
                          {i.productId ? (
                            <>
                              <p className="m-0 truncate text-sm font-medium text-ink">{i.name}</p>
                              <p className="m-0 text-xs text-muted">
                                {i.sku}
                                {i.available !== null ? ` · ${i.available} available` : ""}
                              </p>
                            </>
                          ) : (
                            <input aria-label="Item name" value={i.name} onChange={(e) => setItem(i.key, { name: e.target.value })} placeholder="What are you making?" className={inputClass} />
                          )}
                        </div>
                        <button type="button" aria-label={`Remove ${i.name || "item"}`} onClick={() => set("items", v.items.filter((x) => x.key !== i.key))} className={cn(buttonClass("ghost", "icon"), "sm:order-last")}>
                          <Trash2 size={15} />
                        </button>
                        <div className="col-start-2 flex w-fit items-center rounded-xl border border-line sm:col-start-auto">
                          <button type="button" aria-label="One less" className="grid size-10 place-items-center rounded-lg text-steel hover:bg-band disabled:opacity-30" disabled={i.qty <= 1} onClick={() => setItem(i.key, { qty: i.qty - 1 })}>
                            <Minus size={13} />
                          </button>
                          <span className="w-6 text-center text-sm font-medium tabular-nums">{i.qty}</span>
                          <button type="button" aria-label="One more" className="grid size-10 place-items-center rounded-lg text-steel hover:bg-band disabled:opacity-30" disabled={i.available !== null && (picked.get(i.productId ?? "") ?? 0) >= i.available} onClick={() => setItem(i.key, { qty: i.qty + 1 })}>
                            <Plus size={13} />
                          </button>
                        </div>
                        <NumberInput aria-label={`Price of ${i.name || "item"}`} prefix="₹" value={i.price} onChange={(price) => setItem(i.key, { price })} className="col-start-3 row-start-2 w-28 sm:col-start-auto sm:row-start-auto sm:w-auto" />
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={buttonClass("secondary")} onClick={() => setPicking(true)}>
                    <PackagePlus size={16} /> Add from catalogue
                  </button>
                  <button type="button" className={buttonClass("ghost")} onClick={() => set("items", [...v.items, { key: crypto.randomUUID(), productId: null, name: "", sku: "CUSTOM", image: null, qty: 1, price: null, available: null }])}>
                    <PencilLine size={15} /> Add a made-to-order item
                  </button>
                </div>
              </div>
            </Card>

            <Card>
              <CardHead title="Customer" />
              <div className={body}>
                <div className="relative">
                  <TextField label="Name" value={v.customer.name} autoComplete="off" onChange={(name) => { setCustomer({ name }); setSuggest(true); }} onBlur={() => window.setTimeout(() => setSuggest(false), 150)} error={errors["customer.name"]} required hint={v.id ? undefined : "Start typing to find a past customer"} />
                  {lookFor && matches?.length ? (
                    <ul className="absolute inset-x-0 top-[68px] z-10 m-0 list-none rounded-xl border border-line bg-card p-1 shadow-pop">
                      {matches.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-band"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setV((now) => ({ ...now, customer: { name: c.name, phone: c.phone, email: c.email }, address: c.address }));
                              setSuggest(false);
                            }}
                          >
                            <UserRound size={16} className="shrink-0 text-muted" />
                            <span className="min-w-0">
                              <span className="block truncate text-sm text-ink">{c.name}</span>
                              <span className="block truncate text-xs text-muted">{[c.phone, c.address.city].filter(Boolean).join(" · ")}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Phone" type="tel" value={v.customer.phone} onChange={(phone) => setCustomer({ phone })} error={errors["customer.phone"]} autoComplete="off" />
                  <TextField label="Email" type="email" value={v.customer.email} onChange={(email) => setCustomer({ email })} error={errors["customer.email"]} autoComplete="off" />
                </div>
                <TextField label="Address" value={v.address.line} onChange={(line) => setAddress({ line })} error={errors["address.line"]} autoComplete="off" placeholder="House, street, area" />
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <TextField label="City" value={v.address.city} onChange={(city) => setAddress({ city })} error={errors["address.city"]} autoComplete="off" />
                  <TextField label="State" value={v.address.state} onChange={(state) => setAddress({ state })} error={errors["address.state"]} autoComplete="off" list={states} />
                  <datalist id={states}>{INDIAN_STATES.map((s) => <option key={s} value={s} />)}</datalist>
                  <TextField label="PIN code" value={v.address.pin} onChange={(pin) => setAddress({ pin })} error={errors["address.pin"]} inputMode="numeric" maxLength={6} autoComplete="off" />
                </div>
              </div>
            </Card>

            <Card>
              <CardHead title="Notes" />
              <div className={body}>
                <AreaField label="From the customer" value={v.notes} onChange={(x) => set("notes", x)} rows={2} hint="Printed on the packing slip" />
                <AreaField label="Private" value={v.privateNotes} onChange={(x) => set("privateNotes", x)} rows={2} hint="Only your team sees this" />
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:sticky lg:top-1">
            <Card>
              <CardHead title="Order" />
              <div className={cn(body, "grid-cols-2")}>
                <SelectField label="Came from" value={v.channel} onChange={(x) => set("channel", x as Channel)} options={CHANNELS} disabled={initial.channel === "website" && Boolean(v.id)} />
                <TextField label="Date" type="date" value={v.placedOn ?? today} max={today} onChange={(x) => set("placedOn", x || null)} />
              </div>
            </Card>
            <Card>
              <CardHead title="Total" />
              <div className={body}>
                <Line label="Items">{formatPrice(subtotal)}</Line>
                <div className="grid grid-cols-2 gap-4">
                  <NumberField label="Discount" prefix="₹" value={v.discount || null} onChange={(x) => set("discount", x ?? 0)} error={errors.discount} placeholder="0" />
                  <NumberField label="Shipping" prefix="₹" value={v.shipping || null} onChange={(x) => set("shipping", x ?? 0)} error={errors.shipping} placeholder="0" />
                </div>
                <div className="border-t border-line pt-3">
                  <Line label="Total" strong>
                    <span className="text-lg">{formatPrice(total)}</span>
                  </Line>
                  {paid ? <Line label="Already paid">{formatPrice(paid)}</Line> : null}
                  {carried ? (
                    <>
                      <Line label={from ? `From order ${from.number}` : `Store credit ${credit?.code}`}>−{formatPrice(covered)}</Line>
                      <Line label="Left to pay" strong>{formatPrice(toPay)}</Line>
                      {carried > covered ? <p className="m-0 mt-1 text-xs text-muted">{formatPrice(carried - covered)} {from ? "stays as store credit for them." : "stays on the code."}</p> : null}
                    </>
                  ) : null}
                </div>
                {!v.id && !from ? (
                  credit ? (
                    <button type="button" className={cn(buttonClass("ghost", "sm"), "w-fit")} onClick={() => setCredit(null)}>
                      <Trash2 size={14} /> Remove store credit
                    </button>
                  ) : (
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                      <TextField
                        label="Store credit code (optional)"
                        value={code}
                        onChange={setCode}
                        maxLength={20}
                        autoComplete="off"
                        error={looking.errors.creditCode}
                        onKeyDown={(e) => {
                          /* Enter checks the code and doesn't create the order. */
                          if (e.key !== "Enter") return;
                          e.preventDefault();
                          if (code.trim()) looking.save(() => lookUpCredit({ code }), { done: setCredit });
                        }}
                      />
                      <button type="button" className={cn(buttonClass("secondary"), "mt-[26px]")} disabled={looking.pending || !code.trim()} onClick={() => looking.save(() => lookUpCredit({ code }), { done: setCredit })}>
                        {looking.pending ? <Spinner /> : null} Apply
                      </button>
                    </div>
                  )
                ) : null}
                {!v.id ? (
                  <div className="grid gap-4 border-t border-line pt-4">
                    <Switch
                      label="Payment received"
                      checked={takePayment}
                      onChange={(on) => {
                        setTakePayment(on);
                        if (on && amount === null) setAmount(toPay > 0 ? toPay : null);
                      }}
                    />
                    {takePayment ? (
                      <>
                        <div className="grid grid-cols-2 gap-4">
                          <NumberField label="Amount" prefix="₹" value={amount} onChange={setAmount} error={errors.payment ?? errors["payment.amount"]} />
                          <SelectField label="Paid by" value={method} onChange={(x) => setMethod(x as PaymentMethod)} options={PAYMENT_METHODS} />
                        </div>
                        <TextField label="Reference (optional)" value={reference} onChange={setReference} placeholder={`${labelOf(PAYMENT_METHODS, method)} number or note`} />
                        {amount !== null && amount < toPay ? <Notice tone="warning">{formatPrice(toPay - amount)} will be left to pay.</Notice> : null}
                      </>
                    ) : null}
                  </div>
                ) : null}
                {problem ? (
                  <div role="alert">
                    <Notice tone="danger">{problem}</Notice>
                  </div>
                ) : null}
                <button type="submit" className={buttonClass()} disabled={pending}>
                  {pending ? <Spinner /> : null} {v.id ? "Save order" : "Create order"}
                </button>
              </div>
            </Card>
          </div>
        </div>
      </Page>
      <ProductPicker
        open={picking}
        onClose={() => setPicking(false)}
        picked={picked}
        onPick={(p) => {
          setV((now) => {
            const line = now.items.find((i) => i.productId === p.id);
            /* Pieces this order already holds count as available to it. */
            const held = initial.items.find((i) => i.productId === p.id);
            if (line) return { ...now, items: now.items.map((i) => (i === line ? { ...i, qty: i.qty + 1 } : i)) };
            return { ...now, items: [...now.items, { key: p.id, productId: p.id, name: p.name, sku: p.sku, image: p.image, qty: 1, price: p.price, available: held?.available ?? p.stock }] };
          });
        }}
        footer={
          <button type="button" className={buttonClass()} onClick={() => setPicking(false)}>
            Done
          </button>
        }
      />
    </form>
  );
}
