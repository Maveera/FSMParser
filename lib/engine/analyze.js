// Deterministic log analysis engine: event splitting, syslog header detection, body format
// detection, quote-aware field extraction, type inference, vendor hints and parsing hazards.
// The AI layer builds on this output; offline mode uses it directly.

// ---------- event splitting ----------
export function splitEvents(text) {
  const t = String(text || '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!t) return [];
  if (t.startsWith('[')) {
    try {
      const arr = JSON.parse(t);
      if (Array.isArray(arr)) return arr.map((o) => JSON.stringify(o));
    } catch {}
  }
  if (t.startsWith('{')) {
    try {
      const o = JSON.parse(t);
      return [JSON.stringify(o)];
    } catch {}
  }
  const lines = t.split('\n');
  const events = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const isContinuation = /^[\t ]/.test(line) && events.length > 0;
    if (isContinuation) events[events.length - 1] += '\n' + line;
    else events.push(line);
  }
  return events.slice(0, 200);
}

// ---------- header ----------
const MONTHS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';
export function parseHeader(ev) {
  let m;
  // RFC 5424
  if (
    (m = ev.match(/^<(\d{1,3})>1\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(-|(?:\[[^\]]*\])+)\s?([\s\S]*)$/))
  ) {
    return {
      type: 'RFC5424',
      pri: +m[1],
      timestamp: m[2],
      host: m[3],
      tag: m[4] !== '-' ? m[4] : '',
      body: m[8],
      structuredData: m[7] !== '-' ? m[7] : '',
    };
  }
  // RFC 3164 (optional PRI, optional year)
  const r3164 = new RegExp(
    `^(?:<(\\d{1,3})>)?\\s*((?:${MONTHS})\\s+\\d{1,2}(?:\\s+\\d{4})?\\s+\\d{1,2}:\\d{2}:\\d{2})\\s+(\\S+)\\s+([\\s\\S]*)$`,
  );
  if ((m = ev.match(r3164))) {
    let body = m[4];
    let tag = '';
    const t = body.match(/^([\w\-./]+)(\[\d+\])?:\s?([\s\S]*)$/);
    if (t && !/=/.test(t[1]) && !/^(CEF|LEEF)$/.test(t[1])) {
      tag = t[1];
      body = t[3];
    }
    return {
      type: 'RFC3164',
      pri: m[1] ? +m[1] : null,
      timestamp: m[2],
      host: m[3],
      tag,
      tagHasPid: !!(t && t[2]),
      body,
    };
  }
  // PRI + ISO timestamp + host
  if (
    (m = ev.match(
      /^(?:<(\d{1,3})>)?\s*(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\s+([\w.\-]+)\s+([\s\S]*)$/,
    ))
  ) {
    let body = m[4];
    let tag = '';
    const t = body.match(/^([\w\-./]+)(\[\d+\])?:\s([\s\S]*)$/);
    if (t && !/=/.test(t[1]) && !/^(CEF|LEEF)$/.test(t[1])) {
      tag = t[1];
      body = t[3];
    }
    return {
      type: 'ISO-syslog',
      pri: m[1] ? +m[1] : null,
      timestamp: m[2],
      host: m[3],
      tag,
      tagHasPid: !!(t && t[2]),
      body,
    };
  }
  if ((m = ev.match(/^<(\d{1,3})>([\s\S]*)$/)))
    return { type: 'PRI-only', pri: +m[1], timestamp: '', host: '', tag: '', body: m[2] };
  return { type: 'none', pri: null, timestamp: '', host: '', tag: '', body: ev };
}

// ---------- value helpers ----------
export function inferType(v) {
  const s = String(v ?? '').trim();
  if (s === '' || s === '-') return 'empty';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split('.').every((o) => +o <= 255)) return 'ip';
  if (
    (/^[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,7}$/i.test(s) && s.includes('::')) ||
    /^([0-9a-f]{1,4}:){7}[0-9a-f]{1,4}$/i.test(s)
  )
    return 'ipv6';
  if (/^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(s)) return 'mac';
  if (/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(s))
    return 'timestamp';
  if (new RegExp(`^(${MONTHS})\\s+\\d{1,2}`).test(s) || /^\d{1,2}\/\w{3}\/\d{4}:\d{2}:\d{2}:\d{2}/.test(s))
    return 'timestamp';
  if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return 'time';
  if (/^1[5-9]\d{8}(\d{3})?$/.test(s)) return 'epoch';
  if (/^-?\d+$/.test(s)) return 'int';
  if (/^-?\d+\.\d+$/.test(s)) return 'float';
  if (/^[a-f0-9]{32}$/i.test(s)) return 'md5';
  if (/^[a-f0-9]{40}$/i.test(s)) return 'sha1';
  if (/^[a-f0-9]{64}$/i.test(s)) return 'sha256';
  if (/^[a-z]+:\/\/\S+$/i.test(s)) return 'url';
  if (/^\/[\w\-./%?=&]*$/.test(s)) return 'path';
  if (/^[\w.%+-]+@[\w.-]+\.[a-z]{2,}$/i.test(s)) return 'email';
  if (/^[A-Za-z]:\\/.test(s)) return 'winpath';
  return 'string';
}

// Quote-aware key/value scanner. Returns pairs plus hazards.
export function scanKV(body, opts = {}) {
  const pairs = [];
  const hazards = new Set();
  const kvsep = opts.kvsep || '=';
  // decide pair separator
  let sep = opts.sep;
  if (!sep) {
    const commaPairs = (body.match(/,\s*[\w.\-\[\]]+\s*=/g) || []).length;
    const spacePairs = (body.match(/\s[\w.\-\[\]]+=/g) || []).length;
    const semiPairs = (body.match(/;\s*[\w.\-\[\]]+\s*=/g) || []).length;
    const tabPairs = (body.match(/\t[\w.\-\[\]]+=/g) || []).length;
    sep =
      tabPairs > 2
        ? '\t'
        : semiPairs > commaPairs && semiPairs > 1
          ? ';'
          : commaPairs >= Math.max(2, spacePairs * 0.6)
            ? ','
            : ' ';
  }
  const keyRe = /[\w.\-\[\]:@]+/y;
  let i = 0;
  const n = body.length;
  const skipSep = () => {
    while (
      i < n &&
      (body[i] === sep || body[i] === ' ' || body[i] === '\t' || (sep !== ',' && body[i] === ','))
    )
      i++;
  };
  skipSep();
  let guard = 0;
  while (i < n && guard++ < 2000) {
    keyRe.lastIndex = i;
    const km = keyRe.exec(body);
    let qKey = false;
    let key;
    if (body[i] === '"') {
      // "key"="value"
      const end = body.indexOf('"', i + 1);
      if (end < 0) break;
      key = body.slice(i + 1, end);
      i = end + 1;
      qKey = true;
    } else if (km) {
      key = km[0];
      i += key.length;
    } else {
      i++;
      continue;
    }
    while (body[i] === ' ' && body[i + 1] === kvsep) i++;
    if (body[i] !== kvsep) {
      // not a pair, skip token
      while (i < n && body[i] !== sep && body[i] !== ' ') i++;
      skipSep();
      continue;
    }
    i++;
    while (body[i] === ' ' && sep !== ' ') i++;
    let value = '';
    let quoted = false;
    let quoteChar = '';
    if (body[i] === '"' || body[i] === "'") {
      quoted = true;
      quoteChar = body[i];
      i++;
      let v = '';
      while (i < n) {
        if (body[i] === '\\' && i + 1 < n) {
          v += body[i] + body[i + 1];
          i += 2;
          hazards.add('escaped-characters');
          continue;
        }
        if (body[i] === quoteChar) {
          if (body[i + 1] === quoteChar) {
            v += quoteChar;
            i += 2;
            hazards.add('escaped-characters');
            continue;
          }
          i++;
          break;
        }
        v += body[i++];
      }
      value = v;
      if (value.includes(sep === ' ' ? ' ' : sep)) hazards.add('quoted-value-contains-separator');
      if (sep === ',' && value.includes(',')) hazards.add('embedded-commas');
    } else {
      // bare value: runs until separator followed by next key= (allows spaces inside values)
      const rest = body.slice(i);
      const sepEsc = sep === ' ' ? '\\s' : sep === '\t' ? '\\t' : '\\' + sep;
      const nm = rest.match(new RegExp(`${sepEsc}+\\s*"?[\\w.\\-\\[\\]:@]+"?\\s?${kvsep}`));
      const end = nm ? nm.index : rest.length;
      value = rest.slice(0, end).replace(/\s+$/, '');
      if (sep === ' ' && /\s/.test(value)) hazards.add('unquoted-value-with-spaces');
      i += end;
    }
    pairs.push({ key, value, quoted, quoteChar, qKey });
    skipSep();
  }
  const seen = new Set();
  for (const p of pairs) {
    if (seen.has(p.key)) hazards.add('repeated-fields');
    seen.add(p.key);
  }
  return { pairs, sep, kvsep, hazards: [...hazards] };
}

export function splitDelimited(line, sep = ',', quote = '"') {
  const out = [];
  let cur = '';
  let q = false;
  let hadQuoteSep = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === quote) {
        if (line[i + 1] === quote) {
          cur += quote;
          i++;
        } else q = false;
      } else {
        if (c === sep) hadQuoteSep = true;
        cur += c;
      }
    } else if (c === quote && cur === '') q = true;
    else if (c === sep) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return { cols: out, hadQuoteSep };
}

function flattenJSON(obj, prefix = '', out = [], depth = 0) {
  if (depth > 8) return out;
  if (Array.isArray(obj)) {
    if (obj.length && typeof obj[0] === 'object') flattenJSON(obj[0], `${prefix}[0]`, out, depth + 1);
    else out.push({ key: prefix, value: obj.join(','), array: true });
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) flattenJSON(v, prefix ? `${prefix}.${k}` : k, out, depth + 1);
  } else out.push({ key: prefix, value: obj === null ? '' : String(obj) });
  return out;
}

// ---------- body format ----------
export function detectFormat(body) {
  const b = body.trim();
  if (/CEF:\d+\|/.test(b)) return 'CEF';
  if (/LEEF:\d(\.\d)?\|/.test(b)) return 'LEEF';
  const js = b.indexOf('{');
  if (js >= 0 && b.endsWith('}')) {
    try {
      JSON.parse(b.slice(js));
      return 'JSON';
    } catch {}
  }
  if (/^<\?xml|^<(\w+)[\s>][\s\S]*<\/\1>$/.test(b)) return 'XML';
  const kvCount = (b.match(/(?:^|[\s,;|\t])"?[\w.\-\[\]]+"?\s?=/g) || []).length;
  if (kvCount >= 3) return 'KEY_VALUE';
  const commas = (b.match(/,/g) || []).length;
  if (commas >= 4 && kvCount < 2) return 'CSV';
  const pipes = (b.match(/\|/g) || []).length;
  if (pipes >= 4) return 'PIPE_DELIMITED';
  const kvColon = (b.match(/(?:^|\s)[A-Z][\w ]{1,25}:\s+\S/g) || []).length;
  if (kvColon >= 3) return 'KEY_COLON_VALUE';
  return 'PLAIN_TEXT';
}

function extractFields(format, body) {
  const hazards = new Set();
  let fields = [];
  const meta = {};
  if (format === 'KEY_VALUE') {
    const r = scanKV(body);
    r.hazards.forEach((h) => hazards.add(h));
    meta.sep = r.sep;
    meta.kvsep = r.kvsep;
    fields = r.pairs.map((p) => ({
      key: p.key,
      value: p.value,
      quoted: p.quoted,
      quoteChar: p.quoteChar,
      qKey: p.qKey,
    }));
  } else if (format === 'CEF') {
    const idx = body.indexOf('CEF:');
    const s = body.slice(idx);
    const parts = [];
    let cur = '';
    let count = 0;
    let i = 4;
    for (; i < s.length && count < 7; i++) {
      if (s[i] === '\\' && s[i + 1] === '|') {
        cur += '|';
        i++;
        hazards.add('escaped-characters');
        continue;
      }
      if (s[i] === '|') {
        parts.push(cur);
        cur = '';
        count++;
        continue;
      }
      cur += s[i];
    }
    const names = [
      'cefVersion',
      'deviceVendor',
      'deviceProduct',
      'deviceVersion',
      'signatureId',
      'name',
      'severity',
    ];
    parts.forEach((v, k) => fields.push({ key: names[k], value: v, cefHeader: true }));
    meta.cefPrefix = body.slice(0, idx);
    const ext = s.slice(i);
    const r = scanKV(ext, { sep: ' ' });
    if (r.hazards.includes('unquoted-value-with-spaces')) hazards.add('unquoted-value-with-spaces');
    if (/\\=/.test(ext)) hazards.add('escaped-characters');
    fields.push(...r.pairs.map((p) => ({ key: p.key, value: p.value, cefExt: true })));
    // resolve csNLabel
    const labels = Object.fromEntries(
      fields
        .filter((f) => /^c[sn]\d+Label$|^cfp\d+Label$|^flexString\d+Label$/.test(f.key))
        .map((f) => [f.key.replace('Label', ''), f.value]),
    );
    fields.forEach((f) => {
      if (labels[f.key]) f.label = labels[f.key];
    });
    meta.sep = ' ';
  } else if (format === 'LEEF') {
    const idx = body.indexOf('LEEF:');
    const s = body.slice(idx);
    const ver = s.match(/^LEEF:(\d(?:\.\d)?)\|/)[1];
    const hdrCount = ver.startsWith('2') ? 6 : 5;
    const parts = s.split('|');
    const names = ['leefVersion', 'vendor', 'product', 'version', 'eventId', 'delimiter'];
    parts
      .slice(0, hdrCount)
      .forEach((v, k) =>
        fields.push({ key: names[k], value: k === 0 ? v.replace('LEEF:', '') : v, leefHeader: true }),
      );
    let delim = '\t';
    if (hdrCount === 6) {
      const d = parts[5];
      delim =
        d.startsWith('x') || d.startsWith('0x')
          ? String.fromCharCode(parseInt(d.replace(/^0?x/, ''), 16))
          : d || '\t';
    }
    const ext = parts.slice(hdrCount).join('|');
    const r = scanKV(ext, { sep: delim });
    fields.push(...r.pairs.map((p) => ({ key: p.key, value: p.value, leefExt: true })));
    meta.sep = delim;
    meta.leefVersion = ver;
  } else if (format === 'JSON') {
    const js = body.indexOf('{');
    meta.jsonPrefix = body.slice(0, js);
    const obj = JSON.parse(body.slice(js));
    fields = flattenJSON(obj);
    if (fields.some((f) => f.key.includes('.'))) hazards.add('nested-json');
    if (fields.some((f) => f.key.includes('[0]') || f.array)) hazards.add('json-arrays');
  } else if (format === 'XML') {
    const re = /<(\w[\w:.-]*)(?:\s[^>]*)?>([^<]*)<\/\1>/g;
    let m;
    while ((m = re.exec(body))) fields.push({ key: m[1], value: m[2] });
    const ar = /<(\w[\w:.-]*)\s+([^>]*?)\/?>/g;
    while ((m = ar.exec(body))) {
      const a = /(\w+)="([^"]*)"/g;
      let x;
      while ((x = a.exec(m[2]))) fields.push({ key: `${m[1]}@${x[1]}`, value: x[2], xmlAttr: true });
    }
  } else if (format === 'CSV' || format === 'PIPE_DELIMITED') {
    const sep = format === 'CSV' ? ',' : '|';
    const r = splitDelimited(body, sep);
    if (r.hadQuoteSep) hazards.add(sep === ',' ? 'embedded-commas' : 'quoted-value-contains-separator');
    fields = r.cols.map((v, k) => ({ key: `col${k + 1}`, value: v, pos: k + 1 }));
    meta.sep = sep;
  } else if (format === 'KEY_COLON_VALUE') {
    const re =
      /(?:^|\s{2,}|\t|;\s|,\s)([A-Z][\w ]{1,25}?):\s+([^\t;]+?)(?=\s{2,}|\t|;\s|,\s[A-Z][\w ]{1,25}:|$)/g;
    let m;
    while ((m = re.exec(body))) fields.push({ key: m[1].trim(), value: m[2].trim() });
  }
  if (format === 'PLAIN_TEXT' || fields.length < 2) {
    const tokens = templatize(body);
    if (format === 'PLAIN_TEXT') {
      fields = tokens
        .filter((t) => t.capture)
        .map((t) => ({
          key: t.name,
          value: t.rawValue ?? t.value,
          anchor: t.anchor,
          keyPrefix: t.keyPrefix,
          tokenType: t.type,
        }));
      meta.tokens = tokens;
    }
  }
  if (/\s{2,}/.test(body) && format === 'PLAIN_TEXT') hazards.add('variable-length-message');
  return { fields, hazards: [...hazards], meta };
}

// plain text -> tokens with capture candidates. Each capture is named after the literal word
// before it (its "anchor"), e.g. "from 1.2.3.4" -> field "from" anchored on "from".
const ANCHOR_WORDS = new Set([
  'user',
  'username',
  'account',
  'host',
  'hostname',
  'process',
  'file',
  'uid',
  'gid',
  'by',
  'src',
  'dst',
  'client',
  'server',
  'domain',
  'service',
  'rule',
  'policy',
  'action',
  'status',
  'result',
  'reason',
  'tty',
  'command',
  'session',
  'interface',
  'zone',
  'vlan',
  'app',
]);
export function templatize(body) {
  const tokens = body.split(/(\s+)/).filter((x) => x !== '');
  let idx = 0;
  const counters = {};
  const used = {};
  let prevLiteral = null;
  return tokens.map((tk) => {
    if (/^\s+$/.test(tk)) return { value: tk, ws: true };
    const clean = tk.replace(/^[\["'(]+|[\]"'),;:.]+$/g, '');
    const kv = tk.match(/^([\w.-]+)[=:]([^\s]+)$/);
    let type = inferType(clean);
    const uniq = (n) => {
      used[n] = (used[n] || 0) + 1;
      return used[n] > 1 ? `${n}${used[n]}` : n;
    };
    if (kv) {
      prevLiteral = null;
      return {
        value: tk,
        capture: true,
        name: uniq(kv[1].replace(/[^\w]/g, '_')),
        keyPrefix: kv[1] + tk[kv[1].length],
        index: idx++,
        type: inferType(kv[2]),
        rawValue: kv[2],
      };
    }
    const typed = [
      'ip',
      'ipv6',
      'int',
      'float',
      'mac',
      'timestamp',
      'time',
      'md5',
      'sha1',
      'sha256',
      'url',
      'path',
      'email',
      'winpath',
      'epoch',
    ].includes(type);
    const anchorWord = prevLiteral && /^[A-Za-z][\w-]*$/.test(prevLiteral) ? prevLiteral : null;
    if (typed || (anchorWord && ANCHOR_WORDS.has(anchorWord.toLowerCase()) && /^[\w.\\@$-]+$/.test(clean))) {
      if (!typed) type = 'string';
      counters[type] = (counters[type] || 0) + 1;
      const name = uniq(anchorWord ? anchorWord.toLowerCase() : `${type}${counters[type]}`);
      prevLiteral = null;
      return { value: tk, capture: true, name, anchor: anchorWord, index: idx++, type, rawValue: clean };
    }
    prevLiteral = clean;
    return { value: tk, capture: false, index: idx++, type: 'literal' };
  });
}

// ---------- vendor hints ----------
const VENDOR_RULES = [
  {
    re: /devid="?FG|logid="?\d{10}.*devname=|type="?traffic"? subtype=/,
    vendor: 'Fortinet',
    model: 'FortiGate',
    category: 'Firewall',
  },
  { re: /devid="?FW|FortiWeb/i, vendor: 'Fortinet', model: 'FortiWeb', category: 'WAF' },
  {
    re: /ASM:|attack_type=|violations=|support_id=|\bunit_hostname=|F5[-_ ]?BIG-?IP/i,
    vendor: 'F5',
    model: 'BIG-IP ASM',
    category: 'WAF',
  },
  { re: /%ASA-\d-\d+/, vendor: 'Cisco', model: 'ASA', category: 'Firewall' },
  { re: /%FTD-\d-\d+/, vendor: 'Cisco', model: 'Firepower Threat Defense', category: 'Firewall' },
  { re: /%[A-Z0-9_]+-\d-[A-Z0-9_]+:/, vendor: 'Cisco', model: 'IOS', category: 'Router/Switch' },
  {
    re: /,(TRAFFIC|THREAT|SYSTEM|CONFIG|GLOBALPROTECT|USERID),/,
    vendor: 'Palo Alto Networks',
    model: 'PAN-OS',
    category: 'Firewall',
  },
  {
    re: /"eventSource"\s*:\s*"[\w.-]+\.amazonaws\.com"|"awsRegion"/,
    vendor: 'Amazon',
    model: 'AWS CloudTrail',
    category: 'Cloud',
  },
  {
    re: /"operationName"[\s\S]*"resourceId"|"tenantId"[\s\S]*"category"/,
    vendor: 'Microsoft',
    model: 'Azure Activity / Diagnostic',
    category: 'Cloud',
  },
  {
    re: /"protoPayload"|"logName"\s*:\s*"projects\//,
    vendor: 'Google',
    model: 'GCP Cloud Audit Logs',
    category: 'Cloud',
  },
  {
    re: /MSWinEventLog|Microsoft-Windows-|"EventID"|EventCode=|\bEventID=/,
    vendor: 'Microsoft',
    model: 'Windows',
    category: 'Operating System',
  },
  {
    re: /\b(sshd|sudo|CRON|systemd|su|auditd|kernel)(\[\d+\])?:|type=SYSCALL|type=USER_/,
    vendor: 'Unix',
    model: 'Linux',
    category: 'Operating System',
  },
  {
    re: /Symantec|SEP Manager|Symantec Endpoint/i,
    vendor: 'Symantec',
    model: 'Endpoint Protection',
    category: 'Endpoint',
  },
  { re: /CrowdStrike|"event_simpleName"|falcon/i, vendor: 'CrowdStrike', model: 'Falcon', category: 'EDR' },
  {
    re: /Check Point|product="?VPN-1|\bcheckpoint\b/i,
    vendor: 'Check Point',
    model: 'Security Gateway',
    category: 'Firewall',
  },
  { re: /Sophos/i, vendor: 'Sophos', model: 'Sophos', category: 'Endpoint/Firewall' },
  {
    re: /"kubernetes"|"pod_name"|"namespace_name"|kube-apiserver/i,
    vendor: 'Kubernetes',
    model: 'Kubernetes',
    category: 'Container',
  },
  {
    re: /^\S+ \S+ \S+ \[\d{2}\/\w{3}\/\d{4}:\d{2}:\d{2}:\d{2} [+-]\d{4}\] "(GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH) /m,
    vendor: 'Generic',
    model: 'Web Server Access Log (Apache/Nginx)',
    category: 'Web Server',
  },
  {
    re: /\b\d+\.\d{3}\s+\d+\s+\S+\s+(TCP|UDP|NONE)_\w+\/\d{3}/,
    vendor: 'Squid',
    model: 'Squid Proxy',
    category: 'Proxy',
  },
  { re: /named\[\d+\]:|query: \S+ IN /, vendor: 'ISC', model: 'BIND DNS', category: 'DNS' },
  { re: /dhcpd(\[\d+\])?:|DHCPACK|DHCPREQUEST/, vendor: 'ISC', model: 'DHCP Server', category: 'DHCP' },
  { re: /postfix\/|sendmail\[/, vendor: 'Generic', model: 'Mail Transfer Agent', category: 'Email' },
  { re: /openvpn|ovpn/i, vendor: 'OpenVPN', model: 'OpenVPN', category: 'VPN' },
];

export function detectVendor(events, formatInfo) {
  const joined = events.join('\n');
  const cef = formatInfo.fields?.find?.((f) => f.key === 'deviceVendor');
  if (cef) {
    const prod = formatInfo.fields.find((f) => f.key === 'deviceProduct');
    return {
      vendor: cef.value || 'Unknown',
      model: prod?.value || 'Unknown',
      category: 'From CEF header',
      confidence: 'high',
      basis: 'CEF header vendor/product fields',
    };
  }
  const leef = formatInfo.fields?.find?.((f) => f.key === 'vendor' && f.leefHeader);
  if (leef) {
    const prod = formatInfo.fields.find((f) => f.key === 'product' && f.leefHeader);
    return {
      vendor: leef.value,
      model: prod?.value || 'Unknown',
      category: 'From LEEF header',
      confidence: 'high',
      basis: 'LEEF header vendor/product fields',
    };
  }
  for (const r of VENDOR_RULES)
    if (r.re.test(joined))
      return {
        vendor: r.vendor,
        model: r.model,
        category: r.category,
        confidence: 'medium',
        basis: `Matched signature ${r.re.source.slice(0, 50)}`,
      };
  const tag = formatInfo.header?.tag;
  if (tag)
    return {
      vendor: 'Unknown',
      model: tag,
      category: 'Unknown',
      confidence: 'low',
      basis: `Syslog program tag "${tag}"`,
    };
  return {
    vendor: 'Unknown',
    model: 'Custom Application',
    category: 'Unknown',
    confidence: 'low',
    basis: 'No known signature matched — generic analysis',
  };
}

// ---------- full analysis ----------
const CLASSIFIER_KEYS = [
  'logid',
  'eventid',
  'event_id',
  'eventcode',
  'signatureid',
  'sigid',
  'msgid',
  'subtype',
  'type',
  'eventtype',
  'event_type',
  'eventname',
  'event_name',
  'action',
  'category',
  'name',
];

export function analyzeLocal(text) {
  const events = splitEvents(text);
  if (!events.length) throw new Error('No log events found in the input.');
  const perEvent = events.map((ev) => {
    const header = parseHeader(ev);
    const format = detectFormat(header.body);
    const ex = extractFields(format, header.body);
    return { raw: ev, header, format, ...ex };
  });

  // layouts: group by header type + format (+ CSV column count / tag)
  const layoutMap = new Map();
  perEvent.forEach((p, i) => {
    const sig = `${p.header.type}|${p.format}|${p.header.tag || ''}${p.format === 'CSV' ? '|' + p.fields.length : ''}`;
    if (!layoutMap.has(sig))
      layoutMap.set(sig, {
        id: `L${layoutMap.size + 1}`,
        signature: sig,
        headerType: p.header.type,
        format: p.format,
        tag: p.header.tag,
        eventIdx: [],
      });
    layoutMap.get(sig).eventIdx.push(i);
  });
  const layouts = [...layoutMap.values()];

  // merge fields across events
  const fieldMap = new Map();
  perEvent.forEach((p, i) => {
    const layout = layouts.find((l) => l.eventIdx.includes(i));
    p.fields.forEach((f) => {
      const id = `${layout.id}:${f.key}`;
      if (!fieldMap.has(id))
        fieldMap.set(id, {
          id,
          layout: layout.id,
          key: f.key,
          label: f.label,
          samples: [],
          types: new Set(),
          presentIn: 0,
          quoted: false,
          cefHeader: !!f.cefHeader,
          leefHeader: !!f.leefHeader,
          pos: f.pos,
          xmlAttr: !!f.xmlAttr,
          hasSpaces: false,
          anchor: f.anchor,
          keyPrefix: f.keyPrefix,
        });
      const fm = fieldMap.get(id);
      fm.presentIn++;
      if (fm.samples.length < 5 && !fm.samples.includes(f.value)) fm.samples.push(f.value);
      fm.types.add(inferType(f.value));
      if (f.quoted) {
        fm.quoted = true;
        fm.quoteChar = f.quoteChar;
      }
      if (f.qKey) fm.qKey = true;
      if (/\s/.test(f.value)) fm.hasSpaces = true;
    });
  });
  const fields = [...fieldMap.values()].map((f) => {
    const layout = layouts.find((l) => l.id === f.layout);
    const types = [...f.types].filter((t) => t !== 'empty');
    return {
      ...f,
      types: undefined,
      type: types.length === 1 ? types[0] : types.includes('string') || !types.length ? 'string' : types[0],
      typeVariants: types,
      optional: f.presentIn < layout.eventIdx.length,
      presentIn: f.presentIn,
      total: layout.eventIdx.length,
    };
  });

  // classifier for event type assignment
  for (const l of layouts) {
    const lf = fields.filter((f) => f.layout === l.id);
    let cls = null;
    for (const k of CLASSIFIER_KEYS) {
      cls = lf.find((f) => f.key.toLowerCase().replace(/[^a-z_]/g, '') === k && !f.optional);
      if (cls) break;
    }
    if (!cls) cls = lf.find((f) => f.key === 'signatureId' || f.key === 'eventId');
    if (!cls && l.format === 'PLAIN_TEXT' && l.tag) cls = null;
    l.classifierField = cls ? cls.key : null;
    l.classifierValues = cls
      ? [
          ...new Set(
            l.eventIdx.map((i) => perEvent[i].fields.find((f) => f.key === cls.key)?.value).filter(Boolean),
          ),
        ].slice(0, 25)
      : [];
  }

  const hazards = [...new Set(perEvent.flatMap((p) => p.hazards))];
  if (layouts.length > 1) hazards.push('multiple-event-layouts');
  if (fields.some((f) => f.optional)) hazards.push('optional-fields');
  if (events.some((e) => e.includes('\n'))) hazards.push('multiline-events');
  const tsFormats = [
    ...new Set(
      perEvent
        .map((p) =>
          p.header.timestamp ? (p.header.type === 'RFC3164' ? 'MMM dd HH:mm:ss' : 'ISO-8601') : null,
        )
        .filter(Boolean),
    ),
  ];

  const first = perEvent[0];
  const vendor = detectVendor(events, { fields: first.fields, header: first.header });

  return {
    engine: 'local',
    eventCount: events.length,
    events,
    vendor,
    primaryFormat: first.format,
    header: {
      type: first.header.type,
      pri: first.header.pri,
      timestamp: first.header.timestamp,
      host: first.header.host,
      tag: first.header.tag,
      tagHasPid: first.header.tagHasPid,
    },
    headerTypes: [...new Set(perEvent.map((p) => p.header.type))],
    formats: [...new Set(perEvent.map((p) => p.format))],
    meta: first.meta,
    layouts,
    fields,
    hazards,
    timestampFormats: tsFormats,
    perEvent: perEvent.map((p) => ({
      headerType: p.header.type,
      format: p.format,
      body: p.header.body,
      header: p.header,
      meta: p.meta,
      values: Object.fromEntries(p.fields.map((f) => [f.key, String(f.value).slice(0, 200)])),
    })),
  };
}
