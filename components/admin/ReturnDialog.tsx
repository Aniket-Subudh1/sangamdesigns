"use client";

import { useState } from "react";
import { startOrderReturn } from "@/app/admin/actions/requests";
import { type RequestReason, TEAM_RETURN_REASONS, type Wants, WANTS } from "@/lib/admin/types";
import type { TeamReturnInput } from "@/lib/server/schemas";
import { useSave } from "./AdminRoot";
import { Dialog, Spinner } from "./Dialog";
import { Choice, SelectField, TextField } from "./fields";
import { type PickPiece, PiecePicker, RestockPicker } from "./PiecePicker";
import { buttonClass, labelClass, Notice } from "./ui";

/** A return the team starts: for customers who write in, and parcels that come back undelivered. */
export function StartReturnDialog({ id, number, pieces, onClose }: { id: string; number: string; pieces: PickPiece[]; onClose: () => void }) {
  const [picked, setPicked] = useState<Record<string, number>>(Object.fromEntries(pieces.map((p) => [p.itemId, pieces.length === 1 ? p.max : 0])));
  const [reason, setReason] = useState<RequestReason | "">("");
  const [where, setWhere] = useState<TeamReturnInput["pieces"]>("coming");
  /* null = not touched yet, so it follows the reason: damaged pieces usually can't be sold again. */
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [wants, setWants] = useState<Wants>("refund");
  const [message, setMessage] = useState("");
  const { save, pending } = useSave();
  const items = pieces.flatMap((p) => (picked[p.itemId] ? [{ ...p, qty: picked[p.itemId] }] : []));
  const stocked = items.filter((p) => p.stocked);
  const restock = chosen ?? (reason === "damaged" || reason === "faulty" ? [] : stocked.map((p) => p.itemId));

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Start a return for ${number}`}
      width={520}
      footer={
        <>
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>Cancel</button>
          <button type="submit" form="start-return" className={buttonClass()} disabled={pending || !items.length || !reason}>
            {pending ? <Spinner /> : null} Start return
          </button>
        </>
      }
    >
      <form
        id="start-return"
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!reason) return;
          save(
            () => startOrderReturn({ orderId: id, items: items.map(({ itemId, qty }) => ({ itemId, qty })), reason: reason as "other", message, wants, pieces: where, restock: where === "here" ? restock.filter((r) => stocked.some((p) => p.itemId === r)) : [] }),
            { success: "Return started", done: onClose },
          );
        }}
      >
        <div>
          <p className={`${labelClass} m-0 mb-1.5`}>What&apos;s coming back?</p>
          <PiecePicker pieces={pieces} picked={picked} onChange={setPicked} />
        </div>
        <SelectField label="Why?" value={reason} onChange={(r) => setReason(r as RequestReason)} options={TEAM_RETURN_REASONS} placeholder="Choose a reason" required />
        <Choice
          label="Where are the pieces?"
          value={where}
          onChange={setWhere}
          options={[
            { key: "coming", label: "On their way back" },
            { key: "here", label: "Already with us" },
            { key: "kept", label: "The customer keeps them" },
          ]}
        />
        {where === "here" ? <RestockPicker pieces={stocked} restock={restock} onChange={setChosen} /> : null}
        <Choice label="What does the customer want?" value={wants} onChange={setWants} options={WANTS} />
        <TextField label="Private note (optional)" value={message} onChange={setMessage} maxLength={1000} hint="Only your team sees this" />
        <Notice>{where === "coming" ? "Nothing changes on the order until you mark the pieces as received." : "The value of these pieces comes off the order, and any money to give back is added to Refund to send."}</Notice>
      </form>
    </Dialog>
  );
}
