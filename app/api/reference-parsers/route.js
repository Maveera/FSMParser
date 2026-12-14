import { listReferenceParsers, addReferenceParser, deleteReferenceParser } from '@/lib/db.js';
import { parseParserXml } from '@/lib/engine/validate.js';
import { json, fail, readJson, handle } from '@/lib/http.js';
export const dynamic = 'force-dynamic';
export const GET = handle(async () => json({ items: listReferenceParsers() }));
export const POST = handle(async (req) => {
  const { name, xml } = await readJson(req);
  if (!xml || xml.length > 300000) return fail('Paste parser XML (max 300 KB).');
  const p = parseParserXml(xml);
  if (!p.ok) return fail(`Not valid parser XML: ${p.error.msg}`);
  return json({ id: addReferenceParser(String(name || p.name || 'Reference parser').slice(0, 120), xml) });
});
export const DELETE = handle(async (req) => {
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return fail('id required');
  deleteReferenceParser(id);
  return json({ ok: true });
});
