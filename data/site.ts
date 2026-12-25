import type { SiteContent } from "@/lib/types";

/**
 * Brand content. The bio is the Instagram bio, verbatim (the notebook says
 * "About is available on Instagram"). These are the starting values; the live ones are edited in the admin panel.
 */
export const site: SiteContent = {
  name: "Sangam Designs",
  shortName: "Sangam",
  tagline: "Handmade. Upcycled. Planet-friendly.",
  instagramHandle: "sangam.designs",
  instagramUrl: "https://www.instagram.com/sangam.designs/",
  instagramDm: "https://ig.me/m/sangam.designs",
  /* Facebook page URL not provided yet — links stay hidden while empty. */
  facebookUrl: "",
  email: "sangamdesigns1@gmail.com",
  bio: [
    "Sangam Designs™",
    "#Handcrafted",
    "Upcycle & recycle to craft planet-friendly products. 🌎♻️",
    "Empowering differently abled",
  ],
  copyrightYear: 2026,
  phone: "",
  whatsapp: "",
  upiId: "",
  upiName: "",
  bankDetails: "",
  paymentNote: "We'll message you to confirm the order and arrange payment.",
  shippingNote: "We'll confirm the shipping cost with you before dispatch.",
  returnDays: 7,
  returnNote: "",
};
