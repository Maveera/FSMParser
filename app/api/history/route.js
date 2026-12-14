import { listParsers, saveParser, deleteAllParsers } from '@/lib/db.js';
import { sanitizeLogs } from '@/lib/engine/sanitize.js';
import { json, fail, readJson, handle } from '@/lib/http.js';
export const dynamic = 'force-dynamic';
export const GET = handle(async () => json({ items: listParsers() }));
export const POST = handle(async (req) => {
  const p = await readJson(req);
  if (!p.xml) return fail('Nothing to save.');
  p.sample = sanitizeLogs(p.sample || '').sanitized; // never store unsanitized samples
  if (p.analysis) {
    p.analysis = { ...p.analysis, events: (p.analysis.events || []).map((e) => sanitizeLogs(e).sanitized) };
  }
  return json({ id: saveParser(p) });
});
export const DELETE = handle(async () => {
  deleteAllParsers();
  return json({ ok: true });
});
