'use client';
import { useEffect, useRef, useState } from 'react';
import { PageHeader, Icon, Badge, Alert, api, SETTINGS_CHANGED } from '@/components/ui';

export default function Settings() {
  const [s, setS] = useState(null);
  const [form, setForm] = useState({ model: '', temperature: 0.1, defaultVersion: '7.4', baseUrl: '' });
  const [apiKey, setApiKey] = useState('');
  const [msg, setMsg] = useState(null);
  const [refs, setRefs] = useState([]);
  const [ref, setRef] = useState({ name: '', xml: '' });
  const fileRef = useRef(null);
  const load = () => {
    api('/api/settings').then((d) => {
      setS(d);
      setForm({
        model: d.model,
        temperature: d.temperature,
        defaultVersion: d.defaultVersion,
        baseUrl: d.baseUrl,
      });
    });
    api('/api/reference-parsers').then((d) => setRefs(d.items));
  };
  useEffect(() => {
    load();
  }, []);
  const save = async () => {
    try {
      await api('/api/settings', { method: 'POST', body: apiKey ? { ...form, apiKey } : form });
      setApiKey('');
      setMsg({ tone: 'green', text: 'Settings saved in this browser.' });
      window.dispatchEvent(new Event(SETTINGS_CHANGED));
      load();
    } catch (e) {
      setMsg({ tone: 'red', text: e.message });
    }
  };
  const removeKey = async () => {
    if (!confirm('Remove the saved OpenAI API key from this browser?')) return;
    await api('/api/settings', { method: 'POST', body: { apiKey: '' } });
    setMsg({ tone: 'green', text: 'API key removed. The local engine will be used.' });
    window.dispatchEvent(new Event(SETTINGS_CHANGED));
    load();
  };
  const addRef = async () => {
    try {
      await api('/api/reference-parsers', { method: 'POST', body: ref });
      setRef({ name: '', xml: '' });
      setMsg({ tone: 'green', text: 'Reference parser added.' });
      load();
    } catch (e) {
      setMsg({ tone: 'red', text: e.message });
    }
  };
  const delRef = async (id) => {
    await api(`/api/reference-parsers?id=${id}`, { method: 'DELETE' });
    load();
  };
  return (
    <div>
      <PageHeader
        title="AI Settings"
        subtitle="Model and generation settings. Everything here is saved only in this browser."
      />
      <div className="px-6 lg:px-8 py-6 grid xl:grid-cols-2 gap-5 max-w-6xl">
        <div className="space-y-5">
          <div className="card">
            <div className="card-h">
              <div className="card-t">AI connection</div>
              {s && (
                <Badge tone={s.aiConfigured ? 'green' : 'amber'}>
                  {s.aiConfigured ? 'API key configured' : 'No API key'}
                </Badge>
              )}
            </div>
            <div className="p-5 text-sm space-y-3">
              <div>
                <label className="label">OpenAI API key</label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    className="input mono"
                    autoComplete="off"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={s?.aiConfigured ? '•••••••• saved — type to replace' : 'sk-…'}
                  />
                  {s?.aiConfigured && (
                    <button className="btn-secondary" onClick={removeKey}>
                      <Icon name="trash" />
                      Remove
                    </button>
                  )}
                </div>
                <div className="flex gap-2 mt-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                  <Icon name="lock" className="h-4 w-4 shrink-0 text-slate-500" />
                  <span>
                    Optional. Your key is saved only in this browser (localStorage) and sent only to{' '}
                    <span className="mono">{s?.baseUrlHost}</span>. Without a key, the local engine is used
                    and no data leaves your browser. Use a key with a spending limit, and avoid saving it on
                    shared computers.
                  </span>
                </div>
              </div>
              <div>
                <label className="label">API endpoint</label>
                <input
                  className="input mono"
                  value={form.baseUrl}
                  onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
                  placeholder="https://api.openai.com/v1"
                />
                <p className="text-xs text-slate-500 mt-1">
                  Any OpenAI-compatible endpoint that allows browser requests (CORS).
                </p>
              </div>
              <div>
                <label className="label">Model</label>
                <input
                  className="input mono"
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  placeholder="gpt-4.1"
                />
                <p className="text-xs text-slate-500 mt-1">
                  Any OpenAI chat model that supports structured outputs (JSON schema).
                </p>
              </div>
              <div>
                <label className="label">Temperature ({form.temperature})</label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  className="w-full"
                  value={form.temperature}
                  onChange={(e) => setForm({ ...form, temperature: +e.target.value })}
                />
                <p className="text-xs text-slate-500">
                  Low values give more consistent parsers. Ignored for reasoning models.
                </p>
              </div>
              <div>
                <label className="label">Default FortiSIEM version</label>
                <select
                  className="input"
                  value={form.defaultVersion}
                  onChange={(e) => setForm({ ...form, defaultVersion: e.target.value })}
                >
                  {['7.4', '7.3', '7.2', '7.1', '6.7'].map((v) => (
                    <option key={v} value={v}>
                      FortiSIEM {v}.x
                    </option>
                  ))}
                </select>
              </div>
              <button className="btn-primary" onClick={save}>
                Save settings
              </button>
              {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
            </div>
          </div>
          <div className="card p-5 text-sm space-y-2">
            <div className="card-t">Data handling</div>
            <ul className="list-disc pl-5 text-slate-600 space-y-1">
              <li>The app runs entirely in your browser. There is no server and no shared database.</li>
              <li>Logs are sanitized in your browser before analysis and before storage.</li>
              <li>With the AI engine, sanitized samples are sent to the API endpoint above.</li>
              <li>In &ldquo;Local engine only&rdquo; mode nothing is sent to OpenAI.</li>
              <li>
                History stores sanitized samples only, in this browser. Clearing site data deletes it; delete
                it any time from Parser History.
              </li>
            </ul>
          </div>
        </div>
        <div className="card">
          <div className="card-h">
            <div className="card-t">Reference parsers</div>
            <Badge>{refs.length}</Badge>
          </div>
          <div className="p-5 space-y-3 text-sm">
            <p className="text-slate-600">
              Add your own working FortiSIEM parsers (for example two or more you already run). The AI uses
              them as style references for naming, comments and structure. They never override the official
              knowledge pack.
            </p>
            <input
              className="input"
              placeholder="Name (optional)"
              value={ref.name}
              onChange={(e) => setRef({ ...ref, name: e.target.value })}
            />
            <input
              ref={fileRef}
              type="file"
              accept=".xml,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = new FileReader();
                r.onload = () =>
                  setRef({ name: ref.name || f.name.replace(/\.\w+$/, ''), xml: String(r.result) });
                r.readAsText(f);
                e.target.value = '';
              }}
            />
            <textarea
              className="input mono text-xs h-40"
              placeholder="<eventParser name=…> … </eventParser>"
              value={ref.xml}
              onChange={(e) => setRef({ ...ref, xml: e.target.value })}
            />
            <div className="flex gap-2">
              <button className="btn-secondary" onClick={() => fileRef.current?.click()}>
                <Icon name="upload" />
                Upload XML
              </button>
              <button className="btn-primary" disabled={!ref.xml.trim()} onClick={addRef}>
                <Icon name="plus" />
                Add reference parser
              </button>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {refs.map((r) => (
                <div key={r.id} className="px-3 py-2 flex items-center justify-between">
                  <div>
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-slate-500">
                      {(r.size / 1024).toFixed(1)} KB · {new Date(r.created_at).toLocaleDateString()}
                    </div>
                  </div>
                  <button className="btn-ghost text-red-600 !px-2" onClick={() => delRef(r.id)}>
                    <Icon name="trash" />
                  </button>
                </div>
              ))}
              {!refs.length && (
                <div className="px-3 py-6 text-center text-slate-500">No reference parsers yet.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
