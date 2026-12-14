// Deterministic FortiSIEM parser generator (offline engine and fallback for the AI path).
// Builds parser XML from the analysis + user-approved mappings, choosing a parsing strategy
// per log format. Every function used comes from the Reference Knowledge Pack.

import { escapeRe } from './fsmregex.js';
import { severityFromText } from './mapping.js';

const LOCAL_PATTERNS = {
  patDQ: '[^"]*',
  patDQE: '(?:[^"\\\\]|\\\\.|"")*',
  patSQ: "[^']*",
  patKVSpaceVal: '.*?(?=\\s+[\\w.\\-]+=|$)',
  patCefHdr: '(?:[^|\\\\]|\\\\.)*',
  patJson: '\\{.*',
  patXmlVal: '[^<]*',
  patColonVal: '[^\\t;]*?(?=\\s{2,}|\\t|;|$)',
  patNonSep: '[^,]*',
  patAny: '.*?',
};

const cdata = (s) => `<![CDATA[${String(s).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const xa = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/\t/g, '&#9;');
const cleanName = (s) =>
  String(s || '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'Generic';
const sepAttr = (s) => (s === '\t' ? '&#9;' : xa(s));
const sepRe = (s) => (s === ' ' ? '\\s' : s === '\t' ? '\\t' : escapeRe(s));

const GENERIC_KEYS = new Set([
  'time',
  'date',
  'src',
  'dst',
  'type',
  'msg',
  'message',
  'action',
  'user',
  'id',
  'level',
  'severity',
  'host',
  'proto',
  'status',
  'name',
  'timestamp',
]);

function headerRegex(headerType, header, opts = {}) {
  const tag = header.tag ? `${escapeRe(header.tag)}(?:\\[<_pid:gPatInt>\\])?:\\s?` : '';
  const yearIn3164 = /\d{4}\s+\d{1,2}:/.test(header.timestamp || '');
  switch (headerType) {
    case 'RFC3164':
      return `<:gPatSyslogPRI>?<_mon:gPatMon>\\s+<_day:gPatDay>\\s+${yearIn3164 ? '<_year:gPatYear>\\s+' : ''}<_time:gPatTime>\\s+<_reptHost:gPatHostName>\\s+${tag}`;
    case 'ISO-syslog':
      return `<:gPatSyslogPRI>?<_year:gPatYear>-<_mon:gPatMonNum>-<_day:gPatDay>[T ]<_time:gPatTime>(?:\\.\\d+)?(?:Z|[+-]\\d{2}:?\\d{2})?\\s+<_reptHost:gPatHostName>\\s+${tag}`;
    case 'RFC5424':
      return `<:gPatSyslogPRI>1\\s+<_year:gPatYear>-<_mon:gPatMonNum>-<_day:gPatDay>T<_time:gPatTime>\\S*\\s+<_reptHost:gPatHostName>\\s+<_appName:gPatStr>\\s+\\S+\\s+\\S+\\s+(?:-|(?:\\[[^\\]]*\\])+)\\s?`;
    case 'PRI-only':
      return `<:gPatSyslogPRI>`;
    default:
      return '';
  }
}

function recognizerFor(layout, analysis, fieldsOfLayout, events) {
  const h = analysis.perEvent[layout.eventIdx[0]].header;
  const meta = analysis.perEvent[layout.eventIdx[0]].meta || {};
  const get = (k) => fieldsOfLayout.find((f) => f.key === k)?.samples?.[0];
  if (layout.format === 'CEF')
    return `CEF:\\d+\\|${escapeRe(get('deviceVendor') || '')}\\|${escapeRe(get('deviceProduct') || '')}\\|`;
  if (layout.format === 'LEEF')
    return `LEEF:[\\d.]+\\|${escapeRe(get('vendor') || '')}\\|${escapeRe(get('product') || '')}\\|`;
  const tag = h.tag ? `${escapeRe(h.tag)}(?:\\[\\d+\\])?:` : '';
  const always = fieldsOfLayout.filter((f) => !f.optional);
  const distinct = always.filter((f) => !GENERIC_KEYS.has(f.key.toLowerCase()) && f.key.length >= 4);
  if (layout.format === 'KEY_VALUE') {
    const ks = (distinct.length >= 2 ? distinct : always)
      .slice(0, 2)
      .map((f) => `\\b${escapeRe(f.key)}${escapeRe(meta.kvsep || '=')}`);
    return [tag, ...ks].filter(Boolean).join('.*');
  }
  if (layout.format === 'JSON') {
    const top = (distinct.length >= 2 ? distinct : always).filter((f) => !f.key.includes('.')).slice(0, 2);
    const use = top.length ? top : always.slice(0, 2);
    return [tag, ...use.map((f) => `"${escapeRe(f.key.split('.').pop().replace('[0]', ''))}"\\s*:`)]
      .filter(Boolean)
      .join('.*');
  }
  if (layout.format === 'XML') {
    const root = (analysis.perEvent[layout.eventIdx[0]].body.match(/<(\w[\w:.-]*)[\s>]/) || [])[1];
    return [tag, root ? `\\<${escapeRe(root)}[\\s>]` : ''].filter(Boolean).join('.*');
  }
  if (layout.format === 'CSV' || layout.format === 'PIPE_DELIMITED') {
    const sep = layout.format === 'CSV' ? ',' : '|';
    const constCol = fieldsOfLayout.find(
      (f) => /^[A-Za-z][A-Za-z_\- ]{2,}$/.test(f.samples[0] || '') && f.pos > 1 && f.pos < 8,
    );
    const vals = constCol ? constCol.samples.filter((v) => /^[A-Za-z][A-Za-z_\- ]{2,}$/.test(v)) : [];
    const part = vals.length ? `${escapeRe(sep)}(?:${vals.map(escapeRe).join('|')})${escapeRe(sep)}` : '';
    return [tag, part].filter(Boolean).join('.*') || escapeRe(events[0].slice(0, 12));
  }
  // KEY_COLON_VALUE / PLAIN_TEXT
  const tokens = (analysis.perEvent[layout.eventIdx[0]].meta?.tokens || []).filter(
    (t) => !t.ws && !t.capture && /^[A-Za-z][\w\-]{2,}$/.test(t.value),
  );
  const common = tokens
    .filter((t) => layout.eventIdx.every((i) => events[i].includes(t.value)))
    .slice(0, 2)
    .map((t) => escapeRe(t.value));
  const keys =
    layout.format === 'KEY_COLON_VALUE' ? always.slice(0, 2).map((f) => `${escapeRe(f.key)}:`) : [];
  return [tag, ...(keys.length ? keys : common)].filter(Boolean).join('.*');
}

export function generateLocal({ analysis, mappings, device, options = {} }) {
  const warnings = [];
  const strategy = [];
  const usedPatterns = new Set();
  const vendor = device?.vendor || analysis.vendor?.vendor || 'Unknown';
  const model = device?.model || analysis.vendor?.model || 'Custom';
  const prefix = `${cleanName(vendor)}-${cleanName(model)}`;
  const parserName = (cleanName(vendor) + cleanName(model)).replace(/-/g, '') + 'Parser';
  const events = analysis.events;
  const eventTypes = new Map();
  const customAttrs = new Map();
  const markLocal = (p) => usedPatterns.add(p);
  const extraPatterns = {};

  const fieldsByLayout = (lid) => analysis.fields.filter((f) => f.layout === lid);
  const mapsByLayout = (lid) => mappings.filter((m) => m.layout === lid && m.include);

  const body = [];
  const multi = analysis.layouts.length > 1;
  if (multi)
    strategy.push(
      `${analysis.layouts.length} event layouts found — each layout is detected with its own regex and handled in its own <when> branch.`,
    );

  analysis.layouts.forEach((layout, li) => {
    const lf = fieldsByLayout(layout.id);
    const lm = mapsByLayout(layout.id);
    const first = analysis.perEvent[layout.eventIdx[0]];
    const h = first.header;
    const meta = first.meta || {};
    const out = [];
    const ind = multi ? '      ' : '    ';
    const push = (s) => out.push(ind + s);
    const targetFor = (m) => {
      if (m.role === 'timestamp') return '_ts_' + m.key.replace(/\W/g, '_');
      if (m.role === 'classifier') return '_cls';
      if (m.role === 'severity') return '_sev';
      if (!m.attr) return null;
      return m.attr;
    };
    const recordCustom = (m) => {
      if (m.status === 'custom' && m.attr)
        customAttrs.set(m.attr, {
          name: m.attr,
          displayName: m.label || m.key,
          type: m.customType || 'string',
          sourceField: m.key,
        });
    };

    // header / body split
    const hdr = headerRegex(h.type, h);
    let src = '$_rawmsg';
    if (hdr) {
      push(`<!-- Layout ${layout.id}: syslog header (${h.type}) and message body -->`);
      push(`<collectFieldsByRegex src="$_rawmsg">`);
      push(`  <regex>${cdata(hdr + '<_body:gPatMesgBody>')}</regex>`);
      push(`</collectFieldsByRegex>`);
      src = '$_body';
      strategy.push(
        `${layout.id}: ${h.type} syslog header captured into _mon/_day/_time/_reptHost; message body into _body.`,
      );
    } else strategy.push(`${layout.id}: no syslog header detected — parsing the raw message directly.`);

    const fmt = layout.format;
    const addRegexField = (m, regexBody) => {
      const t = targetFor(m);
      if (!t) return;
      push(`<collectFieldsByRegex src="${src}">`);
      push(`  <regex>${cdata(regexBody.replace('@T', t))}</regex>`);
      push(`</collectFieldsByRegex>`);
      recordCustom(m);
    };

    if (fmt === 'KEY_VALUE') {
      const sep = meta.sep || ' ';
      const kvsep = meta.kvsep || '=';
      const kvFn = lm.filter((m) => !m.quoted && !m.hasSpaces && !m.qKey);
      const rxF = lm.filter((m) => m.quoted || m.hasSpaces || m.qKey);
      push(`<!-- Key-value body (pair separator "${sep === '\t' ? 'TAB' : sep}") -->`);
      if (kvFn.length) {
        push(`<collectAndSetAttrByKeyValuePair sep="${sepAttr(sep)}" src="${src}">`);
        kvFn.forEach((m) => {
          const t = targetFor(m);
          if (t) {
            push(`  <attrKeyMap attr="${xa(t)}" key="${xa(m.key + kvsep)}"/>`);
            recordCustom(m);
          }
        });
        push(`</collectAndSetAttrByKeyValuePair>`);
      }
      if (rxF.length) {
        push(
          `<!-- Quoted values / values with spaces are extracted one by one with a regex so embedded separators are not split -->`,
        );
        rxF.forEach((m) => {
          const k = m.qKey ? `"${escapeRe(m.key)}"` : escapeRe(m.key);
          if (m.quoted) {
            const p = (lf.find((x) => x.key === m.key)?.samples || []).some((v) => v.includes('"'))
              ? 'patDQE'
              : 'patDQ';
            markLocal(p);
            addRegexField(m, `(?:^|${sepRe(sep)}|\\s)${k}${escapeRe(kvsep)}"<@T:${p}>"`);
          } else {
            markLocal('patKVSpaceVal');
            addRegexField(m, `(?:^|${sepRe(sep)}|\\s)${k}${escapeRe(kvsep)}<@T:patKVSpaceVal>`);
          }
        });
        if (rxF.some((m) => !m.quoted))
          warnings.push({
            level: 'warning',
            code: 'LOOKAHEAD',
            message:
              'Unquoted values containing spaces use a regex with a lookahead (?=...). Confirm with FortiSIEM Test.',
          });
      }
      strategy.push(
        `${layout.id}: key-value format. ${kvFn.length} simple fields with collectAndSetAttrByKeyValuePair; ${rxF.length} quoted/space-containing fields with field-specific regexes${analysis.hazards.includes('embedded-commas') || analysis.hazards.includes('quoted-value-contains-separator') ? ' (quoted values contain the separator, so plain splitting would corrupt them)' : ''}.`,
      );
    } else if (fmt === 'CEF') {
      markLocal('patCefHdr');
      push(`<!-- CEF header: Version|Vendor|Product|Version|SignatureID|Name|Severity|Extension -->`);
      push(`<collectFieldsByRegex src="${src}">`);
      push(
        `  <regex>${cdata('.*?CEF:<_cefVer:gPatInt>\\|<_cefVendor:patCefHdr>\\|<_cefProduct:patCefHdr>\\|<_cefDevVer:patCefHdr>\\|<_cefSigId:patCefHdr>\\|<_cefName:patCefHdr>\\|<_cefSev:patCefHdr>\\|<_cefExt:gPatMesgBody>')}</regex>`,
      );
      push(`</collectFieldsByRegex>`);
      const hdrMap = { signatureId: '$_cefSigId', name: '$_cefName', severity: '$_cefSev' };
      lm.filter((m) => m.cefHeader && hdrMap[m.key]).forEach((m) => {
        const t = targetFor(m);
        if (t) {
          push(`<setEventAttribute attr="${xa(t)}">${hdrMap[m.key]}</setEventAttribute>`);
          recordCustom(m);
        }
      });
      const ext = lm.filter((m) => !m.cefHeader);
      const simple = ext.filter((m) => !m.hasSpaces);
      const spaced = ext.filter((m) => m.hasSpaces);
      if (simple.length) {
        push(`<collectAndSetAttrByKeyValuePair sep=" " src="$_cefExt">`);
        simple.forEach((m) => {
          const t = targetFor(m);
          if (t) {
            push(`  <attrKeyMap attr="${xa(t)}" key="${xa(m.key + '=')}"/>`);
            recordCustom(m);
          }
        });
        push(`</collectAndSetAttrByKeyValuePair>`);
      }
      const save = src;
      src = '$_cefExt';
      spaced.forEach((m) => {
        markLocal('patKVSpaceVal');
        addRegexField(m, `(?:^|\\s)${escapeRe(m.key)}=<@T:patKVSpaceVal>`);
      });
      src = save;
      if (spaced.length)
        warnings.push({
          level: 'warning',
          code: 'LOOKAHEAD',
          message: 'CEF extension values with spaces use a lookahead regex. Confirm with FortiSIEM Test.',
        });
      strategy.push(
        `${layout.id}: CEF. Header split on unescaped pipes; extension fields read as key=value, values with spaces by regex.`,
      );
    } else if (fmt === 'LEEF') {
      const sep = meta.sep || '\t';
      push(`<!-- LEEF header and attribute list -->`);
      push(`<collectFieldsByRegex src="${src}">`);
      push(
        `  <regex>${cdata(`.*?LEEF:<_leefVer:gPatStr>\\|<_leefVendor:patCefHdr>\\|<_leefProduct:patCefHdr>\\|<_leefDevVer:patCefHdr>\\|<_leefEventId:patCefHdr>\\|${meta.leefVersion?.startsWith('2') ? '<_leefDelim:patCefHdr>\\|' : ''}<_leefExt:gPatMesgBody>`)}</regex>`,
      );
      push(`</collectFieldsByRegex>`);
      markLocal('patCefHdr');
      const ext = lm.filter((m) => !m.leefHeader);
      const evId = lm.find((m) => m.leefHeader && m.key === 'eventId');
      if (evId) push(`<setEventAttribute attr="${xa(targetFor(evId))}">$_leefEventId</setEventAttribute>`);
      if (ext.length) {
        push(`<collectAndSetAttrByKeyValuePair sep="${sepAttr(sep)}" src="$_leefExt">`);
        ext.forEach((m) => {
          const t = targetFor(m);
          if (t) {
            push(`  <attrKeyMap attr="${xa(t)}" key="${xa(m.key + '=')}"/>`);
            recordCustom(m);
          }
        });
        push(`</collectAndSetAttrByKeyValuePair>`);
      }
      if (sep === '\t')
        warnings.push({
          level: 'info',
          code: 'TAB_SEP',
          message:
            'LEEF uses a TAB separator, written as &#9; in the sep attribute. Confirm with FortiSIEM Test.',
        });
      strategy.push(`${layout.id}: LEEF. Header by regex; attributes by key-value pairs.`);
    } else if (fmt === 'JSON') {
      markLocal('patJson');
      push(`<!-- JSON body -->`);
      push(`<collectFieldsByRegex src="${src}">`);
      push(`  <regex>${cdata('[^{]*<_json:patJson>')}</regex>`);
      push(`</collectFieldsByRegex>`);
      push(`<collectAndSetAttrByJSON src="$_json">`);
      lm.forEach((m) => {
        const t = targetFor(m);
        if (t) {
          push(`  <attrKeyMap attr="${xa(t)}" key="${xa(m.key)}"/>`);
          recordCustom(m);
        }
      });
      push(`</collectAndSetAttrByJSON>`);
      warnings.push({
        level: 'warning',
        code: 'JSON_PATH',
        message:
          'collectAndSetAttrByJSON and its nested key path syntax (a.b, [0]) are not yet confirmed in the knowledge pack. Check the Collect and Set Functions page for your version.',
      });
      strategy.push(
        `${layout.id}: JSON. JSON object captured into _json and mapped by key path${analysis.hazards.includes('nested-json') ? ' (nested keys use dot paths)' : ''}.`,
      );
    } else if (fmt === 'XML') {
      markLocal('patXmlVal');
      markLocal('patDQ');
      push(`<!-- XML body: one regex per element / attribute -->`);
      lm.forEach((m) => {
        if (m.key.includes('@')) {
          const [tag, at] = m.key.split('@');
          addRegexField(m, `\\<${escapeRe(tag)}\\s[^>]*?\\b${escapeRe(at)}="<@T:patDQ>"`);
        } else
          addRegexField(m, `\\<${escapeRe(m.key)}(?:\\s[^>]*)?\\><@T:patXmlVal>\\</${escapeRe(m.key)}\\>`);
      });
      strategy.push(`${layout.id}: XML. Each element value extracted with its own regex.`);
    } else if (fmt === 'CSV' || fmt === 'PIPE_DELIMITED') {
      const sep = fmt === 'CSV' ? ',' : '|';
      const quotes =
        analysis.hazards.includes('embedded-commas') ||
        analysis.hazards.includes('quoted-value-contains-separator');
      const fn = quotes ? 'collectAndSetAttrByPosWithQuotes' : 'collectAndSetAttrByPos';
      push(
        `<!-- Positional (${sep}) body${quotes ? ' with quoted values that contain the separator' : ''} -->`,
      );
      push(`<${fn} sep="${xa(sep)}"${quotes ? ' quo="&quot;"' : ''} src="${src}">`);
      lm.forEach((m) => {
        const t = targetFor(m);
        if (t) {
          push(`  <attrPosMap attr="${xa(t)}" pos="${m.pos}"/>`);
          recordCustom(m);
        }
      });
      push(`</${fn}>`);
      warnings.push({
        level: 'warning',
        code: 'POS_INDEX',
        message: `Check in the Collect and Set Functions page whether ${fn} positions start at 1 or 0, and the attrPosMap / quo syntax.`,
      });
      strategy.push(`${layout.id}: delimited format, mapped by column position with ${fn}.`);
    } else if (fmt === 'KEY_COLON_VALUE') {
      markLocal('patColonVal');
      lm.forEach((m) => addRegexField(m, `${escapeRe(m.key)}:\\s+<@T:patColonVal>`));
      warnings.push({
        level: 'warning',
        code: 'LOOKAHEAD',
        message: '"Key: value" fields use a lookahead regex. Confirm with FortiSIEM Test.',
      });
      strategy.push(`${layout.id}: "Key: value" text, one regex per field.`);
    } else {
      push(`<!-- Free-text message: each value is found by the word in front of it -->`);
      let skipped = 0;
      lm.forEach((m) => {
        const f = lf.find((x) => x.key === m.key) || {};
        const pat = m.type === 'ip' ? 'gPatIpV4Dot' : m.type === 'int' ? 'gPatInt' : 'gPatStr';
        if (f.keyPrefix) addRegexField(m, `${escapeRe(f.keyPrefix)}<@T:${pat}>`);
        else if (f.anchor) addRegexField(m, `\\b${escapeRe(f.anchor)}\\s+<@T:${pat}>`);
        else skipped++;
      });
      if (skipped)
        warnings.push({
          level: 'warning',
          code: 'NO_ANCHOR',
          message: `${skipped} free-text value(s) have no fixed word in front of them and were not extracted. Edit the regex manually or let the AI engine handle it.`,
        });
      strategy.push(
        `${layout.id}: free text. Each value is extracted by a regex anchored on the fixed word before it, so messages of different lengths still parse.`,
      );
    }

    // timestamp
    const tsMaps = lm.filter((m) => m.role === 'timestamp');
    const dateM = tsMaps.find((m) => m.type === 'timestamp' || m.type === 'epoch');
    const timeM = tsMaps.find((m) => m.type === 'time');
    if (dateM) {
      const v = '$' + targetFor(dateM);
      if (dateM.type === 'epoch') {
        push(`<!-- Device time from epoch field "${dateM.key}" -->`);
        push(`<setEventAttribute attr="deviceTime">toDateTime(${v})</setEventAttribute>`);
      } else if (/^[A-Z][a-z]{2}\s/.test(dateM.sample)) {
        push(`<collectFieldsByRegex src="${v}">`);
        push(
          `  <regex>${cdata('<_tMon:gPatMon>\\s+<_tDay:gPatDay>\\s+(?:<_tYear:gPatYear>\\s+)?<_tTime:gPatTime>')}</regex>`,
        );
        push(`</collectFieldsByRegex>`);
        push(
          `<setEventAttribute attr="deviceTime">toDateTime($_tMon, $_tDay, $_tYear, $_tTime)</setEventAttribute>`,
        );
      } else {
        push(`<!-- Device time from "${dateM.key}"${timeM ? ` + "${timeM.key}"` : ''} -->`);
        push(`<collectFieldsByRegex src="${v}">`);
        push(
          `  <regex>${cdata('<_tYear:gPatYear>-<_tMon:gPatMonNum>-<_tDay:gPatDay>' + (timeM ? '' : '[T ]<_tTime:gPatTime>'))}</regex>`,
        );
        push(`</collectFieldsByRegex>`);
        push(
          `<setEventAttribute attr="deviceTime">toDateTime($_tMon, $_tDay, $_tYear, ${timeM ? '$' + targetFor(timeM) : '$_tTime'})</setEventAttribute>`,
        );
      }
      strategy.push(
        `${layout.id}: deviceTime from body field "${dateM.key}"${timeM ? ` and "${timeM.key}"` : ''}.`,
      );
    } else if (h.timestamp && hdr) {
      push(`<!-- Device time from syslog header -->`);
      push(
        h.type === 'RFC3164' && !/\d{4}\s+\d{1,2}:/.test(h.timestamp)
          ? `<setEventAttribute attr="deviceTime">toDateTime($_mon, $_day, $_time)</setEventAttribute>`
          : `<setEventAttribute attr="deviceTime">toDateTime($_mon, $_day, $_year, $_time)</setEventAttribute>`,
      );
      strategy.push(`${layout.id}: deviceTime from the syslog header timestamp.`);
    } else
      warnings.push({
        level: 'warning',
        code: 'NO_TIMESTAMP',
        message: `${layout.id}: no timestamp found — FortiSIEM will use the receive time.`,
      });
    if (dateM || (h.timestamp && hdr))
      warnings.push({
        level: 'warning',
        code: 'TODATETIME',
        message:
          'toDateTime() argument order and supported formats must be checked in the Conversion Functions page for your version.',
      });

    // severity
    const sevM = lm.find((m) => m.role === 'severity');
    if (sevM) {
      const numeric = sevM.type === 'int';
      if (numeric) push(`<setEventAttribute attr="eventSeverity">$_sev</setEventAttribute>`);
      else {
        const vals = [...new Set(lf.find((f) => f.key === sevM.key)?.samples || [])];
        push(`<!-- Text severity converted to 0-10 -->`);
        push(`<choose>`);
        vals.forEach((v) => {
          const n = severityFromText(v);
          if (n !== null) {
            push(`  <when test="$_sev = '${xa(v)}'">`);
            push(`    <setEventAttribute attr="eventSeverity">${n}</setEventAttribute>`);
            push(`  </when>`);
          }
        });
        push(`  <otherwise>`);
        push(`    <setEventAttribute attr="eventSeverity">3</setEventAttribute>`);
        push(`  </otherwise>`);
        push(`</choose>`);
        warnings.push({
          level: 'info',
          code: 'SEVERITY_MAP',
          message: `Severity text values (${vals.join(', ')}) were converted to numbers. Review the scale and add values not in the samples.`,
        });
      }
    }

    // event type
    const clsVals = layout.classifierValues || [];
    const clsM = lm.find((m) => m.role === 'classifier');
    const lPrefix = multi && layout.tag ? `${prefix}-${cleanName(layout.tag)}` : prefix;
    if (clsM && clsVals.length && options.eventTypeStrategy !== 'static') {
      if (clsM.status === 'custom' && clsM.attr) {
        push(`<setEventAttribute attr="${xa(clsM.attr)}">$_cls</setEventAttribute>`);
        customAttrs.set(clsM.attr, {
          name: clsM.attr,
          displayName: clsM.key,
          type: clsM.customType || 'string',
          sourceField: clsM.key,
        });
      }
      push(`<!-- Event type from "${clsM.key}" -->`);
      push(`<choose>`);
      clsVals.forEach((v) => {
        const et = `${lPrefix}-${cleanName(v)}`;
        eventTypes.set(et, {
          name: et,
          description: `${vendor} ${model} event where ${clsM.key} = ${v}`,
          sample: v,
        });
        push(`  <when test="$_cls = '${xa(v)}'">`);
        push(`    <setEventAttribute attr="eventType">${xa(et)}</setEventAttribute>`);
        push(`  </when>`);
      });
      const g = `${lPrefix}-Generic`;
      eventTypes.set(g, { name: g, description: `${vendor} ${model} event not seen in the samples` });
      push(`  <otherwise>`);
      push(`    <setEventAttribute attr="eventType">${xa(g)}</setEventAttribute>`);
      push(`  </otherwise>`);
      push(`</choose>`);
      strategy.push(
        `${layout.id}: eventType chosen from the value of "${clsM.key}" (${clsVals.length} values seen) with a Generic fallback.`,
      );
      if (clsVals.length >= 25)
        warnings.push({
          level: 'info',
          code: 'MANY_EVENT_TYPES',
          message:
            'Many distinct event IDs — consider combineMsgId() (verify in Built-in Functions) instead of one <when> per value.',
        });
    } else {
      const et = `${lPrefix}-Event`;
      eventTypes.set(et, { name: et, description: `${vendor} ${model} event` });
      push(`<setEventAttribute attr="eventType">${xa(et)}</setEventAttribute>`);
      strategy.push(`${layout.id}: no event ID field found — a single static eventType is assigned.`);
    }

    if (multi) {
      // layout detector: captures this layout's own recognizer text into _isLn
      const lrec = recognizerFor(layout, analysis, lf, events) || '.';
      extraPatterns[`patLayout${li + 1}`] = lrec;
      usedPatterns.add(`patLayout${li + 1}`);
      const det = `.*?<_isL${li + 1}:patLayout${li + 1}>`;
      body.push(
        `    <!-- ===== Layout ${layout.id} (${fmt}, ${layout.eventIdx.length} sample event(s)) ===== -->`,
      );
      body.push(`    <collectFieldsByRegex src="$_rawmsg">`);
      body.push(`      <regex>${cdata(det)}</regex>`);
      body.push(`    </collectFieldsByRegex>`);
      body.push(`    <when test="exist _isL${li + 1}">`);
      body.push(...out);
      body.push(`    </when>`);
      warnings.push({
        level: 'warning',
        code: 'LAYOUT_DETECT',
        message: `Layout ${layout.id} detection regex is a first draft — refine it so it matches only its own layout.`,
      });
    } else body.push(...out);
  });

  // recognizer
  const recParts = analysis.layouts
    .map((l) =>
      recognizerFor(
        l,
        analysis,
        analysis.fields.filter((f) => f.layout === l.id),
        events,
      ),
    )
    .filter(Boolean);
  const recognizer = recParts.length > 1 ? recParts.map((r) => `(?:${r})`).join('|') : recParts[0] || '';

  const allPat = { ...LOCAL_PATTERNS, ...extraPatterns };
  const patternDefs = [...usedPatterns].map((p) => `    <pattern name="${p}">${cdata(allPat[p])}</pattern>`);
  const tests = events.slice(0, 10).map((e) => `    <testEvent>${cdata(e)}</testEvent>`);
  const patternBlock = `  <patternDefinitions>\n${patternDefs.join('\n')}\n  </patternDefinitions>`;
  const recBlock = `  <eventFormatRecognizer>${cdata(recognizer)}</eventFormatRecognizer>`;
  const instrBlock = `  <parsingInstructions>\n${body.join('\n')}\n  </parsingInstructions>`;

  const xml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!-- Generated by Universal FortiSIEM AI Parser Studio (local engine) for ${xa(vendor)} ${xa(model)}.`,
    `     Draft only: run Validate and Test in Admin > Device Support > Parsers before enabling. -->`,
    `<eventParser name="${xa(parserName)}">`,
    `  <deviceType>`,
    `    <Vendor>${xa(vendor)}</Vendor>`,
    `    <Model>${xa(model)}</Model>`,
    `    <Version>ANY</Version>`,
    `  </deviceType>`,
    patternBlock,
    recBlock,
    `  <testEvents>`,
    ...tests,
    `  </testEvents>`,
    instrBlock,
    `</eventParser>`,
    '',
  ].join('\n');

  return {
    engine: 'local',
    parserName,
    xml,
    sections: {
      patternDefinitions: patternBlock.trim(),
      eventFormatRecognizer: recBlock.trim(),
      parsingInstructions: instrBlock.trim(),
    },
    localPatterns: Object.fromEntries([...usedPatterns].map((p) => [p, allPat[p]])),
    deviceType: { vendor, model, version: 'ANY' },
    customAttributes: [...customAttrs.values()],
    eventTypes: [...eventTypes.values()],
    strategy,
    warnings,
  };
}
