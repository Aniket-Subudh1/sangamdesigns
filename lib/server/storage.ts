import "server-only";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

/*
 * Photos and videos live in S3 (or any S3-compatible store, such as Cloudflare
 * R2, when S3_ENDPOINT is set), always inside the sangamdesigns/ folder because
 * the bucket is shared with other projects. The site serves them from
 * /media/<id>, so it never relies on the bucket being public, and moving to
 * another bucket needs no changes to products. Only shop photos belong here:
 * anyone who has an object's address may be able to open it.
 *
 * Env: S3_BUCKET, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY, optional S3_ENDPOINT.
 */

const KEY_PREFIX = "sangamdesigns/media/";

/** Where a file is kept: "<id>" for an original, "<id>/<width>" for a smaller size. */
export const mediaKey = (name: string) => `${KEY_PREFIX}${name}`;

/** First and last byte wanted, both included. */
export type ByteRange = { start: number; end: number };

let cached: { client: S3Client; bucket: string } | null = null;

export function isS3Configured() {
  const { S3_BUCKET, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY } = process.env;
  return Boolean(S3_BUCKET && S3_REGION && S3_ACCESS_KEY && S3_SECRET_KEY);
}

function getS3() {
  if (cached) return cached;
  if (!isS3Configured()) throw new Error("S3 is not configured: set S3_BUCKET, S3_REGION, S3_ACCESS_KEY and S3_SECRET_KEY.");
  const endpoint = process.env.S3_ENDPOINT || undefined;
  cached = {
    bucket: process.env.S3_BUCKET!,
    client: new S3Client({
      region: process.env.S3_REGION!,
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY!, secretAccessKey: process.env.S3_SECRET_KEY! },
      ...(endpoint && { endpoint, forcePathStyle: true }),
    }),
  };
  return cached;
}

export async function putObject(name: string, type: string, bytes: Uint8Array) {
  const { client, bucket } = getS3();
  const key = mediaKey(name);
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: bytes,
      ContentType: type,
      ContentLength: bytes.byteLength,
      CacheControl: "public, max-age=31536000, immutable",
      ServerSideEncryption: process.env.S3_ENDPOINT ? undefined : "AES256",
    }),
  );
  return key;
}

async function open(key: string, range?: ByteRange) {
  const { client, bucket } = getS3();
  const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key, ...(range && { Range: `bytes=${range.start}-${range.end}` }) }));
  if (!result.Body) throw new Error("Empty file in S3.");
  return result.Body;
}

export async function hasObject(key: string) {
  const { client, bucket } = getS3();
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch (error) {
    /* A key without permission to list files gets "not allowed" for ones that don't exist. */
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404 || status === 403) return false;
    throw error;
  }
}

export async function getObject(key: string) {
  return (await open(key)).transformToByteArray();
}

/** Passes the file along as it arrives, so a long video is never held in memory. */
export async function streamObject(key: string, range?: ByteRange) {
  return (await open(key, range)).transformToWebStream();
}

export async function deleteObject(key: string) {
  const { client, bucket } = getS3();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
