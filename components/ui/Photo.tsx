"use client";

import Image, { type ImageLoaderProps, type ImageProps } from "next/image";

const readyMade = ({ src, width }: ImageLoaderProps) => `${src}/${width}`;

/**
 * A photo from the shop or an upload. Those are stored in every size already
 * (see lib/photo-sizes.ts), so the server only passes them along. Files in
 * public/ are resized by Next.js as usual.
 */
export function Photo({ src, alt, ...props }: Omit<ImageProps, "src" | "loader"> & { src: string }) {
  return <Image {...props} src={src} alt={alt} loader={src.startsWith("/media/") ? readyMade : undefined} />;
}
