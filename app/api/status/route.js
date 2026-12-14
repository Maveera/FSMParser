import { aiConfig } from '@/lib/ai.js';
import { listParsers, listImportedAttributes, listReferenceParsers } from '@/lib/db.js';
import { PACKS } from '@/lib/knowledge/pack.js';
import { json, handle } from '@/lib/http.js';
export const dynamic = 'force-dynamic';
export const GET = handle(async () => {
  const c = aiConfig();
  const items = listParsers();
  return json({
    ai: { configured: c.configured, model: c.model },
    parsers: { total: items.length, clean: items.filter((p) => !p.errors).length, recent: items.slice(0, 6) },
    vendors: Object.entries(
      items.reduce((m, p) => ((m[p.vendor || 'Unknown'] = (m[p.vendor || 'Unknown'] || 0) + 1), m), {}),
    )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8),
    catalog: { imported: listImportedAttributes().length },
    references: listReferenceParsers().length,
    packs: Object.values(PACKS).map((p) => ({ id: p.id, label: p.label, builtAt: p.builtAt })),
  });
});
