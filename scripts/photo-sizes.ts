/*
 * Makes the smaller sizes of every photo in S3, so none is resized while
 * someone waits. New uploads get theirs by themselves.
 *
 *   npm run photos:sizes
 *
 * Safe to run again: sizes that are already there are left alone. Only adds
 * files next to the originals; the originals and the database aren't changed.
 */
import { PHOTO_WIDTHS } from "@/lib/photo-sizes";
import { collections, getClient } from "@/lib/server/db";
import { saveSizes } from "@/lib/server/media";
import { getObject, hasObject, isS3Configured, mediaKey } from "@/lib/server/storage";

const AT_ONCE = 6;

export async function makePhotoSizes(log: (text: string) => void = () => {}) {
  if (!isS3Configured()) throw new Error("S3 isn't set up. Fill in S3_BUCKET, S3_REGION, S3_ACCESS_KEY and S3_SECRET_KEY in .env.local first.");
  const { media } = await collections();
  const photos = await media.find({ type: /^image\//, s3Key: { $type: "string" } }, { projection: { s3Key: 1, name: 1 } }).toArray();

  const failed: string[] = [];
  let made = 0;
  let done = 0;
  const missing = async (id: string) => {
    const there = await Promise.all(PHOTO_WIDTHS.map((width) => hasObject(mediaKey(`${id}/${width}`))));
    return PHOTO_WIDTHS.filter((_, i) => !there[i]);
  };
  const queue = [...photos];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let photo = queue.shift(); photo; photo = queue.shift()) {
        try {
          const widths = await missing(photo._id);
          if (widths.length) {
            await saveSizes(photo._id, await getObject(photo.s3Key!), widths);
            if ((await missing(photo._id)).length) throw new Error("a size is missing after saving it");
            made += widths.length;
          }
        } catch (error) {
          failed.push(`${photo.name || photo._id}: ${error instanceof Error ? error.message : error}`);
        }
        done += 1;
        if (done % 50 === 0 || done === photos.length) log(`Checked ${done} of ${photos.length} photos`);
      }
    }),
  );
  if (failed.length) throw new Error(`${failed.length} of ${photos.length} photos aren't finished. The site still works and makes their sizes when they're needed. Run this again.\n  ${failed.slice(0, 5).join("\n  ")}`);
  return { photos: photos.length, made };
}

if (process.argv[1]?.endsWith("photo-sizes.ts")) {
  makePhotoSizes(console.log)
    .then((r) => console.log(r.made ? `Made ${r.made} smaller files for ${r.photos} photos.` : `All ${r.photos} photos already have every size.`))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(async () => (await getClient().catch(() => null))?.close());
}
