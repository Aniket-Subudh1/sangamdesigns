import { UsersRound } from "lucide-react";
import type { Filter } from "mongodb";
import type { Metadata } from "next";
import Link from "next/link";
import { CustomerDialogButton } from "@/components/admin/CustomerDialog";
import { Pager, SearchFilter, SelectFilter } from "@/components/admin/Filters";
import { Avatar, Card, Empty, Page, PageHead, Pill, plural } from "@/components/admin/ui";
import { VOID_STATUSES } from "@/lib/admin/types";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/format";
import { requireUser } from "@/lib/server/auth";
import type { CustomerStats } from "@/lib/server/customers";
import { collections } from "@/lib/server/db";
import type { CustomerDoc } from "@/lib/server/docs";
import { param, readPage } from "@/lib/server/lists";
import { contains, phoneMatch } from "@/lib/server/search";

export const metadata: Metadata = { title: "Customers" };

const SIZE = 40;
const SORTS = { spent: { spent: -1 }, due: { balance: -1 }, orders: { orders: -1 }, name: { name: 1 } } as const;

export const instant = false;

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  await requireUser("customers");
  const params = await searchParams;
  const { customers } = await collections();
  const q = param(params.q);
  const phone = phoneMatch(q);
  const filter: Filter<CustomerDoc> = q ? { $or: [{ name: contains(q) }, { email: contains(q) }, { "address.city": contains(q) }, ...(phone ? [{ phone }] : [])] } : {};
  const sort = SORTS[param(params.sort) as keyof typeof SORTS] ?? { recent: -1 };
  /* Totals are worked out from orders each time, so they can't drift. */
  const readRows = (skip: number) =>
    customers
      .aggregate<CustomerDoc & CustomerStats>([
      { $match: filter },
      { $lookup: { from: "orders", localField: "_id", foreignField: "customerId", pipeline: [{ $match: { status: { $nin: VOID_STATUSES } } }, { $project: { total: 1, balance: 1, placedAt: 1 } }], as: "sales" } },
      { $set: { orders: { $size: "$sales" }, spent: { $sum: "$sales.total" }, balance: { $sum: { $map: { input: "$sales.balance", in: { $max: ["$$this", 0] } } } }, lastOrderAt: { $max: "$sales.placedAt" }, recent: { $ifNull: [{ $max: "$sales.placedAt" }, "$createdAt"] } } },
      { $unset: "sales" },
      { $sort: { ...sort, _id: 1 } },
      { $skip: skip },
      { $limit: SIZE },
    ])
    .toArray();
  const { rows, total, page, pages } = await readPage(params.page, SIZE, customers.countDocuments(filter), readRows);

  return (
    <Page>
      <PageHead title="Customers" detail="Added by themselves when an order is placed">
        <CustomerDialogButton />
      </PageHead>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap gap-2 p-4 sm:px-5">
          <SearchFilter placeholder="Name, phone, email or city" />
          <SelectFilter
            name="sort"
            label="Latest first"
            options={[
              { key: "spent", label: "Most spent" },
              { key: "due", label: "Most due" },
              { key: "orders", label: "Most orders" },
              { key: "name", label: "Name" },
            ]}
          />
        </div>
        {rows.length ? (
          <ul className="m-0 list-none divide-y divide-line border-t border-line p-0">
            {rows.map((c) => (
              <li key={c._id} className="relative flex items-center gap-3 px-4 py-3 hover:bg-band sm:px-5">
                <Avatar name={c.name} />
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/customers/${c._id}`} className="block truncate text-sm font-medium text-ink after:absolute after:inset-0">
                    {c.name}
                  </Link>
                  <p className="m-0 truncate text-xs text-muted">{[c.phone, c.address.city].filter(Boolean).join(" · ") || c.email}</p>
                </div>
                <div className="hidden w-32 text-right text-xs text-muted sm:block">
                  <p className="m-0 text-[13px] text-steel">{plural(c.orders, "order")}</p>
                  <p className="m-0">{c.lastOrderAt ? formatDate(c.lastOrderAt) : "None yet"}</p>
                </div>
                <div className="grid w-28 justify-items-end gap-1 text-right">
                  <span className="text-sm font-semibold tabular-nums">{formatPrice(c.spent)}</span>
                  {c.balance > 0 ? <Pill tone="danger">{formatPrice(c.balance)} due</Pill> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={UsersRound} title={q ? "No customers match" : "No customers yet"} detail={q ? "Try a different search." : "They're added when you create an order or one comes from the website."} />
        )}
        <Pager page={page} pages={pages} total={total} noun="customers" />
      </Card>
    </Page>
  );
}
