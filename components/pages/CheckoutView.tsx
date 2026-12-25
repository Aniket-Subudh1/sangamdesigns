"use client";

import { ArrowLeft, Check, LoaderCircle, Mail, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { checkCredit, placeOrder } from "@/app/(store)/actions";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { ProductImage } from "@/components/ui/ProductImage";
import { InstagramIcon } from "@/components/ui/SocialIcons";
import { TextBox } from "@/components/ui/TextBox";
import { handledForm, textFrom } from "@/lib/form";
import { formatPrice } from "@/lib/format";
import { INDIAN_STATES } from "@/lib/india";
import { useStore } from "@/lib/store";
import { accentCtaClass, inkCtaClass, inputClass, outlineCtaClass } from "@/lib/styles";
import type { SiteContent } from "@/lib/types";

const stepClass = "m-0 font-display text-[12px] tracking-[0.16em] text-muted uppercase";

/**
 * Checkout. The order is saved and the pieces are held; payment is arranged
 * afterwards. Until the site has a database (`canOrder` false) the order is
 * sent by email or Instagram instead.
 */
export function CheckoutView({ site, canOrder }: { site: SiteContent; canOrder: boolean }) {
  const { cart, subtotal, hydrated, clearCart, pushToast } = useStore();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [orderText, setOrderText] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [placed, setPlaced] = useState(false);
  const [placing, start] = useTransition();
  const [credit, setCredit] = useState<{ code: string; left: number } | null>(null);
  const [creditProblem, setCreditProblem] = useState<string | null>(null);
  const [checking, startChecking] = useTransition();
  const fromCredit = credit ? Math.min(credit.left, subtotal) : 0;
  const toPay = subtotal - fromCredit;

  const applyCredit = (code: string) =>
    startChecking(async () => {
      const result = await checkCredit({ code }).catch(() => null);
      setCredit(result?.ok ? result.data : null);
      setCreditProblem(result?.ok ? null : (result?.error ?? "We couldn't check that code. Please check your internet, then try again."));
    });

  const compose = (data: FormData) => {
    const d = textFrom(data);
    const lines = cart.map((l) => `• ${l.sku} — ${l.name} × ${l.quantity} = ${formatPrice(l.price * l.quantity)}`);
    return [
      "New order request from sangamdesigns website",
      "",
      ...lines,
      "",
      `Subtotal: ${formatPrice(subtotal)} (shipping to be confirmed)`,
      "",
      `Name: ${d("name")}`,
      `Phone: ${d("phone")}`,
      `Email: ${d("email")}`,
      `Address: ${d("address")}, ${d("city")}, ${d("state")} — ${d("pin")}`,
      d("notes") ? `Notes: ${d("notes")}` : "",
    ].join("\n");
  };

  const submit = (data: FormData) => {
    if (!canOrder) {
      const text = compose(data);
      setOrderText(text);
      window.location.assign(`mailto:${site.email}?subject=${encodeURIComponent("Order request — website")}&body=${encodeURIComponent(text)}`);
      return;
    }
    const d = textFrom(data);
    start(async () => {
      const result = await placeOrder({
        items: cart.map((l) => ({ slug: l.slug, qty: l.quantity })),
        name: d("name"),
        phone: d("phone"),
        email: d("email"),
        address: d("address"),
        city: d("city"),
        state: d("state"),
        pin: d("pin"),
        notes: d("notes"),
        expectedTotal: subtotal,
        creditCode: credit?.code ?? "",
        expectedCredit: fromCredit,
        website: d("website"),
      }).catch(() => null);
      if (result?.ok) {
        setPlaced(true);
        router.push(`/order/${result.data.token}`);
        clearCart();
        return;
      }
      setProblem(result?.error ?? "We couldn't reach the shop. Please check your internet, then try again.");
      setErrors(result?.fields ?? {});
      if (credit && result?.fields?.creditCode) applyCredit(credit.code);
      /* Someone else may have bought a piece, or a price changed: show what's true now. */
      router.refresh();
    });
  };

  const viaInstagram = async () => {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    const text = compose(new FormData(form));
    setOrderText(text);
    try {
      await navigator.clipboard.writeText(text);
      pushToast({ title: "Order copied", detail: "Paste it into your Instagram DM to us." });
    } catch {
      /* clipboard unavailable — the DM still opens */
    }
    window.open(site.instagramDm, "_blank", "noopener,noreferrer");
  };

  if (placed) {
    return (
      <div className="mx-auto grid max-w-[640px] place-items-center gap-4 rounded-[var(--card-radius)] bg-white p-12 text-center" role="status">
        <LoaderCircle size={28} className="animate-spin text-accent" />
        <p className="m-0 font-display text-[28px] font-medium uppercase">Order placed</p>
        <p className="m-0 text-[13px] text-steel">Taking you to your order…</p>
      </div>
    );
  }

  if (hydrated && cart.length === 0) {
    return (
      <div className="stitch mx-auto grid max-w-[640px] place-items-center gap-4 rounded-[var(--card-radius)] bg-white p-12 text-center">
        <ShoppingBag size={28} className="text-muted" />
        <h1 className="m-0 font-display text-[36px] font-medium uppercase">Your bag is empty</h1>
        <p className="m-0 text-[13px] text-steel">{problem ?? "Add a piece or two, then come back to check out."}</p>
        <Link href="/shop" className={inkCtaClass}>Explore the shop</Link>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-(--grid-gap) lg:grid-cols-[1.2fr_0.8fr]">
      <form ref={formRef} {...handledForm(submit)} className="relative grid gap-7 rounded-[var(--card-radius)] bg-white p-[clamp(22px,4vw,48px)]">
        <div>
          <Link href="/shop" className="mb-3 inline-flex min-h-10 w-fit items-center gap-2 font-display text-[11px] tracking-[0.14em] text-muted uppercase hover:text-ink">
            <ArrowLeft size={13} /> Continue shopping
          </Link>
          <h1 className="m-0 font-display text-[clamp(36px,4.4vw,56px)] leading-[0.95] font-medium uppercase">Checkout</h1>
        </div>
        <section className="grid gap-4">
          <h2 className={stepClass}>Contact</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextBox label="Full name" name="name" required autoComplete="name" error={errors.name} />
            <TextBox label="Phone" name="phone" required type="tel" autoComplete="tel" error={errors.phone} />
          </div>
          <TextBox label="Email" name="email" required type="email" autoComplete="email" error={errors.email} />
        </section>
        <section className="grid gap-4">
          <h2 className={stepClass}>Delivery address</h2>
          <TextBox label="House, street, area" name="address" required autoComplete="street-address" error={errors.address} />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextBox label="City" name="city" required autoComplete="address-level2" error={errors.city} />
            <label className="grid content-start gap-1.5">
              <span className="text-[12px] text-steel">State</span>
              <select name="state" required defaultValue="" autoComplete="address-level1" className={`${inputClass} ${errors.state ? "border-rose!" : ""}`} aria-invalid={errors.state ? true : undefined}>
                <option value="" disabled>Choose</option>
                {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
              {errors.state ? <span className="text-[12px] text-rose">{errors.state}</span> : null}
            </label>
            <TextBox label="PIN code" name="pin" required inputMode="numeric" pattern="[1-9][0-9]{5}" title="6-digit PIN code" maxLength={6} autoComplete="postal-code" error={errors.pin} />
          </div>
          <label className="grid gap-1.5">
            <span className="text-[12px] text-steel">Notes (optional)</span>
            <textarea name="notes" rows={3} maxLength={1000} placeholder="Gift message, delivery timing…" className={`${inputClass} h-auto resize-y py-3`} />
          </label>
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute left-[-9999px]" />
        </section>
        <section className="grid gap-4">
          <h2 className={stepClass}>{canOrder ? "Payment" : "Send your order"}</h2>
          {canOrder ? (
            <>
              <ul className="m-0 grid list-none gap-2 rounded-[14px] bg-paper-warm p-4 text-[13px] leading-[1.6] text-steel">
                {[toPay ? "Nothing to pay now. We hold these pieces for you." : "Your store credit covers these pieces.", toPay ? site.paymentNote : "", site.shippingNote].filter(Boolean).map((line, i) => (
                  <li key={i} className="flex gap-2.5">
                    <Check size={15} className="mt-[3px] shrink-0 text-accent" /> {line}
                  </li>
                ))}
              </ul>
              {problem ? <p role="alert" className="m-0 rounded-[14px] bg-stitch-soft px-4 py-3 text-[13px] leading-[1.6] text-ink">{problem}</p> : null}
              <MagneticButton className="block" strength={0.15}>
                <button type="submit" disabled={placing || !hydrated} className={`${accentCtaClass} h-13 w-full`}>
                  {placing ? <LoaderCircle size={15} className="animate-spin" /> : null} {placing ? "Placing your order…" : toPay ? `Place order · ${formatPrice(toPay)}` : "Place order"}
                </button>
              </MagneticButton>
              <p className="m-0 text-center text-[12px] text-muted">
                You can cancel until we pack your order. <Link href="/returns" target="_blank" className="underline underline-offset-2 hover:text-ink">Cancellations and returns</Link>
              </p>
              <p className="m-0 text-center text-[12px] text-muted">
                Rather talk to us?{" "}
                <button type="button" onClick={viaInstagram} className="underline underline-offset-2 hover:text-ink">
                  Send this order on Instagram
                </button>
              </p>
            </>
          ) : (
            <>
              <p className="m-0 text-[12px] leading-[1.6] text-steel">Send your order to us and we&apos;ll confirm availability, shipping and payment details.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <MagneticButton className="block" strength={0.15}>
                  <button type="submit" className={`${inkCtaClass} h-12 w-full`}>
                    <Mail size={15} /> Send order by email
                  </button>
                </MagneticButton>
                <button type="button" onClick={viaInstagram} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[linear-gradient(120deg,#d4588f,#e06a3b_55%,#e8c450)] font-display text-[12px] tracking-[0.13em] text-white uppercase transition-transform hover:-translate-y-0.5">
                  <InstagramIcon /> Send via Instagram
                </button>
              </div>
            </>
          )}
          {orderText ? <p className="animate-toast-in m-0 text-[12px] text-accent">Your order details are ready — send them and we&apos;ll be in touch.</p> : null}
        </section>
      </form>

      <aside className="linen rounded-[var(--card-radius)] border border-line p-[clamp(20px,3vw,36px)] lg:sticky lg:top-24">
        <h2 className={`${stepClass} mb-4`}>Order summary</h2>
        <div className="grid gap-3">
          {cart.map((l) => (
            <div key={l.slug} className="grid grid-cols-[64px_1fr_auto] items-center gap-3">
              <span className="relative size-16 overflow-hidden rounded-[12px] bg-canvas">
                <ProductImage src={l.image} alt={l.name} seed={l.slug} colors={[]} sizes="64px" placeholderLabel="" />
                <span className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-ink font-sans text-[11px] text-white">{l.quantity}</span>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium">{l.name}</span>
                <span className="text-[12px] text-muted">{l.sku}</span>
              </span>
              <span className="text-[13px] font-semibold tabular-nums">{formatPrice(l.price * l.quantity)}</span>
            </div>
          ))}
        </div>
        <div className="mt-6 grid gap-2 border-t border-line pt-4 text-[13px]">
          <div className="flex justify-between"><span className="text-steel">Subtotal</span><span className="tabular-nums">{formatPrice(subtotal)}</span></div>
          <div className="flex justify-between"><span className="text-steel">Shipping</span><span className="text-muted">Confirmed after order</span></div>
          {fromCredit ? <div className="flex justify-between"><span className="text-steel">Store credit</span><span className="tabular-nums">−{formatPrice(fromCredit)}</span></div> : null}
          <div className="mt-2 flex justify-between font-display text-[18px] uppercase"><span>{fromCredit ? "Left to pay" : "Total"}</span><span className="font-sans font-semibold tabular-nums">{formatPrice(toPay)}</span></div>
        </div>
        {canOrder ? <CreditBox credit={credit} subtotal={subtotal} problem={creditProblem} checking={checking} onApply={applyCredit} onRemove={() => setCredit(null)} /> : null}
      </aside>
    </div>
  );
}

/** Outside the main form, so pressing Enter here checks the code and doesn't place the order. */
function CreditBox({ credit, subtotal, problem, checking, onApply, onRemove }: { credit: { code: string; left: number } | null; subtotal: number; problem: string | null; checking: boolean; onApply: (code: string) => void; onRemove: () => void }) {
  if (credit) {
    const after = credit.left - subtotal;
    return (
      <div className="mt-5 flex items-center justify-between gap-3 rounded-[14px] bg-white/80 p-3 pl-4" role="status">
        <span className="min-w-0 text-[13px] leading-[1.5]">
          <strong className="block font-medium">{credit.code}</strong>
          <span className="text-steel">{after > 0 ? `${formatPrice(after)} stays on the code` : "All of it is used on this order"}</span>
        </span>
        <button type="button" onClick={onRemove} className="min-h-10 px-2 text-[12px] text-steel underline underline-offset-2 hover:text-ink">Remove</button>
      </div>
    );
  }
  return (
    <form className="mt-5 grid gap-1.5" {...handledForm((data) => onApply(textFrom(data)("code")))}>
      <label htmlFor="credit-code" className="text-[12px] text-steel">Store credit code</label>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <input id="credit-code" name="code" required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="7K4P9-2QXMR" className={`${inputClass} ${problem ? "border-rose!" : ""}`} aria-invalid={problem ? true : undefined} />
        <button type="submit" disabled={checking} className={`${outlineCtaClass} h-12`}>{checking ? "Checking…" : "Apply"}</button>
      </div>
      {problem ? <p role="alert" className="m-0 text-[12px] text-rose">{problem}</p> : null}
    </form>
  );
}
