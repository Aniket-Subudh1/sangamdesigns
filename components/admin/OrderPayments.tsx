"use client";

import { Plus, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { addPayment, deletePayment } from "@/app/admin/actions/orders";
import { CREDIT, PAYMENT_METHODS, paidByLabel, type PaymentMethod } from "@/lib/admin/types";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import type { Payment } from "@/lib/server/docs";
import { useSave } from "./AdminRoot";
import { ConfirmButton, Dialog, Spinner } from "./Dialog";
import { Choice, NumberField, TextField } from "./fields";
import { buttonClass, Card, CardHead } from "./ui";

export function OrderPayments({ id, payments, total, paid, balance, closed, refundWaiting, today }: { id: string; payments: Payment[]; total: number; paid: number; balance: number; /** Cancelled or returned: money can only go back. */ closed: boolean; /** A refund is on its way through a cancellation or return, so it isn't recorded here. */ refundWaiting: boolean; today: string }) {
  const [form, setForm] = useState<"in" | "refund" | null>(null);
  const { save, pending } = useSave();
  return (
    <Card>
      <CardHead title="Payments" detail={balance > 0 && !closed ? `${formatPrice(paid)} of ${formatPrice(total)} received` : undefined} />
      {payments.length ? (
        <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="m-0 text-sm text-ink">
                  {p.amount > 0 ? paidByLabel(p.method) : p.method === CREDIT ? "Moved to store credit" : `Refund · ${paidByLabel(p.method)}`}
                  {p.reference ? <span className="text-muted"> · {p.reference}</span> : null}
                </p>
                <p className="m-0 truncate text-xs text-muted">
                  {formatDate(p.at)} · {p.by}
                  {p.note ? ` · ${p.note}` : ""}
                </p>
              </div>
              <span className={`text-sm font-semibold tabular-nums ${p.amount < 0 ? "text-danger" : ""}`}>
                {p.amount < 0 ? "−" : ""}
                {formatPrice(Math.abs(p.amount))}
              </span>
              <ConfirmButton title="Remove this entry?" detail="Use this only to fix a mistake. If you gave money back, record a refund instead. The order history keeps a note of it." confirmLabel="Remove entry" className={buttonClass("ghost", "icon")} aria-label={`Remove ${formatPrice(p.amount)} payment`} pending={pending} onConfirm={(close) => save(() => deletePayment({ id, paymentId: p.id }), { success: "Entry removed", done: close, failed: close })}>
                <Trash2 size={14} />
              </ConfirmButton>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
        <span className="mr-auto text-sm">
          {refundWaiting ? (
            <span className="text-muted">The refund is waiting under {closed ? "Cancellation or return" : "Return"} above</span>
          ) : closed ? (
            <span className="text-muted">{paid > 0 ? `${formatPrice(paid)} received and not refunded` : payments.length ? "Everything was refunded" : "Nothing was paid"}</span>
          ) : balance > 0 ? (
            <>
              <strong className="font-semibold text-danger">{formatPrice(balance)}</strong> <span className="text-muted">left to pay</span>
            </>
          ) : balance < 0 ? (
            <>
              <strong className="font-semibold text-danger">{formatPrice(-balance)}</strong> <span className="text-muted">to give back</span>
            </>
          ) : (
            <span className="font-medium text-success">Fully paid</span>
          )}
        </span>
        {paid > 0 && !refundWaiting ? (
          <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setForm("refund")}>
            <Undo2 size={14} /> Refund
          </button>
        ) : null}
        {balance > 0 && !closed ? (
          <button type="button" className={buttonClass("primary", "sm")} onClick={() => setForm("in")}>
            <Plus size={15} /> Record payment
          </button>
        ) : null}
      </div>
      {form ? <PaymentDialog key={form} id={id} refund={form === "refund"} max={form === "refund" ? paid : balance} today={today} onClose={() => setForm(null)} /> : null}
    </Card>
  );
}

function PaymentDialog({ id, refund, max, today, onClose }: { id: string; refund: boolean; max: number; today: string; onClose: () => void }) {
  const [amount, setAmount] = useState<number | null>(max);
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [day, setDay] = useState(today);
  const { save, pending, errors } = useSave();
  return (
    <Dialog
      open
      onClose={onClose}
      title={refund ? "Record a refund" : "Record a payment"}
      detail={refund ? `Up to ${formatPrice(max)}` : `${formatPrice(max)} left to pay`}
      width={460}
      footer={
        <>
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="payment" className={buttonClass()} disabled={pending || !amount}>
            {pending ? <Spinner /> : null} Save {refund ? "refund" : "payment"}
          </button>
        </>
      }
    >
      <form
        id="payment"
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!amount) return;
          save(() => addPayment({ id, amount: refund ? -amount : amount, method, reference, note, at: day }), { success: refund ? "Refund recorded" : "Payment recorded", done: onClose });
        }}
      >
        <div className="grid grid-cols-2 gap-4">
          <NumberField label="Amount" prefix="₹" value={amount} onChange={setAmount} error={errors.amount} autoFocus onFocus={(e) => e.target.select()} />
          <TextField label="Date" type="date" value={day} max={today} onChange={setDay} error={errors.at} required />
        </div>
        <Choice label="Paid by" value={method} onChange={setMethod} options={PAYMENT_METHODS} />
        <TextField label="Reference (optional)" value={reference} onChange={setReference} placeholder="UPI or bank reference number" error={errors.reference} />
        <TextField label="Note (optional)" value={note} onChange={setNote} error={errors.note} />
      </form>
    </Dialog>
  );
}
