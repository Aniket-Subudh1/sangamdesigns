"use client";

import { useState } from "react";
import { outlineCtaClass } from "@/lib/styles";
import { CancelDialog } from "./CancelDialog";
import { type ReturnablePiece, ReturnDialog } from "./ReturnDialog";

type Props = {
  token: string;
  number: string;
  cancel: "now" | "ask" | null;
  returns: { until: string; pieces: ReturnablePiece[] } | null;
  cashPaid: number;
  creditPaid: number;
};

/** The two things a customer can do to an order themselves. */
export function OrderActions({ token, number, cancel, returns, cashPaid, creditPaid }: Props) {
  const [open, setOpen] = useState<"cancel" | "return" | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      {cancel ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 max-w-[44ch] text-pretty text-[13px] leading-[1.6] text-steel">{cancel === "now" ? "Changed your mind? You can cancel until we pack your order." : "We've started on this order. You can still ask us to cancel it."}</p>
          <button type="button" className={outlineCtaClass} onClick={() => setOpen("cancel")}>{cancel === "now" ? "Cancel order" : "Ask to cancel"}</button>
        </div>
      ) : null}
      {returns ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 max-w-[44ch] text-pretty text-[13px] leading-[1.6] text-steel">Arrived damaged, faulty or not what you ordered? You can return it until {returns.until}.</p>
          <button type="button" className={outlineCtaClass} onClick={() => setOpen("return")}>Return a piece</button>
        </div>
      ) : null}
      {open === "cancel" && cancel ? <CancelDialog {...{ token, number, cashPaid, creditPaid }} mode={cancel} onClose={close} /> : null}
      {open === "return" && returns ? <ReturnDialog {...{ token, number }} pieces={returns.pieces} paid={cashPaid + creditPaid > 0} onClose={close} /> : null}
    </>
  );
}
