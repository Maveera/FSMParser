// Browser storage (localStorage). Everything stays in the user's own browser; nothing is
// sent to any server. Same function names as the old SQLite layer so the engine code is unchanged.

const PREFIX = 'parser-studio:';
const KEYS = {
  parsers: 'parsers',
  attributes: 'attributes',
  references: 'reference-parsers',
  settings: 'settings',
};

function read(key, fallback) {
  try {
    const raw = globalThis.localStorage?.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    globalThis.localStorage?.setItem(PREFIX + key, JSON.stringify(value));
  } catch (e) {
    if (e?.name === 'QuotaExceededError') {
      throw new Error('Browser storage is full. Delete old drafts in Parser History and try again.');
    }
    throw e;
  }
}

export const newId = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

// ---------------- settings ----------------
export function getSetting(key, fallback = null) {
  const all = read(KEYS.settings, {});
  return key in all ? all[key] : fallback;
}

export function setSetting(key, value) {
  const all = read(KEYS.settings, {});
  if (value === null || value === undefined || value === '') delete all[key];
  else all[key] = value;
  write(KEYS.settings, all);
}

// ---------------- parser history ----------------
export function listParsers() {
  return read(KEYS.parsers, [])
    .map(({ id, name, vendor, model, fsm_version, engine, created_at, updated_at, validation }) => ({
      id,
      name,
      vendor,
      model,
      fsm_version,
      engine,
      created_at,
      updated_at,
      errors: validation?.errors ?? 0,
      warnings: validation?.warnings ?? 0,
    }))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export function getParser(id) {
  return read(KEYS.parsers, []).find((p) => p.id === id) || null;
}

export function saveParser(p) {
  const items = read(KEYS.parsers, []);
  const existing = p.id && items.find((x) => x.id === p.id);
  const id = existing ? p.id : newId();
  const row = {
    id,
    name: p.name,
    vendor: p.vendor,
    model: p.model,
    fsm_version: p.fsmVersion,
    pack_version: p.packVersion,
    engine: p.engine,
    sample: p.sample,
    xml: p.xml,
    mappings: p.mappings || [],
    analysis: p.analysis || null,
    validation: p.validation || null,
    output: p.output || null,
    created_at: existing?.created_at || now(),
    updated_at: now(),
  };
  write(KEYS.parsers, existing ? items.map((x) => (x.id === id ? row : x)) : [...items, row]);
  return id;
}

export function deleteParser(id) {
  write(
    KEYS.parsers,
    read(KEYS.parsers, []).filter((p) => p.id !== id),
  );
}

export function deleteAllParsers() {
  write(KEYS.parsers, []);
}

// ---------------- imported attribute catalog ----------------
export function listImportedAttributes() {
  return read(KEYS.attributes, []);
}

export function replaceImportedAttributes(rows) {
  const importedAt = now();
  const byName = new Map(
    rows.map((r) => [
      r.name,
      {
        name: r.name,
        display: r.display || r.name,
        type: r.type || 'string',
        source: 'imported',
        imported_at: importedAt,
      },
    ]),
  );
  write(
    KEYS.attributes,
    [...byName.values()].sort((a, b) => a.name.localeCompare(b.name)),
  );
}

// ---------------- reference parsers ----------------
export function listReferenceParsers() {
  return read(KEYS.references, []).map(({ id, name, created_at, xml }) => ({
    id,
    name,
    created_at,
    size: xml.length,
  }));
}

export function getReferenceParsersFull() {
  return read(KEYS.references, []).map(({ name, xml }) => ({ name, xml }));
}

export function addReferenceParser(name, xml) {
  const id = newId();
  write(KEYS.references, [{ id, name, xml, created_at: now() }, ...read(KEYS.references, [])]);
  return id;
}

export function deleteReferenceParser(id) {
  write(
    KEYS.references,
    read(KEYS.references, []).filter((r) => r.id !== id),
  );
}
