"use client";

import { useState } from "react";
import { saveSiteDetails } from "@/app/admin/actions/website";
import type { SiteFormInput } from "@/lib/server/schemas";
import { useSave } from "./AdminRoot";
import { Spinner } from "./Dialog";
import { AreaField, NumberField, TextField, useUnsavedWarning } from "./fields";
import { AreaTabs } from "./Filters";
import { buttonClass, Card, CardHead, cn, Page, PageHead } from "./ui";
import { WEBSITE_TABS } from "./tabs";

const body = "grid gap-4 px-4 pb-5 sm:px-5";

export function SiteDetailsForm({ initial }: { initial: SiteFormInput }) {
  const [v, setV] = useState(initial);
  const [bio, setBio] = useState(initial.bio.join("\n"));
  const { save, pending, errors } = useSave();
  const set = (change: Partial<SiteFormInput>) => setV((now) => ({ ...now, ...change }));
  const dirty = JSON.stringify(v) !== JSON.stringify(initial) || bio !== initial.bio.join("\n");
  useUnsavedWarning(dirty && !pending);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(() => saveSiteDetails({ ...v, bio: bio.split("\n").map((l) => l.trim()).filter(Boolean) }), { success: "Details saved" });
      }}
    >
      <Page>
        <PageHead title="Website" detail="Shown on the contact page, footer, checkout and order pages">
          <button type="submit" className={buttonClass()} disabled={pending || !dirty}>
            {pending ? <Spinner /> : null} Save changes
          </button>
        </PageHead>
        <AreaTabs tabs={WEBSITE_TABS} />
        <div className="grid items-start gap-4 lg:grid-cols-2 [&>*]:min-w-0">
          <Card>
            <CardHead title="Contact" detail="Empty ones are left off the site" />
            <div className={cn(body, "sm:grid-cols-2")}>
              <TextField label="Email" type="email" value={v.email} onChange={(email) => set({ email })} error={errors.email} className="sm:col-span-2" required />
              <TextField label="Phone" type="tel" value={v.phone} onChange={(phone) => set({ phone })} error={errors.phone} />
              <TextField label="WhatsApp number" type="tel" value={v.whatsapp} onChange={(whatsapp) => set({ whatsapp })} error={errors.whatsapp} />
              <TextField label="Instagram name" value={v.instagramHandle} onChange={(instagramHandle) => set({ instagramHandle })} error={errors.instagramHandle} hint="Without the @" />
              <TextField label="Facebook page link" type="url" value={v.facebookUrl} onChange={(facebookUrl) => set({ facebookUrl })} error={errors.facebookUrl} placeholder="https://www.facebook.com/…" />
            </div>
          </Card>
          <Card>
            <CardHead title="How customers pay" detail="Shown after someone places an order" />
            <div className={cn(body, "sm:grid-cols-2")}>
              <TextField label="UPI ID" value={v.upiId} onChange={(upiId) => set({ upiId })} error={errors.upiId} placeholder="name@bank" />
              <TextField label="Name on the UPI account" value={v.upiName} onChange={(upiName) => set({ upiName })} error={errors.upiName} />
              <AreaField label="Bank details" value={v.bankDetails} onChange={(bankDetails) => set({ bankDetails })} error={errors.bankDetails} rows={3} className="sm:col-span-2" hint="Account name, number and IFSC. Leave empty if you only use UPI." />
              <AreaField label="Payment message" value={v.paymentNote} onChange={(paymentNote) => set({ paymentNote })} error={errors.paymentNote} rows={2} className="sm:col-span-2" />
              <AreaField label="Shipping message" value={v.shippingNote} onChange={(shippingNote) => set({ shippingNote })} error={errors.shippingNote} rows={2} className="sm:col-span-2" />
            </div>
          </Card>
          <Card>
            <CardHead title="Cancellations and returns" detail="Shown on the returns page, products and order pages" />
            <div className={body}>
              <NumberField label="Days to ask for a return" suffix="days" value={v.returnDays} onChange={(returnDays) => set({ returnDays: returnDays ?? 0 })} error={errors.returnDays} className="max-w-56" hint="Counted from the day it's delivered. 0 turns returns off on the website." />
              <AreaField label="Anything to add (optional)" value={v.returnNote} onChange={(returnNote) => set({ returnNote })} error={errors.returnNote} rows={3} maxLength={600} hint="For example, who pays the courier when something is sent back" />
            </div>
          </Card>
          <Card>
            <CardHead title="About the shop" />
            <div className={body}>
              <TextField label="Tagline" value={v.tagline} onChange={(tagline) => set({ tagline })} error={errors.tagline} />
              <AreaField label="Instagram bio" value={bio} onChange={setBio} rows={4} error={errors.bio} hint="One line each. Shown on the home page, About page and footer." />
            </div>
          </Card>
        </div>
      </Page>
    </form>
  );
}
