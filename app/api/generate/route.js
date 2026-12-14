import { runGeneration } from '@/lib/pipeline.js';
import { json, fail, readJson, handle, rateLimit } from '@/lib/http.js';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
export const POST = handle(async (req) => {
  if (!rateLimit(req, 'generate', 15))
    return fail('Too many requests — wait a minute and try again.', 429, 'RATE_LIMIT');
  const body = await readJson(req);
  if (!body.analysis?.layouts || !Array.isArray(body.mappings)) return fail('Run the analysis first.');
  return json(await runGeneration(body));
});
