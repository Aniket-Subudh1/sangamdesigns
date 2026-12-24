"use server";

import type { HomeContent } from "@/lib/types";
import { run } from "@/lib/server/action";
import { logActivity } from "@/lib/server/activity";
import { collections, newId } from "@/lib/server/db";
import { UserError } from "@/lib/server/errors";
import * as schemas from "@/lib/server/schemas";
import { saveSetting } from "@/lib/server/settings";

export async function saveHome(input: HomeContent) {
  return run("website", schemas.home, input, async (data, { user, publish }) => {
    await saveSetting("home", data as HomeContent);
    await logActivity(user, "Changed the home page", "/admin/website");
    publish("site");
  });
}

export async function saveSiteDetails(input: schemas.SiteFormInput) {
  return run("website", schemas.siteDetails, input, async (data, { user, publish }) => {
    await saveSetting("site", {
      ...data,
      /* Both links follow from the name, so they can't disagree with it. */
      instagramUrl: `https://www.instagram.com/${encodeURIComponent(data.instagramHandle)}/`,
      instagramDm: `https://ig.me/m/${encodeURIComponent(data.instagramHandle)}`,
    });
    await logActivity(user, "Changed the contact and payment details", "/admin/website/details");
    publish("site");
  });
}

export async function addGalleryPhotos(photos: { src: string; alt: string; tag: string }[]) {
  return run("website", schemas.galleryAdd, { photos }, async (data, { user, publish }) => {
    const { gallery } = await collections();
    const first = await gallery.find().sort({ sort: 1 }).limit(1).next();
    const start = (first?.sort ?? 0) - data.photos.length * 10;
    await gallery.insertMany(data.photos.map((p, i) => ({ _id: newId(), ...p, sort: start + i * 10 })));
    await logActivity(user, `Added ${data.photos.length} gallery ${data.photos.length === 1 ? "photo" : "photos"}`, "/admin/website/gallery");
    publish("catalog");
  });
}

export async function editGalleryPhoto(input: { id: string; alt: string; tag: string }) {
  return run("website", schemas.galleryEdit, input, async ({ id, alt, tag }, { publish }) => {
    const result = await (await collections()).gallery.updateOne({ _id: id }, { $set: { alt, tag } });
    if (!result.matchedCount) throw new UserError("That photo is no longer in the gallery.");
    publish("catalog");
  });
}

export async function deleteGalleryPhoto(id: string) {
  return run("website", schemas.byId, { id }, async (data, { user, publish }) => {
    const doc = await (await collections()).gallery.findOneAndDelete({ _id: data.id });
    if (!doc) throw new UserError("That photo was already removed.");
    await logActivity(user, `Removed a gallery photo: ${doc.alt}`, "/admin/website/gallery");
    publish("catalog");
  });
}

export async function orderGallery(ids: string[]) {
  return run("website", schemas.galleryOrder, { ids }, async (data, { publish }) => {
    await (await collections()).gallery.bulkWrite(data.ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { sort: i * 10 } } } })));
    publish("catalog");
  });
}
