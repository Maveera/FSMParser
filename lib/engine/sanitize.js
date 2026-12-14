// Rule-based, shape-preserving sanitizer. Runs on the server before anything is sent to the AI
// or stored. Placeholders keep the same shape (IP stays an IP, quotes/separators kept) so the
// generated regexes still match real logs.

const SECRET_KEYS = [
  'password',
  'passwd',
  'pwd',
  'pass',
  'secret',
  'token',
  'access_token',
  'refresh_token',
  'id_token',
  'api_key',
  'apikey',
  'api-key',
  'auth',
  'authorization',
  'cookie',
  'set-cookie',
  'session',
  'sessionid',
  'session_id',
  'jsessionid',
  'phpsessid',
  'sid',
  'csrf',
  'xsrf',
  'private_key',
  'client_secret',
  'otp',
];

function sameShape(value, ch = 'x') {
  return value.replace(/[A-Za-z]/g, ch).replace(/\d/g, '0');
}

export function sanitizeLogs(text, opts = {}) {
  const { maskInternalIps = false, maskHostnames = false, maskUsernames = false } = opts;
  const findings = [];
  let out = String(text || '');
  const note = (type, sample) => {
    const f = findings.find((x) => x.type === type);
    if (f) f.count++;
    else findings.push({ type, count: 1, example: sample.slice(0, 40) });
  };

  // Authorization headers / bearer tokens
  out = out.replace(/(Bearer|Basic)\s+([A-Za-z0-9\-._~+/]+=*)/g, (m, s, tok) => {
    note('Bearer/Basic token', s);
    return `${s} ${'X'.repeat(Math.min(tok.length, 24))}`;
  });

  // JWTs
  out = out.replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, () => {
    note('JWT', 'eyJ…');
    return 'eyJREDACTED.REDACTED.REDACTED';
  });

  // key=value / key:"value" / "key":"value" secrets
  const keyAlt = SECRET_KEYS.map((k) => k.replace(/[-]/g, '\\-')).join('|');
  const kvRe = new RegExp(
    `((?:^|[\\s,;{&?"'])"?(?:${keyAlt})"?\\s*[=:]\\s*)("([^"]*)"|'([^']*)'|([^\\s,;&}"']+))`,
    'gi',
  );
  out = out.replace(kvRe, (m, prefix, whole, dq, sq, bare) => {
    note('Credential / session value', prefix.trim());
    if (dq !== undefined) return `${prefix}"${dq ? 'REDACTED' : ''}"`;
    if (sq !== undefined) return `${prefix}'${sq ? 'REDACTED' : ''}'`;
    return `${prefix}REDACTED`;
  });

  // Cookie header contents
  out = out.replace(/(Cookie:\s*)([^\r\n"]+)/gi, (m, p, v) => {
    note('Cookie header', p);
    return p + v.replace(/=([^;\s]+)/g, '=REDACTED');
  });

  // Emails
  out = out.replace(/\b[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g, (m, dom) => {
    note('Email address', '…@' + dom);
    return 'user@example.com';
  });

  // Credit-card-like numbers (13-16 digits)
  out = out.replace(/\b(?:\d[ -]?){13,16}\b/g, (m) => {
    if (!/^\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{1,4}$/.test(m.trim())) return m;
    note('Card-like number', '****');
    return sameShape(m);
  });

  if (maskInternalIps) {
    let n = 0;
    const map = new Map();
    out = out.replace(
      /\b(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/g,
      (m) => {
        if (!map.has(m)) map.set(m, `10.0.${Math.floor(n / 250)}.${(n++ % 250) + 1}`);
        note('Internal IP', 'private range');
        return map.get(m);
      },
    );
  }
  if (maskHostnames) {
    out = out.replace(
      /\b((?:host|hostname|devname|computer|device|srcname|dstname)\s*[=:]\s*"?)([\w.-]+)/gi,
      (m, p, v) => {
        note('Hostname', p);
        return p + 'host-' + sameShape(v).slice(0, 8);
      },
    );
  }
  if (maskUsernames) {
    out = out.replace(
      /\b((?:user|username|usrname|account|login|suser|duser)\s*[=:]\s*"?)([\w.\\-]+)/gi,
      (m, p, v) => {
        note('Username', p);
        return p + (v.includes('\\') ? 'DOMAIN\\sampleuser' : 'sampleuser');
      },
    );
  }

  return { sanitized: out, findings, changed: out !== text };
}
