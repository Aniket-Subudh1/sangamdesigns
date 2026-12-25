"use client";

import { sendFile, shrinkPhoto } from "@/lib/shrink-photo";

/** Sends one photo or video and returns its address on the site. */
export async function uploadFile(file: File, kind: "image" | "video" = "image"): Promise<string> {
  const body = kind === "image" ? await shrinkPhoto(file) : file;
  const { url } = await sendFile<{ url: string }>(`/admin/api/upload?kind=${kind}&name=${encodeURIComponent(file.name)}`, file.name, body, kind === "image" ? "photo" : "video");
  return url;
}
