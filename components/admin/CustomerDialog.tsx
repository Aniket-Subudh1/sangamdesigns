"use client";

import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveCustomer } from "@/app/admin/actions/people";
import { INDIAN_STATES } from "@/lib/india";
import type { CustomerFormInput } from "@/lib/server/schemas";
import { useSave } from "./AdminRoot";
import { Dialog, Spinner } from "./Dialog";
import { AreaField, TextField } from "./fields";
import { buttonClass } from "./ui";

const blank: CustomerFormInput = { id: null, name: "", phone: "", email: "", address: { line: "", city: "", state: "", pin: "" }, notes: "" };

export function CustomerDialogButton({ customer }: { customer?: CustomerFormInput }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={customer ? buttonClass("secondary") : buttonClass()} onClick={() => setOpen(true)}>
        {customer ? <Pencil size={14} /> : <Plus size={16} />} {customer ? "Edit" : "Add customer"}
      </button>
      {open ? <CustomerDialog initial={customer ?? blank} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function CustomerDialog({ initial, onClose }: { initial: CustomerFormInput; onClose: () => void }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const { save, pending, errors } = useSave();
  const set = (change: Partial<CustomerFormInput>) => setV((now) => ({ ...now, ...change }));
  const setAddress = (change: Partial<CustomerFormInput["address"]>) => set({ address: { ...v.address, ...change } });
  return (
    <Dialog
      open
      onClose={onClose}
      title={initial.id ? "Edit customer" : "Add customer"}
      footer={
        <>
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="customer" className={buttonClass()} disabled={pending}>
            {pending ? <Spinner /> : null} Save
          </button>
        </>
      }
    >
      <form
        id="customer"
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save(() => saveCustomer(v), {
            success: "Customer saved",
            done: ({ id }) => {
              onClose();
              if (!initial.id) router.push(`/admin/customers/${id}`);
            },
          });
        }}
      >
        <TextField label="Name" value={v.name} onChange={(name) => set({ name })} error={errors.name} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Phone" type="tel" value={v.phone} onChange={(phone) => set({ phone })} error={errors.phone} />
          <TextField label="Email" type="email" value={v.email} onChange={(email) => set({ email })} error={errors.email} />
        </div>
        <TextField label="Address" value={v.address.line} onChange={(line) => setAddress({ line })} error={errors["address.line"]} />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <TextField label="City" value={v.address.city} onChange={(city) => setAddress({ city })} />
          <TextField label="State" value={v.address.state} onChange={(state) => setAddress({ state })} list="customer-states" />
          <datalist id="customer-states">{INDIAN_STATES.map((s) => <option key={s} value={s} />)}</datalist>
          <TextField label="PIN code" value={v.address.pin} onChange={(pin) => setAddress({ pin })} error={errors["address.pin"]} inputMode="numeric" maxLength={6} />
        </div>
        <AreaField label="Notes" value={v.notes} onChange={(notes) => set({ notes })} hint="Favourite colours, sizes, anything worth remembering" />
      </form>
    </Dialog>
  );
}
