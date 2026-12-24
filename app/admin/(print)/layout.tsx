import { PrintButton } from "@/components/admin/PrintButton";

/** A plain sheet of paper: always light, and only the document itself is printed. */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin min-h-dvh bg-canvas p-4 sm:p-8 print:bg-white print:p-0" data-theme="light">
      <div className="mx-auto mb-4 flex max-w-[210mm] justify-end print:hidden">
        <PrintButton />
      </div>
      <article className="mx-auto max-w-[210mm] rounded-xl bg-white p-[8mm] text-[13px] text-ink shadow-card sm:p-[14mm] print:max-w-none print:rounded-none print:p-0 print:shadow-none">{children}</article>
    </div>
  );
}
