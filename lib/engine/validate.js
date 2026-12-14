// Automatic (non-AI) parser checks + approximate local simulation.
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { buildPatternTable, toJsRegex, listPatternRefs, execFsm } from './fsmregex.js';
import { scanKV, splitDelimited } from './analyze.js';

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '',
  cdataPropName: '#cdata',
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: true,
});

const tagOf = (node) => Object.keys(node).find((k) => k !== ':@');
const attrsOf = (node) => node[':@'] || {};
const kids = (node) => {
  const t = tagOf(node);
  return Array.isArray(node[t]) ? node[t] : [];
};
function textOf(node) {
  const t = tagOf(node);
  if (t === '#text') return node['#text'];
  if (t === '#cdata') return node['#cdata'].map((c) => c['#text'] ?? '').join('');
  return kids(node).map(textOf).join('');
}
const findChild = (list, name) => list.find((n) => tagOf(n) === name);
const elementKids = (node) =>
  kids(node).filter((n) => {
    const t = tagOf(n);
    return t && !t.startsWith('#') && t !== '?xml';
  });

function lineOf(xml, needle) {
  const i = needle ? xml.indexOf(needle) : -1;
  return i < 0 ? null : xml.slice(0, i).split('\n').length;
}

export function parseParserXml(xml) {
  const v = XMLValidator.validate(xml);
  if (v !== true) return { ok: false, error: v.err };
  const doc = parser.parse(xml);
  const root = doc.find((n) => tagOf(n) === 'eventParser');
  if (!root) return { ok: false, error: { msg: 'Root element <eventParser> not found', line: 1 } };
  const children = elementKids(root);
  const get = (n) => findChild(children, n);
  const localPatterns = {};
  const pd = get('patternDefinitions');
  if (pd)
    elementKids(pd).forEach((p) => {
      if (tagOf(p) === 'pattern') localPatterns[attrsOf(p).name] = textOf(p);
    });
  const tests = get('testEvents')
    ? elementKids(get('testEvents'))
        .map((t) => textOf(t))
        .filter((s) => s.trim())
    : [];
  const dt = get('deviceType');
  const deviceType = dt ? Object.fromEntries(elementKids(dt).map((n) => [tagOf(n), textOf(n).trim()])) : null;
  return {
    ok: true,
    root,
    name: attrsOf(root).name,
    children,
    deviceType,
    localPatterns,
    tests,
    recognizer: get('eventFormatRecognizer') ? textOf(get('eventFormatRecognizer')).trim() : null,
    instructions: get('parsingInstructions') || null,
    sections: children.map(tagOf),
  };
}

export function summarizeIssues(issues) {
  const count = (level) => issues.filter((i) => i.level === level).length;
  return { errors: count('error'), warnings: count('warning'), info: count('info') };
}

export function validateParser(xml, { pack, catalog = [], customAttributes = [] }) {
  const issues = [];
  const add = (level, code, message, needle) =>
    issues.push({ level, code, message, line: lineOf(xml, needle), source: 'automatic' });
  const p = parseParserXml(xml);
  if (!p.ok) {
    add('error', 'XML_SYNTAX', `XML is not well-formed: ${p.error.msg}`, null);
    issues[0].line = p.error.line || null;
    return { issues, parsed: null };
  }

  // required sections
  if (!p.deviceType?.Vendor || !p.deviceType?.Model)
    add('error', 'DEVICE_TYPE', '<deviceType> must contain <Vendor> and <Model>.', '<deviceType');
  if (!p.recognizer)
    add('error', 'NO_RECOGNIZER', '<eventFormatRecognizer> is missing or empty.', '<eventFormatRecognizer');
  if (!p.instructions) add('error', 'NO_INSTRUCTIONS', '<parsingInstructions> is missing.', null);
  if (!p.tests.length)
    add(
      'warning',
      'NO_TEST_EVENTS',
      '<testEvents> is empty — FortiSIEM Test needs sample events.',
      '<testEvents',
    );
  if (!p.name) add('warning', 'NO_NAME', '<eventParser> has no name attribute.', '<eventParser');
  if (
    !/<!\[CDATA\[/.test(
      xml.slice(xml.indexOf('<eventFormatRecognizer'), xml.indexOf('</eventFormatRecognizer>') + 1),
    )
  )
    add('warning', 'RECOGNIZER_CDATA', 'Put the recognizer regex inside CDATA.', '<eventFormatRecognizer');

  const fnMap = new Map(pack.functions.map((f) => [f.name, f]));
  const valFnMap = new Map(pack.valueFunctions.map((f) => [f.name, f]));
  const catMap = new Map(catalog.map((a) => [a.name, a]));
  const customSet = new Set(customAttributes.map((c) => c.name));
  const table = buildPatternTable(pack, p.localPatterns);
  const seenUnverified = new Set();
  const unverifiedAttrs = new Set();
  const usedCustoms = new Set();
  const unverifiedPats = new Set();

  const checkAttr = (name, ctxNeedle) => {
    if (!name || name.startsWith('_')) return;
    const c = catMap.get(name);
    if (c?.automatic)
      add(
        'warning',
        'AUTO_ATTR',
        `"${name}" is set automatically by FortiSIEM (Base Event Data Model). Overriding it needs a clear reason.`,
        ctxNeedle,
      );
    else if (c && c.verified) return;
    else if (c && !c.verified) unverifiedAttrs.add(name);
    else if (customSet.has(name)) usedCustoms.add(name);
    else
      add(
        'error',
        'UNKNOWN_ATTR',
        `"${name}" is not in the attribute catalog and not declared as a custom attribute.`,
        ctxNeedle,
      );
  };

  const checkRegex = (rx, where) => {
    for (const ref of listPatternRefs(rx)) {
      if (table[ref.pattern] === undefined)
        add(
          'error',
          'UNKNOWN_PATTERN',
          `Pattern "${ref.pattern}" (${where}) is neither a built-in pattern nor defined in <patternDefinitions>.`,
          ref.pattern,
        );
      else if (ref.pattern.startsWith('gPat')) {
        const gp = pack.patterns.find((x) => x.name === ref.pattern);
        if (gp && !gp.verified) unverifiedPats.add(ref.pattern);
      }
      if (ref.target) checkAttr(ref.target, `<${ref.target}:`);
    }
    const r = toJsRegex(rx, table);
    if (r.error)
      add(
        'warning',
        'REGEX_COMPILE',
        `Regex in ${where} does not compile in the local checker: ${r.error}. FortiSIEM's engine may differ — confirm with Test.`,
        rx.slice(0, 30),
      );
    if (/\(\?[=!<]/.test(rx.replace(/\(\?<\w+>/g, '')))
      add(
        'info',
        'REGEX_LOOKAROUND',
        `Regex in ${where} uses lookahead/lookbehind — confirm FortiSIEM supports it with Test.`,
        rx.slice(0, 30),
      );
  };

  Object.entries(p.localPatterns).forEach(([n, v]) => {
    if (!v) add('error', 'EMPTY_PATTERN', `Local pattern ${n} is empty.`, `name="${n}"`);
  });
  if (p.recognizer) {
    checkRegex(p.recognizer, 'eventFormatRecognizer');
    const literal = p.recognizer.replace(/\\[a-zA-Z]|[\\.*+?^${}()|[\]]|<[^>]*>/g, '');
    if (literal.length < 5)
      add(
        'warning',
        'WEAK_RECOGNIZER',
        'Recognizer has very little fixed text and may catch logs from other devices. Parser order matters: first match wins.',
        '<eventFormatRecognizer',
      );
  }

  // walk instructions
  const setCounts = new Map();
  const walk = (list, path) => {
    const localSets = new Map();
    for (const n of list) {
      const t = tagOf(n);
      if (!t || t.startsWith('#')) continue;
      const a = attrsOf(n);
      const f = fnMap.get(t);
      if (!f && !['pattern', 'testEvent'].includes(t))
        add(
          'error',
          'UNSUPPORTED_FUNCTION',
          `<${t}> is not a known parser element/function for ${pack.label}.`,
          `<${t}`,
        );
      else if (f && !f.verified && !seenUnverified.has(t)) {
        seenUnverified.add(t);
        add(
          'warning',
          'FUNCTION_VERIFY',
          `<${t}> is not yet confirmed in official docs for ${pack.label} — verify syntax in Built-in Functions.`,
          `<${t}`,
        );
      }
      if (a.attr) checkAttr(a.attr, `attr="${a.attr}"`);
      if (t === 'regex') checkRegex(textOf(n), path || 'parsingInstructions');
      if (t === 'setEventAttribute') {
        const val = textOf(n).trim();
        const fm = val.match(/^(\w+)\s*\(/);
        if (fm) {
          const vf = valFnMap.get(fm[1]);
          if (!vf)
            add(
              'error',
              'UNKNOWN_VALUE_FUNCTION',
              `Function ${fm[1]}() is not in the knowledge pack.`,
              fm[1] + '(',
            );
          else if (!vf.verified && !seenUnverified.has(fm[1])) {
            seenUnverified.add(fm[1]);
            add(
              'warning',
              'FUNCTION_VERIFY',
              `${fm[1]}() is not yet confirmed in official docs — verify syntax and argument order.`,
              fm[1] + '(',
            );
          }
        }
        if (!val)
          add('error', 'EMPTY_SET', `setEventAttribute for "${a.attr}" has no value.`, `attr="${a.attr}"`);
        localSets.set(a.attr, (localSets.get(a.attr) || 0) + 1);
        setCounts.set(a.attr, (setCounts.get(a.attr) || 0) + 1);
      }
      if (t === 'when' && !a.test) add('error', 'WHEN_TEST', '<when> requires a test attribute.', '<when');
      if (['collectFieldsByRegex', 'collectAndSetAttrByRegex'].includes(t) && !findChild(kids(n), 'regex'))
        add('error', 'NO_REGEX', `<${t}> has no <regex> child.`, `<${t}`);
      if (t.startsWith('collect') && !a.src)
        add('error', 'NO_SRC', `<${t}> needs a src attribute (for example src="$_rawmsg").`, `<${t}`);
      walk(kids(n), t);
    }
    for (const [k, c] of localSets)
      if (c > 1 && !k.startsWith('_'))
        add('warning', 'DUPLICATE_SET', `"${k}" is set ${c} times in the same block.`, `attr="${k}"`);
  };
  if (p.instructions) walk(kids(p.instructions), 'parsingInstructions');
  if (!setCounts.has('eventType'))
    add(
      'error',
      'NO_EVENT_TYPE',
      'No eventType is assigned — every parsed event needs an eventType.',
      '<parsingInstructions',
    );

  if (unverifiedPats.size)
    add(
      'info',
      'PATTERN_VERIFY',
      `Built-in patterns used but not yet confirmed in the knowledge pack: ${[...unverifiedPats].join(', ')}. Check the Built-in Patterns page for your version.`,
      null,
    );
  if (unverifiedAttrs.size)
    add(
      'info',
      'ATTR_VERIFY',
      `${unverifiedAttrs.size} attribute(s) come from the starter catalog and are not confirmed against your FortiSIEM attribute list: ${[...unverifiedAttrs].join(', ')}. Import your Event Attributes export to verify.`,
      null,
    );
  if (usedCustoms.size)
    add(
      'info',
      'CUSTOM_ATTR',
      `${usedCustoms.size} custom attribute(s) must be created in Admin > Device Support > Event Attributes before enabling: ${[...usedCustoms].join(', ')}.`,
      null,
    );

  // simulation
  const sim = simulate(p, table);
  sim.forEach((s, i) => {
    if (!s.recognized)
      add('error', 'RECOGNIZER_NO_MATCH', `Recognizer does not match test event ${i + 1}.`, null);
    else if (!s.attrs.eventType)
      add('warning', 'SIM_NO_EVENT_TYPE', `Local simulation: test event ${i + 1} got no eventType.`, null);
  });
  return {
    issues,
    parsed: { name: p.name, deviceType: p.deviceType, sections: p.sections, localPatterns: p.localPatterns },
    simulation: sim,
  };
}

// ---------- approximate interpreter ----------
function getPath(obj, path) {
  const parts = path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean);
  let cur = obj;
  for (const k of parts) {
    if (cur == null) return undefined;
    cur = cur[k];
  }
  return cur == null ? undefined : typeof cur === 'object' ? JSON.stringify(cur) : String(cur);
}

export function simulate(p, table) {
  const results = [];
  for (const ev of p.tests.slice(0, 10)) {
    const vals = { _rawmsg: ev };
    const notes = [];
    const recognized = p.recognizer ? !!toJsRegex(p.recognizer, table).re?.test(ev) : false;
    const resolve = (s) => {
      s = (s || '').trim();
      if (s.startsWith('$')) return vals[s.slice(1)];
      return s;
    };
    const evalValue = (raw) => {
      const v = raw.trim();
      const fm = v.match(/^(\w+)\s*\(([\s\S]*)\)$/);
      if (fm) {
        const args = fm[2]
          .split(',')
          .map((x) => x.trim())
          .map((x) => (x.startsWith('$') ? vals[x.slice(1)] : x.replace(/^"|"$/g, '')));
        if (fm[1] === 'toDateTime') return args.filter(Boolean).join(' ') + ' (converted)';
        if (fm[1] === 'combineMsgId') return args.join('');
        if (fm[1] === 'add') return String(args.reduce((s, x) => s + (+x || 0), 0));
        return args[0];
      }
      if (v.startsWith('$')) return vals[v.slice(1)];
      return v;
    };
    const test = (expr) => {
      expr = (expr || '').trim();
      let m;
      if ((m = expr.match(/^exist\s+\$?(\w+)$/))) return vals[m[1]] !== undefined && vals[m[1]] !== '';
      if ((m = expr.match(/^not_exist\s+\$?(\w+)$/))) return vals[m[1]] === undefined || vals[m[1]] === '';
      if ((m = expr.match(/^\$(\w+)\s*(=|!=)\s*'([^']*)'$/))) {
        const eq = String(vals[m[1]] ?? '') === m[3];
        return m[2] === '=' ? eq : !eq;
      }
      if ((m = expr.match(/^\$(\w+)\s+IN\s+'([^']*)'$/i)))
        return m[2]
          .split(',')
          .map((s) => s.trim())
          .includes(String(vals[m[1]] ?? ''));
      notes.push(`Test expression not simulated: ${expr}`);
      return false;
    };
    const set = (k, v) => {
      if (v !== undefined && v !== null) vals[k] = v;
    };
    const run = (list) => {
      let lastMatched = true;
      for (const n of list) {
        const t = tagOf(n);
        if (!t || t.startsWith('#')) continue;
        const a = attrsOf(n);
        const ch = kids(n);
        if (t === 'collectFieldsByRegex' || t === 'collectAndSetAttrByRegex') {
          const src = resolve(a.src);
          const rx = textOf(findChild(ch, 'regex') || {});
          if (src === undefined) {
            lastMatched = false;
            continue;
          }
          const r = execFsm(rx, table, src);
          lastMatched = r.matched;
          Object.entries(r.values).forEach(([k, v]) => set(k, v));
        } else if (t === 'collectAndSetAttrByKeyValuePair' || t === 'collectFieldsByKeyValuePair') {
          const src = resolve(a.src);
          if (src === undefined) continue;
          const sep = a.sep ?? ' ';
          const kvsep = a.kvsep || '=';
          const r = scanKV(src, { sep, kvsep });
          const map = new Map(r.pairs.map((x) => [x.key, x.value]));
          ch.filter((c) => tagOf(c) === 'attrKeyMap').forEach((c) => {
            const ca = attrsOf(c);
            const key =
              t === 'collectAndSetAttrByKeyValuePair'
                ? ca.key.replace(new RegExp(`\\s*${kvsep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`), '')
                : ca.key;
            if (map.has(key)) set(ca.attr, map.get(key));
          });
        } else if (t.startsWith('collectAndSetAttrByPos')) {
          const src = resolve(a.src);
          if (src === undefined) continue;
          const cols = splitDelimited(src, a.sep || ',', t.includes('Quotes') ? a.quo || '"' : '\u0000').cols;
          ch.filter((c) => tagOf(c) === 'attrPosMap').forEach((c) => {
            const ca = attrsOf(c);
            set(ca.attr, cols[+ca.pos - 1]);
          });
        } else if (t === 'collectAndSetAttrByJSON') {
          const src = resolve(a.src);
          let obj;
          try {
            obj = JSON.parse(src);
          } catch {
            notes.push('JSON could not be parsed');
            continue;
          }
          ch.filter((c) => tagOf(c) === 'attrKeyMap').forEach((c) => {
            const ca = attrsOf(c);
            set(ca.attr, getPath(obj, ca.key));
          });
        } else if (t === 'setEventAttribute') {
          set(a.attr, evalValue(textOf(n)));
        } else if (t === 'when') {
          if (test(a.test)) run(ch);
        } else if (t === 'choose') {
          let done = false;
          for (const c of ch) {
            const ct = tagOf(c);
            if (ct === 'when' && !done && test(attrsOf(c).test)) {
              run(kids(c));
              done = true;
            }
            if (ct === 'otherwise' && !done) {
              run(kids(c));
              done = true;
            }
          }
        } else if (t === 'switch') {
          for (const c of ch.filter((x) => tagOf(x) === 'case')) {
            const before = JSON.stringify(vals);
            run(kids(c));
            if (JSON.stringify(vals) !== before) break;
          }
        }
      }
      return lastMatched;
    };
    if (p.instructions && recognized) run(kids(p.instructions));
    const attrs = Object.fromEntries(Object.entries(vals).filter(([k]) => !k.startsWith('_')));
    const locals = Object.fromEntries(
      Object.entries(vals)
        .filter(([k]) => k.startsWith('_') && k !== '_rawmsg' && k !== '_body' && k !== '_json')
        .map(([k, v]) => [k, String(v).slice(0, 120)]),
    );
    results.push({ event: ev.slice(0, 300), recognized, attrs, locals, notes });
  }
  return results;
}
