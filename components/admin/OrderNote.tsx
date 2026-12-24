"use client";

import { useState } from "react";
import { saveOrderNote } from "@/app/admin/actions/orders";
import { useSave } from "./AdminRoot";
import { Spinner } from "./Dialog";
import { buttonClass, Card, CardHead, textareaClass } from "./ui";

export function OrderNote({ id, note }: { id: string; note: string }) {
  const [text, setText] = useState(note);
  const { save, pending } = useSave();
  return (
    <Card>
      <CardHead title="Private note" detail="Only your team sees this" />
      <div className="grid gap-2 px-4 pb-5 sm:px-5">
        <textarea aria-label="Private note" rows={3} className={textareaClass} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
        {text !== note ? (
          <button type="button" className={`${buttonClass("primary", "sm")} justify-self-end`} disabled={pending} onClick={() => save(() => saveOrderNote({ id, privateNotes: text }), { success: "Note saved" })}>
            {pending ? <Spinner size={14} /> : null} Save note
          </button>
        ) : null}
      </div>
    </Card>
  );
}
