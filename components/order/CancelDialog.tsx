"use client";

import { type FormEvent, useState, useTransition } from "react";
import { cancelOrder } from "@/app/(store)/actions";
import { AreaBox, SelectBox } from "@/components/ui/TextBox";
import { CANCEL_REASONS, type Wants } from "@/lib/admin/types";
import { textFrom } from "@/lib/form";
import { formatPrice } from "@/lib/format";
import { useStore } from "@/lib/store";
import { inkCtaClass, outlineCtaClass } from "@/lib/styles";
import { OrderDialog } from "./OrderDialog";
import { ContactBox, type Errors, OFFLINE, Problem, WantsPicker } from "./parts";

type Props = { token: string; number: string; mode: "now" | "ask"; cashPaid: number; creditPaid: number; onClose: () => void };

export function CancelDialog({ token, number, mode, cashPaid, creditPaid, onClose }: Props) {
  const { pushToast } = useStore();
  const [wants, setWants] = useState<Wants>("refund");
  const [problem, setProblem] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, start] = useTransition();
  const now = mode === "now";

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const read = textFrom(new FormData(event.currentTarget));
    start(async () => {
      const result = await cancelOrder({ token, contact: read("contact"), reason: read("reason") as "other", message: read("message"), wants: wants as "refund", refundTo: read("refundTo") }).catch(() => OFFLINE);
      if (!result.ok) {
        setProblem(result.error);
        setErrors(result.fields ?? {});
        return;
      }
      pushToast(result.data.cancelled ? { title: "Order cancelled", detail: `Order ${number}` } : { title: "Request sent", detail: "We'll answer on this page" });
      onClose();
    });
  };

  return (
    <OrderDialog kicker={`Order ${number}`} title={now ? "Cancel this order" : "Ask to cancel"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <p className="m-0 text-[13px] leading-[1.7] text-steel">
          {now ? "Your order will be cancelled straight away, and the pieces go back on sale." : "We've already started on your order, so we'll check first and answer you on this page."}
        </p>
        <SelectBox label="Why are you cancelling?" name="reason" required defaultValue="" error={errors.reason} data-autofocus="">
          <option value="" disabled>Choose</option>
          {CANCEL_REASONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
        </SelectBox>
        <AreaBox label="Anything you'd like to add (optional)" name="message" rows={2} error={errors.message} />
        {cashPaid > 0 ? <WantsPicker title={`You've paid ${formatPrice(cashPaid)}. How would you like it back?`} options={["refund", "credit"]} value={wants} onChange={setWants} needsAccount errors={errors} /> : null}
        {creditPaid > 0 ? <p className="m-0 rounded-[14px] bg-paper-warm px-4 py-3 text-[13px] leading-[1.6] text-steel">The {formatPrice(creditPaid)} you paid with store credit goes back on the same code.</p> : null}
        <ContactBox error={errors.contact} />
        <Problem text={problem} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className={outlineCtaClass}>Keep my order</button>
          <button type="submit" disabled={sending} className={inkCtaClass}>{sending ? "Sending…" : now ? "Cancel my order" : "Send request"}</button>
        </div>
      </form>
    </OrderDialog>
  );
}
