"use client";

const MAX_EDGE = 2000;
const MAX_BYTES = 4 * 1024 * 1024;

/** Makes phone photos small enough to upload quickly. Keeps the original if the browser can't read it. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

/** Sends one file as the request body and returns the answer. Problems come back as an error with a message to show. */
export async function sendFile<T extends object>(url: string, name: string, body: Blob, kind: "photo" | "video" = "photo"): Promise<T> {
  if (body.size > MAX_BYTES) throw new Error(`${name} is over 4 MB. Please choose a smaller ${kind}.`);
  const response = await fetch(url, { method: "POST", body, headers: { "Content-Type": "application/octet-stream" } }).catch(() => null);
  const result = (await response?.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response?.ok || !result) throw new Error(result?.error ?? "The upload didn't work. Check your internet and try again.");
  return result;
}
