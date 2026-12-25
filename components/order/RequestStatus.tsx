import { reasonLabel, WANTS } from "@/lib/admin/types";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import type { PublicRequest } from "@/lib/server/public-order";
import { ShowCreditButton, WithdrawButton } from "./RequestButtons";

/** What's happening, in words the customer needs. */
function describe(r: PublicRequest, due: number, creditBack: number): { label: string; text: string } {
  const cancel = r.kind === "cancel";
  if (r.status === "new") return { label: "Waiting for our answer", text: cancel ? "You've asked us to cancel this order. We'll answer here soon." : "We've got your request and we're looking at your photos. We'll answer here soon." };
  if (r.status === "approved") return { label: "Approved", text: "Your return is approved. Please send the piece back to us." };
  if (r.status === "declined") return { label: "Not approved", text: cancel ? "We couldn't cancel this order." : "We couldn't accept this return." };
  if (r.status === "refund") {
    if (r.wants === "exchange") return { label: "Exchange coming", text: "We're getting your new piece ready, and we'll message you about it." };
    if (r.wants === "credit") return { label: "Store credit coming", text: `We're preparing store credit${due ? ` of ${formatPrice(due)}` : ""} for you.` };
    return { label: "Refund coming", text: `We're sending your money back${due ? `: ${formatPrice(due)}` : ""}.` };
  }
  const done = r.outcome;
  if (done?.how === "refund") return { label: "Money sent", text: `We sent you ${formatPrice(done.amount)} on ${formatDate(done.at)}.` };
  if (done?.how === "credit") return { label: "Store credit given", text: `You have store credit of ${formatPrice(done.amount)}. Spend it on anything, any time.` };
  if (done?.how === "exchange") return { label: "Exchanged", text: `Your new piece is on order ${done.orderNumber}.${done.creditLeft ? " It cost less, so the rest is waiting for you as store credit." : ""}` };
  if (cancel) return { label: "Cancelled", text: creditBack ? "You paid with store credit, so there's no money to send." : "There was nothing to pay back." };
  return { label: "Finished", text: "This return is finished." };
}

const toneOf = (status: PublicRequest["status"]) => (status === "declined" ? "bg-stitch-soft text-stitch-deep" : status === "done" ? "bg-accent-soft text-accent-deep" : "bg-mist text-ink");

/** One cancellation or return on the customer's order page. */
export function RequestStatus({ request: r, token, number, due, creditBack }: { request: PublicRequest; token: string; number: string; /** Money still to be sent back. */ due: number; creditBack: number }) {
  const { label, text } = describe(r, due, creditBack);
  const hasCode = r.outcome?.how === "credit" || r.outcome?.creditLeft;
  return (
    <section className="grid gap-4 rounded-[var(--card-radius)] bg-white p-[clamp(22px,3vw,36px)]" aria-label={r.kind === "cancel" ? "Cancellation" : "Return"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 font-display text-[12px] tracking-[0.16em] text-muted uppercase">{r.kind === "cancel" ? "Cancellation" : "Return"} · {formatDate(r.createdAt)}</h2>
        <span className={`rounded-full px-3 py-1.5 text-[12px] font-medium ${toneOf(r.status)}`}>{label}</span>
      </div>
      <p className="m-0 text-[15px] leading-[1.6] text-ink">{text}</p>
      {r.outcome?.how === "refund" && r.outcome.reference ? <p className="m-0 text-[13px] text-steel">Reference: <strong className="font-semibold text-ink wrap-anywhere">{r.outcome.reference}</strong></p> : null}
      {r.reply ? (
        <div className="rounded-[16px] bg-paper-warm p-4">
          <p className="m-0 mb-1 text-[12px] text-steel">Our message to you</p>
          <p className="m-0 text-[14px] leading-[1.7] whitespace-pre-line text-ink wrap-anywhere">{r.reply}</p>
        </div>
      ) : null}
      {r.kind === "return" ? (
        <dl className="m-0 grid gap-1.5 text-[13px] [&_dd]:m-0 [&_dd]:wrap-anywhere [&_div]:grid [&_div]:grid-cols-[96px_1fr] [&_div]:gap-3 [&_dt]:text-steel">
          <div><dt>Piece</dt><dd>{r.items.map((i) => (i.qty > 1 ? `${i.qty} × ${i.name}` : i.name)).join(", ")}</dd></div>
          {r.reason ? <div><dt>Problem</dt><dd>{reasonLabel(r.kind, r.reason)}{r.message ? `. ${r.message}` : ""}</dd></div> : null}
          {r.status === "new" || r.status === "approved" ? <div><dt>You&apos;d like</dt><dd>{WANTS.find((w) => w.key === r.wants)?.label}{r.wants === "exchange" && r.exchangeFor ? `: ${r.exchangeFor}` : ""}</dd></div> : null}
        </dl>
      ) : null}
      {r.photos.length ? (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {r.photos.map((id, i) => (
            <li key={id}>
              <a href={`/order/${token}/photos/${id}`} target="_blank" rel="noreferrer" className="block size-16 overflow-hidden rounded-[12px] bg-canvas">
                {/* eslint-disable-next-line @next/next/no-img-element -- private, so it can't go through the shared photo sizes */}
                <img src={`/order/${token}/photos/${id}`} alt={`Your photo ${i + 1}`} loading="lazy" className="size-full object-cover" />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {r.canWithdraw ? <WithdrawButton token={token} /> : null}
      {hasCode ? <ShowCreditButton token={token} number={number} /> : null}
    </section>
  );
}
