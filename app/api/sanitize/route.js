import { sanitizeLogs } from '@/lib/engine/sanitize.js';
import { json, fail, readJson, handle } from '@/lib/http.js';
export const dynamic = 'force-dynamic';
export const POST = handle(async (req) => {
  const { text, options } = await readJson(req);
  if (!text || !String(text).trim()) return fail('Paste or upload at least one log sample.');
  if (String(text).length > 500000)
    return fail('Log input is too large (max 500 KB). Use fewer, representative samples.', 413);
  return json(sanitizeLogs(text, options || {}));
});
