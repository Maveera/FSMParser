import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

let db;
export function getDb() {
  if (db) return db;
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'parser-studio.db');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS parsers (
      id TEXT PRIMARY KEY, name TEXT, vendor TEXT, model TEXT, fsm_version TEXT, pack_version TEXT,
      engine TEXT, created_at TEXT, updated_at TEXT, sample TEXT, xml TEXT,
      mappings TEXT, analysis TEXT, validation TEXT, output TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS attributes (
      name TEXT PRIMARY KEY, display TEXT, type TEXT, source TEXT, imported_at TEXT
    );
    CREATE TABLE IF NOT EXISTS reference_parsers (
      id TEXT PRIMARY KEY, name TEXT, xml TEXT, created_at TEXT
    );
  `);
  return db;
}

export const newId = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

export function getSetting(key, fallback = null) {
  const r = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return r ? JSON.parse(r.value) : fallback;
}
export function setSetting(key, value) {
  getDb()
    .prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    )
    .run(key, JSON.stringify(value));
}

const J = (s, d = null) => {
  try {
    return s ? JSON.parse(s) : d;
  } catch {
    return d;
  }
};

export function listParsers() {
  return getDb()
    .prepare(
      'SELECT id, name, vendor, model, fsm_version, engine, created_at, updated_at, validation FROM parsers ORDER BY updated_at DESC',
    )
    .all()
    .map((r) => {
      const v = J(r.validation, {});
      return { ...r, validation: undefined, errors: v.errors ?? 0, warnings: v.warnings ?? 0 };
    });
}
export function getParser(id) {
  const r = getDb().prepare('SELECT * FROM parsers WHERE id = ?').get(id);
  if (!r) return null;
  return {
    ...r,
    mappings: J(r.mappings, []),
    analysis: J(r.analysis),
    validation: J(r.validation),
    output: J(r.output),
  };
}
export function saveParser(p) {
  const id = p.id || newId();
  const exists = p.id && getDb().prepare('SELECT 1 FROM parsers WHERE id = ?').get(p.id);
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
    mappings: JSON.stringify(p.mappings || []),
    analysis: JSON.stringify(p.analysis || null),
    validation: JSON.stringify(p.validation || null),
    output: JSON.stringify(p.output || null),
    updated_at: now(),
  };
  if (exists) {
    getDb()
      .prepare(
        `UPDATE parsers SET name=@name, vendor=@vendor, model=@model, fsm_version=@fsm_version, pack_version=@pack_version, engine=@engine,
      sample=@sample, xml=@xml, mappings=@mappings, analysis=@analysis, validation=@validation, output=@output, updated_at=@updated_at WHERE id=@id`,
      )
      .run(row);
  } else {
    getDb()
      .prepare(
        `INSERT INTO parsers (id, name, vendor, model, fsm_version, pack_version, engine, created_at, updated_at, sample, xml, mappings, analysis, validation, output)
      VALUES (@id, @name, @vendor, @model, @fsm_version, @pack_version, @engine, @updated_at, @updated_at, @sample, @xml, @mappings, @analysis, @validation, @output)`,
      )
      .run(row);
  }
  return id;
}
export function deleteParser(id) {
  getDb().prepare('DELETE FROM parsers WHERE id = ?').run(id);
}
export function deleteAllParsers() {
  getDb().prepare('DELETE FROM parsers').run();
}

export function listImportedAttributes() {
  return getDb().prepare('SELECT * FROM attributes ORDER BY name').all();
}
export function replaceImportedAttributes(rows) {
  const d = getDb();
  const tx = d.transaction((items) => {
    d.prepare('DELETE FROM attributes').run();
    const ins = d.prepare(
      'INSERT OR REPLACE INTO attributes (name, display, type, source, imported_at) VALUES (?, ?, ?, ?, ?)',
    );
    for (const r of items) ins.run(r.name, r.display || r.name, r.type || 'string', 'imported', now());
  });
  tx(rows);
}

export function listReferenceParsers() {
  return getDb()
    .prepare(
      'SELECT id, name, created_at, length(xml) AS size FROM reference_parsers ORDER BY created_at DESC',
    )
    .all();
}
export function getReferenceParsersFull() {
  return getDb().prepare('SELECT name, xml FROM reference_parsers ORDER BY created_at DESC').all();
}
export function addReferenceParser(name, xml) {
  const id = newId();
  getDb()
    .prepare('INSERT INTO reference_parsers (id, name, xml, created_at) VALUES (?, ?, ?, ?)')
    .run(id, name, xml, now());
  return id;
}
export function deleteReferenceParser(id) {
  getDb().prepare('DELETE FROM reference_parsers WHERE id = ?').run(id);
}
