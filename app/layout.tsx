import type { Metadata, Viewport } from "next";
import { Dancing_Script, Inter, Oswald } from "next/font/google";
import { InlineScript } from "@/components/ui/InlineScript";
import { SITE_URL } from "@/lib/site-url";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const oswald = Oswald({ variable: "--font-oswald", subsets: ["latin"] });
/* Used for a few words only, so it waits until the main photo is on its way. */
const script = Dancing_Script({ variable: "--font-script", subsets: ["latin"], weight: ["500", "600"], preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Sangam Designs — Handcrafted & Upcycled",
    template: "%s — Sangam Designs",
  },
  description:
    "Handcrafted patchwork quilts, bedspreads, dohars, table linen and bags. Upcycle & recycle to craft planet-friendly products — empowering the differently abled.",
};

export const viewport: Viewport = {
  themeColor: "#f5f1ea",
  colorScheme: "light",
};

/*
 * Runs before the page is painted: switches on the motion styles and skips the
 * intro for returning visitors. It lives here, not in the shop layout, because
 * React only runs scripts that arrive with the first page.
 */
const bootScript = `(function(){var d=document.documentElement;d.classList.add('js');try{if(sessionStorage.getItem('sangam-intro')||matchMedia('(prefers-reduced-motion: reduce)').matches){d.dataset.intro='seen'}}catch(e){d.dataset.intro='seen'}})();`;

/* Fonts and page shell only. The shop lives in (store), the admin panel in admin. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${oswald.variable} ${script.variable} overflow-x-clip`}>
      <body className="m-0 overflow-x-clip bg-paper-warm font-sans text-charcoal antialiased">
        <InlineScript code={bootScript} />
        {children}
      </body>
    </html>
  );
}
