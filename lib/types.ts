export type Swatch = {
  name: string;
  /** Any CSS background value: a hex colour or a gradient. */
  value: string;
};

export type Category = {
  slug: string;
  name: string;
  parent?: string;
  /** Short line shown on cards and category headers. */
  tagline: string;
  description: string;
  /** Representative image; falls back to the first product image. */
  image?: string;
  /** Sizes offered for garments (Menswear). */
  sizes?: string[];
};

export type CategoryNode = Omit<Category, "image"> & {
  children: Category[];
  productCount: number;
  image: string | null;
};

export type ProductStatus = "available" | "sold";

export type Product = {
  slug: string;
  /** Notebook item codes. Several codes = identical pieces grouped as stock. */
  skus: string[];
  name: string;
  category: string;
  categoryName: string;
  /** Top-level category slug. */
  rootCategory: string;
  patterns: string[];
  description: string;
  /** "notebook" descriptions are placeholders until Instagram captions are added. */
  descriptionSource: "instagram" | "notebook" | "photo";
  /** null = "Price on request". */
  price: number | null;
  status: ProductStatus;
  stock: number;
  dimensionsIn?: { w: number; l: number };
  sizeLabel?: "Single" | "Queen" | "King";
  setComposition?: string;
  sizes?: string[];
  colors: Swatch[];
  variantGroup?: string;
  variantLabel?: string;
  images: string[];
  featured?: boolean;
};

/** Lightweight shape sent to the client for search and cart. */
export type ProductSummary = Pick<
  Product,
  | "slug"
  | "skus"
  | "name"
  | "category"
  | "price"
  | "status"
  | "stock"
  | "colors"
  | "patterns"
> & {
  image: string | null;
  hoverImage: string | null;
  categoryName: string;
  rootCategory: string;
};

export type GalleryImage = {
  id?: string;
  src: string;
  alt: string;
  tag: string;
  /** Product page this photo belongs to, if any. */
  href?: string;
};

export type SiteContent = {
  name: string;
  shortName: string;
  tagline: string;
  instagramHandle: string;
  instagramUrl: string;
  instagramDm: string;
  facebookUrl: string;
  email: string;
  /** Shown on the contact page and order confirmation when filled in. */
  phone: string;
  whatsapp: string;
  bio: string[];
  copyrightYear: number;
  /** Payment and delivery details shown to customers after they order. */
  upiId: string;
  upiName: string;
  bankDetails: string;
  paymentNote: string;
  shippingNote: string;
  /** Days after delivery a customer can ask for a return. 0 = no returns on the website. */
  returnDays: number;
  /** Anything to add to the cancellations and returns page. */
  returnNote: string;
};

export type HomeSection =
  | "marquee"
  | "film"
  | "favourites"
  | "why"
  | "services"
  | "categories"
  | "patterns"
  | "features"
  | "studio"
  | "instagram"
  | "mission";

export type FeatureCard = { title: string; body: string; image: string; linkLabel: string; href: string };

/** Everything on the home page that the owner can edit. */
export type HomeContent = {
  sections: Record<HomeSection, boolean>;
  hero: {
    headline: string;
    description: string;
    buttonLabel: string;
    image: string;
    scriptLine: string;
    imageTitle: string;
    imageLink: string;
    imageLinkLabel: string;
    featureSlug: string;
    featureLabel: string;
  };
  marquee: string[];
  film: { video: string; still: string; pieces: { slug: string; image: number }[] };
  favourites: { kicker: string; title: string };
  why: { title: string; body: string; image: string; caption: string };
  features: FeatureCard[];
  studio: { title: string; picks: { slug: string; caption: string }[] };
  instagram: { title: string; images: string[] };
  mission: { title: string; body: string; closing: string };
};
