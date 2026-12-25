"use client";

import { Check, MessageCircle, PackageCheck, Undo2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { approveOrderRequest, declineOrderRequest, receiveOrderReturn, settleOrderRequest } from "@/app/admin/actions/requests";
import { labelOf, PAYMENT_METHODS, type PaymentMethod, reasonLabel, REQUEST_STATUSES, type Wants, WANTS } from "@/lib/admin/types";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import type { RequestDoc } from "@/lib/server/docs";
import type { Approval } from "@/lib/server/requests";
import { useSave } from "./AdminRoot";
import { CopyButton } from "./CopyButton";
import { Dialog, Spinner } from "./Dialog";
import { AreaField, Choice, NumberField, TextField } from "./fields";
import { RestockPicker } from "./PiecePicker";
import { buttonClass, Card, Notice, Pill, plural, Thumb } from "./ui";

/** What the order looks like now, for the numbers and warnings in each step. */
export type RequestOrder = {
  id: string;
  number: string;
  /** Money to give back. */
  due: number;
  paid: number;
  /** Part of `paid` that was store credit. */
  creditPaid: number;
  /** What the pieces in this request are worth. */
  value: number;
  /** Pieces that go back into stock if it's cancelled. */
  pieces: number;
  /** Lines that are in the catalogue. */
  stocked: string[];
};
type Step = "approve" | "decline" | "receive" | "settle";

const row = "grid grid-cols-[7rem_minmax(0,1fr)] gap-3 text-sm [&>dt]:text-muted [&>dd]:m-0 [&>dd]:text-ink [&>dd]:wrap-anywhere";

/** A cancellation or return, with one clear next step. */
export function RequestCard({ request: r, order, returnTo, whatsapp, today }: { request: RequestDoc; order: RequestOrder; /** Where returned pieces should be posted. */ returnTo: string; whatsapp: string | null; today: string }) {
  const [step, setStep] = useState<Step | null>(null);
  const cancel = r.kind === "cancel";
  const status = REQUEST_STATUSES.find((s) => s.key === r.status);
  const close = () => setStep(null);
  const common = { r, order, onClose: close };
  const next = {
    new: cancel ? `${r.source === "customer" ? "The customer has" : "Someone"} asked to cancel this order.` : "The customer has asked to return this.",
    approved: "Mark the pieces as received when the parcel arrives.",
    refund: `${formatPrice(order.due)} to give back. ${r.wants === "refund" ? "Send it, then record it here." : r.wants === "credit" ? "They'd like store credit." : "They'd like another piece."}`,
    done: null,
    declined: null,
    withdrawn: "The customer took this request back, or the order was reopened.",
  }[r.status];

  return (
    <Card className={r.open ? "border-accent!" : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3 sm:px-5">
        <div>
          <h2 className="m-0 text-sm font-semibold text-ink">{cancel ? "Cancellation" : "Return"}</h2>
          <p className="m-0 text-xs text-muted">{r.source === "customer" ? "Asked by the customer" : "Started by your team"} · {formatDateTime(r.createdAt)}</p>
        </div>
        <Pill tone={status?.tone}>{status?.label}</Pill>
      </div>

      <div className="grid gap-4 px-4 pb-4 sm:px-5">
        {r.items.length ? (
          <ul className="m-0 grid list-none gap-2 p-0">
            {r.items.map((i) => (
              <li key={i.itemId} className="flex items-center gap-3">
                <Thumb src={i.image} size={44} />
                <span className="min-w-0 text-sm text-ink">
                  <span className="block font-medium wrap-anywhere">{i.name}</span>
                  <span className="text-xs text-muted">{i.sku} · {i.qty} × {formatPrice(i.price)}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <dl className="m-0 grid gap-1.5">
          {r.source === "customer" || !cancel ? <div className={row}><dt>Reason</dt><dd>{reasonLabel(r.kind, r.reason)}</dd></div> : null}
          {r.message ? <div className={row}><dt>{r.source === "customer" ? "Message" : "Private note"}</dt><dd className="whitespace-pre-line">{r.message}</dd></div> : null}
          {r.open && (order.paid > 0 || !cancel) ? <div className={row}><dt>Would like</dt><dd>{labelOf(WANTS, r.wants)}{r.exchangeFor ? `: ${r.exchangeFor}` : ""}</dd></div> : null}
          {r.refundTo ? (
            <div className={`${row} items-center`}>
              <dt>Send money to</dt>
              <dd className="flex items-center gap-1"><span className="whitespace-pre-line">{r.refundTo}</span> <CopyButton text={r.refundTo} label="Copy payment details" /></dd>
            </div>
          ) : null}
          {r.reply ? <div className={row}><dt>Your reply</dt><dd className="whitespace-pre-line">{r.reply}</dd></div> : null}
          {r.outcome ? <Outcome outcome={r.outcome} cancel={cancel} /> : null}
        </dl>
        {r.photos.length ? (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {r.photos.map((id, i) => (
              <li key={id}>
                <a href={`/admin/api/request-photos/${id}`} target="_blank" className="block size-24 overflow-hidden rounded-xl border border-line bg-band">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private, so it can't go through the shared photo sizes */}
                  <img src={`/admin/api/request-photos/${id}`} alt={`Customer's photo ${i + 1}. Opens full size.`} loading="lazy" className="size-full object-cover" />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        {next ? <p className="m-0 text-sm text-steel">{next}</p> : null}
      </div>

      {r.open || whatsapp ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
          {whatsapp ? (
            <a href={whatsapp} target="_blank" rel="noreferrer" className={buttonClass("ghost", "sm")}>
              <MessageCircle size={15} /> Tell them on WhatsApp
            </a>
          ) : null}
          <span className="flex-1" />
          {r.status === "new" || r.status === "approved" ? (
            <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setStep("decline")}>
              <X size={15} /> {r.status === "new" ? "Decline" : "Close, it never came"}
            </button>
          ) : null}
          {r.status === "new" ? (
            <button type="button" className={buttonClass("primary", "sm")} onClick={() => setStep("approve")}>
              <Check size={15} /> {cancel ? "Cancel the order" : "Approve"}
            </button>
          ) : null}
          {r.status === "approved" ? (
            <button type="button" className={buttonClass("primary", "sm")} onClick={() => setStep("receive")}>
              <PackageCheck size={15} /> Pieces received
            </button>
          ) : null}
          {r.status === "refund" ? (
            <button type="button" className={buttonClass("primary", "sm")} onClick={() => setStep("settle")}>
              <Undo2 size={15} /> Settle it
            </button>
          ) : null}
        </div>
      ) : null}

      {step === "approve" ? cancel ? <ApproveCancel {...common} /> : <ApproveReturn {...common} returnTo={returnTo} /> : null}
      {step === "decline" ? <Decline {...common} /> : null}
      {step === "receive" ? <Receive {...common} /> : null}
      {step === "settle" ? <Settle {...common} today={today} /> : null}
    </Card>
  );
}

function Outcome({ outcome: o, cancel }: { outcome: NonNullable<RequestDoc["outcome"]>; cancel: boolean }) {
  const credit = o.how === "credit" || (o.how === "exchange" && o.reference);
  return (
    <>
      <div className={row}>
        <dt>Settled</dt>
        <dd>
          {o.how === "refund" ? `${formatPrice(o.amount)} sent back` : o.how === "credit" ? `${formatPrice(o.amount)} store credit` : o.how === "none" ? (cancel ? "No money to give back" : "Nothing to give back") : (
            <>
              Exchanged for <Link href={`/admin/orders/${o.orderId}`} className="font-medium text-accent hover:underline">{o.orderNumber}</Link>, using {formatPrice(o.amount)}
            </>
          )}
          <span className="text-muted"> · {formatDate(o.at)}</span>
        </dd>
      </div>
      {credit ? (
        <div className={`${row} items-center`}>
          <dt>Credit code</dt>
          <dd className="flex items-center gap-1 font-medium">{o.reference} <CopyButton text={o.reference} label="Copy the code" /></dd>
        </div>
      ) : o.reference ? <div className={row}><dt>Reference</dt><dd>{o.reference}</dd></div> : null}
    </>
  );
}

type StepProps = { r: RequestDoc; order: RequestOrder; onClose: () => void };

function StepDialog({ title, action, danger, pending, disabled, onClose, onSubmit, children }: { title: string; action: string; danger?: boolean; pending: boolean; disabled?: boolean; onClose: () => void; onSubmit: () => void; children: React.ReactNode }) {
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      width={500}
      footer={
        <>
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>Not yet</button>
          <button type="submit" form="request-step" className={buttonClass(danger ? "danger" : "primary")} disabled={pending || disabled}>
            {pending ? <Spinner /> : null} {action}
          </button>
        </>
      }
    >
      <form id="request-step" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        {children}
      </form>
    </Dialog>
  );
}

function ApproveCancel({ r, order, onClose }: StepProps) {
  const [reply, setReply] = useState("");
  const { save, pending, errors } = useSave();
  const cash = order.paid - order.creditPaid;
  return (
    <StepDialog title={`Cancel ${order.number}?`} action="Cancel the order" danger {...{ pending, onClose }} onSubmit={() => save(() => approveOrderRequest({ id: r._id, approval: "send", reply }), { success: `${order.number} is cancelled`, done: onClose })}>
      <p className="m-0 text-sm text-steel">
        {order.pieces ? `${plural(order.pieces, "piece")} will go back into stock.` : "There's no stock to put back."}
        {cash > 0 ? ` ${formatPrice(cash)} has been paid, so it's added to Refund to send.` : ""}
        {order.creditPaid > 0 ? ` ${formatPrice(order.creditPaid)} goes back on their store credit code.` : ""}
      </p>
      <AreaField label="Message to the customer (optional)" value={reply} onChange={setReply} maxLength={1000} error={errors.reply} hint="Shown on their order page" />
    </StepDialog>
  );
}

function ApproveReturn({ r, order, returnTo, onClose }: StepProps & { returnTo: string }) {
  const sendBack = returnTo ? `Please post it to:\n${returnTo}\n\nWrite ${order.number} on the parcel, and send us the tracking number.` : "";
  const [approval, setApproval] = useState<Approval>("send");
  const [replies, setReplies] = useState<Record<Approval, string>>({ send: sendBack, keep: "You don't need to send it back." });
  const { save, pending, errors } = useSave();
  return (
    <StepDialog title="Approve this return" action="Approve" {...{ pending, onClose }} onSubmit={() => save(() => approveOrderRequest({ id: r._id, approval, reply: replies[approval] }), { success: "Return approved", done: onClose })}>
      <Choice
        label="Do you need it back?"
        value={approval}
        onChange={setApproval}
        options={[
          { key: "send", label: "Yes, they post it back" },
          { key: "keep", label: "No, they can keep it" },
        ]}
      />
      <AreaField
        label="Message to the customer"
        value={replies[approval]}
        onChange={(text) => setReplies((now) => ({ ...now, [approval]: text }))}
        rows={approval === "send" ? 6 : 3}
        maxLength={1000}
        error={errors.reply}
        hint={approval === "send" && !returnTo ? "Say where to post it. Add your address in Settings and it's filled in next time." : "Shown on their order page"}
      />
      <Notice>{approval === "send" ? "Money and stock don't change until you mark the pieces as received." : `${formatPrice(order.value)} comes off the order now, and stock doesn't change.`}</Notice>
    </StepDialog>
  );
}

function Decline({ r, onClose }: StepProps) {
  const [reply, setReply] = useState("");
  const { save, pending, errors } = useSave();
  const waiting = r.status === "approved";
  return (
    <StepDialog title={waiting ? "Close this return?" : r.kind === "cancel" ? "Decline the cancellation" : "Decline the return"} action={waiting ? "Close return" : "Decline"} danger disabled={!reply.trim()} {...{ pending, onClose }} onSubmit={() => save(() => declineOrderRequest({ id: r._id, reply }), { success: waiting ? "Return closed" : "Request declined", done: onClose })}>
      <AreaField label="Tell the customer why" value={reply} onChange={setReply} rows={4} maxLength={1000} required error={errors.reply} hint="Shown on their order page. The order stays as it is." />
    </StepDialog>
  );
}

function Receive({ r, order, onClose }: StepProps) {
  const stocked = r.items.filter((i) => order.stocked.includes(i.itemId));
  /* Damaged and faulty pieces usually can't be sold again. */
  const [restock, setRestock] = useState<string[]>(r.reason === "damaged" || r.reason === "faulty" ? [] : stocked.map((i) => i.itemId));
  const { save, pending } = useSave();
  return (
    <StepDialog title="Pieces received" action="Mark received" {...{ pending, onClose }} onSubmit={() => save(() => receiveOrderReturn({ id: r._id, restock }), { success: "Pieces received", done: onClose })}>
      <RestockPicker pieces={stocked} restock={restock} onChange={setRestock} />
      <Notice>{formatPrice(order.value)} comes off the order. If money is owed to the customer, it&apos;s added to Refund to send.</Notice>
    </StepDialog>
  );
}

type How = Wants | "none";
const HOW: { key: How; label: string }[] = [
  { key: "refund", label: "Refund" },
  { key: "credit", label: "Store credit" },
  { key: "exchange", label: "Exchange" },
  { key: "none", label: "Nothing to send" },
];

function Settle({ r, order, today, onClose }: StepProps & { today: string }) {
  const router = useRouter();
  const [how, setHow] = useState<How>(r.wants);
  const [amount, setAmount] = useState<number | null>(order.due);
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [reference, setReference] = useState("");
  const [day, setDay] = useState(today);
  const { save, pending, errors } = useSave();
  const wrong = how !== "none" && (!amount || amount > order.paid);
  const submit = () => {
    if (how === "none") return save(() => settleOrderRequest({ how, id: r._id }), { success: "Request closed", done: onClose });
    if (!amount) return;
    if (how === "exchange") {
      /* This page is kept while they're on the next one, so it mustn't be left with the pop-up open. */
      onClose();
      return router.push(`/admin/orders/new?request=${r._id}&amount=${amount}`);
    }
    if (how === "credit") return save(() => settleOrderRequest({ how, id: r._id, amount }), { success: ({ code }) => `Store credit ${code} created`, done: onClose });
    save(() => settleOrderRequest({ how, id: r._id, payment: { amount, method, reference, note: "", at: day } }), { success: "Refund recorded", done: onClose });
  };
  return (
    <StepDialog title={`Give back ${formatPrice(order.due)}`} action={how === "refund" ? "Save refund" : how === "credit" ? "Create store credit" : how === "exchange" ? "Choose the new piece" : "Close request"} disabled={wrong} {...{ pending, onClose }} onSubmit={submit}>
      <Choice label="How?" value={how} onChange={setHow} options={HOW} />
      {order.creditPaid > 0 ? <Notice tone="warning">{formatPrice(order.creditPaid)} of this order was paid with store credit, not money.</Notice> : null}
      {how === "none" ? (
        <Notice tone="warning">Closes the request without giving anything back. Use this if you&apos;ve agreed that with the customer.</Notice>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          <NumberField label="Amount" prefix="₹" value={amount} onChange={setAmount} error={errors.amount ?? errors["payment.amount"] ?? (amount && amount > order.paid ? "More than was paid" : undefined)} hint={`Up to ${formatPrice(order.paid)}`} />
          {how === "refund" ? <TextField label="Date sent" type="date" value={day} max={today} onChange={setDay} error={errors["payment.at"]} required /> : null}
        </div>
      )}
      {how === "refund" ? (
        <>
          {r.refundTo ? <Notice>Send it to: <span className="font-medium whitespace-pre-line">{r.refundTo}</span></Notice> : <Notice tone="warning">We don&apos;t have payment details for them. Ask on WhatsApp or by phone.</Notice>}
          <Choice label="Sent by" value={method} onChange={setMethod} options={PAYMENT_METHODS} />
          <TextField label="Reference (optional)" value={reference} onChange={setReference} maxLength={120} placeholder="UPI or bank reference number" hint="The customer sees this on their order page" error={errors["payment.reference"]} />
          <p className="m-0 text-xs text-muted">This only records it. Send the money yourself first.</p>
        </>
      ) : null}
      {how === "credit" ? <Notice>Creates a code the customer can spend on any later order. It doesn&apos;t expire.</Notice> : null}
      {how === "exchange" ? <Notice>Opens a new order with this amount already taken off. Anything left over stays as store credit.</Notice> : null}
    </StepDialog>
  );
}
