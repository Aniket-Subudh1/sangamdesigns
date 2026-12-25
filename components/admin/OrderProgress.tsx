"use client";

import { Check, RotateCcw, Truck } from "lucide-react";
import { useState } from "react";
import { setOrderStatus } from "@/app/admin/actions/orders";
import { labelOf, nextStatuses, ORDER_FLOW, ORDER_STATUSES, type OrderStatus, RETURNABLE_STATUSES } from "@/lib/admin/types";
import { formatPrice } from "@/lib/format";
import { useSave } from "./AdminRoot";
import { Dialog, Spinner } from "./Dialog";
import { TextField } from "./fields";
import type { PickPiece } from "./PiecePicker";
import { StartReturnDialog } from "./ReturnDialog";
import { buttonClass, Card, cn, inputClass, Notice, plural } from "./ui";

const NEXT_LABEL: Partial<Record<OrderStatus, string>> = { new: "Confirm order", confirmed: "Mark packed", packed: "Mark shipped", shipped: "Mark delivered" };

type Facts = { id: string; number: string; courier: string; tracking: string; cashPaid: number; creditPaid: number; balance: number; /** Pieces that go back into stock if it's cancelled. */ pieces: number };

/** Where the order is, with one clear button for the next step. */
export function OrderProgress({ id, number, status, courier, tracking, cashPaid, creditPaid, balance, pieces, returnable }: Facts & { status: OrderStatus; /** Pieces that can still come back. Empty while a return is open. */ returnable: PickPiece[] }) {
  const [ask, setAsk] = useState<"shipped" | "cancelled" | "return" | null>(null);
  const { save, pending } = useSave();
  const at = ORDER_FLOW.indexOf(status);
  const next = at >= 0 ? ORDER_FLOW[at + 1] : undefined;
  const others = nextStatuses(status).filter((s) => s !== next);
  /* Steps with something to fill in or think about open a pop-up first. */
  const go = (to: OrderStatus) => (to === "shipped" || to === "cancelled" ? setAsk(to) : save(() => setOrderStatus({ id, to }), { success: `${number} is now ${labelOf(ORDER_STATUSES, to).toLowerCase()}` }));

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
          <select aria-label="Change status" value="" disabled={pending} onChange={(e) => (e.target.value === "return" ? setAsk("return") : e.target.value && go(e.target.value as OrderStatus))} className={cn(inputClass, "w-auto!")}>
            <option value="">Change status…</option>
            {others.map((s) => (
              <option key={s} value={s}>
                {labelOf(ORDER_STATUSES, s)}
              </option>
            ))}
            {RETURNABLE_STATUSES.includes(status) && returnable.length ? <option value="return">Start a return…</option> : null}
          </select>
        )}
      </div>
      {ask === "return" ? <StartReturnDialog {...{ id, number }} pieces={returnable} onClose={() => setAsk(null)} /> : ask ? <StatusDialog key={ask} to={ask} onClose={() => setAsk(null)} {...{ id, number, courier, tracking, cashPaid, creditPaid, balance, pieces }} /> : null}
    </Card>
  );
}

function StatusDialog({ id, number, to, courier: c, tracking: t, cashPaid, creditPaid, balance, pieces, onClose }: Facts & { to: "shipped" | "cancelled"; onClose: () => void }) {
  const [courier, setCourier] = useState(c);
  const [tracking, setTracking] = useState(t);
  const [note, setNote] = useState("");
  const { save, pending } = useSave();
  const shipping = to === "shipped";
  return (
    <Dialog
      open
      onClose={onClose}
      title={shipping ? "Mark as shipped" : `Cancel ${number}?`}
      width={460}
      footer={
        <>
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            {shipping ? "Not yet" : "Keep order"}
          </button>
          <button type="submit" form="status-change" className={buttonClass(shipping ? "primary" : "danger")} disabled={pending}>
            {pending ? <Spinner /> : null} {shipping ? "Mark shipped" : "Cancel order"}
          </button>
        </>
      }
    >
      <form
        id="status-change"
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save(() => setOrderStatus({ id, to, note, ...(shipping && { courier, tracking }) }), { success: `${number} is now ${to}`, done: onClose });
        }}
      >
        {shipping ? (
          <>
            {balance > 0 ? <Notice tone="warning">{formatPrice(balance)} is still to be paid.</Notice> : null}
            <TextField label="Courier" value={courier} onChange={setCourier} placeholder="India Post, DTDC, Delhivery…" list="couriers" />
            <datalist id="couriers">{["India Post", "DTDC", "Delhivery", "Blue Dart", "Ecom Express", "Professional Couriers", "Hand delivered"].map((n) => <option key={n} value={n} />)}</datalist>
            <TextField label="Tracking number" value={tracking} onChange={setTracking} hint="The customer sees this on their order page" />
          </>
        ) : (
          <>
            <p className="m-0 text-sm text-steel">{pieces ? `${plural(pieces, "piece")} will go back into stock.` : "There's no stock to put back."}</p>
            {cashPaid > 0 ? <Notice tone="warning">{formatPrice(cashPaid)} has been paid. It&apos;s added to Refund to send, so it isn&apos;t forgotten.</Notice> : null}
            {creditPaid > 0 ? <Notice>{formatPrice(creditPaid)} goes back on their store credit code.</Notice> : null}
            <TextField label="Reason (optional)" value={note} onChange={setNote} maxLength={300} hint="Only your team sees this" />
          </>
        )}
      </form>
    </Dialog>
  );
}
