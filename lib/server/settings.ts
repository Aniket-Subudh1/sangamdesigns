import "server-only";
import { home as defaultHome } from "@/data/home";
import { site as defaultSite } from "@/data/site";
import type { HomeContent, SiteContent } from "@/lib/types";
import { collections } from "./db";
import type { BusinessSettings } from "./docs";
import { readPhotoMap, swapPhotos } from "./photos";

export const defaultBusiness: BusinessSettings = {
  legalName: "Sangam Designs",
  address: "",
  gstin: "",
  invoiceNote: "Thank you for choosing handmade.",
  orderPrefix: "SD",
  lowStockAt: 0,
};

/* Uncached reads for the admin panel. The shop uses lib/server/catalog. */

async function read(id: "site" | "home" | "business") {
  return (await (await collections()).settings.findOne({ _id: id }))?.value ?? {};
}
export async function getBusiness(): Promise<BusinessSettings> {
  return { ...defaultBusiness, ...((await read("business")) as Partial<BusinessSettings>) };
}
export async function getSiteSettings(): Promise<SiteContent> {
  return { ...defaultSite, ...((await read("site")) as Partial<SiteContent>) };
}
export async function getHomeSettings(): Promise<HomeContent> {
  const [saved, photos] = await Promise.all([read("home") as Promise<Partial<HomeContent>>, readPhotoMap()]);
  return swapPhotos({ ...defaultHome, ...saved, sections: { ...defaultHome.sections, ...saved.sections } }, photos);
}

export async function saveSetting(id: "site" | "home" | "business", value: Partial<SiteContent> | Partial<HomeContent> | Partial<BusinessSettings>) {
  const { settings } = await collections();
  const fields = Object.fromEntries(Object.entries(value).map(([key, v]) => [`value.${key}`, v]));
  await settings.updateOne({ _id: id }, { $set: fields }, { upsert: true });
}
