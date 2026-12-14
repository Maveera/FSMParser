import { aiConfig } from '@/lib/ai.js';
import { getSetting, setSetting } from '@/lib/db.js';
import { json, fail, readJson, handle, requireAdmin } from '@/lib/http.js';
export const dynamic = 'force-dynamic';
export const GET = handle(async () => {
  const c = aiConfig();
  return json({
    aiConfigured: c.configured,
    model: c.model,
    temperature: c.temperature,
    baseUrlHost: new URL(c.baseUrl).host,
    defaultVersion: getSetting('defaultVersion', '7.4'),
    adminTokenRequired: !!process.env.ADMIN_TOKEN,
  });
});
export const POST = handle(async (req) => {
  if (!requireAdmin(req)) return fail('Admin token required to change settings.', 403, 'FORBIDDEN');
  const b = await readJson(req);
  if (b.model !== undefined) {
    if (!/^[\w.\-:/]{2,80}$/.test(b.model)) return fail('Invalid model name.');
    setSetting('model', b.model);
  }
  if (b.temperature !== undefined) {
    const t = Number(b.temperature);
    if (!(t >= 0 && t <= 1)) return fail('Temperature must be between 0 and 1.');
    setSetting('temperature', t);
  }
  if (b.defaultVersion !== undefined) setSetting('defaultVersion', String(b.defaultVersion).slice(0, 10));
  return json({ ok: true });
});
