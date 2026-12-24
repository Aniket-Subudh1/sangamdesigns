import { Activity } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Pager, SelectFilter } from "@/components/admin/Filters";
import { Avatar, Card, Empty, Page, PageHead } from "@/components/admin/ui";
import { formatDateTime } from "@/lib/dates";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import { paging, param } from "@/lib/server/lists";

export const metadata: Metadata = { title: "Activity" };

const SIZE = 50;

export const instant = false;

export default async function ActivityPage({ searchParams }: PageProps<"/admin/activity">) {
  await requireUser("owner");
  const params = await searchParams;
  const { activity, users } = await collections();
  const person = param(params.person);
  const filter = person ? { userId: person } : {};
  const [total, people] = await Promise.all([activity.countDocuments(filter), users.find().project<{ _id: string; name: string }>({ name: 1 }).toArray()]);
  const { page, pages, skip } = paging(params.page, total, SIZE);
  const rows = await activity.find(filter).sort({ at: -1, _id: -1 }).skip(skip).limit(SIZE).toArray();
  return (
    <Page>
      <PageHead title="Activity" detail="What everyone has changed in the admin" />
      <Card className="overflow-hidden">
        <div className="flex p-4 sm:px-5">
          <SelectFilter name="person" label="Everyone" options={people.map((u) => ({ key: u._id, label: u.name }))} />
        </div>
        {rows.length ? (
          <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
            {rows.map((a) => (
              <li key={a._id} className="relative flex items-center gap-3 px-4 py-3 hover:bg-band sm:px-5">
                <Avatar name={a.by} size={32} />
                <div className="min-w-0 flex-1">
                  {a.href ? (
                    <Link href={a.href} className="text-sm text-ink after:absolute after:inset-0">
                      {a.text}
                    </Link>
                  ) : (
                    <span className="text-sm text-ink">{a.text}</span>
                  )}
                  <p className="m-0 text-xs text-muted">
                    {a.by} · {formatDateTime(a.at)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={Activity} title="Nothing yet" />
        )}
        <Pager page={page} pages={pages} total={total} noun="changes" />
      </Card>
    </Page>
  );
}
