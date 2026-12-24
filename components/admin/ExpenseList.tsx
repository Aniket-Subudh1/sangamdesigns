"use client";

import { Plus, Receipt, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { deleteExpense, saveExpense } from "@/app/admin/actions/money";
import { EXPENSE_CATEGORIES, type ExpenseCategory, labelOf, PAYMENT_METHODS, type PaymentMethod } from "@/lib/admin/types";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { useSave } from "./AdminRoot";
import { ConfirmButton, Dialog, Spinner } from "./Dialog";
import { Choice, NumberField, SelectField, TextField } from "./fields";
import { buttonClass, Empty } from "./ui";

export type ExpenseRow = { id: string; date: string; category: ExpenseCategory; amount: number; paidTo: string; method: PaymentMethod; note: string; by: string };
type Draft = Omit<ExpenseRow, "id" | "amount" | "by"> & { id: string | null; amount: number | null };

export function ExpenseList({ rows, today, startNew, filter, total }: { rows: ExpenseRow[]; today: string; startNew: boolean; filter: ReactNode; total: string }) {
  const blank: Draft = { id: null, date: today, category: "fabric", amount: null, paidTo: "", method: "upi", note: "" };
  const [editing, setEditing] = useState<Draft | null>(startNew ? blank : null);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 p-4 sm:px-5">
        {filter}
        <p className="m-0 mr-auto text-sm text-muted">
          Total <strong className="text-base font-semibold text-ink tabular-nums">{total}</strong>
        </p>
        <button type="button" className={buttonClass()} onClick={() => setEditing(blank)}>
          <Plus size={16} /> Add expense
        </button>
      </div>
      {rows.length ? (
        <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
          {rows.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => setEditing(e)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-band sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{e.paidTo || labelOf(EXPENSE_CATEGORIES, e.category)}</span>
                  <span className="block truncate text-xs text-muted">
                    {labelOf(EXPENSE_CATEGORIES, e.category)} · {labelOf(PAYMENT_METHODS, e.method)}
                    {e.note ? ` · ${e.note}` : ""}
                  </span>
                </span>
                <span className="text-xs text-muted">{formatDate(e.date)}</span>
                <span className="w-24 text-right text-sm font-semibold tabular-nums">{formatPrice(e.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={Receipt} title="No expenses in this period" detail="Add what you spend on fabric, tailoring, courier and more, to see what's left over." />
      )}
      {editing ? <ExpenseDialog key={editing.id ?? "new"} initial={editing} today={today} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function ExpenseDialog({ initial, today, onClose }: { initial: Draft; today: string; onClose: () => void }) {
  const [v, setV] = useState(initial);
  const { save, pending, errors } = useSave();
  const set = (change: Partial<Draft>) => setV((now) => ({ ...now, ...change }));
  return (
    <Dialog
      open
      onClose={onClose}
      title={initial.id ? "Edit expense" : "Add expense"}
      width={480}
      footer={
        <>
          {initial.id ? (
            <span className="mr-auto">
              <ConfirmButton title="Delete this expense?" detail="It will no longer count in your reports. This can't be undone." confirmLabel="Delete expense" className={buttonClass("ghost")} pending={pending} onConfirm={(close) => save(() => deleteExpense(initial.id!), { success: "Expense deleted", done: () => { close(); onClose(); }, failed: close })}>
                <Trash2 size={15} /> Delete
              </ConfirmButton>
            </span>
          ) : null}
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="expense" className={buttonClass()} disabled={pending || !v.amount}>
            {pending ? <Spinner /> : null} Save
          </button>
        </>
      }
    >
      <form
        id="expense"
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const { id, date, category, amount, paidTo, method, note } = v;
          if (amount) save(() => saveExpense({ id, date, category, amount, paidTo, method, note }), { success: "Expense saved", done: onClose });
        }}
      >
        <div className="grid grid-cols-2 gap-4">
          <NumberField label="Amount" prefix="₹" value={v.amount} onChange={(amount) => set({ amount })} error={errors.amount} autoFocus />
          <TextField label="Date" type="date" value={v.date} max={today} onChange={(date) => set({ date })} error={errors.date} required />
        </div>
        <SelectField label="What for" value={v.category} onChange={(category) => set({ category: category as ExpenseCategory })} options={EXPENSE_CATEGORIES} />
        <TextField label="Paid to (optional)" value={v.paidTo} onChange={(paidTo) => set({ paidTo })} error={errors.paidTo} placeholder="Shop or person" />
        <Choice label="Paid by" value={v.method} onChange={(method) => set({ method })} options={PAYMENT_METHODS} />
        <TextField label="Note (optional)" value={v.note} onChange={(note) => set({ note })} error={errors.note} />
      </form>
    </Dialog>
  );
}
