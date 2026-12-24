import type { Binary } from "mongodb";
import type { Channel, EnquiryStatus, ExpenseCategory, OrderStatus, PaymentMethod, PaymentState, Permission, Role, StockReason } from "@/lib/admin/types";
import type { Category, HomeContent, SiteContent, Swatch } from "@/lib/types";

/* Shapes stored in MongoDB. Ids are strings so they pass to the browser unchanged. */

export type ProductDoc = {
  _id: string;
  slug: string;
  skus: string[];
  name: string;
  category: string;
  patterns: string[];
  description: string;
  descriptionSource: "instagram" | "notebook" | "photo" | "admin";
  price: number | null;
  stock: number;
  /** Warn when stock is at or below this. 0 = only when sold out. */
  lowStockAt: number;
  hidden: boolean;
  featured: boolean;
  dimensionsIn?: { w: number; l: number };
  sizeLabel?: "Single" | "Queen" | "King";
  setComposition?: string;
  sizes?: string[];
  colors: Swatch[];
  variantGroup?: string;
  variantLabel?: string;
  images: string[];
  sort: number;
  /** Private: never sent to the shop, and only to admins with money access. */
  cost: number | null;
  costLines?: { label: string; amount: number }[];
  /** Private notes, shown to anyone who can edit products. */
  privateNotes: string;
  createdAt: Date;
  updatedAt: Date;
};

export type CategoryDoc = Omit<Category, "slug"> & { _id: string; sort: number };
export type GalleryDoc = { _id: string; src: string; alt: string; tag: string; sort: number };

export type BusinessSettings = {
  legalName: string;
  address: string;
  gstin: string;
  invoiceNote: string;
  orderPrefix: string;
  lowStockAt: number;
};
export type SettingDoc =
  | { _id: "site"; value: Partial<SiteContent> }
  | { _id: "home"; value: Partial<HomeContent> }
  | { _id: "business"; value: Partial<BusinessSettings> };

export type Actor = { id: string | null; name: string };

export type OrderItem = {
  id: string;
  /** null = made-to-order line that isn't in the catalogue. */
  productId: string | null;
  slug: string | null;
  sku: string;
  name: string;
  category: string;
  image: string | null;
  qty: number;
  price: number;
  cost: number | null;
};
export type Payment = { id: string; amount: number; method: PaymentMethod; reference: string; note: string; at: Date; by: string };
export type OrderCustomer = { name: string; phone: string; email: string };
export type OrderAddress = { line: string; city: string; state: string; pin: string };
export type OrderEvent = { at: Date; by: string; text: string };

export type OrderDoc = {
  _id: string;
  number: string;
  /** Unguessable key for the customer's private order page. */
  token: string;
  channel: Channel;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  payments: Payment[];
  paid: number;
  balance: number;
  paymentState: PaymentState;
  customerId: string | null;
  customer: OrderCustomer;
  address: OrderAddress;
  notes: string;
  privateNotes: string;
  courier: string;
  tracking: string;
  /** Whether this order's pieces are currently taken out of stock. */
  stockHeld: boolean;
  timeline: OrderEvent[];
  enquiryId: string | null;
  placedAt: Date;
  createdBy: string;
  updatedAt: Date;
};

export type CustomerDoc = {
  _id: string;
  name: string;
  phone: string;
  /** Last 10 digits, for matching. */
  phoneKey?: string;
  email: string;
  address: OrderAddress;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
};

export type EnquiryDoc = {
  _id: string;
  kind: "price" | "similar" | "general" | "custom";
  topic: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  product: { slug: string; name: string; sku: string; image: string | null } | null;
  status: EnquiryStatus;
  notes: string;
  orderId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ExpenseDoc = {
  _id: string;
  date: Date;
  category: ExpenseCategory;
  amount: number;
  paidTo: string;
  method: PaymentMethod;
  note: string;
  by: string;
  createdAt: Date;
};

export type StockMoveDoc = {
  _id: string;
  productId: string;
  productName: string;
  sku: string;
  delta: number;
  after: number;
  reason: StockReason;
  note: string;
  orderId: string | null;
  orderNumber: string | null;
  by: string;
  at: Date;
};

export type UserDoc = {
  _id: string;
  name: string;
  email: string;
  role: Role;
  permissions: Permission[];
  passwordHash: string;
  active: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
};
/** _id is a hash of the cookie, so a leaked database can't be used to sign in. */
export type SessionDoc = { _id: string; userId: string; createdAt: Date; expiresAt: Date };
export type RateLimitDoc = { _id: string; count: number; resetAt: Date };
export type ActivityDoc = { _id: string; at: Date; by: string; userId: string | null; text: string; href: string | null };
export type MediaDoc = {
  _id: string;
  type: string;
  /** Where the file is: an S3 object, or in `data` while S3 isn't set up. */
  s3Key: string | null;
  data: Binary | null;
  width: number;
  height: number;
  bytes: number;
  name: string;
  by: string;
  createdAt: Date;
  /** Photos that came with the site: the old address, such as /products/qu9/1.webp. */
  source?: string;
  /** Whether the site uses this copy in place of the one in public/. */
  moved?: boolean;
};
