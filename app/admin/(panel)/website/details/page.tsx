import type { Metadata } from "next";
import { SiteDetailsForm } from "@/components/admin/SiteDetailsForm";
import { requireUser } from "@/lib/server/auth";
import { getSiteSettings } from "@/lib/server/settings";

export const metadata: Metadata = { title: "Contact and payment" };

export const instant = false;

export default async function SiteDetailsPage() {
  await requireUser("website");
  const s = await getSiteSettings();
  const initial = {
    tagline: s.tagline,
    email: s.email,
    phone: s.phone,
    whatsapp: s.whatsapp,
    instagramHandle: s.instagramHandle,
    facebookUrl: s.facebookUrl,
    bio: s.bio,
    upiId: s.upiId,
    upiName: s.upiName,
    bankDetails: s.bankDetails,
    paymentNote: s.paymentNote,
    shippingNote: s.shippingNote,
    returnDays: s.returnDays,
    returnNote: s.returnNote,
  };
  return <SiteDetailsForm key={JSON.stringify(initial)} initial={initial} />;
}
