import type { Metadata } from "next";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { EnquiryDialog } from "@/components/layout/EnquiryDialog";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { Preloader } from "@/components/layout/Preloader";
import { Toaster } from "@/components/layout/Toaster";
import { SmoothScroll } from "@/components/motion/SmoothScroll";
import { getCategoryTree, getSearchIndex, getSite, withPhotos } from "@/lib/data";
import { isDbConfigured } from "@/lib/server/db";
import { StoreProvider } from "@/lib/store";

export async function generateMetadata(): Promise<Metadata> {
  return { openGraph: { siteName: "Sangam Designs", images: [{ url: await withPhotos("/products/du19/1.webp") }] } };
}

/** Public shop: header, footer, bag and motion. The admin panel has its own layout. */
export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [site, tree, searchIndex] = await Promise.all([getSite(), getCategoryTree(), getSearchIndex()]);

  return (
    <StoreProvider products={searchIndex}>
        <a href="#content" className="sr-only z-[90] rounded-full bg-ink px-4 py-3 text-[13px] text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Skip to content
        </a>
        <Preloader />
        <SmoothScroll />
        <Header tree={tree} searchIndex={searchIndex} site={site} />
        <main id="content" tabIndex={-1} className="overflow-hidden outline-none">{children}</main>
        <Footer tree={tree} site={site} />
        <CartDrawer />
        <EnquiryDialog site={site} canSend={isDbConfigured()} />
        <Toaster />
    </StoreProvider>
  );
}
