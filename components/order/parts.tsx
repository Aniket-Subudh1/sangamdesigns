"use client";

import type { ReactNode } from "react";
import { AreaBox, TextBox } from "@/components/ui/TextBox";
import { WANTS, type Wants } from "@/lib/admin/types";

export type Errors = Record<string, string>;

export const OFFLINE = { ok: false as const, error: "We couldn't reach the shop. Please check your internet, then try again.", fields: undefined };

/** Asked before anything that changes an order, because the link alone can be passed on. */
export function ContactBox({ error, autoFocus = false }: { error?: string; autoFocus?: boolean }) {
  return <TextBox label="Phone number or email you ordered with" name="contact" required maxLength={200} autoComplete="tel" hint="So we know it's you." error={error} data-autofocus={autoFocus ? "" : undefined} />;
}

export function Problem({ text }: { text: string | null }) {
  return text ? <p role="alert" className="m-0 rounded-[14px] bg-stitch-soft px-4 py-3 text-[13px] leading-[1.6] text-ink">{text}</p> : null;
}

const WANT_DETAILS: Record<Wants, string> = {
  refund: "Sent to your UPI ID or bank",
  exchange: "Something else from the shop",
  credit: "A code to spend any time",
};

/** How they'd like to be paid back, and where to. */
export function WantsPicker({ options, value, onChange, needsAccount, errors, title, children }: { options: Wants[]; value: Wants; onChange: (wants: Wants) => void; needsAccount: boolean; errors: Errors; title: ReactNode; children?: ReactNode }) {
  return (
    <fieldset className="m-0 grid gap-3 border-0 p-0">
      <legend className="mb-2 p-0 text-[12px] text-steel">{title}</legend>
      <div className={`grid gap-2 ${options.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {options.map((key) => (
          <label key={key} className={`cursor-pointer rounded-[14px] border p-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${value === key ? "border-accent bg-accent-soft" : "border-line bg-white hover:border-ink"}`}>
            <input type="radio" name="wants" value={key} checked={value === key} onChange={() => onChange(key)} className="sr-only" />
            <span className="block text-[13px] font-medium text-ink">{WANTS.find((w) => w.key === key)?.label}</span>
            <span className="block text-[12px] leading-[1.45] text-steel">{WANT_DETAILS[key]}</span>
          </label>
        ))}
      </div>
      {children}
      {value === "refund" && needsAccount ? (
        <AreaBox label="Your UPI ID or bank details" name="refundTo" required rows={2} maxLength={300} placeholder="name@bank, or account name, number and IFSC" hint="We delete this once your money is sent." error={errors.refundTo} />
      ) : null}
    </fieldset>
  );
}
