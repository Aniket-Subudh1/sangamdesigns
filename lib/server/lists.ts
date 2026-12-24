import "server-only";
import { collections } from "./db";

export type Option = { key: string; label: string; indent?: boolean };

/** Main categories followed by the ones inside them, in shop order. */
export async function categoryOptions(): Promise<Option[]> {
  const docs = await (await collections()).categories.find().sort({ sort: 1 }).toArray();
  return docs
    .filter((c) => !c.parent)
    .flatMap((root) => [{ key: root._id, label: root.name }, ...docs.filter((c) => c.parent === root._id).map((c) => ({ key: c._id, label: c.name, indent: true }))]);
}

/** The first value of an address parameter, trimmed. */
export function param(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export function paging(value: string | string[] | undefined, total: number, size: number) {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(param(value))) || 1));
  return { page, pages, skip: (page - 1) * size };
}
