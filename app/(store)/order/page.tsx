import type { Metadata } from "next";
import Link from "next/link";
import { FindOrderForm } from "@/components/order/FindOrderForm";
import { getSite } from "@/lib/data";
import { isDbConfigured } from "@/lib/server/db";
import { contentClass, kickerClass, sectionTitleClass } from "@/lib/styles";

export const metadata: Metadata = { title: "Find my order", description: "See where your Sangam Designs order is, cancel it, or ask for a return." };

export default async function FindOrderPage() {
  const site = await getSite();
  return (
    <div className={`${contentClass} pt-[110px] pb-(--section-space)`}>
      <div className="mx-auto grid max-w-[1080px] items-start gap-10 lg:grid-cols-2">
        <div>
          <p className={`${kickerClass} mb-4`}>Your order</p>
          <h1 className={`${sectionTitleClass} text-[clamp(44px,6vw,84px)]`}>Find my order</h1>
          <p className="mt-6 mb-0 max-w-[44ch] text-[14px] leading-[1.75] text-steel">See where your order is, cancel it, or ask for a return. Your order number is on your order page and in our messages to you. It looks like SD-1024.</p>
        </div>
        <section className="stitch rounded-[var(--card-radius)] bg-white p-[clamp(22px,4vw,48px)]">
          {isDbConfigured() ? <FindOrderForm /> : <p className="m-0 text-[14px] leading-[1.7] text-steel">Please message us with your name and what you ordered, and we&apos;ll tell you where it is.</p>}
          <p className="mt-6 mb-0 border-t border-line pt-5 text-[13px] leading-[1.7] text-steel">
            Can&apos;t find your number? Message us on <a className="underline underline-offset-2 hover:text-ink" href={site.instagramDm} target="_blank" rel="noreferrer">Instagram</a> or email <a className="underline underline-offset-2 wrap-anywhere hover:text-ink" href={`mailto:${site.email}`}>{site.email}</a>. You can also read about <Link className="underline underline-offset-2 hover:text-ink" href="/returns">cancellations and returns</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
