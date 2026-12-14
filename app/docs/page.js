'use client';
import { useEffect, useState } from 'react';
import { PageHeader, Badge, api } from '@/components/ui';

const SKELETON = `<eventParser name="VendorModelParser">
  <deviceType>
    <Vendor>Vendor</Vendor>
    <Model>Model</Model>
    <Version>ANY</Version>
  </deviceType>
  <patternDefinitions>
    <pattern name="patDQ"><![CDATA[[^"]*]]></pattern>
  </patternDefinitions>
  <eventFormatRecognizer><![CDATA[distinctive regex]]></eventFormatRecognizer>
  <testEvents>
    <testEvent><![CDATA[sample log]]></testEvent>
  </testEvents>
  <parsingInstructions>
    <collectFieldsByRegex src="$_rawmsg">
      <regex><![CDATA[<:gPatSyslogPRI>?<_mon:gPatMon>\\s+<_day:gPatDay>\\s+<_time:gPatTime>\\s+<_host:gPatHostName>\\s+<_body:gPatMesgBody>]]></regex>
    </collectFieldsByRegex>
    <collectAndSetAttrByKeyValuePair sep=" " src="$_body">
      <attrKeyMap attr="srcIpAddr" key="src="/>
    </collectAndSetAttrByKeyValuePair>
    <setEventAttribute attr="eventType">Vendor-Model-Event</setEventAttribute>
  </parsingInstructions>
</eventParser>`;

export default function Docs() {
  const [d, setD] = useState(null);
  useEffect(() => {
    api('/api/catalog?version=7.4')
      .then(setD)
      .catch(() => {});
  }, []);
  const p = d?.pack;
  return (
    <div>
      <PageHeader
        title="Documentation"
        subtitle="Official sources, the knowledge pack and how the generator decides"
      />
      <div className="px-6 lg:px-8 py-6 space-y-5 max-w-6xl">
        <div className="card">
          <div className="card-h">
            <div className="card-t">Official Fortinet documentation (only technical source)</div>
            {p && (
              <Badge tone="blue">
                {p.label} · pack built {p.builtAt}
              </Badge>
            )}
          </div>
          <ul className="p-5 grid md:grid-cols-2 gap-2 text-sm">
            {p?.sources.map((s) => (
              <li key={s.url}>
                <a className="text-blue-700 hover:underline" href={s.url} target="_blank" rel="noreferrer">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
          <div className="px-5 pb-4 text-xs text-slate-500">
            Unofficial blogs, community posts and public GitHub parsers are not used as authority. Anything
            not confirmed in these pages is marked &ldquo;requires manual verification&rdquo;.
          </div>
        </div>
        <div className="grid xl:grid-cols-2 gap-5">
          <div className="card">
            <div className="card-h">
              <div className="card-t">Parser structure</div>
            </div>
            <pre className="mono text-[11.5px] p-4 overflow-auto bg-slate-50/60">{SKELETON}</pre>
          </div>
          <div className="card">
            <div className="card-h">
              <div className="card-t">How a strategy is chosen</div>
            </div>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Log format</th>
                  <th>Extraction</th>
                </tr>
              </thead>
              <tbody>
                {[
                  [
                    'Syslog header (RFC 3164 / 5424 / ISO)',
                    'Header regex → _mon/_day/_time/_reptHost, rest into _body',
                  ],
                  ['key=value, simple values', 'collectAndSetAttrByKeyValuePair'],
                  [
                    'key="value" with separators inside quotes',
                    'One collectFieldsByRegex per field with a quoted-value pattern',
                  ],
                  ['CEF', 'Header regex on unescaped pipes, extension as key=value'],
                  ['LEEF', 'Header regex, attributes split on the LEEF delimiter'],
                  ['JSON (nested)', 'collectAndSetAttrByJSON with key paths (verify syntax)'],
                  [
                    'CSV / delimited',
                    'collectAndSetAttrByPos, or …PosWithQuotes when quoted values contain the separator',
                  ],
                  ['XML', 'One regex per element / attribute'],
                  ['Free text', 'Regex anchored on the fixed word before each value'],
                  ['Several layouts', 'Per-layout detection + <when> branches'],
                  ['Event ID field', '<choose>/<when> → eventType per value, Generic fallback'],
                ].map(([a, b]) => (
                  <tr key={a}>
                    <td className="font-medium">{a}</td>
                    <td className="text-slate-600">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="grid xl:grid-cols-2 gap-5">
          <div className="card">
            <div className="card-h">
              <div className="card-t">Parser functions in the knowledge pack</div>
            </div>
            <div className="overflow-auto max-h-[420px]">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Function / element</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[...(p?.functions || []), ...(p?.valueFunctions || [])].map((f) => (
                    <tr key={f.name}>
                      <td className="mono text-xs">
                        {f.name}
                        <div className="text-slate-500 font-normal break-all">{f.syntax}</div>
                      </td>
                      <td>
                        <Badge tone={f.verified ? 'green' : 'amber'}>
                          {f.verified ? 'confirmed' : 'verify'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="card">
            <div className="card-h">
              <div className="card-t">Built-in patterns used</div>
            </div>
            <div className="overflow-auto max-h-[420px]">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Pattern</th>
                    <th>Local approximation</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(p?.patterns || []).map((x) => (
                    <tr key={x.name}>
                      <td className="mono text-xs">{x.name}</td>
                      <td className="mono text-xs text-slate-500">{x.js}</td>
                      <td>
                        <Badge tone={x.verified ? 'green' : 'amber'}>
                          {x.verified ? 'confirmed' : 'verify'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="card p-5 text-sm text-slate-700 space-y-2">
          <div className="card-t">Restrictions this tool follows</div>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              No FortiSIEM REST API integration and no automatic deployment — you download the XML and
              configure it yourself.
            </li>
            <li>
              No hardcoded vendor templates — the parser is built from the structure of the log you provide.
            </li>
            <li>
              No invented attributes, functions or syntax — the AI can only choose catalog attributes
              (enforced by the JSON schema and re-checked on the server).
            </li>
            <li>
              Never reports a parser as FortiSIEM-validated. Only FortiSIEM Validate and Test confirm that.
            </li>
            <li>
              Useful security fields without a standard attribute are kept as custom attributes, not
              discarded.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
