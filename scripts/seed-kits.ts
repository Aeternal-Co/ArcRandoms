import { assertScriptEnvironment } from './env';
import { closePool, transaction } from '../src/lib/server/db';
import { formatDatabaseError } from '../src/lib/server/db-errors';
import { seedKitDefinitions } from '../src/lib/server/seed';

async function main() {
  assertScriptEnvironment();
  await transaction(seedKitDefinitions);
  console.log(
    'Updated the three kit policies and their pools. Catalog items and account data were preserved.',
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
