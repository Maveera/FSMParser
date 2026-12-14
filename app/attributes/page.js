'use client';
import { useEffect, useRef, useState } from 'react';
import { PageHeader, Icon, Badge, Alert, api } from '@/components/ui';

export default function Attributes() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [csv, setCsv] = useState('');
  const [msg, setMsg] = useState(null);
  const [token, setToken] = useState('');
  const fileRef = useRef(null);
  const load = () =>
    api('/api/catalog?version=7.4')
      .then(setData)
      .catch((e) => setMsg({ tone: 'red', text: e.message }));
  useEffect(() => {
    load();
  }, []);
  const hdr = token ? { 'x-admin-token': token } : {};
  const doImport = async () => {
    try {
      const r = await api('/api/catalog', { method: 'POST', body: { csv }, headers: hdr });
      setMsg({
        tone: 'green',
        text: `Imported ${r.imported} attributes. They are now treated as verified for this installation.`,
      });
      setCsv('');
      load();
    } catch (e) {
      setMsg({ tone: 'red', text: e.message });
    }
  };
  const clear = async () => {
    if (!confirm('Remove imported attributes?')) return;
    try {
      await api('/api/catalog', { method: 'DELETE', headers: hdr });
      load();
    } catch (e) {
      setMsg({ tone: 'red', text: e.message });
    }
  };
  const attrs = (data?.attributes || []).filter(
    (a) =>
      (!q || `${a.name} ${a.display}`.toLowerCase().includes(q.toLowerCase())) &&
      (filter === 'all' ||
        (filter === 'verified' ? a.verified : filter === 'unverified' ? !a.verified : a.automatic)),
  );
  const src = {
    imported: ['green', 'Imported'],
    'official-docs': ['blue', 'Official docs'],
    starter: ['amber', 'Starter — verify'],
  };
  return (
    <div>
      <PageHeader
        title="Attribute Mapping"
        subtitle="The event attribute catalog the AI and the mapper are allowed to use"
      />
      <div className="px-6 lg:px-8 py-6 grid xl:grid-cols-[1fr_380px] gap-5">
        <div className="card">
          <div className="card-h flex-wrap">
            <div className="flex gap-1 -mb-3.5">
              {[
                ['all', 'All'],
                ['verified', 'Verified'],
                ['unverified', 'Needs verification'],
                ['auto', 'Set automatically'],
              ].map(([k, l]) => (
                <button
                  key={k}
                  className={`tab ${filter === k ? 'tab-on' : ''}`}
                  onClick={() => setFilter(k)}
                >
                  {l}
                </button>
              ))}
            </div>
            <input
              className="input !w-56 !py-1.5"
              placeholder="Search attributes…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="overflow-auto max-h-[680px]">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Attribute</th>
                  <th>Display name</th>
                  <th>Type</th>
                  <th>Source</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {attrs.map((a) => (
                  <tr key={a.name}>
                    <td className="mono text-xs font-medium">{a.name}</td>
                    <td>{a.display}</td>
                    <td>
                      <Badge>{a.type}</Badge>
                    </td>
                    <td>
                      <Badge tone={src[a.source]?.[0]}>{src[a.source]?.[1]}</Badge>
                    </td>
                    <td className="text-xs text-slate-500">
                      {a.automatic
                        ? 'Set automatically by FortiSIEM — parsers should not override'
                        : a.parserSet
                          ? 'Set within the parser'
                          : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="space-y-5">
          <div className="card">
            <div className="card-h">
              <div className="card-t">Import your FortiSIEM attributes</div>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <p className="text-slate-600">
                Export the list from <b>Admin &gt; Device Support &gt; Event Attributes</b> and import it
                here. Imported names become the verified catalog for your installation, including your
                existing custom attributes.
              </p>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.txt,.tsv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = () => setCsv(String(r.result));
                  r.readAsText(f);
                }}
              />
              <button className="btn-secondary w-full" onClick={() => fileRef.current?.click()}>
                <Icon name="upload" />
                Choose CSV file
              </button>
              <textarea
                className="input mono text-xs h-36"
                value={csv}
                onChange={(e) => setCsv(e.target.value)}
                placeholder={
                  'Name,Display Name,Type\nsrcIpAddr,Source IP,IP\n...  (or one attribute name per line)'
                }
              />
              {data && (
                <input
                  className="input"
                  type="password"
                  placeholder="Admin token (only if ADMIN_TOKEN is set)"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              )}
              <div className="flex gap-2">
                <button className="btn-primary flex-1" disabled={!csv.trim()} onClick={doImport}>
                  Import
                </button>
                {data?.importedCount > 0 && (
                  <button className="btn-danger" onClick={clear}>
                    Clear ({data.importedCount})
                  </button>
                )}
              </div>
              {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
            </div>
          </div>
          <div className="card">
            <div className="card-h">
              <div className="card-t">Mapping status legend</div>
            </div>
            <div className="p-5 space-y-2 text-sm">
              <div className="flex gap-2">
                <Badge tone="green">Verified standard</Badge>
                <span className="text-slate-600">In official docs or your import</span>
              </div>
              <div className="flex gap-2">
                <Badge tone="amber">Requires manual verification</Badge>
                <span className="text-slate-600">Starter catalog, type mismatch or low confidence</span>
              </div>
              <div className="flex gap-2">
                <Badge tone="violet">Custom attribute</Badge>
                <span className="text-slate-600">Must be created in FortiSIEM first</span>
              </div>
              <div className="flex gap-2">
                <Badge>Unmapped</Badge>
                <span className="text-slate-600">Not extracted</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
