import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { SplitReveal } from "@/components/motion/SplitReveal";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { kickerClass, sectionClass, sectionTitleClass, textLinkCtaClass, textLinkLabelClass } from "@/lib/styles";
import type { HomeContent } from "@/lib/types";

type GridProps = ComponentProps<typeof ProductGrid>;

/** Products marked as featured in the admin panel. */
export function Favourites({ content, products, chips, count }: { content: HomeContent["favourites"]; products: GridProps["products"]; chips: GridProps["chips"]; count: number }) {
  return (
    <section className={sectionClass} id="favourites">
      <div className="mb-8 flex items-end justify-between gap-6">
        <div>
          {content.kicker ? <p className={`${kickerClass} mb-4`}>{content.kicker}</p> : null}
          <SplitReveal className={`${sectionTitleClass} max-w-[9ch] text-[clamp(44px,5.5vw,76px)]`}>{content.title}</SplitReveal>
        </div>
        <Link className={`${textLinkCtaClass} text-ink max-[767px]:hidden`} href="/shop">
          <span className={textLinkLabelClass}>{count > 1 ? `Shop all ${count} pieces` : "Shop all pieces"}</span>
          <ArrowRight size={14} className="transition-transform duration-200 ease-store group-hover:translate-x-[3px]" />
        </Link>
      </div>
      <ProductGrid products={products} chips={chips} limit={8} columns="grid-cols-2 lg:grid-cols-4" />
      <Reveal className="mt-8 flex justify-center md:hidden">
        <Link className={`${textLinkCtaClass} text-ink`} href="/shop">
          <span className={textLinkLabelClass}>Shop all pieces</span>
          <ArrowRight size={14} />
        </Link>
      </Reveal>
    </section>
  );
}
