import { type OrderStatus, VOID_STATUSES } from "@/lib/admin/types";
import { formatPrice } from "@/lib/format";
import type { OrderDoc, RequestDoc } from "@/lib/server/docs";

/* Ready-to-send WhatsApp messages. The team reads and sends them; the site never sends anything itself. */

const hello = (name: string) => `Hi ${name.split(" ")[0]}! `;

/** Fits where the order is now. */
export function orderMessage(o: OrderDoc, link: string, upiId: string) {
  const pay = o.balance > 0 ? ` ${o.paid ? "The balance is" : "The total is"} ${formatPrice(o.balance)}.${upiId ? ` You can pay by UPI to ${upiId}.` : ""}` : "";
  const text: Record<OrderStatus, string> = {
    new: `Thank you for your order ${o.number} with Sangam Designs.${pay}`,
    confirmed: `Your Sangam Designs order ${o.number} is confirmed.${pay}`,
    packed: `Your Sangam Designs order ${o.number} is packed.${pay}`,
    shipped: `Your Sangam Designs order ${o.number} is on its way${o.courier ? ` with ${o.courier}` : ""}${o.tracking ? `, tracking number ${o.tracking}` : ""}.${pay}`,
    delivered: `Your Sangam Designs order ${o.number} has been delivered. We hope you love it! We'd be happy to see a photo.`,
    cancelled: `Your Sangam Designs order ${o.number} has been cancelled.`,
    returned: `We've received the return for your Sangam Designs order ${o.number}.`,
  };
  return `${hello(o.customer.name)}${text[o.status]}${VOID_STATUSES.includes(o.status) ? "" : ` See your order here: ${link}`}`;
}

/** Fits where the cancellation or return is now. `due` is the money still to be sent back. */
export function requestMessage(r: RequestDoc, link: string, due: number) {
  const cancel = r.kind === "cancel";
  const thing = `${cancel ? "cancellation" : "return"} for order ${r.orderNumber}`;
  const reply = r.reply ? `\n\n${r.reply}\n\n` : " ";
  const code = (amount: string, text: string) => `You have ${amount} store credit with Sangam Designs. Your code is ${text}. Enter it at checkout. It doesn't expire.`;
  const say = () => {
    if (r.status === "new") return `We've got your ${cancel ? "request to cancel" : "return request for"} order ${r.orderNumber}. We'll get back to you soon.`;
    if (r.status === "approved") return `Your ${thing} is approved.${reply}`;
    if (r.status === "declined") return `We couldn't accept the ${thing}.${reply}`;
    if (r.status === "refund") {
      const start = cancel ? `Your order ${r.orderNumber} has been cancelled.` : `Your ${thing} is approved.`;
      if (r.wants === "exchange") return `${start}${reply}We're getting your new piece ready.`;
      if (r.wants === "credit") return `${start}${reply}We're preparing your store credit of ${formatPrice(due)}.`;
      return `${start}${reply}We're sending ${formatPrice(due)} back to you.${r.refundTo ? "" : " Please send us your UPI ID or bank details."}`;
    }
    const done = r.outcome;
    if (done?.how === "refund") return `We've sent you ${formatPrice(done.amount)} for the ${thing}.${done.reference ? ` Reference: ${done.reference}.` : ""}`;
    if (done?.how === "credit") return code(formatPrice(done.amount), done.reference);
    if (done?.how === "exchange") return `Your exchange for order ${r.orderNumber} is order ${done.orderNumber}.${done.reference ? ` It cost less, so the rest is yours to spend. Your store credit code is ${done.reference}. It doesn't expire.` : ""}`;
    return cancel ? `Your order ${r.orderNumber} has been cancelled.` : `Your ${thing} is finished.`;
  };
  return `${hello(r.customer.name)}${say().trim()} See your order here: ${link}`;
}
