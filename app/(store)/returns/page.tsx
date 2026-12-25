import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getSite } from "@/lib/data";
import { contentClass, inkCtaClass, kickerClass, outlineCtaClass, sectionTitleClass } from "@/lib/styles";

export const metadata: Metadata = { title: "Cancellations & returns", description: "How to cancel a Sangam Designs order, return a piece, and get your money back, an exchange or store credit." };

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[var(--card-radius)] bg-white p-[clamp(22px,3vw,40px)]">
      <h2 className="mt-0 mb-4 font-display text-[clamp(22px,2.4vw,30px)] leading-tight font-medium uppercase">{title}</h2>
      <div className="grid gap-3 text-[14px] leading-[1.75] text-steel [&_li]:pl-1 [&_ol]:m-0 [&_ol]:grid [&_ol]:list-decimal [&_ol]:gap-2 [&_ol]:pl-5 [&_p]:m-0 [&_strong]:font-medium [&_strong]:text-ink [&_ul]:m-0 [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-2 [&_ul]:pl-5">{children}</div>
    </section>
  );
}

export default async function ReturnsPage() {
  const site = await getSite();
  const days = site.returnDays;
  const within = days === 1 ? "1 day" : `${days} days`;
  return (
    <div className={`${contentClass} pt-[110px] pb-(--section-space)`}>
      <div className="mx-auto max-w-[1080px]">
        <p className={`${kickerClass} mb-4`}>Your order</p>
        <h1 className={`${sectionTitleClass} text-[clamp(40px,6vw,84px)]`}>Cancellations & returns</h1>
        <p className="mt-6 mb-10 max-w-[56ch] text-[14px] leading-[1.75] text-steel">Everything here is made by hand, often just once. This is what happens if you change your mind, or if something isn&apos;t right.</p>

        <div className="grid items-start gap-(--grid-gap) lg:grid-cols-2">
          <Part title="Cancelling an order">
            <p>You can cancel on your order page, straight away, until we pack your order.</p>
            <p>Once it&apos;s packed, or if we&apos;re making a piece just for you, you can still ask. We&apos;ll check and answer on your order page.</p>
            <p>After it has been sent, an order can&apos;t be cancelled.</p>
          </Part>

          <Part title="Returning a piece">
            {days > 0 ? (
              <>
                <p>Tell us within <strong>{within} of delivery</strong> if a piece:</p>
                <ul>
                  <li>arrived damaged</li>
                  <li>has a fault</li>
                  <li>isn&apos;t what you ordered</li>
                </ul>
              </>
            ) : (
              <p>If a piece arrives damaged, has a fault or isn&apos;t what you ordered, please message us with photos and we&apos;ll help.</p>
            )}
            <p>Small differences in colour, stitching and size are part of handmade work, so they don&apos;t count as faults. We don&apos;t take pieces back for a change of mind.</p>
          </Part>

          {days > 0 ? (
            <Part title="How to return it">
              <ol>
                <li>Open your order page and choose <strong>Return a piece</strong>.</li>
                <li>Tell us what&apos;s wrong and add up to 4 photos.</li>
                <li>We&apos;ll look and answer on the same page. If we need the piece back, we&apos;ll tell you how to send it.</li>
                <li>Once it&apos;s sorted, you get what you chose: your money back, another piece, or store credit.</li>
              </ol>
            </Part>
          ) : null}

          <Part title="How you're paid back">
            <ul>
              <li><strong>Money back:</strong> sent to your UPI ID or bank account.</li>
              <li><strong>Another piece:</strong> we take what you paid off the new piece. If it costs more, you pay the difference. If it costs less, you keep the rest as store credit.</li>
              <li><strong>Store credit:</strong> a code you can spend at checkout. It doesn&apos;t expire, and anything left over stays on it.</li>
            </ul>
          </Part>

          {site.returnNote ? <Part title="Also good to know"><p className="whitespace-pre-line">{site.returnNote}</p></Part> : null}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-3">
          <Link href="/order" className={inkCtaClass}>Find my order</Link>
          <Link href="/contact" className={outlineCtaClass}>Message us</Link>
        </div>
      </div>
    </div>
  );
}
