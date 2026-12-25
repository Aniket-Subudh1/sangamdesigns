"use client";

import { type FormEvent, useState, useTransition } from "react";
import { showCredit, withdrawOrderRequest } from "@/app/(store)/actions";
import { CopyText } from "@/components/ui/CopyText";
import { textFrom } from "@/lib/form";
import { formatPrice } from "@/lib/format";
import { useStore } from "@/lib/store";
import { inkCtaClass, outlineCtaClass } from "@/lib/styles";
import { OrderDialog } from "./OrderDialog";
import { ContactBox, type Errors, OFFLINE, Problem } from "./parts";

export function WithdrawButton({ token }: { token: string }) {
  const { pushToast } = useStore();
  const [sure, setSure] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, start] = useTransition();
  const withdraw = () =>
    start(async () => {
      const result = await withdrawOrderRequest({ token }).catch(() => OFFLINE);
      if (result.ok) pushToast({ title: "Request withdrawn" });
      else setProblem(result.error);
    });
  return (
    <div className="grid justify-items-start gap-3">
      <button type="button" disabled={sending} onClick={() => (sure ? withdraw() : setSure(true))} className={outlineCtaClass}>
        {sending ? "Withdrawing…" : sure ? "Yes, withdraw it" : "Withdraw request"}
      </button>
      <Problem text={problem} />
    </div>
  );
}

export function ShowCreditButton({ token, number }: { token: string; number: string }) {
  const [open, setOpen] = useState(false);
  const [codes, setCodes] = useState<{ code: string; left: number }[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, start] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const read = textFrom(new FormData(event.currentTarget));
    start(async () => {
      const result = await showCredit({ token, contact: read("contact") }).catch(() => OFFLINE);
      setProblem(result.ok ? null : result.error);
      setErrors(result.ok ? {} : (result.fields ?? {}));
      if (result.ok) setCodes(result.data);
    });
  };

  return (
    <>
      <button type="button" className={`${inkCtaClass} justify-self-start`} onClick={() => setOpen(true)}>Show my code</button>
      {open ? (
        <OrderDialog kicker={`Order ${number}`} title="Your store credit" onClose={() => setOpen(false)}>
          {codes ? (
            <div className="grid gap-3" role="status">
              {codes.length ? null : <p className="m-0 text-[13px] text-steel">There&apos;s no store credit on this order any more. Message us if that&apos;s a surprise.</p>}
              {codes.map((c) => (
                <div key={c.code} className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-paper-warm p-4">
                  <span>
                    <span className="block font-sans text-[20px] font-semibold tracking-[0.06em]">{c.code}</span>
                    <span className="text-[13px] text-steel">{c.left ? `${formatPrice(c.left)} left to spend` : "All used"}</span>
                  </span>
                  {c.left ? <CopyText text={c.code} label="Copy code" /> : null}
                </div>
              ))}
              <p className="m-0 text-[13px] leading-[1.6] text-steel">Enter the code at checkout. It doesn&apos;t expire, and anything left over stays on it. Anyone with the code can spend it, so keep it private.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="grid gap-4">
              <ContactBox error={errors.contact} autoFocus />
              <Problem text={problem} />
              <button type="submit" disabled={sending} className={`${inkCtaClass} justify-self-end`}>{sending ? "Checking…" : "Show my code"}</button>
            </form>
          )}
        </OrderDialog>
      ) : null}
    </>
  );
}
