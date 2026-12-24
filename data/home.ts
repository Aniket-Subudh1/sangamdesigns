import type { HomeContent } from "@/lib/types";

/** Starting home page content. The live version is edited in the admin panel. */
export const home: HomeContent = {
  sections: {
    marquee: true,
    film: true,
    favourites: true,
    why: true,
    services: true,
    categories: true,
    patterns: true,
    features: true,
    studio: true,
    instagram: true,
    mission: true,
  },
  hero: {
    headline: "Every scrap tells a story.",
    description:
      "Quilts, bedspreads, dohars, table linen and bags — handcrafted to upcycle and recycle into planet-friendly pieces, while empowering the differently abled.",
    buttonLabel: "Shop the collection",
    image: "/products/du19/1.webp",
    scriptLine: "the patchwork edit",
    imageTitle: "Pieced from what was saved.",
    imageLink: "/product/aqua-fan-du19",
    imageLinkLabel: "DU19 · Aqua Fan",
    featureSlug: "fans-of-love-fans-on-red-squares-qu10",
    featureLabel: "Signature quilt",
  },
  marquee: ["Patchwork", "Appliqué", "Ajrakh", "Kalamkari", "Sambalpuri", "Madhubani", "Jaipur prints", "Crochet", "Log cabin", "Upcycled"],
  film: {
    video: "/video/sangam-brand-film.mp4",
    still: "/video/sangam-brand-film-still.webp",
    /* In the film's butterfly colours: orange and blue left, pink and yellow right. */
    pieces: [
      { slug: "mustard-and-orange-flowers-with-jaipur-prints-be32", image: 1 },
      { slug: "blue-fish-table-mats-tm1", image: 0 },
      { slug: "pink-log-cabin-be27", image: 1 },
      { slug: "sunflower-fields-yellow-jaipuri-squares-qu8", image: 1 },
    ],
  },
  favourites: { kicker: "Picked from the studio", title: "Favourite pieces" },
  why: {
    title: "Crafted from what others leave behind.",
    body: "Sangam means a confluence — a meeting point. Ours is where saved fabric, traditional prints like Ajrakh, Kalamkari and Sambalpuri, and patient handwork meet.",
    image: "/products/be25/1.webp",
    caption: "BE25 · Houses in aqua & khaki",
  },
  features: [
    {
      title: "Log cabins & X-boxes",
      body: "Classic quilt blocks — log cabin, X-box, crazy quilt and My Flower Garden — pieced in our own colours, from purple to pink to sunny orange.",
      image: "/products/be36/2.webp",
      linkLabel: "Shop log cabins",
      href: "/shop?q=log%20cabin",
    },
    {
      title: "Zero waste, by design",
      body: "We upcycle and recycle fabric into planet-friendly pieces. See how a pile of scraps becomes a quilt you'll keep for years.",
      image: "/gallery/a156.webp",
      linkLabel: "See how it's done",
      href: "/zero-waste",
    },
  ],
  studio: {
    title: "Stories in every block",
    picks: [
      { slug: "fans-of-love-fans-on-red-squares-qu10", caption: "Quilt" },
      { slug: "multicoloured-umbrellas-be35", caption: "Bedspread" },
      { slug: "red-butterfly-applique-be9", caption: "Bedspread" },
      { slug: "pink-and-grey-houses-be21", caption: "Bedspread" },
      { slug: "waves-of-the-ocean-white-border-qu9", caption: "Quilt" },
      { slug: "purple-diyas-on-mehendi-and-purple-polka-dots-be30", caption: "Bedspread" },
      { slug: "ajrakh-fans-dohar-with-blue-border-be26", caption: "Fans dohar" },
      { slug: "aqua-and-blue-applique-flowers-du30", caption: "Duvet cover" },
      { slug: "brown-butterflies-on-khaki-with-mangalagiri-khadi-print-be28", caption: "Bedspread" },
    ],
  },
  instagram: {
    title: "Follow the making.",
    images: ["/gallery/a022.webp", "/products/be41/2.webp", "/products/qu9/2.webp", "/products/be28/2.webp", "/products/du19/2.webp", "/gallery/b022.webp"],
  },
  mission: {
    title: "Waste to wealth, one block at a time.",
    body: "Upcycle & recycle to craft planet-friendly products — and empower the differently abled while we do it.",
    closing: "Handmade. Upcycled. Made to be loved.",
  },
};
