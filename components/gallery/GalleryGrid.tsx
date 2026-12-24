"use client";

import { ZoomIn } from "lucide-react";
import { Photo } from "@/components/ui/Photo";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { PhotoViewer } from "@/components/ui/PhotoViewer";
import { EASE, gsap, MOTION_OK, prefersReducedMotion, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { Flip } from "@/lib/gsap-flip";
import { chipClass } from "@/lib/styles";
import type { GalleryImage } from "@/lib/types";

export function GalleryGrid({ images }: { images: GalleryImage[] }) {
  const tags = useMemo(() => ["All", ...Array.from(new Set(images.map((i) => i.tag)))], [images]);
  const [tag, setTag] = useState("All");
  const [open, setOpen] = useState<number | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const flipState = useRef<Flip.FlipState | null>(null);
  const visible = useMemo(() => images.filter((i) => tag === "All" || i.tag === tag), [images, tag]);

  const choose = (t: string) => {
    if (gridRef.current) flipState.current = Flip.getState(gridRef.current.querySelectorAll("[data-g]"));
    setTag(t);
  };

  useLayoutEffect(() => {
    const state = flipState.current;
    if (!state) return;
    flipState.current = null;
    gridRef.current?.querySelectorAll("[data-g]").forEach((el) => el.setAttribute("data-revealed", ""));
    if (prefersReducedMotion()) return;
    Flip.from(state, {
      duration: 0.7,
      ease: EASE,
      absolute: true,
      onEnter: (els) => gsap.fromTo(els, { autoAlpha: 0, scale: 0.9 }, { autoAlpha: 1, scale: 1, duration: 0.6 }),
      onComplete: () => ScrollTrigger.refresh(),
    });
  }, [tag]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia(gridRef);
      mm.add(MOTION_OK, () => {
        const items = gsap.utils.toArray<HTMLElement>("[data-g]");
        const triggers = ScrollTrigger.batch(items, {
          start: "top 94%",
          once: true,
          onEnter: (batch) => {
            batch.forEach((el) => (el as HTMLElement).setAttribute("data-revealed", ""));
            gsap.fromTo(batch, { autoAlpha: 0, y: 50, rotate: () => gsap.utils.random(-2, 2) }, { autoAlpha: 1, y: 0, rotate: 0, stagger: 0.06, duration: 1, ease: EASE });
          },
        });
        return () => triggers.forEach((t) => t.kill());
      });
      mm.add("(prefers-reduced-motion: reduce)", () => {
        gridRef.current?.querySelectorAll("[data-g]").forEach((el) => el.setAttribute("data-revealed", ""));
      });
      return () => mm.revert();
    },
    { scope: gridRef },
  );

  return (
    <>
      <div className="mb-8 flex flex-wrap items-center gap-1 rounded-[24px] border border-line bg-white p-1 sm:w-fit sm:rounded-full" role="group" aria-label="Filter photos">
        {tags.map((t) => (
          <button key={t} type="button" aria-pressed={tag === t} onClick={() => choose(t)} className={`${chipClass} ${tag === t ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>
            {t}
          </button>
        ))}
      </div>
      {/* The photos run down each column, so on phones the middle ones are at the top too. */}
      <div ref={gridRef} data-grid-reveal className="columns-2 gap-(--grid-gap) md:columns-3 xl:columns-4">
        {visible.map((img, i) => (
          <button
            key={img.src}
            type="button"
            data-g
            data-flip-item
            data-g-index={i}
            onClick={() => setOpen(i)}
            className="group relative mb-(--grid-gap) block w-full break-inside-avoid overflow-hidden rounded-[18px] bg-canvas"
            aria-label={`Open photo: ${img.alt}`}
          >
            <Photo src={img.src} alt={img.alt} width={700} height={i % 3 === 0 ? 875 : 525} loading={i < 4 || Math.abs(i - visible.length / 2) < 2 ? "eager" : "lazy"} sizes="(max-width: 767px) 50vw, (max-width: 1279px) 33vw, 25vw" className={`w-full object-cover transition-transform duration-700 ease-store group-hover:scale-[1.06] ${i % 3 === 0 ? "aspect-[4/5]" : "aspect-[4/3]"}`} />
            <span className="absolute inset-0 bg-[linear-gradient(0deg,rgb(0_0_0/0.6),transparent_50%)] opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
            <span className="absolute right-3 bottom-3 left-3 translate-y-2 text-left text-[12px] leading-tight text-white opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">{img.alt}</span>
            <ZoomIn className="absolute top-3 right-3 size-8 scale-75 rounded-full bg-white/90 p-2 text-ink opacity-0 transition-all duration-300 group-hover:scale-100 group-hover:opacity-100" />
          </button>
        ))}
      </div>

      <PhotoViewer
        photos={visible.map((i) => ({ src: i.src, alt: i.alt, note: i.tag, href: i.href }))}
        index={open}
        thumb={(i) => gridRef.current?.querySelector(`[data-g-index="${i}"]`)}
        onIndex={setOpen}
        onClose={() => setOpen(null)}
      />
    </>
  );
}
