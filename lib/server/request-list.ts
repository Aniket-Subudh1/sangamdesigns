import "server-only";
import type { Filter } from "mongodb";
import { reasonLabel, type RequestStatus } from "@/lib/admin/types";
import type { RequestDoc } from "./docs";
import { param } from "./lists";
import { contains, phoneMatch } from "./search";

type Params = Record<string, string | string[] | undefined>;

/** Waiting on the team, as opposed to a parcel. These are what the menu counts. */
export const NEEDS_US: RequestStatus[] = ["new", "refund"];

export function requestFilter(params: Params): Filter<RequestDoc> {
  const q = param(params.q);
  const phone = phoneMatch(q);
  const kind = param(params.kind);
  return {
    ...(q && { $or: [{ orderNumber: contains(q) }, { "customer.name": contains(q) }, { "items.name": contains(q) }, ...(phone ? [{ "customer.phone": phone }] : [])] }),
    ...((kind === "cancel" || kind === "return") && { kind }),
  };
}

export const REQUEST_TABS: { key: string; label: string; filter: Filter<RequestDoc> }[] = [
  { key: "", label: "Open", filter: { open: true } },
  { key: "new", label: "To answer", filter: { status: "new" } },
  { key: "approved", label: "Waiting for parcel", filter: { status: "approved" } },
  { key: "refund", label: "Refund to send", filter: { status: "refund" } },
  { key: "done", label: "Done", filter: { status: "done" } },
  { key: "declined", label: "Declined", filter: { status: "declined" } },
];
export const requestTab = (params: Params) => REQUEST_TABS.find((t) => t.key === param(params.status)) ?? REQUEST_TABS[0];

/** "Return: Arrived damaged", or who cancelled when no reason was given. */
export const requestSummary = (r: Pick<RequestDoc, "kind" | "source" | "reason">) =>
  r.kind === "cancel" && r.source === "team" ? "Cancelled by your team" : `${r.kind === "cancel" ? "Cancellation" : "Return"}: ${reasonLabel(r.kind, r.reason).toLowerCase()}`;
