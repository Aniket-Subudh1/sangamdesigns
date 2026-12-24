import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/LoginForm";
import { Notice } from "@/components/admin/ui";
import { getUser } from "@/lib/server/auth";
import { collections, isDbConfigured } from "@/lib/server/db";

export const metadata: Metadata = { title: "Sign in" };

/* Checks who is signed in first, so there is nothing to show ahead of time. */
export const instant = false;

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { next } = await searchParams;
  const ready = isDbConfigured();
  if (ready && (await getUser())) redirect("/admin");
  const hasOwner = ready && (await (await collections()).users.countDocuments({}, { limit: 1 })) > 0;

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 grid justify-items-center gap-3 text-center">
          <span className="relative size-20 overflow-hidden rounded-full bg-white shadow-card ring-1 ring-line">
            <Image src="/brand/logo.jpg" alt="Sangam Designs" fill sizes="160px" className="object-cover" preload />
          </span>
          <h1 className="m-0 text-xl font-semibold tracking-tight">Shop admin</h1>
        </div>
        <div className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6">
          {!ready ? (
            <Notice tone="warning">The database isn&apos;t connected yet. Add MONGODB_URI and MONGODB_DB to the site&apos;s settings, then reload this page.</Notice>
          ) : !hasOwner ? (
            <Notice tone="warning">
              There&apos;s no owner login yet. In the project folder, run <code className="rounded bg-card px-1.5 py-0.5 text-ink">npm run admin:create</code> and choose an email and password. Then reload this page.
            </Notice>
          ) : (
            <LoginForm next={typeof next === "string" ? next : undefined} />
          )}
        </div>
        <p className="mt-5 text-center text-[13px] text-muted">
          <Link href="/" prefetch={false} className="inline-flex min-h-10 items-center hover:text-ink">
            ← Back to the shop
          </Link>
        </p>
      </div>
    </main>
  );
}
