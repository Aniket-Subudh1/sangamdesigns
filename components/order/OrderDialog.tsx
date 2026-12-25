"use client";

import { X } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { createPortal } from "react-dom";
import { useScrollLock } from "@/lib/lenis";
import { canvasCloseClass } from "@/lib/styles";
import { useDialog } from "@/lib/use-dialog";

/** A pop-up on the order page. Put it on the page only while it's open. Above the small messages, which would cover its buttons on a phone. */
export function OrderDialog({ kicker, title, onClose, children }: { kicker: string; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollLock(true);
  useDialog(ref, true, onClose);
  return createPortal(
    <div className="fixed inset-0 z-[121] grid place-items-center p-3 sm:p-4">
      <div className="absolute inset-0 animate-page-enter bg-black/45 backdrop-blur-[3px]" onClick={onClose} aria-hidden="true" />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} data-lenis-prevent className="relative max-h-full w-[min(560px,100%)] animate-toast-in overflow-y-auto overscroll-contain rounded-[26px] bg-white shadow-[0_30px_80px_rgb(0_0_0/0.25)]">
        <div className="linen stitch relative px-6 pt-7 pb-6 sm:px-8">
          <button type="button" className={`${canvasCloseClass} absolute top-4 right-4`} onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
          <p className="m-0 font-script text-[24px] leading-none text-stitch">{kicker}</p>
          <h2 className="mt-2 mb-0 pr-10 font-display text-[clamp(28px,6vw,38px)] leading-[0.95] font-medium uppercase">{title}</h2>
        </div>
        <div className="px-6 pt-5 pb-6 sm:px-8">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
