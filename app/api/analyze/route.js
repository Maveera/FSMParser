import { runAnalysis } from '@/lib/pipeline.js';
import { sanitizeLogs } from '@/lib/engine/sanitize.js';
import { json, fail, readJson, handle, rateLimit } from '@/lib/http.js';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
export const POST = handle(async (req) => {
  if (!rateLimit(req, 'analyze', 20))
    return fail('Too many requests — wait a minute and try again.', 429, 'RATE_LIMIT');
  const { text, version, device, engine, sanitizeOptions } = await readJson(req);
  if (!text || !String(text).trim()) return fail('No log text supplied.');
  // Always sanitize server-side again, even if the client already did.
  const clean = sanitizeLogs(text, sanitizeOptions || {}).sanitized;
  return json(await runAnalysis({ text: clean, version, device, engine }));
});
