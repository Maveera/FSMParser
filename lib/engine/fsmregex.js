// Converts FortiSIEM parser regex syntax into an approximate JavaScript RegExp for local checks.
//   <name:pattern>  -> named capture using the pattern body
//   <:pattern>      -> non-capturing pattern
// FortiSIEM compiles parsers to C++; its regex engine may differ. Results are approximate.

export function buildPatternTable(pack, localPatterns = {}) {
  const t = {};
  for (const p of pack.patterns) t[p.name] = p.js;
  for (const [k, v] of Object.entries(localPatterns)) t[k] = v;
  return t;
}

const TOKEN = /<([A-Za-z_][\w]*)?:([A-Za-z_]\w*)>/g;

export function listPatternRefs(fsmRegex) {
  const refs = [];
  let m;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(fsmRegex))) refs.push({ target: m[1] || null, pattern: m[2] });
  return refs;
}

export function toJsRegex(fsmRegex, table, depth = 0) {
  const names = [];
  const missing = [];
  let gi = 0;
  const src = fsmRegex.replace(TOKEN, (m, target, pat) => {
    let body = table[pat];
    if (body === undefined) {
      missing.push(pat);
      body = '[\\s\\S]*?';
    }
    // nested references inside local patterns
    if (depth < 3 && /<[A-Za-z_]?\w*:\w+>/.test(body))
      body = toJsRegex(body, table, depth + 1).source.replace(/\(\?<g\d+>/g, '(?:');
    if (!target) return `(?:${body})`;
    const g = `g${gi++}`;
    names.push({ g, target });
    return `(?<${g}>${body})`;
  });
  let re = null;
  let error = null;
  try {
    re = new RegExp(src, 's');
  } catch (e) {
    error = e.message;
  }
  return { re, source: src, names, missing, error };
}

export function execFsm(fsmRegex, table, input) {
  const { re, names, error, missing } = toJsRegex(fsmRegex, table);
  if (!re) return { matched: false, error, missing, values: {} };
  const m = re.exec(input || '');
  if (!m) return { matched: false, values: {}, missing };
  const values = {};
  for (const { g, target } of names) if (m.groups[g] !== undefined) values[target] = m.groups[g];
  return { matched: true, values, missing };
}

export function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\<>\/]/g, (c) => (c === '/' ? '/' : '\\' + c));
}
