"use client";

import { ArrowLeft, ArrowRight, ArrowUpRight, X } from "lucide-react";
import { Photo } from "@/components/ui/Photo";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { EASE, gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";
import { Flip } from "@/lib/gsap-flip";
import { useScrollLock } from "@/lib/lenis";
import { useDialog } from "@/lib/use-dialog";

export type ViewerPhoto = { src: string; alt: string; note?: string; href?: string };

const SWIPE = 45;
const arrowClass = "grid size-12 shrink-0 place-items-center rounded-full border border-white/40 bg-white/10 text-white transition-colors hover:bg-white hover:text-ink";

/** Full-screen photos: arrow keys, buttons or a swipe to move, Escape to close. */
export function PhotoViewer({
  photos,
  index,
  thumb,
  onIndex,
  onClose,
}: {
  photos: ViewerPhoto[];
  /** null = closed. */
  index: number | null;
  /** The small photo on the page, so the large one can grow out of it. */
  thumb: (index: number) => Element | null | undefined;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  const photo = index === null ? undefined : photos[index];
  const open = photo !== undefined;
  const many = photos.length > 1;
  useScrollLock(open);
  useDialog(ref, open, onClose);

  const step = (by: number) => {
    if (index !== null && many) onIndex((index + by + photos.length) % photos.length);
  };
  const latestStep = useRef(step);
  useEffect(() => {
    latestStep.current = step;
  });
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") latestStep.current(1);
      if (e.key === "ArrowLeft") latestStep.current(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useGSAP(
    () => {
      if (index === null || !ref.current) return;
      gsap.fromTo(ref.current, { opacity: 0 }, { opacity: 1, duration: 0.3 });
      const frame = ref.current.querySelector("[data-frame]");
      const from = thumb(index);
      if (frame && from && !prefersReducedMotion()) {
        Flip.fit(frame, from, { scale: true });
        gsap.to(frame, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotate: 0, duration: 0.75, ease: EASE });
      }
    },
    { dependencies: [open] },
  );

  if (!photo || index === null) return null;
  return (
    <div ref={ref} className="fixed inset-0 z-[130] flex flex-col bg-[rgb(10_14_13/0.94)] text-white backdrop-blur-[10px]" role="dialog" aria-modal="true" aria-label="Photo viewer" data-lenis-prevent>
      <div className="flex items-center justify-between gap-4 px-4 pt-4 sm:px-6 sm:pt-5">
        <p className="m-0 font-sans text-[13px] text-white/75 tabular-nums" aria-live="polite">
          <span className="sr-only">Photo </span>
          {index + 1} / {photos.length}
        </p>
        <button type="button" className="grid size-11 place-items-center rounded-full border border-white/40 bg-white/10 text-white transition-transform hover:rotate-90" onClick={onClose} aria-label="Close photos">
          <X />
        </button>
      </div>
      <div
        className="grid min-h-0 flex-1 touch-pan-y place-items-center px-3 py-4 sm:px-6"
        onClick={onClose}
        onTouchStart={(e) => {
          touchX.current = e.touches.length === 1 ? e.touches[0].clientX : null;
        }}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const moved = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(moved) > SWIPE) step(moved < 0 ? 1 : -1);
        }}
      >
        <div data-frame className="relative size-full max-w-[1400px] overflow-hidden">
          <Photo key={photo.src} src={photo.src} alt={photo.alt} fill loading="eager" sizes="95vw" className="object-contain" />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 px-4 pb-4 sm:px-6 sm:pb-6">
        {many ? <button type="button" className={arrowClass} onClick={() => step(-1)} aria-label="Previous photo"><ArrowLeft size={20} /></button> : null}
        <div className="mx-auto min-w-0 text-center">
          <p className="m-0 line-clamp-2 text-[14px] leading-snug">{photo.alt}</p>
          {photo.note ? <p className="m-0 mt-1 text-[12px] text-white/70">{photo.note}</p> : null}
          {photo.href ? (
            <Link href={photo.href} className="mt-2.5 inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 font-display text-[12px] tracking-[0.12em] text-ink uppercase">
              View piece <ArrowUpRight size={13} />
            </Link>
          ) : null}
        </div>
        {many ? <button type="button" className={arrowClass} onClick={() => step(1)} aria-label="Next photo"><ArrowRight size={20} /></button> : null}
      </div>
    </div>
  );
}
