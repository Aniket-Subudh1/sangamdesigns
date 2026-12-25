/*
 * Adds the database indexes the site needs. Run it after an update that brings
 * new ones. Records aren't changed, and it is safe to run again.
 *
 *   npm run db:indexes
 */
import { ensureIndexes, getClient } from "@/lib/server/db";

ensureIndexes()
  .then(() => console.log("The database has every index it needs."))
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => (await getClient().catch(() => null))?.close());
