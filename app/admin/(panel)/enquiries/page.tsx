import { MessageCircle } from "lucide-react";
import type { Filter } from "mongodb";
import type { Metadata } from "next";
import { EnquiryList, type EnquiryRow } from "@/components/admin/EnquiryList";
import { Pager, SearchFilter, TabFilter } from "@/components/admin/Filters";
import { Card, Empty, Page, PageHead } from "@/components/admin/ui";
import { can, ENQUIRY_STATUSES } from "@/lib/admin/types";
import { requireUser } from "@/lib/server/auth";
import { collections } from "@/lib/server/db";
import type { EnquiryDoc } from "@/lib/server/docs";
import { countTabs, param, readPage } from "@/lib/server/lists";
import { contains, phoneMatch } from "@/lib/server/search";

export const metadata: Metadata = { title: "Enquiries" };

const SIZE = 30;
const TABS: { key: string; label: string; filter: Filter<EnquiryDoc> }[] = [{ key: "", label: "All", filter: {} }, ...ENQUIRY_STATUSES.map((s) => ({ key: s.key, label: s.label, filter: { status: s.key } }))];

export const instant = false;

export default async function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  const user = await requireUser("enquiries");
  const params = await searchParams;
  const { enquiries } = await collections();
  const q = param(params.q);
  const phone = phoneMatch(q);
  const base: Filter<EnquiryDoc> = q ? { $or: [{ name: contains(q) }, { email: contains(q) }, { message: contains(q) }, { "product.name": contains(q) }, ...(phone ? [{ phone }] : [])] } : {};
  const tab = TABS.find((t) => t.key === param(params.status)) ?? TABS[0];
  const openId = param(params.open);
  const counting = countTabs(enquiries, base, TABS);
  const [{ rows: docs, total, page, pages }, counts, opened] = await Promise.all([
    readPage(
      params.page,
      SIZE,
      counting.then((n) => n[TABS.indexOf(tab)]),
      (skip) =>
        enquiries
          .find({ $and: [base, tab.filter] })
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(SIZE)
          .toArray(),
    ),
    counting,
    openId ? enquiries.findOne({ _id: openId }) : null,
  ]);
  /* A link from the activity log can point at a message that isn't on this page. */
  const linked = docs.some((d) => d._id === openId) ? null : opened;
  const toRow = ({ _id, ...e }: EnquiryDoc): EnquiryRow => ({ id: _id, ...e });

  return (
    <Page>
      <PageHead title="Enquiries" detail="Messages sent from the contact page and product pages" />
      <Card className="overflow-hidden">
        <div className="grid gap-3 p-4 sm:px-5">
          <SearchFilter placeholder="Name, phone or message" />
          <TabFilter name="status" tabs={TABS.map((t, i) => ({ key: t.key, label: t.label, count: counts[i] }))} />
        </div>
        {docs.length || linked ? (
          <EnquiryList rows={[...(linked ? [linked] : []), ...docs].map(toRow)} startOpen={openId} canOrder={can(user, "orders")} />
        ) : (
          <Empty icon={MessageCircle} title={q || tab.key ? "No messages here" : "No messages yet"} detail={q || tab.key ? "Try a different search or filter." : "When someone writes to you from the website, it shows here."} />
        )}
        <Pager page={page} pages={pages} total={total} noun="messages" />
      </Card>
    </Page>
  );
}
