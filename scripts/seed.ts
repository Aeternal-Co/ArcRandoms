import { assertScriptEnvironment } from './env';
import { CATALOG } from '../src/lib/catalog';
import { closePool, transaction } from '../src/lib/server/db';
import { formatDatabaseError } from '../src/lib/server/db-errors';
import { seedDatabase } from '../src/lib/server/seed';

async function main() {
  assertScriptEnvironment();
  await transaction(seedDatabase);
  console.log(
    `Seeded ${CATALOG.length} curated items and three kit definitions. No accounts were created.`,
  );
}
main()
  .catch((error) => {
    console.error(formatDatabaseError(error, 'Seed'));
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await closePool();
    } catch (error) {
      console.error(formatDatabaseError(error, 'Seed'));
      process.exitCode = 1;
    }
  });
