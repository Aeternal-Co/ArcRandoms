import { assertScriptEnvironment } from './env';
import { closePool, transaction } from '../src/lib/server/db';
import { formatDatabaseError } from '../src/lib/server/db-errors';
import { AttachmentCatalogMissing, seedAttachmentCompatibility } from '../src/lib/server/seed';
async function main() {
  assertScriptEnvironment();
  const result = await transaction(seedAttachmentCompatibility);
  console.log(
    `Updated attachment compatibility for ${result.weapons} weapons and ${result.attachments} modifications (${result.rules} rules). Item values, source timestamps, kit policies and account data were preserved.`,
  );
}
main()
  .catch((error) => {
    console.error(
      error instanceof AttachmentCatalogMissing
        ? error.message
        : formatDatabaseError(error, 'Seed'),
    );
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
