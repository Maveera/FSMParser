import { validateParser } from '@/lib/engine/validate.js';
import { getPack } from '@/lib/knowledge/pack.js';
import { getCatalog } from '@/lib/catalog.js';
import { json, fail, readJson, handle } from '@/lib/http.js';
export const dynamic = 'force-dynamic';
export const POST = handle(async (req) => {
  const { xml, version, customAttributes } = await readJson(req);
  if (!xml) return fail('No XML supplied.');
  const { pack } = getPack(version);
  const v = validateParser(xml, { pack, catalog: getCatalog(version), customAttributes: customAttributes || [] });
  const s = { errors: v.issues.filter((i) => i.level === 'error').length, warnings: v.issues.filter((i) => i.level === 'warning').length, info: v.issues.filter((i) => i.level === 'info').length };
  return json({ issues: v.issues, simulation: v.simulation || [], summary: s });
});
