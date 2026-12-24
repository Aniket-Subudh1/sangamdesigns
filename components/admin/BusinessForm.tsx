"use client";

import { useState } from "react";
import { saveBusiness } from "@/app/admin/actions/team";
import type { BusinessFormInput } from "@/lib/server/schemas";
import { useSave } from "./AdminRoot";
import { Spinner } from "./Dialog";
import { AreaField, NumberField, TextField, useUnsavedWarning } from "./fields";
import { buttonClass, Card, CardHead } from "./ui";

export function BusinessForm({ initial }: { initial: BusinessFormInput }) {
  const [v, setV] = useState(initial);
  const { save, pending, errors } = useSave();
  const set = (change: Partial<BusinessFormInput>) => setV((now) => ({ ...now, ...change }));
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  useUnsavedWarning(dirty && !pending);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(() => saveBusiness(v), { success: "Settings saved" });
      }}
    >
      <Card>
        <CardHead title="On invoices" />
        <div className="grid gap-4 px-4 pb-5 sm:grid-cols-2 sm:px-5">
          <TextField label="Business name" value={v.legalName} onChange={(legalName) => set({ legalName })} error={errors.legalName} />
          <TextField label="GSTIN (if you have one)" value={v.gstin} onChange={(gstin) => set({ gstin })} error={errors.gstin} hint="Printed on invoices. GST isn't calculated." />
          <AreaField label="Address" value={v.address} onChange={(address) => set({ address })} error={errors.address} className="sm:col-span-2" />
          <TextField label="Closing line" value={v.invoiceNote} onChange={(invoiceNote) => set({ invoiceNote })} error={errors.invoiceNote} className="sm:col-span-2" />
          <TextField label="Order number starts with" value={v.orderPrefix} onChange={(orderPrefix) => set({ orderPrefix: orderPrefix.toUpperCase() })} error={errors.orderPrefix} hint={`New orders look like ${v.orderPrefix || "SD"}-1024`} maxLength={6} />
          <NumberField label="Low-stock warning for new products" value={v.lowStockAt} onChange={(lowStockAt) => set({ lowStockAt: lowStockAt ?? 0 })} error={errors.lowStockAt} hint="0 = no warning. Most pieces are one of a kind, so 0 is usual." />
          <button type="submit" className={`${buttonClass()} justify-self-start`} disabled={pending || !dirty}>
            {pending ? <Spinner /> : null} Save settings
          </button>
        </div>
      </Card>
    </form>
  );
}
