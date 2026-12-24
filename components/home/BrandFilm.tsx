"use client";

import { Photo } from "@/components/ui/Photo";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { prefersReducedMotion } from "@/lib/gsap";
import { contentClass } from "@/lib/styles";

export type FilmPiece = { src: string; title: string; href: string };

function PieceColumn({ pieces }: { pieces: FilmPiece[] }) {
  return (
    <div data-reveal-item className="hidden gap-(--grid-gap) lg:grid lg:grid-rows-2">
      {pieces.map((piece, i) => (
        <Link key={`${i}-${piece.href}`} href={piece.href} className="group relative overflow-hidden rounded-[var(--card-radius)] bg-canvas text-white after:absolute after:inset-0 after:bg-[linear-gradient(0deg,rgb(0_0_0/0.6),transparent_55%)]">
          <Photo src={piece.src} alt="" fill sizes="30vw" className="object-cover transition-transform duration-700 ease-store group-hover:scale-[1.06]" />
          <span className="absolute right-4 bottom-4 left-4 z-[1] line-clamp-3 font-display text-[clamp(14px,1.2vw,18px)] leading-[1.12] font-medium tracking-[0.01em] uppercase">{piece.title}</span>
        </Link>
      ))}
    </div>
  );
}

/**
 * Logo animation, flanked by two pieces on each side from lg up. Capped near
 * the source size (854px) so it stays sharp. Loops muted while in view and
 * pauses off screen. With reduced motion, no JS or blocked autoplay the
 * finished logo shows as a still instead.
 */
export function BrandFilm({ video, still, pieces }: { video: string; still: string; pieces: FilmPiece[] }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const player = ref.current;
    if (!player || prefersReducedMotion()) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          player.pause();
          return;
        }
        player.play().catch((error: DOMException) => {
          /* AbortError only means we paused before playback began. */
          if (error.name !== "AbortError") setBlocked(true);
        });
      },
      { threshold: 0.25 },
    );
    observer.observe(player);
    return () => observer.disconnect();
  }, []);

  const stillClass = started ? "hidden" : blocked ? "" : "motion-safe:[.js_&]:hidden";

  return (
    <section className={`${contentClass} pt-(--grid-gap)`} id="film">
      <Reveal stagger={0.1} className={`grid gap-(--grid-gap) ${pieces.length ? "lg:grid-cols-[minmax(0,1fr)_min(66%,1000px)_minmax(0,1fr)]" : "mx-auto max-w-[1000px]"}`}>
        {pieces.length ? <PieceColumn pieces={pieces.slice(0, 2)} /> : null}
        <div data-reveal-item className="relative aspect-video overflow-hidden rounded-[var(--card-radius)] bg-[#dcdbd7]">
          <video
            ref={ref}
            src={video}
            width={854}
            height={480}
            muted
            loop
            playsInline
            preload="none"
            aria-label="Animation: a running stitch draws an oval, patchwork, yarn and butterflies gather around it, and the words Handmade Sangam Designs appear"
            className="absolute inset-0 size-full object-cover"
            onPlaying={() => setStarted(true)}
          />
          <Photo src={still} alt="" fill sizes="(max-width: 1023px) 100vw, min(66vw, 1000px)" className={`object-cover ${stillClass}`} />
        </div>
        {pieces.length ? <PieceColumn pieces={pieces.slice(2, 4)} /> : null}
      </Reveal>
    </section>
  );
}
