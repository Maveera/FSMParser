import { getPack } from './knowledge/pack.js';
import { listImportedAttributes } from './db.js';
import { splitDelimited } from './engine/analyze.js';

// Merged catalog: pack attributes + attributes imported from the user's FortiSIEM export.
// Imported attributes are treated as verified for this installation.
export function getCatalog(version) {
  const { pack } = getPack(version);
  const map = new Map(
    pack.attributes.map((a) => [a.name, { ...a, source: a.verified ? 'official-docs' : 'starter' }]),
  );
  for (const r of listImportedAttributes()) {
    const prev = map.get(r.name);
    map.set(r.name, {
      ...(prev || {}),
      name: r.name,
      display: r.display || prev?.display || r.name,
      type: normType(r.type) || prev?.type || 'string',
      verified: true,
      source: 'imported',
      automatic: prev?.automatic,
      parserSet: prev?.parserSet,
    });
  }
  return [...map.values()];
}

function normType(t) {
  const s = String(t || '')
    .trim()
    .toLowerCase();
  if (!s) return null;
  if (s.includes('ip')) return 'IP';
  if (s.includes('date') || s.includes('time')) return 'DATE';
  if (s.includes('64')) return 'uint64';
  if (s.includes('32')) return 'uint32';
  if (s.includes('16') || s === 'int' || s.includes('integer') || s.includes('uchar')) return 'uint16';
  return 'string';
}

// Accepts a FortiSIEM Event Attributes export (CSV) or a plain list of attribute names.
export function parseAttributeCsv(text) {
  const lines = String(text || '')
    .replace(/\r/g, '')
    .split('\n')
    .filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = (lines[0].match(/\t/g) || []).length > (lines[0].match(/,/g) || []).length ? '\t' : ',';
  const head = splitDelimited(lines[0], sep).cols.map((h) => h.trim().toLowerCase());
  const nameIdx = head.findIndex((h) =>
    /^(name|attribute|attribute name|attributename|event attribute)$/.test(h),
  );
  const typeIdx = head.findIndex((h) => /type/.test(h));
  const dispIdx = head.findIndex((h) => /display/.test(h));
  const rows = [];
  const start = nameIdx >= 0 ? 1 : 0;
  for (const l of lines.slice(start)) {
    const c = splitDelimited(l, sep).cols.map((x) => x.trim());
    const name = c[nameIdx >= 0 ? nameIdx : 0];
    if (!name || !/^[A-Za-z_][\w]*$/.test(name)) continue;
    rows.push({ name, type: typeIdx >= 0 ? c[typeIdx] : '', display: dispIdx >= 0 ? c[dispIdx] : name });
  }
  return rows;
}
