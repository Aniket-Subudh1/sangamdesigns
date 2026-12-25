import "server-only";
import { Binary } from "mongodb";
import sharp from "sharp";
import { ORIGINAL_WIDTH, PHOTO_WIDTHS } from "@/lib/photo-sizes";
import { collections, isDbConfigured, newId } from "./db";
import type { Actor, MediaDoc } from "./docs";
import { UserError } from "./errors";
import { type ByteRange, getObject, isS3Configured, mediaKey, putObject, streamObject } from "./storage";

/** Vercel rejects larger request bodies; the browser shrinks photos before sending. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_EDGE = ORIGINAL_WIDTH;

function videoType(bytes: Buffer) {
  if (bytes.subarray(4, 8).toString("latin1") === "ftyp") return "video/mp4";
  if (bytes.subarray(0, 4).toString("hex") === "1a45dfa3") return "video/webm";
  return null;
}

/** Reads the real file contents and re-encodes them as WebP, which also drops where the photo was taken. */
export async function toPhoto(input: Buffer, maxEdge = MAX_EDGE) {
  if (!input.length) throw new UserError("That file is empty.");
  try {
    const { data, info } = await sharp(input, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize({ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return { type: "image/webp", bytes: data, width: info.width, height: info.height };
  } catch {
    throw new UserError("That file isn't a photo we can read. Try a JPG or PNG.");
  }
}

/**
 * Checks the real file contents, re-encodes photos to WebP, and stores the result.
 * Call `finish` once the person has their answer: it makes the smaller sizes.
 */
export async function saveUpload(input: Buffer, name: string, kind: "image" | "video", actor: Actor) {
  if (!input.length) throw new UserError("That file is empty.");
  if (input.length > MAX_UPLOAD_BYTES) throw new UserError("That file is over 4 MB. Please choose a smaller one.");

  let file: { type: string; bytes: Buffer; width: number; height: number };
  if (kind === "video") {
    const type = videoType(input);
    if (!type) throw new UserError("Please upload an MP4 or WebM video.");
    file = { type, bytes: input, width: 0, height: 0 };
  } else {
    file = await toPhoto(input);
  }

  const id = newId();
  const s3Key = isS3Configured() ? await putObject(id, file.type, file.bytes) : null;
  const { media } = await collections();
  await media.insertOne({
    _id: id,
    type: file.type,
    s3Key,
    data: s3Key ? null : new Binary(file.bytes),
    width: file.width,
    height: file.height,
    bytes: file.bytes.length,
    name: name.slice(0, 200),
    by: actor.name,
    createdAt: new Date(),
  });
  const finish = async () => {
    if (!s3Key || kind === "video") return;
    /* A size that couldn't be saved now is made when it's first asked for. */
    await saveSizes(id, file.bytes).catch((error) => console.error(`Couldn't make the smaller sizes of photo ${id}:`, error));
  };
  return { url: `/media/${id}`, width: file.width, height: file.height, finish };
}

const sizedName = (id: string, width: number) => `${id}/${width}`;

async function resize(original: Uint8Array, width: number) {
  return new Uint8Array(await sharp(original).resize({ width, withoutEnlargement: true }).webp({ quality: 75 }).toBuffer());
}

/** Stores a photo in the given widths, next to the original. */
export async function saveSizes(id: string, original: Uint8Array, widths = PHOTO_WIDTHS) {
  await Promise.all(widths.map(async (width) => putObject(sizedName(id, width), "image/webp", await resize(original, width))));
}

/* Photos asked for recently, so they aren't fetched from S3 for every visitor. Oldest out first. */
const KEEP_BYTES = 64 * 1024 * 1024;
const kept = new Map<string, Uint8Array<ArrayBuffer>>();
let keptBytes = 0;

function keep(name: string, bytes: Uint8Array<ArrayBuffer>) {
  if (kept.has(name)) return;
  kept.set(name, bytes);
  keptBytes += bytes.byteLength;
  for (const [oldest, old] of kept) {
    if (keptBytes <= KEEP_BYTES) break;
    kept.delete(oldest);
    keptBytes -= old.byteLength;
  }
}

type SizedPhoto = { bytes: Uint8Array<ArrayBuffer>; /** Stores a size that had to be made just now. */ save?: () => Promise<void> };
const beingRead = new Map<string, Promise<SizedPhoto | null>>();

/** A photo in one of PHOTO_WIDTHS: from memory, from S3, or made from the original if it's missing there. */
export async function readSized(id: string, width: number): Promise<SizedPhoto | null> {
  if (!isMediaId(id)) return null;
  const name = sizedName(id, width);
  const ready = kept.get(name);
  if (ready) {
    kept.delete(name);
    kept.set(name, ready);
    return { bytes: ready };
  }
  /* Asked for twice at the same moment: read it once. */
  let reading = beingRead.get(name);
  if (!reading) {
    reading = findSized(id, width).finally(() => beingRead.delete(name));
    beingRead.set(name, reading);
  }
  const photo = await reading;
  if (photo) keep(name, photo.bytes);
  return photo;
}

async function findSized(id: string, width: number): Promise<SizedPhoto | null> {
  const name = sizedName(id, width);
  if (isS3Configured()) {
    /* S3 says "not found" or "not allowed" for a missing file, depending on the key. Try the original either way. */
    const stored = await getObject(mediaKey(name)).catch(() => null);
    if (stored) return { bytes: new Uint8Array(stored) };
  }
  const doc = isDbConfigured() ? await findMedia(id) : null;
  if (!doc?.type.startsWith("image/")) return null;
  const bytes = await resize(doc.s3Key ? await getObject(doc.s3Key) : new Uint8Array(doc.data?.buffer ?? []), width);
  return {
    bytes,
    ...(doc.s3Key && {
      save: async () => {
        await putObject(name, "image/webp", bytes).catch((error) => console.error(`Couldn't save photo ${name}:`, error));
      },
    }),
  };
}

/** Which bytes a "Range: bytes=…" header asks for. null = the whole file. */
export function parseRange(header: string | null, size: number): ByteRange | null | "invalid" {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start >= size || start > end ? "invalid" : { start, end };
}

const isMediaId = (id: string) => /^[a-f0-9]{24}$/.test(id);

export async function findMedia(id: string) {
  if (!isMediaId(id)) return null;
  const { media } = await collections();
  return media.findOne({ _id: id });
}

export async function mediaBody(doc: MediaDoc, range: ByteRange | null) {
  if (doc.s3Key) return streamObject(doc.s3Key, range ?? undefined);
  const bytes = new Uint8Array(doc.data?.buffer ?? []);
  return range ? bytes.slice(range.start, range.end + 1) : bytes;
}
