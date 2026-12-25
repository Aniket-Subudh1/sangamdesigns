import "server-only";
import { z } from "zod";
import { CANCEL_REASONS, CHANNELS, ENQUIRY_STATUSES, EXPENSE_CATEGORIES, MAX_REQUEST_PHOTOS, ORDER_STATUSES, PAYMENT_METHODS, PERMISSIONS, RETURN_REASONS, STOCK_REASONS, TEAM_RETURN_REASONS, WANTS } from "@/lib/admin/types";
import { phoneKey } from "@/lib/india";

/* Input rules for every form. The messages are shown to people as written. */

const keys = <T extends readonly { key: string }[]>(list: T) => z.enum(list.map((i) => i.key) as [T[number]["key"], ...T[number]["key"][]]);
const text = (max: number) => z.string().trim().max(max, `Please keep this under ${max} characters`);
const required = (message: string, max = 200) => text(max).min(1, message);
const rupees = z.number("Enter an amount").int("Use whole rupees").min(0, "This can't be negative").max(10_000_000, "That amount is too high");
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date")
  .refine((v) => {
    /* 31 February would quietly become 3 March. */
    const date = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(v);
  }, "That date doesn't exist");
const id = z.string().regex(/^[a-f0-9]{24}$/, "That item no longer exists");
const slug = z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Something is missing here").max(200);
const optionalEmail = z.union([z.literal(""), z.email("That email doesn't look right")]);
/** Only this site's own files, so a photo field can't point somewhere else. */
const filePath = z.string().trim().max(300).regex(/^\/(media|products|gallery|brand|video)\/[\w./-]+$/, "Choose a photo");
/** No spaces or backslashes: browsers read "/\\site.com" as a link to another site. */
const link = z.string().trim().max(500).regex(/^(\/(?![/\\])|https:\/\/[^\s/\\])[^\s\\]*$/, "Links start with / or https://, with no spaces");
const optionalUrl = z.union([z.literal(""), z.url({ protocol: /^https$/, error: "Paste the full link, starting with https://" })]);

export const nothing = z.undefined().optional();
export const byId = z.object({ id });

export const login = z.object({ email: z.email("Enter your email"), password: z.string().min(1, "Enter your password").max(200), next: z.string().max(500).optional() });

/* ---------- Orders ---------- */

const payment = z.object({
  amount: z.number("Enter an amount").int("Use whole rupees").refine((n) => n !== 0, "Enter an amount").refine((n) => Math.abs(n) <= 10_000_000, "That amount is too high"),
  method: keys(PAYMENT_METHODS),
  reference: text(120),
  note: text(300),
  at: day.optional(),
});

const orderItem = z.object({
  id: id.optional(),
  productId: id.nullable(),
  name: text(200).optional(),
  sku: text(40).optional(),
  qty: z.number("Enter a quantity").int("Use whole numbers").min(1, "At least 1").max(1000),
  price: rupees.optional(),
});

const orderCustomer = z.object({ name: required("Enter the customer's name", 120), phone: text(20), email: optionalEmail });
const orderAddress = z.object({ line: text(300), city: text(100), state: text(60), pin: z.union([z.literal(""), z.string().trim().regex(/^\d{6}$/, "PIN codes have 6 digits")]) });

export const order = z.object({
  id: id.nullable(),
  channel: keys(CHANNELS),
  items: z.array(orderItem).min(1, "Add at least one item").max(100),
  discount: rupees,
  shipping: rupees,
  customer: orderCustomer,
  address: orderAddress,
  notes: text(1000),
  privateNotes: text(2000),
  placedOn: day.nullable(),
  enquiryId: id.nullable(),
  /** Money received with the order. Refunds are only possible on an order that has been paid. */
  payment: payment.extend({ amount: rupees.min(1, "Enter an amount") }).nullable(),
  /** "" = none. */
  creditCode: text(20),
  /** Set when this order replaces returned pieces, with the money that carries over. */
  exchange: z.object({ requestId: id, amount: rupees.min(1, "Enter an amount") }).nullable(),
});
export type OrderFormInput = z.input<typeof order>;

export const orderStatus = z.object({ id, to: keys(ORDER_STATUSES).exclude(["returned"]), courier: text(80).optional(), tracking: text(120).optional(), note: text(300).optional() });
export const orderPayment = payment.extend({ id });
export const orderPaymentRemove = z.object({ id, paymentId: id });
export const orderNote = z.object({ id, privateNotes: text(2000) });

/** The public checkout form. Prices are never accepted from the browser. */
export const checkout = z.object({
  items: z.array(z.object({ slug, qty: z.number().int().min(1).max(50) })).min(1, "Your bag is empty").max(50),
  name: required("Please enter your name", 120),
  phone: text(20).refine((v) => phoneKey(v) !== "", "Please enter a 10-digit phone number"),
  email: z.email("Please enter a valid email").max(200),
  address: required("Please enter your address", 300),
  city: required("Please enter your city", 100),
  state: required("Please choose your state", 60),
  pin: z.string().trim().regex(/^[1-9]\d{5}$/, "Please enter a 6-digit PIN code"),
  notes: text(1000),
  /** What the shopper saw, so a price change is pointed out and not charged silently. */
  expectedTotal: z.number().int().min(0),
  /** Store credit code, or "". */
  creditCode: text(20),
  expectedCredit: z.number().int().min(0),
  /** Hidden field that only bots fill in. */
  website: z.string().max(500),
});
export type CheckoutInput = z.input<typeof checkout>;
export const creditCode = z.object({ code: required("Enter your store credit code", 20) });

/* ---------- Cancellations and returns ---------- */

const orderToken = z.string().regex(/^[\w-]{24}$/, "That order no longer exists.");
const contact = required("Enter the phone number or email you ordered with", 200);
const pieces = z.array(z.object({ itemId: id, qty: z.number().int().min(1, "At least 1").max(1000) })).min(1, "Choose at least one piece").max(100);

export const findOrder = z.object({ number: required("Enter your order number", 30), contact });
export const orderByToken = z.object({ token: orderToken });
export const orderProof = z.object({ token: orderToken, contact });

export const cancelRequest = z.object({ token: orderToken, contact, reason: keys(CANCEL_REASONS), message: text(1000), wants: keys(WANTS).exclude(["exchange"]), refundTo: text(300) });
export type CancelRequestInput = z.input<typeof cancelRequest>;

export const returnRequest = z.object({
  token: orderToken,
  contact,
  items: pieces,
  reason: keys(RETURN_REASONS),
  message: text(1000),
  photos: z.array(id).min(1, "Add a photo of the problem").max(MAX_REQUEST_PHOTOS, `Up to ${MAX_REQUEST_PHOTOS} photos`),
  wants: keys(WANTS),
  refundTo: text(300),
  exchangeFor: text(200),
});
export type ReturnRequestInput = z.input<typeof returnRequest>;

export const requestApprove = z.object({ id, approval: z.enum(["send", "keep"]), reply: text(1000) });
export const requestDecline = z.object({ id, reply: required("Tell the customer why", 1000) });
export const requestReceive = z.object({ id, restock: z.array(id).max(100) });
export const requestSettle = z.discriminatedUnion("how", [
  z.object({ how: z.literal("refund"), id, payment: payment.extend({ amount: rupees.min(1, "Enter an amount") }) }),
  z.object({ how: z.literal("credit"), id, amount: rupees.min(1, "Enter an amount") }),
  z.object({ how: z.literal("none"), id }),
]);
export type SettleInput = z.input<typeof requestSettle>;
export const teamReturn = z.object({ orderId: id, items: pieces, reason: keys(TEAM_RETURN_REASONS), message: text(1000), wants: keys(WANTS), pieces: z.enum(["coming", "here", "kept"]), restock: z.array(id).max(100) });
export type TeamReturnInput = z.input<typeof teamReturn>;

/* ---------- Products and stock ---------- */

const swatch = z.object({ name: required("Name the colour", 40), value: z.string().max(200).regex(/^(#[0-9a-fA-F]{3,8}|conic-gradient\([#0-9a-fA-F, ]+\))$/, "Choose a colour") });

export const product = z.object({
  id: id.nullable(),
  name: required("Give the product a name", 160),
  skus: z.array(required("Enter an item code", 40)).min(1, "Add an item code").max(50),
  category: slug.min(1, "Choose a category"),
  description: text(4000),
  price: rupees.min(1, "Enter a price, or choose price on request").nullable(),
  cost: rupees.nullable(),
  stock: z.number("Enter how many you have").int("Use whole numbers").min(0, "Stock can't be negative").max(100_000),
  /** Stock shown when the form opened, so a sale in between isn't overwritten. */
  stockWas: z.number().int().min(0),
  lowStockAt: z.number().int().min(0).max(1000),
  hidden: z.boolean(),
  featured: z.boolean(),
  dimensionsIn: z.object({ w: z.number().positive("Enter the width").max(1000), l: z.number().positive("Enter the length").max(1000) }).nullable(),
  sizeLabel: z.enum(["Single", "Queen", "King"]).nullable(),
  setComposition: text(200),
  sizes: z.array(required("Enter a size", 20)).max(20),
  colors: z.array(swatch).max(12),
  patterns: z.array(required("Enter a pattern", 60)).max(12),
  variantGroup: text(80),
  variantLabel: text(80),
  images: z.array(filePath).max(20, "Up to 20 photos per product"),
  privateNotes: text(4000),
});
export type ProductFormInput = z.input<typeof product>;

export const productBulk = z.object({
  ids: z.array(id).min(1, "Select some products first").max(500),
  change: z.discriminatedUnion("type", [
    z.object({ type: z.literal("hidden"), value: z.boolean() }),
    z.object({ type: z.literal("featured"), value: z.boolean() }),
    z.object({ type: z.literal("category"), value: slug }),
    z.object({ type: z.literal("price"), value: rupees.min(1, "Enter a price") }),
    z.object({ type: z.literal("percent"), value: z.number("Enter a percentage").min(-90, "Between −90% and 200%").max(200, "Between −90% and 200%") }),
    z.object({ type: z.literal("lowStockAt"), value: z.number().int().min(0).max(1000) }),
  ]),
});
export type BulkChange = z.input<typeof productBulk>["change"];

export const stockChange = z.object({ productId: id, qty: z.number("Enter how many").int("Use whole numbers").min(1, "At least 1").max(100_000), reason: keys(STOCK_REASONS), note: text(300) });
export type StockChangeInput = z.input<typeof stockChange>;

export const category = z.object({
  /** null = a new category. */
  slug: slug.nullable(),
  name: required("Name the category", 80),
  parent: slug.nullable(),
  tagline: text(160),
  description: text(1000),
  image: filePath.nullable(),
  sizes: z.array(required("Enter a size", 20)).max(20),
});
export type CategoryFormInput = z.input<typeof category>;
export const categoryRef = z.object({ slug });
export const categoryOrder = z.object({ slugs: z.array(slug).min(1).max(200) });

/* ---------- Customers, enquiries, money ---------- */

export const customer = z.object({ id: id.nullable(), ...orderCustomer.shape, address: orderAddress, notes: text(2000) });
export type CustomerFormInput = z.input<typeof customer>;

export const enquiryUpdate = z.object({ id, status: keys(ENQUIRY_STATUSES), notes: text(2000) });

/** The public contact form and "ask about this piece". */
export const enquiry = z
  .object({
    kind: z.enum(["price", "similar", "general", "custom"]),
    topic: text(120),
    name: required("Please enter your name", 120),
    phone: text(20),
    email: optionalEmail,
    message: required("Please write a message", 3000),
    productSlug: slug.nullable(),
    website: z.string().max(500),
  })
  .refine((v) => v.email !== "" || phoneKey(v.phone) !== "", { message: "Please leave a phone number or email so we can reply", path: ["contact"] });
export type EnquiryInput = z.input<typeof enquiry>;

export const expense = z.object({ id: id.nullable(), date: day, category: keys(EXPENSE_CATEGORIES), amount: rupees.min(1, "Enter an amount"), paidTo: text(120), method: keys(PAYMENT_METHODS), note: text(500) });
export type ExpenseFormInput = z.input<typeof expense>;

/* ---------- Website ---------- */

export const home = z.object({
  sections: z.record(z.enum(["marquee", "film", "favourites", "why", "services", "categories", "patterns", "features", "studio", "instagram", "mission"]), z.boolean()),
  hero: z.object({
    headline: required("Enter a headline", 80),
    description: text(300),
    buttonLabel: required("Enter the button text", 40),
    image: filePath,
    scriptLine: text(60),
    imageTitle: text(80),
    imageLink: link,
    imageLinkLabel: text(60),
    featureSlug: slug,
    featureLabel: text(40),
  }),
  marquee: z.array(required("Enter a word", 40)).max(20),
  film: z.object({ video: filePath, still: filePath, pieces: z.array(z.object({ slug, image: z.number().int().min(0).max(19) })).max(4) }),
  favourites: z.object({ kicker: text(60), title: required("Enter a title", 80) }),
  why: z.object({ title: required("Enter a title", 120), body: text(600), image: filePath, caption: text(80) }),
  features: z.array(z.object({ title: required("Enter a title", 80), body: text(400), image: filePath, linkLabel: required("Enter the link text", 40), href: link })).length(2),
  studio: z.object({ title: required("Enter a title", 80), picks: z.array(z.object({ slug, caption: text(40) })).max(16) }),
  instagram: z.object({ title: required("Enter a title", 80), images: z.array(filePath).max(12) }),
  mission: z.object({ title: required("Enter a title", 120), body: text(500), closing: text(160) }),
});

export const siteDetails = z.object({
  tagline: text(120),
  email: z.email("Enter the shop's email"),
  phone: text(20),
  whatsapp: text(20).refine((v) => v === "" || phoneKey(v) !== "", "Enter a full phone number"),
  instagramHandle: required("Enter the Instagram name", 60).transform((v) => v.replace(/^@/, "")),
  facebookUrl: optionalUrl,
  bio: z.array(text(200)).max(8),
  upiId: z.union([z.literal(""), z.string().trim().regex(/^[\w.-]{2,}@[a-zA-Z]{2,}$/, "UPI IDs look like name@bank")]),
  upiName: text(80),
  bankDetails: text(500),
  paymentNote: text(400),
  shippingNote: text(400),
  returnDays: z.number("Enter a number of days").int("Use whole days").min(0, "This can't be negative").max(60, "60 days at most"),
  returnNote: text(600),
});
export type SiteFormInput = z.input<typeof siteDetails>;

export const galleryAdd = z.object({ photos: z.array(z.object({ src: filePath, alt: required("Describe the photo", 200), tag: required("Choose a group", 40) })).min(1).max(40) });
export const galleryEdit = z.object({ id, alt: required("Describe the photo", 200), tag: required("Choose a group", 40) });
export const galleryOrder = z.object({ ids: z.array(id).min(1).max(500) });

/* ---------- Staff and settings ---------- */

const permissions = z.array(keys(PERMISSIONS));
export const staffCreate = z.object({ name: required("Enter a name", 80), email: z.email("Enter their email"), password: z.string().max(200), role: z.enum(["owner", "staff"]), permissions });
export const staffUpdate = z.object({ id, name: required("Enter a name", 80), role: z.enum(["owner", "staff"]), permissions, active: z.boolean() });
export const staffPassword = z.object({ id, password: z.string().max(200) });
export const ownPassword = z.object({ current: z.string().min(1, "Enter your current password").max(200), password: z.string().max(200) });
export const ownName = z.object({ name: required("Enter your name", 80) });

export const business = z.object({
  legalName: required("Enter the business name", 120),
  address: text(400),
  gstin: z.union([z.literal(""), z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, "That GSTIN doesn't look right")]),
  invoiceNote: text(300),
  orderPrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,6}$/, "Use 1 to 6 letters or numbers"),
  lowStockAt: z.number().int().min(0).max(1000),
});
export type BusinessFormInput = z.input<typeof business>;
