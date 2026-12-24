import "server-only";
import type { Collection, Document, Filter } from "mongodb";
import { cacheLife, cacheTag } from "next/cache";
import { collections } from "./db";

export type Option = { key: string; label: string; indent?: boolean };

/** Main categories followed by the ones inside them, in shop order. Kept until publish("catalog"). */
export async function categoryOptions(): Promise<Option[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const docs = await (await collections()).categories.find().sort({ sort: 1 }).toArray();
  return docs
    .filter((c) => !c.parent)
    .flatMap((root) => [{ key: root._id, label: root.name }, ...docs.filter((c) => c.parent === root._id).map((c) => ({ key: c._id, label: c.name, indent: true }))]);
}

/** The first value of an address parameter, trimmed. */
export function param(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

/*
 * The database is about 40 ms away, so a page that asks one question after
 * another feels slow. These two keep a list page to a single round of questions.
 */

/** How many records match each tab, all in one question. */
export async function countTabs<T extends Document>(from: Collection<T>, base: Filter<T>, tabs: readonly { filter: Filter<T> }[]): Promise<number[]> {
  const parts = Object.fromEntries(tabs.map((t, i) => [`t${i}`, [{ $match: t.filter }, { $count: "n" }]]));
  const [found] = await from.aggregate<Record<string, { n: number }[]>>([{ $match: base }, { $facet: parts }]).toArray();
  return tabs.map((_, i) => found[`t${i}`][0]?.n ?? 0);
}

/** Reads the rows while the total is still being counted, and again only when the page asked for is past the end. */
export async function readPage<R>(value: string | string[] | undefined, size: number, counting: Promise<number>, rowsFrom: (skip: number) => Promise<R[]>) {
  const asked = paging(value, 1000 * size, size);
  const [total, first] = await Promise.all([counting, rowsFrom(asked.skip)]);
  const { page, pages, skip } = paging(value, total, size);
  return { total, page, pages, rows: skip === asked.skip ? first : await rowsFrom(skip) };
}

export function paging(value: string | string[] | undefined, total: number, size: number) {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(param(value))) || 1));
  return { page, pages, skip: (page - 1) * size };
}
