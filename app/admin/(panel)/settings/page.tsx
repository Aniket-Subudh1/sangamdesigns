import type { Metadata } from "next";
import Link from "next/link";
import { BusinessForm } from "@/components/admin/BusinessForm";
import { Card, CardHead, Page, PageHead, Pill } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/auth";
import { getBusiness } from "@/lib/server/settings";
import { isS3Configured } from "@/lib/server/storage";

export const metadata: Metadata = { title: "Settings" };

export const instant = false;

export default async function SettingsPage() {
  await requireUser("owner");
  const business = await getBusiness();
  const s3 = isS3Configured();
  return (
    <Page narrow>
      <PageHead title="Settings" detail="Invoices, order numbers and warnings" />
      <BusinessForm key={JSON.stringify(business)} initial={business} />
      <Card>
        <CardHead title="Photo storage">{s3 ? <Pill tone="success">Amazon S3</Pill> : <Pill tone="warning">Database</Pill>}</CardHead>
        <p className="m-0 px-4 pb-5 text-sm text-steel sm:px-5">
          {s3 ? "New photos and videos are saved in your S3 bucket." : "S3 isn't set up yet, so new photos are saved in the database. They work the same, but fill up database space. Add the S3 keys to the site's settings to switch; photos already uploaded keep working."}
        </p>
      </Card>
      <Card>
        <CardHead title="Contact and payment details" />
        <p className="m-0 px-4 pb-5 text-sm text-steel sm:px-5">
          Your phone, email, UPI ID and bank details are under{" "}
          <Link href="/admin/website/details" className="font-medium text-accent hover:underline">
            Website
          </Link>
          , because customers see them.
        </p>
      </Card>
    </Page>
  );
}
