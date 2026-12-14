import { getParser, deleteParser } from '@/lib/db.js';
import { json, fail, handle } from '@/lib/http.js';
export const dynamic = 'force-dynamic';
export const GET = handle(async (req, { params }) => {
  const p = getParser(params.id);
  return p ? json(p) : fail('Not found', 404);
});
export const DELETE = handle(async (req, { params }) => {
  deleteParser(params.id);
  return json({ ok: true });
});
