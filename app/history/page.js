'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PageHeader, Icon, Badge, Alert, api, download } from '@/components/ui';

export default function History() {
  const [items, setItems] = useState(null);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const load = () =>
    api('/api/history')
      .then((d) => setItems(d.items))
      .catch((e) => setErr(e.message));
  useEffect(() => {
    load();
  }, []);
  const del = async (id) => {
    if (!confirm('Delete this parser draft?')) return;
    await api(`/api/history/${id}`, { method: 'DELETE' });
    load();
  };
  const delAll = async () => {
    if (!confirm('Delete ALL parser history? This cannot be undone.')) return;
    await api('/api/history', { method: 'DELETE' });
    load();
  };
  const dl = async (id) => {
    const p = await api(`/api/history/${id}`);
    download(`${p.name}.xml`, p.xml);
  };
  const rows = (items || []).filter(
    (p) => !q || `${p.name} ${p.vendor} ${p.model}`.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <div>
      <PageHeader
        title="Parser History"
        subtitle="Drafts are stored locally in SQLite with sanitized samples only"
      >
        <button className="btn-danger" onClick={delAll} disabled={!items?.length}>
          <Icon name="trash" />
          Delete all history
        </button>
      </PageHeader>
      <div className="px-6 lg:px-8 py-6 space-y-4">
        {err && <Alert tone="red">{err}</Alert>}
        <input
          className="input max-w-sm"
          placeholder="Search parser, vendor or model…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="card overflow-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Parser name</th>
                <th>Vendor / model</th>
                <th>FortiSIEM</th>
                <th>Engine</th>
                <th>Checks</th>
                <th>Created</th>
                <th>Updated</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="mono text-xs font-medium">{p.name}</td>
                  <td>
                    {p.vendor} · {p.model}
                  </td>
                  <td>{p.fsm_version}</td>
                  <td>
                    <Badge tone={p.engine === 'ai' ? 'blue' : 'slate'}>{p.engine}</Badge>
                  </td>
                  <td className="space-x-1">
                    <Badge tone={p.errors ? 'red' : 'green'}>{p.errors} err</Badge>
                    <Badge tone="amber">{p.warnings} warn</Badge>
                  </td>
                  <td className="text-xs text-slate-500">{new Date(p.created_at).toLocaleString()}</td>
                  <td className="text-xs text-slate-500">{new Date(p.updated_at).toLocaleString()}</td>
                  <td className="text-right whitespace-nowrap">
                    <Link href={`/generate?id=${p.id}`} className="btn-ghost !px-2">
                      <Icon name="edit" />
                      Open
                    </Link>
                    <button className="btn-ghost !px-2" onClick={() => dl(p.id)}>
                      <Icon name="download" />
                      XML
                    </button>
                    <button className="btn-ghost !px-2 text-red-600" onClick={() => del(p.id)}>
                      <Icon name="trash" />
                    </button>
                  </td>
                </tr>
              ))}
              {items && !rows.length && (
                <tr>
                  <td colSpan={8} className="text-center text-slate-500 py-10">
                    No parser drafts{q ? ' match your search' : ' yet'}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
