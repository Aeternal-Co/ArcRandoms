import { currentUser } from '@/lib/server/auth';
import { getPool } from '@/lib/server/db';
import { failure, HttpError, json, readJson, verifyOrigin } from '@/lib/server/http';
import { SavedRepository } from '@/lib/server/saved';
import {
  kindSchema,
  recordIdSchema,
  savedUpdateSchema,
  validateCatalogReferences,
} from '@/lib/server/validation';
import { getCatalog } from '@/lib/server/catalog';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) {
  try {
    verifyOrigin(request);
    const user = await currentUser();
    if (!user) throw new HttpError(401, 'Sign in to edit your randomizer rules.');
    const id = recordIdSchema.parse((await context.params).id);
    const body = savedUpdateSchema.parse(await readJson(request));
    if (body.data) {
      try {
        validateCatalogReferences(body.kind, body.data, (await getCatalog()).items);
      } catch (error) {
        throw new HttpError(400, error instanceof Error ? error.message : 'Invalid items.');
      }
    }
    const repository = new SavedRepository(getPool());
    await repository.consumeWriteLimit(user.id);
    const record = await repository.update(user.id, id, body);
    if (!record) throw new HttpError(404, 'Saved entry not found.');
    return json({ record });
  } catch (error) {
    return failure(error);
  }
}
export async function DELETE(request: Request, context: Context) {
  try {
    verifyOrigin(request);
    const user = await currentUser();
    if (!user) throw new HttpError(401, 'Sign in to delete saved randomizers.');
    const id = recordIdSchema.parse((await context.params).id);
    const requestedKind = new URL(request.url).searchParams.get('kind');
    if (requestedKind) kindSchema.parse(requestedKind);
    const repository = new SavedRepository(getPool());
    await repository.consumeWriteLimit(user.id);
    if (!(await repository.delete(user.id, id))) throw new HttpError(404, 'Saved entry not found.');
    return json({ deleted: true });
  } catch (error) {
    return failure(error);
  }
}
