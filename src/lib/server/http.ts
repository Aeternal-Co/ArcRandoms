import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  Vary: 'Cookie',
  'X-Content-Type-Options': 'nosniff',
};
export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: privateHeaders });
}
export function failure(error: unknown) {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  if (error instanceof ZodError)
    return json(
      { error: 'Invalid request. Check the name, item selections, and quantity ranges.' },
      400,
    );
  console.error('Account request failed.');
  return json({ error: 'The account service is unavailable. Please try again.' }, 503);
}

export function verifyOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const expected = new URL(process.env.NEXTAUTH_URL ?? request.url).origin;
  if (!origin || origin !== expected)
    throw new HttpError(403, 'This request must come from Arc Randoms.');
}

export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    throw new HttpError(415, 'Use JSON request data.');
  const maxBytes = 128 * 1024;
  const statedLength = Number(request.headers.get('content-length') ?? 0);
  if (statedLength > maxBytes) throw new HttpError(413, 'This randomizer is too large.');
  if (!request.body) throw new HttpError(400, 'Request data is required.');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw new HttpError(413, 'This randomizer is too large.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new HttpError(400, 'Request data must be valid JSON.');
  }
}
