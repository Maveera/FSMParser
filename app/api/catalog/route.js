import { getCatalog, parseAttributeCsv } from '@/lib/catalog.js';
import { replaceImportedAttributes, listImportedAttributes } from '@/lib/db.js';
import { getPack } from '@/lib/knowledge/pack.js';
import { json, fail, readJson, handle, requireAdmin } from '@/lib/http.js';
export const dynamic = 'force-dynamic';
export const GET = handle(async (req) => {
  const version = new URL(req.url).searchParams.get('version') || '7.4';
  const { pack } = getPack(version);
  return json({
    attributes: getCatalog(version),
    importedCount: listImportedAttributes().length,
    pack: {
      id: pack.id,
      label: pack.label,
      builtAt: pack.builtAt,
      sources: pack.sources,
      functions: pack.functions,
      valueFunctions: pack.valueFunctions,
      patterns: pack.patterns,
    },
  });
});
export const POST = handle(async (req) => {
  if (!requireAdmin(req)) return fail('Admin token required.', 403, 'FORBIDDEN');
  const { csv } = await readJson(req);
  const rows = parseAttributeCsv(csv);
  if (!rows.length)
    return fail(
      'No attribute names found. Use the CSV export from Admin > Device Support > Event Attributes, or one name per line.',
    );
  replaceImportedAttributes(rows);
  return json({ imported: rows.length });
});
export const DELETE = handle(async (req) => {
  if (!requireAdmin(req)) return fail('Admin token required.', 403, 'FORBIDDEN');
  replaceImportedAttributes([]);
  return json({ ok: true });
});
