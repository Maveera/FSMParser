// In-browser API. The app is a static site (GitHub Pages), so the "endpoints" the pages call
// are handled here, in the user's browser, instead of by a server. Each handler returns the
// same JSON shape the old server routes did and throws an Error with a user-facing message.
import { runAnalysis, runGeneration } from './pipeline.js';
import { sanitizeLogs } from './engine/sanitize.js';
import { validateParser, summarizeIssues, parseParserXml } from './engine/validate.js';
import { getPack, PACKS } from './knowledge/pack.js';
import { getCatalog, parseAttributeCsv } from './catalog.js';
import { aiConfig, DEFAULT_BASE_URL } from './ai.js';
import * as db from './db.js';

const MAX_LOG_CHARS = 500_000;
const MAX_REFERENCE_CHARS = 300_000;

const fail = (message) => {
  throw new Error(message);
};

function settings() {
  const c = aiConfig();
  return {
    aiConfigured: c.configured,
    model: c.model,
    temperature: c.temperature,
    baseUrl: c.baseUrl,
    baseUrlHost: new URL(c.baseUrl).host,
    defaultVersion: db.getSetting('defaultVersion', '7.4'),
  };
}

function saveSettings(b) {
  if (b.model !== undefined) {
    if (!/^[\w.\-:/]{2,80}$/.test(b.model)) fail('Invalid model name.');
    db.setSetting('model', b.model);
  }
  if (b.temperature !== undefined) {
    const t = Number(b.temperature);
    if (!(t >= 0 && t <= 1)) fail('Temperature must be between 0 and 1.');
    db.setSetting('temperature', t);
  }
  if (b.defaultVersion !== undefined) db.setSetting('defaultVersion', String(b.defaultVersion).slice(0, 10));
  if (b.baseUrl !== undefined) {
    const url = String(b.baseUrl || DEFAULT_BASE_URL).trim();
    if (!/^https:\/\/[^\s]+$/.test(url)) fail('The API endpoint must be an https:// URL.');
    db.setSetting('baseUrl', url === DEFAULT_BASE_URL ? null : url);
  }
  if (b.apiKey !== undefined) db.setSetting('apiKey', String(b.apiKey).trim());
  return { ok: true };
}

function status() {
  const c = aiConfig();
  const items = db.listParsers();
  const vendorCounts = {};
  for (const p of items) vendorCounts[p.vendor || 'Unknown'] = (vendorCounts[p.vendor || 'Unknown'] || 0) + 1;
  return {
    ai: { configured: c.configured, model: c.model },
    parsers: { total: items.length, clean: items.filter((p) => !p.errors).length, recent: items.slice(0, 6) },
    vendors: Object.entries(vendorCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8),
    catalog: { imported: db.listImportedAttributes().length },
    references: db.listReferenceParsers().length,
    packs: Object.values(PACKS).map((p) => ({ id: p.id, label: p.label, builtAt: p.builtAt })),
  };
}

function catalog(version) {
  const { pack } = getPack(version);
  return {
    attributes: getCatalog(version),
    importedCount: db.listImportedAttributes().length,
    pack: {
      id: pack.id,
      label: pack.label,
      builtAt: pack.builtAt,
      sources: pack.sources,
      functions: pack.functions,
      valueFunctions: pack.valueFunctions,
      patterns: pack.patterns,
    },
  };
}

function importCatalog({ csv }) {
  const rows = parseAttributeCsv(csv);
  if (!rows.length) {
    fail(
      'No attribute names found. Use the CSV export from Admin > Device Support > Event Attributes, or one name per line.',
    );
  }
  db.replaceImportedAttributes(rows);
  return { imported: rows.length };
}

function sanitize({ text, options }) {
  if (!text || !String(text).trim()) fail('Paste or upload at least one log sample.');
  if (String(text).length > MAX_LOG_CHARS) {
    fail('Log input is too large (max 500 KB). Use fewer, representative samples.');
  }
  return sanitizeLogs(text, options || {});
}

async function analyze({ text, version, device, engine, sanitizeOptions }) {
  if (!text || !String(text).trim()) fail('No log text supplied.');
  // Always sanitize again before analysis, even if the preview step already did.
  const clean = sanitizeLogs(text, sanitizeOptions || {}).sanitized;
  return runAnalysis({ text: clean, version, device, engine });
}

async function generate(body) {
  if (!body.analysis?.layouts || !Array.isArray(body.mappings)) fail('Run the analysis first.');
  return runGeneration(body);
}

function validate({ xml, version, customAttributes }) {
  if (!xml) fail('No XML supplied.');
  const { pack } = getPack(version);
  const v = validateParser(xml, {
    pack,
    catalog: getCatalog(version),
    customAttributes: customAttributes || [],
  });
  return { issues: v.issues, simulation: v.simulation || [], summary: summarizeIssues(v.issues) };
}

function saveHistory(p) {
  if (!p.xml) fail('Nothing to save.');
  // Never store unsanitized samples.
  const record = { ...p, sample: sanitizeLogs(p.sample || '').sanitized };
  if (p.analysis) {
    record.analysis = {
      ...p.analysis,
      events: (p.analysis.events || []).map((e) => sanitizeLogs(e).sanitized),
    };
  }
  return { id: db.saveParser(record) };
}

function getHistoryItem(id) {
  const p = db.getParser(id);
  if (!p) fail('Not found');
  return p;
}

function addReference({ name, xml }) {
  if (!xml || xml.length > MAX_REFERENCE_CHARS) fail('Paste parser XML (max 300 KB).');
  const p = parseParserXml(xml);
  if (!p.ok) fail(`Not valid parser XML: ${p.error.msg}`);
  return { id: db.addReferenceParser(String(name || p.name || 'Reference parser').slice(0, 120), xml) };
}

const ok = () => ({ ok: true });

// "METHOD /path" -> handler(body, query, pathParam)
const ROUTES = {
  'GET /api/status': () => status(),
  'GET /api/settings': () => settings(),
  'POST /api/settings': (body) => saveSettings(body),
  'GET /api/catalog': (_, q) => catalog(q.get('version') || '7.4'),
  'POST /api/catalog': (body) => importCatalog(body),
  'DELETE /api/catalog': () => (db.replaceImportedAttributes([]), ok()),
  'POST /api/sanitize': (body) => sanitize(body),
  'POST /api/analyze': (body) => analyze(body),
  'POST /api/generate': (body) => generate(body),
  'POST /api/validate': (body) => validate(body),
  'GET /api/history': () => ({ items: db.listParsers() }),
  'POST /api/history': (body) => saveHistory(body),
  'DELETE /api/history': () => (db.deleteAllParsers(), ok()),
  'GET /api/history/:id': (_, __, id) => getHistoryItem(id),
  'DELETE /api/history/:id': (_, __, id) => (db.deleteParser(id), ok()),
  'GET /api/reference-parsers': () => ({ items: db.listReferenceParsers() }),
  'POST /api/reference-parsers': (body) => addReference(body),
  'DELETE /api/reference-parsers': (_, q) => {
    if (!q.get('id')) fail('id required');
    db.deleteReferenceParser(q.get('id'));
    return ok();
  },
};

export async function handleRequest(url, { method = 'GET', body } = {}) {
  const { pathname, searchParams } = new URL(url, 'http://local');
  const data = typeof body === 'string' ? JSON.parse(body || '{}') : body || {};
  const m = pathname.match(/^(\/api\/history)\/([^/]+)$/);
  const handler = m ? ROUTES[`${method} ${m[1]}/:id`] : ROUTES[`${method} ${pathname}`];
  if (!handler) fail(`Unknown request: ${method} ${pathname}`);
  return handler(data, searchParams, m && decodeURIComponent(m[2]));
}
