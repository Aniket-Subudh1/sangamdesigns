"use client";

import { Mail, MessageCircle, Phone, ShoppingBag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { deleteEnquiry, updateEnquiry } from "@/app/admin/actions/people";
import { ENQUIRY_STATUSES, type EnquiryStatus, labelOf } from "@/lib/admin/types";
import { formatDateTime } from "@/lib/dates";
import { whatsappLink } from "@/lib/india";
import type { EnquiryDoc } from "@/lib/server/docs";
import { useSave } from "./AdminRoot";
import { ConfirmButton, Dialog, Spinner } from "./Dialog";
import { AreaField, Choice } from "./fields";
import { Avatar, buttonClass, cn, Pill, Thumb } from "./ui";

export type EnquiryRow = Omit<EnquiryDoc, "_id"> & { id: string };

export function EnquiryList({ rows, startOpen, canOrder }: { rows: EnquiryRow[]; startOpen: string; canOrder: boolean }) {
  const [openId, setOpenId] = useState(startOpen);
  const open = rows.find((r) => r.id === openId);
  return (
    <>
      <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
        {rows.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => setOpenId(e.id)} className="flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-band sm:px-5">
              {e.product ? <Thumb src={e.product.image} size={40} /> : <Avatar name={e.name} size={40} />}
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-sm text-ink", e.status === "new" ? "font-semibold" : "font-medium")}>{e.name}</span>
                <span className="block truncate text-xs text-muted">
                  {formatDateTime(e.createdAt)} · {e.product ? `About ${e.product.name}` : e.topic}
                </span>
                <span className="mt-0.5 line-clamp-2 text-[13px] text-steel sm:line-clamp-1">{e.message}</span>
              </span>
              <Pill tone={ENQUIRY_STATUSES.find((s) => s.key === e.status)?.tone}>{labelOf(ENQUIRY_STATUSES, e.status)}</Pill>
            </button>
          </li>
        ))}
      </ul>
      {open ? <EnquiryDialog key={open.id} enquiry={open} canOrder={canOrder} onClose={() => setOpenId("")} /> : null}
    </>
  );
}

function EnquiryDialog({ enquiry: e, canOrder, onClose }: { enquiry: EnquiryRow; canOrder: boolean; onClose: () => void }) {
  const [status, setStatus] = useState<EnquiryStatus>(e.status);
  const [notes, setNotes] = useState(e.notes);
  const { save, pending } = useSave();
  const reply = `Hi ${e.name.split(" ")[0]}! Thank you for writing to Sangam Designs${e.product ? ` about ${e.product.name}` : ""}. `;
  return (
    <Dialog
      open
      onClose={onClose}
      title={e.name}
      detail={`${e.topic} · ${formatDateTime(e.createdAt)}`}
      width={580}
      footer={
        <>
          <span className="mr-auto">
            <ConfirmButton title="Delete this message?" detail="This can't be undone." confirmLabel="Delete message" className={buttonClass("ghost")} pending={pending} onConfirm={(close) => save(() => deleteEnquiry(e.id), { success: "Message deleted", done: () => { close(); onClose(); }, failed: close })}>
              <Trash2 size={15} /> Delete
            </ConfirmButton>
          </span>
          <button type="button" className={buttonClass()} disabled={pending || (status === e.status && notes === e.notes)} onClick={() => save(() => updateEnquiry({ id: e.id, status, notes }), { success: "Saved", done: onClose })}>
            {pending ? <Spinner /> : null} Save
          </button>
        </>
      }
    >
      <div className="grid gap-5">
        {e.product ? (
          <a href={`/product/${e.product.slug}`} target="_blank" className="flex items-center gap-3 rounded-xl border border-line p-2.5 hover:bg-band">
            <Thumb src={e.product.image} size={48} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-ink">{e.product.name}</span>
              <span className="text-xs text-muted">{e.product.sku}</span>
            </span>
          </a>
        ) : null}
        <p className="m-0 rounded-xl bg-band p-4 text-sm leading-relaxed whitespace-pre-line text-ink">{e.message}</p>
        <div className="flex flex-wrap gap-2">
          {e.phone ? (
            <>
              <a href={whatsappLink(e.phone, reply)} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>
                <MessageCircle size={15} /> WhatsApp
              </a>
              <a href={`tel:${e.phone.replace(/[^\d+]/g, "")}`} className={buttonClass("secondary", "sm")}>
                <Phone size={14} /> {e.phone}
              </a>
            </>
          ) : null}
          {e.email ? (
            <a href={`mailto:${e.email}?subject=${encodeURIComponent(e.product ? `Your question about ${e.product.name}` : "Your message to Sangam Designs")}&body=${encodeURIComponent(reply)}`} className={buttonClass("secondary", "sm")}>
              <Mail size={15} /> {e.email}
            </a>
          ) : null}
          {canOrder ? (
            e.orderId ? (
              <Link href={`/admin/orders/${e.orderId}`} className={buttonClass("primary", "sm")}>
                <ShoppingBag size={15} /> Open the order
              </Link>
            ) : (
              <Link href={`/admin/orders/new?enquiry=${e.id}`} className={buttonClass("primary", "sm")}>
                <ShoppingBag size={15} /> Create an order
              </Link>
            )
          ) : null}
        </div>
        <Choice label="Status" value={status} onChange={setStatus} options={ENQUIRY_STATUSES} />
        <AreaField label="Your notes" value={notes} onChange={setNotes} hint="Only your team sees this" />
      </div>
    </Dialog>
  );
}
