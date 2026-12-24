import "server-only";
import { revalidateTag, updateTag } from "next/cache";
import { after } from "next/server";

const SETTLE_MS = 2000;

/**
 * Makes a change show on the public site straight away. Call from server actions.
 *
 * A visitor may load a page at the very moment of a save. That page is then built
 * from the old data but stored after the first clear, and would stay for up to an
 * hour. Clearing once more, when such pages have finished, removes it.
 */
export function publish(what: "catalog" | "site") {
  updateTag(what);
  after(async () => {
    await new Promise((done) => setTimeout(done, SETTLE_MS));
    revalidateTag(what, { expire: 0 });
  });
}
