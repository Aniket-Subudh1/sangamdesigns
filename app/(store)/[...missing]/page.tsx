import { notFound } from "next/navigation";

export const instant = false;

/** Unknown addresses get the shop's own "page not found", with header and footer. */
export default function MissingPage() {
  notFound();
}
