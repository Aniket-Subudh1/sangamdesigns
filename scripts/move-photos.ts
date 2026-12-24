/*
 * Copies the photos and video in public/ to S3 and points the site at the copies.
 *
 *   npm run photos:move              copy, check every file, then switch over
 *   npm run photos:move -- --undo    go back to the files in public/
 *
 * Nothing on the site changes unless every file was copied and read back
 * exactly. Safe to run again: files already in S3 are checked, not copied twice.
 * The originals in public/ are never touched, and --undo leaves S3 as it is.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Collection } from "mongodb";
import sharp from "sharp";
import { collections, ensureIndexes, getClient, inTransaction } from "@/lib/server/db";
import { type PhotoMap, swapPhotos } from "@/lib/server/photos";
import { getObject, isS3Configured, putObject } from "@/lib/server/storage";

const FOLDERS = ["products", "gallery", "video"];
const AT_ONCE = 6;
const TYPES: Record<string, string> = { ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".mp4": "video/mp4", ".webm": "video/webm" };

/** The same file always gets the same id, so an interrupted run leaves no strays. */
const idFor = (source: string) => createHash("sha256").update(source).digest("hex").slice(0, 24);

async function listFiles(root: string) {
  const found = await Promise.all(FOLDERS.map((folder) => readdir(path.join(root, folder), { recursive: true }).catch(() => [] as string[]).then((names) => names.map((name) => `/${folder}/${name.split(path.sep).join("/")}`))));
  return found.flat().filter((name) => path.extname(name).toLowerCase() in TYPES).sort();
}

async function copyFile(root: string, source: string) {
  const { media } = await collections();
  const id = idFor(source);
  const type = TYPES[path.extname(source).toLowerCase()];
  const bytes = await readFile(path.join(root, source));
  const matches = (copy: Uint8Array | null) => copy !== null && bytes.equals(copy);

  const known = await media.findOne({ _id: id }, { projection: { s3Key: 1 } });
  if (known?.s3Key && matches(await getObject(known.s3Key).catch(() => null))) return false;

  const s3Key = await putObject(id, type, bytes);
  if (!matches(await getObject(s3Key))) throw new Error("the copy in S3 is different from the original");
  const { width = 0, height = 0 } = type.startsWith("image/") ? await sharp(bytes).metadata() : {};
  const details = { type, s3Key, data: null, width, height, bytes: bytes.length, name: path.basename(source), source };
  await media.updateOne({ _id: id }, { $set: details, $setOnInsert: { by: "Photo move", createdAt: new Date(), moved: false } }, { upsert: true });
  return true;
}

/** Swaps addresses everywhere they're stored, all together or not at all. */
async function switchAddresses(map: PhotoMap, moved: boolean) {
  const c = await collections();
  const places = [c.products, c.categories, c.gallery, c.settings, c.orders, c.enquiries] as unknown as Collection<{ _id: string }>[];
  return inTransaction(async (tx) => {
    let changed = 0;
    for (const place of places) {
      const edits = (await place.find({}, { session: tx }).toArray()).flatMap((doc) => {
        const fields = Object.entries(doc).flatMap(([key, value]) => {
          const next = swapPhotos(value as unknown, map);
          return JSON.stringify(next) === JSON.stringify(value) ? [] : [[key, next]];
        });
        return fields.length ? [{ updateOne: { filter: { _id: doc._id }, update: { $set: Object.fromEntries(fields) } } }] : [];
      });
      if (edits.length) await place.bulkWrite(edits, { session: tx });
      changed += edits.length;
    }
    await c.media.updateMany({ source: { $type: "string" } }, { $set: { moved } }, { session: tx });
    return changed;
  });
}

export async function movePhotos(root = path.join(process.cwd(), "public"), log: (text: string) => void = () => {}) {
  if (!isS3Configured()) throw new Error("S3 isn't set up. Fill in S3_BUCKET, S3_REGION, S3_ACCESS_KEY and S3_SECRET_KEY in .env.local first.");
  await ensureIndexes();
  const files = await listFiles(root);
  if (!files.length) throw new Error(`No photos found in ${root}.`);

  const failed: string[] = [];
  let copied = 0;
  let done = 0;
  const queue = [...files];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let source = queue.shift(); source; source = queue.shift()) {
        try {
          if (await copyFile(root, source)) copied += 1;
        } catch (error) {
          failed.push(`${source}: ${error instanceof Error ? error.message : error}`);
        }
        done += 1;
        if (done % 25 === 0 || done === files.length) log(`Checked ${done} of ${files.length} files`);
      }
    }),
  );
  if (failed.length) throw new Error(`${failed.length} of ${files.length} files couldn't be copied, so nothing on the site was changed. Run this again.\n  ${failed.slice(0, 5).join("\n  ")}`);

  const changed = await switchAddresses(Object.fromEntries(files.map((source) => [source, `/media/${idFor(source)}`])), true);
  return { files: files.length, copied, changed };
}

export async function undoMove() {
  const { media } = await collections();
  const docs = await media.find({ source: { $type: "string" } }, { projection: { source: 1 } }).toArray();
  return { changed: await switchAddresses(Object.fromEntries(docs.map((m) => [`/media/${m._id}`, m.source!])), false) };
}

if (process.argv[1]?.endsWith("move-photos.ts")) {
  const undo = process.argv.includes("--undo");
  const note = "Restart the site to see this now; otherwise it shows within an hour.";
  (undo
    ? undoMove().then((r) => `The site uses the files in public/ again (${r.changed} records changed). ${note}`)
    : movePhotos(undefined, console.log).then((r) => `All ${r.files} files are in S3 (${r.copied} new) and ${r.changed} records now use them. ${note}`)
  )
    .then(console.log)
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(async () => (await getClient().catch(() => null))?.close());
}
