"use client";

import { CircleCheck, Send } from "lucide-react";
import { type FormEvent, useState, useTransition } from "react";
import { sendEnquiry } from "@/app/(store)/actions";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { inkCtaClass, inputClass, outlineCtaClass } from "@/lib/styles";

const topics = [
  { label: "General question", kind: "general" },
  { label: "Custom order (any size / colour)", kind: "custom" },
  { label: "Bulk or corporate order", kind: "custom" },
  { label: "Question about a piece", kind: "general" },
] as const;
const labelClass = "font-display text-[11px] tracking-[0.16em] text-muted uppercase";

/** Saves the message for the studio. Without a database it opens an email instead. */
export function ContactForm({ email, canSend }: { email: string; canSend: boolean }) {
  const [topic, setTopic] = useState<(typeof topics)[number]>(topics[0]);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, start] = useTransition();

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const text = (key: string) => String(data.get(key) ?? "").trim();
    if (!canSend) {
      const body = [`Name: ${text("name")}`, `Phone: ${text("phone") || "—"}`, `Reply to: ${text("email")}`, "", text("message")].join("\n");
      window.location.href = `mailto:${email}?subject=${encodeURIComponent(`${topic.label} — website`)}&body=${encodeURIComponent(body)}`;
      setOpened(true);
      return;
    }
    start(async () => {
      const result = await sendEnquiry({
        kind: topic.kind,
        topic: topic.label,
        name: text("name"),
        phone: text("phone"),
        email: text("email"),
        message: text("message"),
        productSlug: null,
        website: text("website"),
      }).catch(() => ({ ok: false as const, error: `We couldn't send that. Please check your internet, or email ${email}.` }));
      setProblem(result.ok ? null : result.error);
      if (result.ok) setSentTo(text("email"));
    });
  };

  if (sentTo) {
    return (
      <div className="grid justify-items-start gap-4 py-6" role="status">
        <CircleCheck size={36} className="text-accent" />
        <p className="m-0 font-display text-[28px] leading-none font-medium uppercase">Message sent</p>
        <p className="m-0 max-w-[40ch] text-[13px] leading-[1.7] text-steel">Thank you for writing to us. We&apos;ll reply to {sentTo} soon.</p>
        <button type="button" onClick={() => setSentTo(null)} className={outlineCtaClass}>
          Send another
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="relative grid gap-4">
      <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
        <legend className={`mb-3 ${labelClass}`}>I&apos;d like to talk about</legend>
        {topics.map((t) => (
          <button key={t.label} type="button" onClick={() => setTopic(t)} aria-pressed={topic === t} className={`min-h-10 rounded-full border px-3.5 py-2 text-[12px] transition-colors ${topic === t ? "border-accent bg-accent text-white" : "border-line bg-white text-steel hover:border-ink"}`}>
            {t.label}
          </button>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5">
          <span className={labelClass}>Name</span>
          <input name="name" required autoComplete="name" className={inputClass} />
        </label>
        <label className="grid gap-1.5">
          <span className={labelClass}>Phone (optional)</span>
          <input name="phone" type="tel" autoComplete="tel" className={inputClass} />
        </label>
      </div>
      <label className="grid gap-1.5">
        <span className={labelClass}>Email</span>
        <input name="email" type="email" required autoComplete="email" className={inputClass} />
      </label>
      <label className="grid gap-1.5">
        <span className={labelClass}>Message</span>
        <textarea name="message" required rows={5} placeholder="Sizes, colours, quantities, item codes (e.g. BE25)…" className={`${inputClass} h-auto resize-y py-3 leading-[1.6]`} />
      </label>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute left-[-9999px]" />
      <div className="flex flex-wrap items-center gap-4">
        <MagneticButton>
          <button type="submit" disabled={sending} className={inkCtaClass}>
            <Send size={14} /> {sending ? "Sending…" : "Send message"}
          </button>
        </MagneticButton>
        {opened ? <span className="animate-toast-in text-[12px] text-accent">Your email app should open with the message ready to send.</span> : null}
        {problem ? <span role="alert" className="text-[12px] text-rose">{problem}</span> : null}
      </div>
    </form>
  );
}
