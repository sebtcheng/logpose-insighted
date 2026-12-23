import { isLocalDatabase } from "../db/isLocalDatabase";
import { runMigrations } from "../db/migrate";
import { env } from "../env";

/** Brings the test database to the latest schema before any test file runs. */
export default async function setup(): Promise<void> {
  // Tests migrate and write to the database, so never let them reach a shared one.
  if (!isLocalDatabase(env.DATABASE_URL))
    throw new Error(
      "Refusing to run tests against a non-local database. Set DATABASE_URL to localhost.",
    );
  await runMigrations();
}
