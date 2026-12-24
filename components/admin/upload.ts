"use client";

const MAX_EDGE = 2000;

/** Makes phone photos small enough to upload quickly. Keeps the original if the browser can't read it. */
async function shrink(file: File): Promise<Blob> {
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

/** Sends one photo or video and returns its address on the site. */
export async function uploadFile(file: File, kind: "image" | "video" = "image"): Promise<string> {
  const body = kind === "image" ? await shrink(file) : file;
  if (body.size > 4 * 1024 * 1024) throw new Error(`${file.name} is over 4 MB. Please choose a smaller ${kind === "image" ? "photo" : "video"}.`);
  const response = await fetch(`/admin/api/upload?kind=${kind}&name=${encodeURIComponent(file.name)}`, { method: "POST", body, headers: { "Content-Type": "application/octet-stream" } }).catch(() => null);
  const result = (await response?.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (!response?.ok || !result?.url) throw new Error(result?.error ?? "The upload didn't work. Check your internet and try again.");
  return result.url;
}
