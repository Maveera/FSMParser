'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PageHeader, Icon, Badge, Alert, api } from '@/components/ui';

export default function Dashboard() {
  const [s, setS] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api('/api/status')
      .then(setS)
      .catch((e) => setErr(e.message));
  }, []);
  const cards = s
    ? [
        {
          label: 'Parser drafts',
          value: s.parsers.total,
          sub: `${s.parsers.clean} without blocking errors`,
          icon: 'file',
        },
        {
          label: 'AI engine',
          value: s.ai.configured ? 'Connected' : 'Local only',
          sub: s.ai.configured ? s.ai.model : 'Add an API key in AI Settings',
          icon: 'spark',
          tone: s.ai.configured ? 'text-emerald-600' : 'text-amber-600',
        },
        {
          label: 'Imported attributes',
          value: s.catalog.imported,
          sub: s.catalog.imported ? 'From your FortiSIEM export' : 'Using starter catalog',
          icon: 'table',
        },
        {
          label: 'Reference parsers',
          value: s.references,
          sub: 'Your own parsers used as style examples',
          icon: 'book',
        },
      ]
    : [];
  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Universal FortiSIEM AI Parser Studio">
        <Link href="/generate" className="btn-primary">
          <Icon name="spark" />
          New parser
        </Link>
      </PageHeader>
      <div className="px-6 lg:px-8 py-6 space-y-6">
        {err && <Alert tone="red">{err}</Alert>}
        <div className="rounded-xl bg-gradient-to-br from-navy-800 to-navy-600 text-white p-6 lg:p-8 relative overflow-hidden">
          <div className="absolute -right-10 -top-10 h-56 w-56 rounded-full bg-blue-500/20 blur-2xl" />
          <div className="relative max-w-3xl">
            <div className="text-xs uppercase tracking-widest text-blue-200 font-semibold">
              Any log in → FortiSIEM parser XML out
            </div>
            <h2 className="text-2xl font-semibold mt-2">
              Paste a raw log from any device or application and get a draft FortiSIEM parser with mappings,
              validation and setup steps.
            </h2>
            <div className="mt-5 flex flex-wrap gap-2 text-sm">
              {['Syslog', 'CEF', 'LEEF', 'JSON', 'XML', 'Key-value', 'CSV', 'Free text'].map((f) => (
                <span key={f} className="rounded-full bg-white/10 px-3 py-1">
                  {f}
                </span>
              ))}
            </div>
            <Link href="/generate" className="mt-6 inline-flex btn bg-white text-navy-900 hover:bg-blue-50">
              <Icon name="play" />
              Start with a log sample
            </Link>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {cards.map((c) => (
            <div key={c.label} className="card p-5 flex gap-4 items-start">
              <div className="h-10 w-10 rounded-lg bg-blue-50 text-blue-600 grid place-items-center">
                <Icon name={c.icon} className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c.label}</div>
                <div className={`text-2xl font-semibold mt-0.5 ${c.tone || 'text-slate-900'}`}>{c.value}</div>
                <div className="text-xs text-slate-500 mt-0.5 truncate">{c.sub}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="grid xl:grid-cols-3 gap-5">
          <div className="card xl:col-span-2">
            <div className="card-h">
              <div className="card-t">Recent parsers</div>
              <Link href="/history" className="text-sm text-blue-600 hover:underline">
                View all
              </Link>
            </div>
            {s?.parsers.recent.length ? (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Parser</th>
                    <th>Device</th>
                    <th>Version</th>
                    <th>Checks</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {s.parsers.recent.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td>
                        <Link
                          href={`/generate?id=${p.id}`}
                          className="mono text-xs font-medium text-blue-700 hover:underline"
                        >
                          {p.name}
                        </Link>
                      </td>
                      <td>
                        {p.vendor} · {p.model}
                      </td>
                      <td>{p.fsm_version}</td>
                      <td>
                        <Badge tone={p.errors ? 'red' : 'green'}>
                          {p.errors ? `${p.errors} errors` : 'clean'}
                        </Badge>
                      </td>
                      <td className="text-xs text-slate-500">{new Date(p.updated_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-8 text-center text-sm text-slate-500">
                No parsers yet.{' '}
                <Link href="/generate" className="text-blue-600 hover:underline">
                  Generate your first parser
                </Link>
                .
              </div>
            )}
          </div>
          <div className="card">
            <div className="card-h">
              <div className="card-t">How it works</div>
            </div>
            <ol className="p-5 space-y-3 text-sm">
              {[
                'Select FortiSIEM version and paste or upload logs',
                'Secrets are masked; you confirm the sanitized preview',
                'Vendor, format, header and fields are identified',
                'Fields are mapped to catalog attributes — you review and edit',
                'Parser XML is generated from the real log structure',
                'Automatic checks, local simulation and AI review run',
                'Download the XML and follow the FortiSIEM setup steps',
              ].map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className="h-5 w-5 shrink-0 rounded-full bg-blue-100 text-blue-700 text-xs font-semibold grid place-items-center">
                    {i + 1}
                  </span>
                  <span className="text-slate-700">{t}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
        {s?.vendors.length > 0 && (
          <div className="card">
            <div className="card-h">
              <div className="card-t">Parsers by vendor</div>
            </div>
            <div className="p-5 flex flex-wrap gap-2">
              {s.vendors.map(([v, n]) => (
                <Badge key={v} tone="blue">
                  {v} · {n}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
