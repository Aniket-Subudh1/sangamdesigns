import type { NextRequest } from "next/server";
import { can, CHANNELS, labelOf, ORDER_STATUSES, PAYMENT_STATES } from "@/lib/admin/types";
import { istDay } from "@/lib/dates";
import { getUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { orderFilter, orderTab } from "@/lib/server/order-list";

/** Quoted, and made safe against text that a spreadsheet would run as a formula. */
function cell(value: string | number) {
  if (typeof value === "number") return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${text.replace(/"/g, '""')}"`;
}

const MAX_ROWS = 10_000;

/** No leading "+", which spreadsheets read as a sum, and a space, so they keep every digit. */
function phoneText(phone: string) {
  const digits = phone.replace(/\D/g, "");
  const local = digits.length > 10 ? digits.replace(/^(0|91)(?=\d{10}$)/, "") : digits;
  return local.length === 10 ? `${local.slice(0, 5)} ${local.slice(5)}` : phone.replace(/^\+/, "").trim();
}

/** The orders list as a spreadsheet file, using the same filters as the page. */
export async function GET(request: NextRequest) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Please sign in." }, { status: 401 });
  if (!can(user, "orders")) return Response.json({ error: "Not allowed." }, { status: 403 });
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const { orders } = await collections();
  const docs = await orders
    .find({ $and: [orderFilter(params), orderTab(params).filter] })
    .sort({ placedAt: -1 })
    .limit(MAX_ROWS + 1)
    .toArray();
  const head = ["Order", "Date", "Status", "Channel", "Customer", "Phone", "Email", "Address", "City", "State", "PIN", "Items", "Pieces", "Pieces returned", "Subtotal", "Discount", "Shipping", "Returned", "Total", "Paid", "Balance", "Payment", "Courier", "Tracking"];
  const rows = docs.slice(0, MAX_ROWS).map((o): (string | number)[] => [
    o.number,
    istDay(o.placedAt),
    labelOf(ORDER_STATUSES, o.status),
    labelOf(CHANNELS, o.channel),
    o.customer.name,
    phoneText(o.customer.phone),
    o.customer.email,
    o.address.line,
    o.address.city,
    o.address.state,
    o.address.pin,
    o.items.map((i) => `${i.sku} ${i.name} x${i.qty}`).join("; "),
    o.items.reduce((n, i) => n + i.qty, 0),
    o.items.reduce((n, i) => n + (i.returned ?? 0), 0),
    o.subtotal,
    o.discount,
    o.shipping,
    o.returnedValue ?? 0,
    o.total,
    o.paid,
    o.balance,
    labelOf(PAYMENT_STATES, o.paymentState),
    o.courier,
    o.tracking,
  ]);
  if (docs.length > MAX_ROWS) rows.push([`Only the newest ${MAX_ROWS.toLocaleString("en-IN")} orders are in this file. Choose dates on the Orders page to export the rest.`]);
  /* The first character tells Excel the file is UTF-8, so names and ₹ read correctly. */
  const csv = `\uFEFF${[head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sangam-orders-${istDay(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
