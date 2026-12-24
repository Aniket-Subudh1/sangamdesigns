import "server-only";
import { collections, isDbConfigured } from "./db";

/*
 * Photos that came with the site started out in public/ and were copied to S3
 * by scripts/move-photos.ts. Products and the gallery store the new address;
 * photos named in code still use the old one, which is swapped when read.
 */

export type PhotoMap = Record<string, string>;

/** Old address → new address, for every photo that has been moved. */
export async function readPhotoMap(): Promise<PhotoMap> {
  if (!isDbConfigured()) return {};
  const { media } = await collections();
  const moved = await media.find({ moved: true }, { projection: { source: 1 } }).toArray();
  return Object.fromEntries(moved.flatMap((m) => (m.source ? [[m.source, `/media/${m._id}`]] : [])));
}

/** A copy of `value` with every photo address in `map` swapped, however deep. */
export function swapPhotos<T>(value: T, map: PhotoMap): T {
  if (typeof value === "string") return (Object.hasOwn(map, value) ? map[value] : value) as T;
  if (Array.isArray(value)) return value.map((item) => swapPhotos(item, map)) as T;
  /* Dates and database types are left alone. */
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, swapPhotos(item, map)])) as T;
  }
  return value;
}
