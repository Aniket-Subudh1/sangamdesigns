/*
 * Moving the photos to S3 and serving them, against a real database and a
 * small stand-in for S3. Needs a MongoDB replica set, like shop.test.mts.
 */
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import sharp from "sharp";

/** Files by address. `refuse` and `damage` make chosen files fail. */
const stored = new Map<string, Buffer>();
const rules: { refuse?: number; damage?: number; writes: number } = { writes: 0 };
const s3 = http.createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    const key = new URL(request.url ?? "/", "http://s3").pathname;
    if (request.method === "PUT") {
      rules.writes += 1;
      if (rules.writes === rules.refuse) return response.writeHead(403).end("<Error><Code>AccessDenied</Code></Error>");
      const body = Buffer.concat(chunks);
      stored.set(key, rules.writes === rules.damage ? body.subarray(1) : body);
      return response.setHeader("ETag", '"x"').end();
    }
    const body = stored.get(key);
    if (!body) return response.writeHead(404).end("<Error><Code>NoSuchKey</Code></Error>");
    const range = /bytes=(\d+)-(\d+)/.exec(request.headers.range ?? "");
    response.writeHead(range ? 206 : 200).end(range ? body.subarray(Number(range[1]), Number(range[2]) + 1) : body);
  });
});
await new Promise<void>((ready) => s3.listen(0, "127.0.0.1", ready));

process.env.MONGODB_URI = process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27117/?replicaSet=rs0";
process.env.MONGODB_DB = `sangamdesigns_test_photos_${process.pid}`;
Object.assign(process.env, { S3_BUCKET: "test-bucket", S3_REGION: "ap-south-1", S3_ACCESS_KEY: "test", S3_SECRET_KEY: "test", S3_ENDPOINT: `http://127.0.0.1:${(s3.address() as AddressInfo).port}` });

const { collections, getClient, getDb } = await import("@/lib/server/db");
const { movePhotos, undoMove } = await import("../scripts/move-photos");
const { makePhotoSizes } = await import("../scripts/photo-sizes");
const { PHOTO_WIDTHS } = await import("@/lib/photo-sizes");
const { findMedia, mediaBody, parseRange, readSized, saveUpload } = await import("@/lib/server/media");
const { readPhotoMap, swapPhotos } = await import("@/lib/server/photos");
const { getHomeSettings } = await import("@/lib/server/settings");
const c = await collections();
const placedAt = new Date("2026-05-01T10:00:00Z");
let folder = "";

/* Only the fields that hold photos matter here. */
async function addRecords() {
  await c.products.insertOne({ _id: "p1", slug: "one", name: "One", images: ["/products/a/1.webp", "/products/a/2.webp", "/media/aaaaaaaaaaaaaaaaaaaaaaaa"], createdAt: placedAt } as never);
  await c.products.insertOne({ _id: "p2", slug: "two", name: "Two", images: ["/products/a/2.webp"], createdAt: placedAt } as never);
  await c.products.insertOne({ _id: "p3", slug: "three", name: "Three", images: [], createdAt: placedAt } as never);
  await c.categories.insertOne({ _id: "quilts", name: "Quilts", image: "/products/a/1.webp" } as never);
  await c.gallery.insertOne({ _id: "g1", src: "/gallery/g.webp", alt: "", tag: "", sort: 0 });
  await c.settings.insertOne({ _id: "home", value: { film: { video: "/video/film.mp4", still: "/gallery/g.webp", pieces: [{ slug: "one", image: 1 }] }, instagram: { title: "Hi", images: ["/gallery/g.webp", "/gallery/missing.webp"] } } });
  await c.orders.insertOne({ _id: "o1", number: "SD-1", token: "t", items: [{ id: "i1", name: "One", image: "/products/a/1.webp", qty: 1 }], placedAt } as never);
}
const everything = async () => JSON.stringify(await Promise.all([c.products, c.categories, c.gallery, c.settings, c.orders].map((x) => (x as typeof c.products).find().sort({ _id: 1 }).toArray())));

before(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "sangam-photos-"));
  await Promise.all(["products/a", "gallery", "video", "brand"].map((name) => mkdir(path.join(folder, name), { recursive: true })));
  const photo = (color: string) => sharp({ create: { width: 40, height: 30, channels: 3, background: color } }).webp().toBuffer();
  await writeFile(path.join(folder, "products/a/1.webp"), await photo("red"));
  await writeFile(path.join(folder, "products/a/2.webp"), await photo("blue"));
  await writeFile(path.join(folder, "gallery/g.webp"), await photo("green"));
  await writeFile(path.join(folder, "video/film.mp4"), Buffer.from("not really a film, but long enough to seek in"));
  await writeFile(path.join(folder, "brand/logo.webp"), await photo("pink"));
});
beforeEach(async () => {
  stored.clear();
  Object.assign(rules, { refuse: undefined, damage: undefined, writes: 0 });
  await Promise.all([c.products, c.categories, c.gallery, c.settings, c.orders, c.media].map((x) => (x as typeof c.products).deleteMany({})));
  await addRecords();
});
after(async () => {
  const db = await getDb();
  assert.match(db.databaseName, /^sangamdesigns_test_/);
  await db.dropDatabase();
  await (await getClient()).close();
  s3.close();
  await rm(folder, { recursive: true });
});

test("moving copies every file, then changes every address and nothing else", async () => {
  const result = await movePhotos(folder);
  assert.deepEqual(result, { files: 4, copied: 4, changed: 6 });
  assert.equal(stored.size, 4, "the logo stays in the project");
  for (const key of stored.keys()) assert.match(key, /^\/test-bucket\/sangamdesigns\/media\/[a-f0-9]{24}$/);

  const map = await readPhotoMap();
  const product = (await c.products.findOne({ _id: "p1" }))!;
  assert.deepEqual(product.images, [map["/products/a/1.webp"], map["/products/a/2.webp"], "/media/aaaaaaaaaaaaaaaaaaaaaaaa"]);
  assert.deepEqual(product.createdAt, placedAt, "dates stay dates");
  assert.equal((await c.categories.findOne({ _id: "quilts" }))!.image, map["/products/a/1.webp"]);
  assert.equal((await c.gallery.findOne({ _id: "g1" }))!.src, map["/gallery/g.webp"]);
  const order = (await c.orders.findOne({ _id: "o1" }))!;
  assert.deepEqual([order.items[0].image, order.items[0].name, order.placedAt], [map["/products/a/1.webp"], "One", placedAt]);
  const home = await getHomeSettings();
  assert.equal(home.film.video, map["/video/film.mp4"]);
  assert.deepEqual(home.film.pieces, [{ slug: "one", image: 1 }]);
  assert.deepEqual(home.instagram.images, [map["/gallery/g.webp"], "/gallery/missing.webp"], "an unknown photo is left alone");
  const doc = (await findMedia(map["/products/a/1.webp"].slice(7)))!;
  assert.deepEqual([doc.width, doc.height, doc.type, doc.source], [40, 30, "image/webp", "/products/a/1.webp"]);
});

test("running it again copies nothing and changes nothing", async () => {
  await movePhotos(folder);
  const before = await everything();
  assert.deepEqual(await movePhotos(folder), { files: 4, copied: 0, changed: 0 });
  assert.equal(rules.writes, 4);
  assert.equal(await everything(), before);
});

test("a file missing from S3 is put back on the next run", async () => {
  await movePhotos(folder);
  stored.delete([...stored.keys()][0]);
  assert.deepEqual(await movePhotos(folder), { files: 4, copied: 1, changed: 0 });
  assert.equal(stored.size, 4);
});

test("undo puts every old address back, and the move can be repeated", async () => {
  const before = await everything();
  await movePhotos(folder);
  assert.deepEqual(await undoMove(), { changed: 6 });
  assert.equal(await everything(), before);
  assert.deepEqual(await readPhotoMap(), {}, "photos named in code go back too");
  assert.equal(stored.size, 4, "the copies in S3 are kept");
  assert.deepEqual(await movePhotos(folder), { files: 4, copied: 0, changed: 6 });
});

test("if one file fails or arrives damaged, the site isn't changed", async () => {
  const before = await everything();
  rules.refuse = 3;
  await assert.rejects(movePhotos(folder), /1 of 4 files couldn't be copied, so nothing on the site was changed/);
  assert.equal(await everything(), before);
  assert.deepEqual(await readPhotoMap(), {});
  rules.damage = rules.writes + 1;
  await assert.rejects(movePhotos(folder), /different from the original/);
  assert.equal(await everything(), before);
  assert.equal((await movePhotos(folder)).changed, 6, "the next run finishes the job");
});

test("photos and parts of a video are served exactly", async () => {
  await movePhotos(folder);
  const doc = (await findMedia((await readPhotoMap())["/video/film.mp4"].slice(7)))!;
  const read = async (header: string | null) => {
    const range = parseRange(header, doc.bytes);
    return range === "invalid" ? range : Buffer.from(await new Response(await mediaBody(doc, range)).arrayBuffer()).toString();
  };
  const film = "not really a film, but long enough to seek in";
  assert.equal(await read(null), film);
  assert.equal(await read("bytes=0-2"), "not");
  assert.equal(await read("bytes=4-"), film.slice(4));
  assert.equal(await read("bytes=-4"), film.slice(-4));
  assert.equal(await read("bytes=0-99999"), film);
  assert.equal(await read("bytes=99999-"), "invalid");
  assert.equal(await read("bytes=0-1,4-5"), film, "several parts at once: the whole file");
  assert.equal(await findMedia("../../etc/passwd"), null);
});

test("swapping only touches whole addresses", () => {
  const map = { "/a.webp": "/media/1" };
  const at = new Date();
  assert.deepEqual(swapPhotos({ a: "/a.webp", b: "see /a.webp", c: [null, 3, "/a.webp"], at, constructor: "toString" }, map), { a: "/media/1", b: "see /a.webp", c: [null, 3, "/media/1"], at, constructor: "toString" });
});

const actor = { id: "u1", name: "Tester" };
const sizesOf = (id: string) => [...stored.keys()].flatMap((key) => (key.includes(`/${id}/`) ? [Number(key.split("/").at(-1))] : [])).sort((a, b) => a - b);
const wide = () => sharp({ create: { width: 1600, height: 800, channels: 3, background: "teal" } }).webp().toBuffer();

test("every photo gets every size once, and the originals stay as they were", async () => {
  await movePhotos(folder);
  const originals = new Map(stored);
  assert.deepEqual(await makePhotoSizes(), { photos: 3, made: 3 * PHOTO_WIDTHS.length }, "the film has no sizes");
  for (const [key, bytes] of originals) assert.ok(stored.get(key)!.equals(bytes));
  for (const key of stored.keys()) assert.match(key, /^\/test-bucket\/sangamdesigns\/media\/[a-f0-9]{24}(\/\d+)?$/);
  const writes = rules.writes;
  assert.deepEqual(await makePhotoSizes(), { photos: 3, made: 0 });
  assert.equal(rules.writes, writes, "a second run saves nothing");
  const gone = [...stored.keys()].find((key) => key.endsWith("/384"))!;
  stored.delete(gone);
  assert.equal((await makePhotoSizes()).made, 1, "only the missing one is made");
  assert.ok(stored.has(gone));
});

test("a failed run says so and can be finished later", async () => {
  await movePhotos(folder);
  rules.refuse = rules.writes + 2;
  await assert.rejects(makePhotoSizes(), /1 of 3 photos aren't finished/);
  const { made } = await makePhotoSizes();
  assert.ok(made >= 1 && made < 3 * PHOTO_WIDTHS.length);
});

test("an upload gets its sizes, and they're the right width", async () => {
  const { url, finish } = await saveUpload(await wide(), "wide.webp", "image", actor);
  const id = url.slice(7);
  assert.deepEqual(sizesOf(id), [], "the person isn't kept waiting for these");
  await finish();
  assert.deepEqual(sizesOf(id), PHOTO_WIDTHS);
  for (const width of PHOTO_WIDTHS) {
    const photo = (await readSized(id, width))!;
    assert.equal((await sharp(photo.bytes).metadata()).width, width);
    assert.equal(photo.save, undefined);
  }
});

test("a missing size is made from the original, and saved for next time", async () => {
  const { url } = await saveUpload(await wide(), "wide.webp", "image", actor);
  const id = url.slice(7);
  const [first, second] = await Promise.all([readSized(id, 192), readSized(id, 192)]);
  assert.equal((await sharp(first!.bytes).metadata()).width, 192);
  assert.equal(first, second, "asked for twice at once: made once");
  await first!.save!();
  assert.deepEqual(sizesOf(id), [192]);
  const reads = stored.size;
  assert.ok((await readSized(id, 192))!.bytes.length, "from memory");
  assert.equal(stored.size, reads);
});

test("photos kept in the database work without S3, and only photos have sizes", async () => {
  const key = process.env.S3_BUCKET;
  delete process.env.S3_BUCKET;
  const { url, finish } = await saveUpload(await wide(), "wide.webp", "image", actor);
  await finish();
  const photo = (await readSized(url.slice(7), 640))!;
  process.env.S3_BUCKET = key;
  assert.equal((await sharp(photo.bytes).metadata()).width, 640);
  assert.equal(stored.size, 0);

  await movePhotos(folder);
  assert.equal(await readSized((await readPhotoMap())["/video/film.mp4"].slice(7), 640), null, "a film isn't a photo");
  assert.equal(await readSized("0".repeat(24), 640), null);
  assert.equal(await readSized("../../secret", 640), null);
});
