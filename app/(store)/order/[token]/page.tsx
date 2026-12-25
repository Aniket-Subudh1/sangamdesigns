import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { OrderActions } from "@/components/order/OrderActions";
import { ShowCreditButton } from "@/components/order/RequestButtons";
import { RequestStatus } from "@/components/order/RequestStatus";
import { CopyText } from "@/components/ui/CopyText";
import { ProductImage } from "@/components/ui/ProductImage";
import { ORDER_FLOW, type OrderStatus } from "@/lib/admin/types";
import { getSite } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/india";
import { findPublicOrder } from "@/lib/server/public-order";
import { contentClass, inkCtaClass, outlineCtaClass, textLinkCtaClass, textLinkLabelClass } from "@/lib/styles";

/* The address of this page is the customer's key to it, so it isn't indexed or passed to other sites. */
export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false }, referrer: "no-referrer" };

/* Different for every customer, so there is no static version to show first. */
export const instant = false;

const STEPS: Record<OrderStatus, { label: string; line: string }> = {
  new: { label: "Received", line: "We've got your order and we're holding your pieces." },
  confirmed: { label: "Confirmed", line: "Your order is confirmed." },
  packed: { label: "Packed", line: "Your order is packed and ready to go." },
  shipped: { label: "On its way", line: "Your order is on its way to you." },
  delivered: { label: "Delivered", line: "Your order has been delivered. We hope you love it." },
  cancelled: { label: "Cancelled", line: "This order was cancelled. Message us if that's a surprise." },
  returned: { label: "Returned", line: "This order was returned." },
};
const headClass = "m-0 mb-4 font-display text-[12px] tracking-[0.16em] text-muted uppercase";

async function OrderDetails({ params }: { params: PageProps<"/order/[token]">["params"] }) {
  await connection();
  const { token } = await params;
  const [order, site] = await Promise.all([findPublicOrder(token), getSite()]);
  if (!order) notFound();
  const at = ORDER_FLOW.indexOf(order.status);
  const open = at >= 0;
  const canChange = order.canProve && (order.cancel || order.returns);
  const hello = `Hi Sangam Designs! This is about my order ${order.number}.`;

  return (
    <div className="mx-auto grid max-w-[1080px] items-start gap-(--grid-gap) lg:grid-cols-[1.15fr_0.85fr]">
      <div className="grid gap-(--grid-gap)">
        <section className="linen stitch rounded-[var(--card-radius)] p-[clamp(26px,4vw,48px)]">
          <p className="m-0 font-script text-[28px] leading-none text-stitch">Thank you, {order.name.split(" ")[0]}</p>
          <h1 className="mt-3 mb-3 font-display text-[clamp(34px,4.6vw,56px)] leading-[0.95] font-medium uppercase">Order {order.number}</h1>
          <p className="m-0 text-[14px] leading-[1.7] text-steel">{STEPS[order.status].line}</p>
          {open ? (
            <ol className="mt-7 mb-0 grid list-none grid-cols-5 gap-1.5 p-0">
              {ORDER_FLOW.map((step, i) => (
                <li key={step} aria-current={i === at ? "step" : undefined}>
                  <span className={`block h-1.5 rounded-full ${i <= at ? "bg-accent" : "bg-line"}`} />
                  <span className={`mt-2 block text-[11px] sm:text-[12px] ${i <= at ? "font-medium text-ink" : "text-muted"}`}>{STEPS[step].label}</span>
                </li>
              ))}
            </ol>
          ) : null}
          {order.tracking ? (
            <p className="mt-5 mb-0 text-[13px] text-steel">
              Sent with {order.courier || "courier"} · tracking number <strong className="font-semibold text-ink">{order.tracking}</strong>
            </p>
          ) : null}
        </section>

        {order.requests.map((r) => (
          <RequestStatus key={r.id} request={r} token={token} number={order.number} due={order.due} creditBack={order.creditSpent} />
        ))}

        {order.status === "cancelled" && order.creditSpent > 0 ? (
          <section className="grid gap-4 rounded-[var(--card-radius)] bg-white p-[clamp(22px,3vw,36px)]">
            <h2 className={`${headClass} mb-0!`}>Store credit</h2>
            <p className="m-0 text-[15px] leading-[1.6] text-ink">The {formatPrice(order.creditSpent)} you paid with store credit is back on its code.</p>
            <ShowCreditButton token={token} number={order.number} />
          </section>
        ) : null}

        {open && order.balance > 0 ? (
          <section className="rounded-[var(--card-radius)] bg-white p-[clamp(22px,3vw,36px)]">
            <h2 className={headClass}>Payment</h2>
            <p className="m-0 text-[14px] leading-[1.7] text-steel">{site.paymentNote}</p>
            {site.upiId ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-paper-warm p-4">
                <span className="min-w-0">
                  <span className="block text-[12px] text-muted">UPI ID{site.upiName ? ` · ${site.upiName}` : ""}</span>
                  <span className="block truncate text-[15px] font-semibold">{site.upiId}</span>
                </span>
                <CopyText text={site.upiId} label="Copy UPI ID" />
              </div>
            ) : null}
            {site.bankDetails ? <p className="mt-4 mb-0 rounded-[16px] bg-paper-warm p-4 text-[13px] leading-[1.7] whitespace-pre-line text-ink">{site.bankDetails}</p> : null}
            <p className="mt-4 mb-0 text-[12px] text-muted">
              Please write {order.number} with your payment. {order.status === "new" && order.shipping === 0 ? site.shippingNote : ""}
            </p>
          </section>
        ) : null}

        {canChange ? (
          <section className="grid gap-5 rounded-[var(--card-radius)] bg-white p-[clamp(22px,3vw,36px)]" aria-label="Change this order">
            <OrderActions token={token} number={order.number} cancel={order.cancel} returns={order.returns && { until: formatDate(order.returns.until), pieces: order.returns.pieces }} cashPaid={order.cashPaid} creditPaid={order.creditPaid} />
          </section>
        ) : null}

        <section className="flex flex-wrap items-center gap-3 rounded-[var(--card-radius)] bg-white p-[clamp(22px,3vw,36px)]">
          <p className="m-0 mr-auto grid text-[13px] text-steel max-sm:w-full">
            Questions about this order?
            <Link href="/returns" className={textLinkCtaClass}><span className={textLinkLabelClass}>Cancellations and returns</span></Link>
          </p>
          {site.whatsapp ? <a className={inkCtaClass} href={whatsappLink(site.whatsapp, hello)} target="_blank" rel="noreferrer">WhatsApp us</a> : null}
          <a className={site.whatsapp ? outlineCtaClass : inkCtaClass} href={`mailto:${site.email}?subject=${encodeURIComponent(`Order ${order.number}`)}&body=${encodeURIComponent(hello)}`}>Email us</a>
          <Link className={outlineCtaClass} href="/shop">Keep shopping</Link>
        </section>
      </div>

      <aside className="rounded-[var(--card-radius)] bg-white p-[clamp(22px,3vw,36px)]">
        <h2 className={headClass}>Placed {formatDate(order.placedAt)}</h2>
        <div className="grid gap-3">
          {order.items.map((i) => (
            <div key={i.id} className="grid grid-cols-[56px_1fr_auto] items-center gap-3">
              <span className="relative size-14 overflow-hidden rounded-[12px] bg-canvas">
                <ProductImage src={i.image} alt="" seed={i.sku} colors={[]} sizes="56px" placeholderLabel="" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] leading-snug font-medium wrap-anywhere">{i.name}</span>
                <span className="text-[12px] text-muted">{i.sku} · {i.qty} × {formatPrice(i.price)}{i.returned ? ` · ${i.returned === i.qty ? "returned" : `${i.returned} returned`}` : ""}</span>
              </span>
              <span className="text-[13px] font-semibold tabular-nums">{formatPrice(i.qty * i.price)}</span>
            </div>
          ))}
        </div>
        <dl className="mt-6 mb-0 grid gap-2 border-t border-line pt-4 text-[13px] [&_dd]:m-0 [&_dd]:tabular-nums [&_div]:flex [&_div]:justify-between [&_dt]:text-steel">
          <div><dt>Subtotal</dt><dd>{formatPrice(order.subtotal)}</dd></div>
          {order.discount ? <div><dt>Discount</dt><dd>−{formatPrice(order.discount)}</dd></div> : null}
          {order.shipping || !order.isVoid ? <div><dt>Shipping</dt><dd>{order.shipping ? formatPrice(order.shipping) : order.status === "new" ? "To be confirmed" : "Free"}</dd></div> : null}
          {order.returnedValue ? <div><dt>Returned</dt><dd>−{formatPrice(order.returnedValue)}</dd></div> : null}
          <div className="text-[16px] font-semibold"><dt className="text-ink!">Total</dt><dd>{formatPrice(order.total)}</dd></div>
          {order.paid ? <div><dt>Paid{order.creditPaid ? (order.cashPaid ? `, with ${formatPrice(order.creditPaid)} store credit` : " with store credit") : ""}</dt><dd>{formatPrice(order.paid)}</dd></div> : null}
          {order.paid && order.balance > 0 && !order.isVoid ? <div><dt>Left to pay</dt><dd>{formatPrice(order.balance)}</dd></div> : null}
        </dl>
        {order.address.line ? (
          <div className="mt-6 border-t border-line pt-4 text-[13px] leading-[1.7] text-steel">
            <strong className="block font-medium text-ink">{order.name}</strong>
            {order.address.line}
            <br />
            {order.address.city}, {order.address.state} {order.address.pin}
          </div>
        ) : null}
        <p className="mt-5 mb-0 text-[12px] leading-[1.6] text-muted">Save this page to check your order later. Anyone with the link can see it, so keep it private.</p>
      </aside>
    </div>
  );
}

export default function OrderPage({ params }: PageProps<"/order/[token]">) {
  return (
    <div className={`${contentClass} min-h-svh pt-[96px] pb-(--section-space)`}>
      <Suspense fallback={<p className="pt-24 text-center text-[13px] text-muted">Loading your order…</p>}>
        <OrderDetails params={params} />
      </Suspense>
    </div>
  );
}
