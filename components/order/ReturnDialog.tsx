"use client";

import { ImagePlus, LoaderCircle, Minus, Plus, X } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState, useTransition } from "react";
import { returnOrder } from "@/app/(store)/actions";
import { ProductImage } from "@/components/ui/ProductImage";
import { AreaBox, SelectBox, TextBox } from "@/components/ui/TextBox";
import { MAX_REQUEST_PHOTOS, RETURN_REASONS, type Wants } from "@/lib/admin/types";
import { textFrom } from "@/lib/form";
import { sendFile, shrinkPhoto } from "@/lib/shrink-photo";
import { useStore } from "@/lib/store";
import { inkCtaClass, outlineCtaClass } from "@/lib/styles";
import { OrderDialog } from "./OrderDialog";
import { ContactBox, type Errors, OFFLINE, Problem, WantsPicker } from "./parts";

export type ReturnablePiece = { itemId: string; name: string; image: string | null; max: number };
type Photo = { key: number; preview: string; /** null while it's uploading. */ id: string | null };

const roundButton = "grid size-10 place-items-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink disabled:opacity-35";

export function ReturnDialog({ token, number, pieces, paid, onClose }: { token: string; number: string; pieces: ReturnablePiece[]; paid: boolean; onClose: () => void }) {
  const { pushToast } = useStore();
  const [picked, setPicked] = useState<Record<string, number>>(pieces.length === 1 ? { [pieces[0].itemId]: 1 } : {});
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [wants, setWants] = useState<Wants>("refund");
  const [problem, setProblem] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  const previews = useRef<string[]>([]);
  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const uploading = photos.some((p) => p.id === null);
  const setQty = (id: string, qty: number) => setPicked((now) => ({ ...now, [id]: qty }));

  const addPhotos = async (files: File[]) => {
    const room = MAX_REQUEST_PHOTOS - photos.length;
    /* Shown beside the photos: the bottom of the form is often out of sight. */
    const say = (photoError: string) => setErrors((now) => ({ ...now, photos: photoError }));
    say(files.length > room ? `You can add up to ${MAX_REQUEST_PHOTOS} photos.` : "");
    setProblem(null);
    await Promise.all(
      files.slice(0, room).map(async (file) => {
        const key = nextKey.current++;
        const preview = URL.createObjectURL(file);
        previews.current.push(preview);
        setPhotos((now) => [...now, { key, preview, id: null }]);
        try {
          const { id } = await sendFile<{ id: string }>(`/order/${token}/photos`, file.name, await shrinkPhoto(file));
          setPhotos((now) => now.map((p) => (p.key === key ? { ...p, id } : p)));
        } catch (error) {
          setPhotos((now) => now.filter((p) => p.key !== key));
          say((error as Error).message);
        }
      }),
    );
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const read = textFrom(new FormData(event.currentTarget));
    const items = Object.entries(picked).flatMap(([itemId, qty]) => (qty ? [{ itemId, qty }] : []));
    const missing: Errors = { ...(!items.length && { items: "Choose at least one piece" }), ...(!photos.length && { photos: "Add a photo of the problem" }) };
    setErrors(missing);
    if (Object.keys(missing).length) {
      setProblem(Object.values(missing).join(". "));
      return;
    }
    start(async () => {
      const result = await returnOrder({
        token,
        contact: read("contact"),
        items,
        reason: read("reason") as "damaged",
        message: read("message"),
        photos: photos.flatMap((p) => p.id ?? []),
        wants,
        refundTo: read("refundTo"),
        exchangeFor: read("exchangeFor"),
      }).catch(() => OFFLINE);
      if (!result.ok) {
        setProblem(result.error);
        setErrors(result.fields ?? {});
        return;
      }
      pushToast({ title: "Return request sent", detail: "We'll answer on this page" });
      onClose();
    });
  };

  return (
    <OrderDialog kicker={`Order ${number}`} title="Return a piece" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-5">
        <p className="m-0 text-[13px] leading-[1.7] text-steel">
          For pieces that arrived damaged, have a fault, or aren&apos;t what you ordered. <Link href="/returns" target="_blank" className="underline underline-offset-2 hover:text-ink">How returns work</Link>
        </p>

        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-[12px] text-steel">What&apos;s coming back?</legend>
          {pieces.map((p, i) => {
            const qty = picked[p.itemId] ?? 0;
            return (
              <div key={p.itemId} className={`flex flex-wrap items-center gap-x-3 rounded-[14px] border p-2 pr-3 transition-colors ${qty ? "border-accent bg-accent-soft" : "border-line"}`}>
                <label className="flex min-h-12 min-w-[min(220px,100%)] flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={qty > 0} onChange={(e) => setQty(p.itemId, e.target.checked ? 1 : 0)} className="ml-1.5 size-5 shrink-0 accent-accent" data-autofocus={i === 0 ? "" : undefined} />
                  <span className="relative size-12 shrink-0 overflow-hidden rounded-[10px] bg-canvas">
                    <ProductImage src={p.image} alt="" seed={p.name} colors={[]} sizes="48px" placeholderLabel="" />
                  </span>
                  <span className="min-w-0 text-[13px] leading-snug font-medium wrap-anywhere">{p.name}</span>
                </label>
                {qty > 0 && p.max > 1 ? (
                  <div className="ml-auto flex items-center gap-1.5">
                    <button type="button" className={roundButton} disabled={qty <= 1} onClick={() => setQty(p.itemId, qty - 1)} aria-label={`One less of ${p.name}`}><Minus size={13} /></button>
                    <span className="px-1 text-center text-[13px] whitespace-nowrap tabular-nums" aria-live="polite">{qty}<span className="text-steel"> of {p.max}</span></span>
                    <button type="button" className={roundButton} disabled={qty >= p.max} onClick={() => setQty(p.itemId, qty + 1)} aria-label={`One more of ${p.name}`}><Plus size={13} /></button>
                  </div>
                ) : null}
              </div>
            );
          })}
          {errors.items ? <span className="text-[12px] text-rose">{errors.items}</span> : null}
        </fieldset>

        <SelectBox label="What's wrong?" name="reason" required defaultValue="" error={errors.reason}>
          <option value="" disabled>Choose</option>
          {RETURN_REASONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
        </SelectBox>
        <AreaBox label="Tell us a little more (optional)" name="message" rows={2} error={errors.message} />

        <div>
          <p className="m-0 mb-2 text-[12px] text-steel">Photos of the problem (1 to {MAX_REQUEST_PHOTOS})</p>
          <div className="grid grid-cols-4 gap-2">
            {photos.map((p, i) => (
              <div key={p.key} className="relative aspect-square overflow-hidden rounded-[14px] bg-canvas">
                {/* eslint-disable-next-line @next/next/no-img-element -- a photo still on this device */}
                <img src={p.preview} alt={`Your photo ${i + 1}`} className={`size-full object-cover ${p.id ? "" : "opacity-50"}`} />
                {p.id ? (
                  <button type="button" onClick={() => setPhotos((now) => now.filter((x) => x.key !== p.key))} aria-label={`Remove photo ${i + 1}`} className="absolute top-0 right-0 grid size-10 place-items-center">
                    <span className="grid size-7 place-items-center rounded-full bg-ink text-white"><X size={14} /></span>
                  </button>
                ) : (
                  <span className="absolute inset-0 grid place-items-center" role="status" aria-label={`Adding photo ${i + 1}`}><LoaderCircle size={20} className="animate-spin text-ink" /></span>
                )}
              </div>
            ))}
            {photos.length < MAX_REQUEST_PHOTOS ? (
              <button type="button" onClick={() => fileInput.current?.click()} className={`grid aspect-square place-items-center content-center gap-1 rounded-[14px] border border-dashed bg-white text-[12px] text-steel transition-colors hover:border-ink hover:text-ink ${errors.photos ? "border-rose" : "border-muted"}`}>
                <ImagePlus size={20} /> Add
              </button>
            ) : null}
          </div>
          <input ref={fileInput} type="file" accept="image/*" multiple hidden aria-label="Choose photos" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void addPhotos(files); }} />
          {errors.photos ? <p role="alert" className="mt-1.5 mb-0 text-[12px] text-rose">{errors.photos}</p> : null}
        </div>

        <WantsPicker title="What would you like?" options={["refund", "exchange", "credit"]} value={wants} onChange={setWants} needsAccount={paid} errors={errors}>
          {wants === "exchange" ? <TextBox label="Which piece would you like?" name="exchangeFor" required maxLength={200} placeholder="Its name or item code, like QU9" hint="We'll check it's available and tell you about any difference in price." error={errors.exchangeFor} /> : null}
        </WantsPicker>
        <ContactBox error={errors.contact} />
        <Problem text={problem} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className={outlineCtaClass}>Not now</button>
          <button type="submit" disabled={sending || uploading} className={inkCtaClass}>{uploading ? "Adding photos…" : sending ? "Sending…" : "Send request"}</button>
        </div>
      </form>
    </OrderDialog>
  );
}
