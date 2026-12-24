import "server-only";
import { Binary } from "mongodb";
import sharp from "sharp";
import { collections, newId } from "./db";
import type { Actor, MediaDoc } from "./docs";
import { UserError } from "./errors";
import { type ByteRange, isS3Configured, putObject, streamObject } from "./storage";

/** Vercel rejects larger request bodies; the browser shrinks photos before sending. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_EDGE = 2000;

function videoType(bytes: Buffer) {
  if (bytes.subarray(4, 8).toString("latin1") === "ftyp") return "video/mp4";
  if (bytes.subarray(0, 4).toString("hex") === "1a45dfa3") return "video/webm";
  return null;
}

/** Checks the real file contents, re-encodes photos to WebP, and stores the result. */
export async function saveUpload(input: Buffer, name: string, kind: "image" | "video", actor: Actor) {
  if (!input.length) throw new UserError("That file is empty.");
  if (input.length > MAX_UPLOAD_BYTES) throw new UserError("That file is over 4 MB. Please choose a smaller one.");

  let file: { type: string; bytes: Buffer; width: number; height: number };
  if (kind === "video") {
    const type = videoType(input);
    if (!type) throw new UserError("Please upload an MP4 or WebM video.");
    file = { type, bytes: input, width: 0, height: 0 };
  } else {
    try {
      const { data, info } = await sharp(input, { limitInputPixels: 60_000_000 })
        .rotate()
        .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
      file = { type: "image/webp", bytes: data, width: info.width, height: info.height };
    } catch {
      throw new UserError("That file isn't a photo we can read. Try a JPG or PNG.");
    }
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
  return { url: `/media/${id}`, width: file.width, height: file.height };
}

/** Which bytes a "Range: bytes=…" header asks for. null = the whole file. */
export function parseRange(header: string | null, size: number): ByteRange | null | "invalid" {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start >= size || start > end ? "invalid" : { start, end };
}

export async function findMedia(id: string) {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const { media } = await collections();
  return media.findOne({ _id: id });
}

export async function mediaBody(doc: MediaDoc, range: ByteRange | null) {
  if (doc.s3Key) return streamObject(doc.s3Key, range ?? undefined);
  const bytes = new Uint8Array(doc.data?.buffer ?? []);
  return range ? bytes.slice(range.start, range.end + 1) : bytes;
}
