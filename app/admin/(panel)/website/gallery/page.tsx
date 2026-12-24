import type { Metadata } from "next";
import { GalleryManager } from "@/components/admin/GalleryManager";
import { Page } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";

export const metadata: Metadata = { title: "Gallery" };

export const instant = false;

export default async function GalleryPage() {
  await requireUser("website");
  const { gallery, categories } = await collections();
  const [photos, roots] = await Promise.all([gallery.find().sort({ sort: 1, _id: 1 }).toArray(), categories.find({ parent: { $exists: false } }).sort({ sort: 1 }).toArray()]);
  /* Groups already in use, then the main categories. */
  const tags = [...new Set([...photos.map((p) => p.tag), ...roots.map((c) => c.name)])];
  return (
    <Page>
      <GalleryManager key={photos.map((p) => p._id + p.alt + p.tag).join()} photos={photos.map((p) => ({ id: p._id, src: p.src, alt: p.alt, tag: p.tag }))} tags={tags} />
    </Page>
  );
}
