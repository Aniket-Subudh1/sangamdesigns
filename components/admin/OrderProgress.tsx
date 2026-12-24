"use client";

import { Check, RotateCcw, Truck } from "lucide-react";
import { useState } from "react";
import { setOrderStatus } from "@/app/admin/actions/orders";
import { labelOf, nextStatuses, ORDER_FLOW, ORDER_STATUSES, type OrderStatus } from "@/lib/admin/types";
import { formatPrice } from "@/lib/format";
import { useSave } from "./AdminRoot";
import { Dialog, Spinner } from "./Dialog";
import { Choice, TextField } from "./fields";
import { buttonClass, Card, cn, inputClass, Notice, plural } from "./ui";

const NEXT_LABEL: Partial<Record<OrderStatus, string>> = { new: "Confirm order", confirmed: "Mark packed", packed: "Mark shipped", shipped: "Mark delivered" };

/** Where the order is, with one clear button for the next step. */
export function OrderProgress({ id, number, status, courier, tracking, paid, balance, pieces }: { id: string; number: string; status: OrderStatus; courier: string; tracking: string; paid: number; balance: number; pieces: number }) {
  const [ask, setAsk] = useState<OrderStatus | null>(null);
  const { save, pending } = useSave();
  const at = ORDER_FLOW.indexOf(status);
  const next = at >= 0 ? ORDER_FLOW[at + 1] : undefined;
  const others = nextStatuses(status).filter((s) => s !== next);
  /* Steps with something to fill in or think about open a pop-up first. */
  const go = (to: OrderStatus) => (to === "shipped" || to === "cancelled" || to === "returned" ? setAsk(to) : save(() => setOrderStatus({ id, to }), { success: `${number} is now ${labelOf(ORDER_STATUSES, to).toLowerCase()}` }));

  return (
    <Card className="flex flex-wrap items-center gap-x-6 gap-y-4 px-4 py-4 sm:px-5">
      {at >= 0 ? (
        <ol className="m-0 grid min-w-60 flex-1 list-none grid-cols-5 gap-1.5 p-0">
          {ORDER_FLOW.map((step, i) => (
            <li key={step} aria-current={i === at ? "step" : undefined}>
              <span className={cn("block h-1.5 rounded-full", i <= at ? "bg-accent" : "bg-band")} />
              <span className={cn("mt-1.5 flex items-center gap-1 text-xs", i <= at ? "font-medium text-ink" : "text-muted")}>
                {i < at ? <Check size={11} className="text-accent max-sm:hidden" /> : null} {labelOf(ORDER_STATUSES, step)}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="m-0 min-w-48 flex-1 text-sm text-steel">This order is {labelOf(ORDER_STATUSES, status).toLowerCase()} and doesn&apos;t count as a sale.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {next ? (
          <button type="button" className={buttonClass()} disabled={pending} onClick={() => go(next)}>
            {pending ? <Spinner /> : next === "shipped" ? <Truck size={16} /> : <Check size={16} />} {NEXT_LABEL[status]}
          </button>
        ) : null}
        {at < 0 ? (
          <button type="button" className={buttonClass("secondary")} disabled={pending} onClick={() => go("confirmed")}>
            {pending ? <Spinner /> : <RotateCcw size={15} />} Reopen order
          </button>
        ) : (
          <select aria-label="Change status" value="" disabled={pending} onChange={(e) => e.target.value && go(e.target.value as OrderStatus)} className={cn(inputClass, "w-auto!")}>
            <option value="">Change status…</option>
            {others.map((s) => (
              <option key={s} value={s}>
                {labelOf(ORDER_STATUSES, s)}
              </option>
            ))}
          </select>
        )}
      </div>
      {ask ? <StatusDialog key={ask} to={ask} onClose={() => setAsk(null)} {...{ id, number, courier, tracking, paid, balance, pieces }} /> : null}
    </Card>
  );
}

function StatusDialog({ id, number, to, courier: c, tracking: t, paid, balance, pieces, onClose }: { id: string; number: string; to: OrderStatus; courier: string; tracking: string; paid: number; balance: number; pieces: number; onClose: () => void }) {
  const [courier, setCourier] = useState(c);
  const [tracking, setTracking] = useState(t);
  const [note, setNote] = useState("");
  const [restock, setRestock] = useState<"yes" | "no">("yes");
  const { save, pending } = useSave();
  const title = to === "shipped" ? "Mark as shipped" : to === "cancelled" ? `Cancel ${number}?` : `Return ${number}?`;
  const refund = paid > 0 && to !== "shipped" ? <Notice tone="warning">{formatPrice(paid)} has been paid. If you give it back, record a refund under Payments.</Notice> : null;
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      width={460}
      footer={
        <>
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            {to === "shipped" ? "Not yet" : "Keep order"}
          </button>
          <button type="submit" form="status-change" className={buttonClass(to === "shipped" ? "primary" : "danger")} disabled={pending}>
            {pending ? <Spinner /> : null} {to === "shipped" ? "Mark shipped" : to === "cancelled" ? "Cancel order" : "Mark returned"}
          </button>
        </>
      }
    >
      <form
        id="status-change"
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save(() => setOrderStatus({ id, to, note, ...(to === "shipped" ? { courier, tracking } : { restock: restock === "yes" }) }), { success: `${number} is now ${labelOf(ORDER_STATUSES, to).toLowerCase()}`, done: onClose });
        }}
      >
        {to === "shipped" ? (
          <>
            {balance > 0 ? <Notice tone="warning">{formatPrice(balance)} is still to be paid.</Notice> : null}
            <TextField label="Courier" value={courier} onChange={setCourier} placeholder="India Post, DTDC, Delhivery…" list="couriers" />
            <datalist id="couriers">{["India Post", "DTDC", "Delhivery", "Blue Dart", "Ecom Express", "Professional Couriers", "Hand delivered"].map((n) => <option key={n} value={n} />)}</datalist>
            <TextField label="Tracking number" value={tracking} onChange={setTracking} hint="The customer sees this on their order page" />
          </>
        ) : (
          <>
            {to === "cancelled" ? (
              <p className="m-0 text-sm text-steel">{pieces ? `${plural(pieces, "piece")} will go back into stock.` : "There's no stock to put back."}</p>
            ) : pieces ? (
              <Choice
                label={`Put ${plural(pieces, "piece")} back in stock?`}
                value={restock}
                onChange={setRestock}
                options={[
                  { key: "yes", label: "Yes, can be sold again" },
                  { key: "no", label: "No, damaged or lost" },
                ]}
              />
            ) : null}
            {refund}
            <TextField label="Reason (optional)" value={note} onChange={setNote} />
          </>
        )}
      </form>
    </Dialog>
  );
}
