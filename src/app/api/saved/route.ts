import { currentUser } from '@/lib/server/auth';
import { getPool, transaction } from '@/lib/server/db';
import { failure, HttpError, json, readJson, verifyOrigin } from '@/lib/server/http';
import { SavedRepository } from '@/lib/server/saved';
import { kindSchema, savedCreateSchema, validateCatalogReferences } from '@/lib/server/validation';
import { getCatalog } from '@/lib/server/catalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try {
    const user = await currentUser();
    if (!user) throw new HttpError(401, 'Sign in to view your saved randomizers.');
    const queryKind = new URL(request.url).searchParams.get('kind');
    if (queryKind) kindSchema.parse(queryKind);
    return json({ records: await new SavedRepository(getPool()).list(user.id) });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const user = await currentUser();
    if (!user) throw new HttpError(401, 'Sign in to save your randomizer rules.');
    const body = savedCreateSchema.parse(await readJson(request));
    try {
      validateCatalogReferences(body.kind, body.data, (await getCatalog()).items);
    } catch (error) {
      throw new HttpError(400, error instanceof Error ? error.message : 'Invalid items.');
    }
    const limiter = new SavedRepository(getPool());
    await limiter.consumeWriteLimit(user.id);
    const record = await transaction((client) =>
      new SavedRepository(client).create(user.id, body.name, body.data),
    );
    return json({ record }, 201);
  } catch (error) {
    return failure(error);
  }
}
