/* Shared by the server and the admin screens. No secrets or server code here. */

export const PERMISSIONS = [
  { key: "orders", label: "Orders", detail: "See and create orders, take payments, print invoices" },
  { key: "stock", label: "Stock", detail: "Add and remove stock, see stock history" },
  { key: "products", label: "Products", detail: "Add and edit products and categories" },
  { key: "customers", label: "Customers", detail: "See customers and their order history" },
  { key: "enquiries", label: "Enquiries", detail: "Read and answer website messages" },
  { key: "money", label: "Money", detail: "See costs, expenses, profit and reports" },
  { key: "website", label: "Website", detail: "Edit the home page, gallery and contact details" },
] as const;

export type Permission = (typeof PERMISSIONS)[number]["key"];
export type Role = "owner" | "staff";

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  permissions: Permission[];
};

/** "owner" areas (staff, settings, activity) are never given to staff. */
export type Access = Permission | "owner" | "any";

export function can(user: Pick<AdminUser, "role" | "permissions">, access: Access) {
  if (access === "any" || user.role === "owner") return true;
  return access !== "owner" && user.permissions.includes(access);
}

export const CHANNELS = [
  { key: "website", label: "Website" },
  { key: "instagram", label: "Instagram" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "phone", label: "Phone" },
  { key: "walkin", label: "Walk-in" },
  { key: "exhibition", label: "Exhibition" },
  { key: "other", label: "Other" },
] as const;
export type Channel = (typeof CHANNELS)[number]["key"];

export const ORDER_STATUSES = [
  { key: "new", label: "New", tone: "info" },
  { key: "confirmed", label: "Confirmed", tone: "info" },
  { key: "packed", label: "Packed", tone: "warning" },
  { key: "shipped", label: "Shipped", tone: "warning" },
  { key: "delivered", label: "Delivered", tone: "success" },
  { key: "cancelled", label: "Cancelled", tone: "danger" },
  { key: "returned", label: "Returned", tone: "danger" },
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number]["key"];

/** The normal path of an order, in order. */
export const ORDER_FLOW: OrderStatus[] = ["new", "confirmed", "packed", "shipped", "delivered"];
/** Orders still needing work. */
export const OPEN_STATUSES: OrderStatus[] = ["new", "confirmed", "packed", "shipped"];
/** Items can still be changed. */
export const EDITABLE_STATUSES: OrderStatus[] = ["new", "confirmed", "packed"];
/** Pieces of an order line that haven't come back. */
export const keptQty = (item: { qty: number; returned?: number }) => item.qty - (item.returned ?? 0);

/** The parcel has left, so pieces can come back. */
export const RETURNABLE_STATUSES: OrderStatus[] = ["shipped", "delivered"];
/** Orders that don't count as sales. */
export const VOID_STATUSES: OrderStatus[] = ["cancelled", "returned"];

/** Where an order can go from each status. "Returned" isn't here: an order gets there when all its pieces come back. */
export function nextStatuses(status: OrderStatus): OrderStatus[] {
  if (status === "cancelled" || status === "returned") return ["confirmed"];
  const others = ORDER_FLOW.filter((s) => s !== status);
  return RETURNABLE_STATUSES.includes(status) ? others : [...others, "cancelled"];
}

export type PaymentState = "unpaid" | "partial" | "paid";
export const PAYMENT_STATES = [
  { key: "unpaid", label: "Unpaid", tone: "danger" },
  { key: "partial", label: "Part paid", tone: "warning" },
  { key: "paid", label: "Paid", tone: "success" },
] as const;

export const PAYMENT_METHODS = [
  { key: "upi", label: "UPI" },
  { key: "cash", label: "Cash" },
  { key: "bank", label: "Bank transfer" },
  { key: "card", label: "Card" },
  { key: "other", label: "Other" },
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["key"];

/** Store credit moves value between orders. It isn't cash: nobody picks it by hand, and money reports leave it out. */
export const CREDIT = "credit";
export type PaidBy = PaymentMethod | typeof CREDIT;
export const paidByLabel = (method: PaidBy) => (method === CREDIT ? "Store credit" : labelOf(PAYMENT_METHODS, method));

/* ---------- Cancellations and returns ---------- */

export type RequestKind = "cancel" | "return";

export const REQUEST_STATUSES = [
  { key: "new", label: "To answer", tone: "info" },
  { key: "approved", label: "Waiting for parcel", tone: "warning" },
  { key: "refund", label: "Refund to send", tone: "warning" },
  { key: "done", label: "Done", tone: "success" },
  { key: "declined", label: "Declined", tone: "neutral" },
  { key: "withdrawn", label: "Withdrawn", tone: "neutral" },
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number]["key"];
export const OPEN_REQUESTS: RequestStatus[] = ["new", "approved", "refund"];

export const CANCEL_REASONS = [
  { key: "mistake", label: "Ordered by mistake" },
  { key: "changed", label: "Changed my mind" },
  { key: "slow", label: "It's taking too long" },
  { key: "other", label: "Another reason" },
] as const;
/** What customers can return a piece for. */
export const RETURN_REASONS = [
  { key: "damaged", label: "Arrived damaged" },
  { key: "faulty", label: "Has a fault" },
  { key: "wrong", label: "Wrong piece sent" },
] as const;
/** The team can take a piece back for any reason. */
export const TEAM_RETURN_REASONS = [...RETURN_REASONS, { key: "undelivered", label: "Came back undelivered" }, { key: "other", label: "Another reason" }] as const;
export type RequestReason = (typeof CANCEL_REASONS)[number]["key"] | (typeof TEAM_RETURN_REASONS)[number]["key"];
export const reasonLabel = (kind: RequestKind, reason: string) => labelOf(kind === "cancel" ? CANCEL_REASONS : TEAM_RETURN_REASONS, reason);

/** What the customer would like back. */
export const WANTS = [
  { key: "refund", label: "Money back" },
  { key: "exchange", label: "Another piece" },
  { key: "credit", label: "Store credit" },
] as const;
export type Wants = (typeof WANTS)[number]["key"];

/** Photos a customer can add to one return. */
export const MAX_REQUEST_PHOTOS = 4;

export const ENQUIRY_STATUSES = [
  { key: "new", label: "New", tone: "info" },
  { key: "replied", label: "Replied", tone: "warning" },
  { key: "won", label: "Became an order", tone: "success" },
  { key: "closed", label: "Closed", tone: "neutral" },
] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number]["key"];

export const EXPENSE_CATEGORIES = [
  { key: "fabric", label: "Fabric" },
  { key: "materials", label: "Batting, thread & trims" },
  { key: "tailoring", label: "Tailoring & CMT" },
  { key: "wages", label: "Wages" },
  { key: "packaging", label: "Packaging" },
  { key: "shipping", label: "Shipping & courier" },
  { key: "marketing", label: "Marketing & photos" },
  { key: "exhibition", label: "Exhibitions & stalls" },
  { key: "rent", label: "Rent & bills" },
  { key: "other", label: "Other" },
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]["key"];

export const STOCK_REASONS = [
  { key: "made", label: "New pieces made", sign: 1 },
  { key: "returned", label: "Came back", sign: 1 },
  { key: "found", label: "Count correction (more)", sign: 1 },
  { key: "sold", label: "Sold outside the system", sign: -1 },
  { key: "gifted", label: "Gifted or sample", sign: -1 },
  { key: "damaged", label: "Damaged", sign: -1 },
  { key: "missing", label: "Count correction (less)", sign: -1 },
] as const;
export type StockReason = (typeof STOCK_REASONS)[number]["key"] | "order" | "order-edit" | "order-cancelled" | "order-returned" | "order-reopened" | "import" | "edit";

export const STOCK_REASON_LABELS: Record<StockReason, string> = {
  ...(Object.fromEntries(STOCK_REASONS.map((r) => [r.key, r.label])) as Record<(typeof STOCK_REASONS)[number]["key"], string>),
  order: "Order placed",
  "order-edit": "Order changed",
  "order-cancelled": "Order cancelled",
  "order-returned": "Order returned",
  "order-reopened": "Order reopened",
  import: "Opening stock",
  edit: "Product edited",
};

export type Tone = "info" | "success" | "warning" | "danger" | "neutral";

export function labelOf<T extends readonly { key: string; label: string }[]>(list: T, key: string) {
  return list.find((item) => item.key === key)?.label ?? key;
}

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string; fields?: Record<string, string> };
