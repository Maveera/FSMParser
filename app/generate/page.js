'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  PageHeader,
  Icon,
  Badge,
  Alert,
  Spinner,
  STATUS,
  LEVEL,
  api,
  download,
  useCopy,
} from '@/components/ui';
import XmlEditor from '@/components/XmlEditor';

const VERSIONS = ['7.4', '7.3', '7.2', '7.1', '6.7'];
const STEPS = ['Source & Logs', 'Log Analysis', 'Attribute Mapping', 'Parser & Validation'];
const HAZARD_TEXT = {
  'quoted-value-contains-separator': 'Quoted values contain the separator',
  'embedded-commas': 'Embedded commas inside quoted values',
  'escaped-characters': 'Escaped characters',
  'nested-json': 'Nested JSON',
  'json-arrays': 'JSON arrays',
  'multiline-events': 'Multiline events',
  'unquoted-value-with-spaces': 'Unquoted values with spaces',
  'repeated-fields': 'Repeated fields',
  'optional-fields': 'Optional / missing fields',
  'multiple-event-layouts': 'Multiple event layouts',
  'variable-length-message': 'Variable-length message',
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Generator />
    </Suspense>
  );
}

function Stepper({ step, setStep, maxStep }) {
  return (
    <ol className="flex flex-wrap items-center gap-2">
      {STEPS.map((s, i) => {
        const n = i + 1;
        const done = n < step;
        const on = n === step;
        const can = n <= maxStep;
        return (
          <li key={s} className="flex items-center gap-2">
            <button
              disabled={!can}
              onClick={() => setStep(n)}
              className={`flex items-center gap-2 rounded-full pl-1 pr-3 py-1 text-sm font-medium transition ${on ? 'bg-blue-600 text-white' : done ? 'bg-blue-50 text-blue-700 hover:bg-blue-100' : 'bg-slate-100 text-slate-400'}`}
            >
              <span
                className={`h-6 w-6 rounded-full grid place-items-center text-xs ${on ? 'bg-white/20' : done ? 'bg-blue-600 text-white' : 'bg-white text-slate-400'}`}
              >
                {done ? <Icon name="check" className="h-3.5 w-3.5" /> : n}
              </span>
              {s}
            </button>
            {i < STEPS.length - 1 && <Icon name="chevron" className="h-4 w-4 text-slate-300" />}
          </li>
        );
      })}
    </ol>
  );
}

function Generator() {
  const router = useRouter();
  const params = useSearchParams();
  const copy = useCopy();
  const fileRef = useRef(null);

  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const [version, setVersion] = useState('7.4');
  const [engine, setEngine] = useState('auto');
  const [settings, setSettings] = useState(null);
  const [deviceMode, setDeviceMode] = useState('auto');
  const [device, setDevice] = useState({ vendor: '', model: '' });
  const [logs, setLogs] = useState('');
  const [sanOpts, setSanOpts] = useState({
    maskInternalIps: false,
    maskHostnames: false,
    maskUsernames: false,
  });
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [res, setRes] = useState(null);
  const [mappings, setMappings] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [out, setOut] = useState(null);
  const [xml, setXml] = useState('');
  const [validation, setValidation] = useState(null);
  const [tab, setTab] = useState('xml');
  const [refine, setRefine] = useState('');
  const [savedId, setSavedId] = useState(null);
  const [toast, setToast] = useState('');
  const [mapFilter, setMapFilter] = useState('all');

  const flash = (t) => {
    setToast(t);
    setTimeout(() => setToast(''), 2200);
  };
  const go = (n) => {
    setStep(n);
    setMaxStep((m) => Math.max(m, n));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    api('/api/settings')
      .then((s) => {
        setSettings(s);
        setVersion(s.defaultVersion || '7.4');
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    api(`/api/catalog?version=${version}`)
      .then((c) => setCatalog(c.attributes))
      .catch(() => {});
  }, [version]);

  // reopen from history
  useEffect(() => {
    const id = params.get('id');
    if (!id) return;
    api(`/api/history/${id}`)
      .then((p) => {
        setSavedId(p.id);
        setVersion(p.fsm_version || '7.4');
        setLogs(p.sample || '');
        setDevice({ vendor: p.vendor || '', model: p.model || '' });
        setDeviceMode('custom');
        setRes({
          analysis: p.analysis,
          mappings: p.mappings,
          ai: { used: p.engine === 'ai' },
          pack: { label: `FortiSIEM ${p.fsm_version}` },
        });
        setMappings(p.mappings || []);
        setOut(p.output);
        setXml(p.xml || '');
        setValidation(p.output?.validation || null);
        setPreview({ sanitized: p.sample, findings: [] });
        setMaxStep(4);
        setStep(4);
      })
      .catch((e) => setError(e.message));
  }, [params]);

  const devPayload = () => (deviceMode === 'custom' && device.vendor ? device : {});

  async function onSanitize() {
    setError('');
    setBusy('sanitize');
    try {
      const p = await api('/api/sanitize', { method: 'POST', body: { text: logs, options: sanOpts } });
      setPreview(p);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function onAnalyze() {
    setError('');
    setBusy('analyze');
    try {
      const r = await api('/api/analyze', {
        method: 'POST',
        body: { text: preview.sanitized, version, device: devPayload(), engine, sanitizeOptions: sanOpts },
      });
      setRes(r);
      setMappings(r.mappings);
      setOut(null);
      setXml('');
      setValidation(null);
      setSavedId(null);
      if (deviceMode === 'auto')
        setDevice({ vendor: r.analysis.vendor.vendor, model: r.analysis.vendor.model });
      go(2);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function onGenerate(refineText) {
    setError('');
    setBusy('generate');
    try {
      const dev = device.vendor
        ? device
        : { vendor: res.analysis.vendor.vendor, model: res.analysis.vendor.model };
      const g = await api('/api/generate', {
        method: 'POST',
        body: { analysis: res.analysis, mappings, device: dev, version, engine, refine: refineText || '' },
      });
      setOut(g);
      setXml(g.xml);
      setValidation(g.validation);
      setTab('xml');
      go(4);
      const saved = await api('/api/history', {
        method: 'POST',
        body: {
          id: savedId,
          name: g.parserName,
          vendor: dev.vendor,
          model: dev.model,
          fsmVersion: version,
          packVersion: g.pack.id,
          engine: g.engine,
          sample: preview?.sanitized || logs,
          xml: g.xml,
          mappings,
          analysis: res.analysis,
          validation: g.validation.summary,
          output: g,
        },
      });
      setSavedId(saved.id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function onRevalidate() {
    setBusy('validate');
    try {
      const v = await api('/api/validate', {
        method: 'POST',
        body: { xml, version, customAttributes: out?.customAttributes || [] },
      });
      setValidation(v);
      const nextOut = { ...out, xml, validation: v };
      setOut(nextOut);
      if (savedId)
        await api('/api/history', {
          method: 'POST',
          body: {
            id: savedId,
            name: out.parserName,
            vendor: device.vendor,
            model: device.model,
            fsmVersion: version,
            packVersion: out.pack?.id,
            engine: out.engine,
            sample: preview?.sanitized || logs,
            xml,
            mappings,
            analysis: res.analysis,
            validation: v.summary,
            output: nextOut,
          },
        });
      flash(
        v.summary.errors ? `${v.summary.errors} error(s) found` : 'No blocking errors in automatic checks',
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  function reset() {
    setStep(1);
    setMaxStep(1);
    setRes(null);
    setOut(null);
    setXml('');
    setPreview(null);
    setLogs('');
    setSavedId(null);
    setError('');
    setDevice({ vendor: '', model: '' });
    setDeviceMode('auto');
    router.replace('/generate');
  }

  function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 500000) {
      setError('File is larger than 500 KB. Use a smaller, representative sample.');
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      setLogs(String(r.result));
      setPreview(null);
    };
    r.readAsText(f);
    e.target.value = '';
  }

  const eventsCount = useMemo(
    () => logs.split('\n').filter((l) => l.trim() && !/^\s/.test(l)).length,
    [logs],
  );

  return (
    <div>
      <PageHeader
        title="Universal Parser Generator"
        subtitle="Any log in → analysis → attribute mapping → FortiSIEM parser XML out"
      >
        {step > 1 && (
          <button className="btn-secondary" onClick={reset}>
            <Icon name="plus" />
            Generate another parser
          </button>
        )}
      </PageHeader>
      <div className="px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Stepper step={step} setStep={setStep} maxStep={maxStep} />
          {res && (
            <div className="flex items-center gap-2 text-xs">
              <Badge tone={res.ai?.used ? 'blue' : 'slate'}>
                {res.ai?.used ? `AI analysis · ${res.ai.model || ''}` : 'Local engine analysis'}
              </Badge>
              <Badge tone="slate">{res.pack?.label}</Badge>
            </div>
          )}
        </div>
        {error && (
          <Alert tone="red" title="Something went wrong">
            {error}
          </Alert>
        )}
        {res?.ai?.error && step >= 2 && step < 4 && (
          <Alert tone="amber" title="AI analysis unavailable — local engine results shown">
            {res.ai.error.message}
          </Alert>
        )}

        {step === 1 && (
          <div className="grid xl:grid-cols-[340px_1fr] gap-5">
            <div className="space-y-5">
              <div className="card">
                <div className="card-h">
                  <div className="card-t">1. FortiSIEM version</div>
                </div>
                <div className="p-5 space-y-4">
                  <div>
                    <label className="label">Target version</label>
                    <select className="input" value={version} onChange={(e) => setVersion(e.target.value)}>
                      {VERSIONS.map((v) => (
                        <option key={v} value={v}>
                          FortiSIEM {v}.x
                        </option>
                      ))}
                    </select>
                    {version !== '7.4' && (
                      <p className="text-xs text-amber-700 mt-1.5">
                        No dedicated knowledge pack for {version} yet — the 7.4 pack is used. Import your
                        attribute export to align the catalog.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="label">Engine</label>
                    <select className="input" value={engine} onChange={(e) => setEngine(e.target.value)}>
                      <option value="auto">AI (OpenAI) with local engine checks</option>
                      <option value="local">Local engine only (no data leaves your browser)</option>
                    </select>
                    {settings && !settings.aiConfigured && engine === 'auto' && (
                      <p className="text-xs text-amber-700 mt-1.5">
                        No OpenAI API key in AI Settings — the local engine will be used.
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <div className="card">
                <div className="card-h">
                  <div className="card-t">2. Log source</div>
                </div>
                <div className="p-5 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ['auto', 'Auto-detect', 'Identify vendor from the log'],
                      ['custom', 'Unknown / Custom', 'Enter vendor & model'],
                    ].map(([k, t, d]) => (
                      <button
                        key={k}
                        onClick={() => setDeviceMode(k)}
                        className={`text-left rounded-lg border p-3 transition ${deviceMode === k ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/20' : 'border-slate-200 hover:border-slate-300'}`}
                      >
                        <div className="text-sm font-semibold text-slate-800">{t}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{d}</div>
                      </button>
                    ))}
                  </div>
                  {deviceMode === 'custom' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="label">Vendor</label>
                        <input
                          className="input"
                          value={device.vendor}
                          onChange={(e) => setDevice({ ...device, vendor: e.target.value })}
                          placeholder="e.g. Acme"
                        />
                      </div>
                      <div>
                        <label className="label">Model / Product</label>
                        <input
                          className="input"
                          value={device.model}
                          onChange={(e) => setDevice({ ...device, model: e.target.value })}
                          placeholder="e.g. PayGateway"
                        />
                      </div>
                    </div>
                  )}
                  <p className="text-xs text-slate-500">
                    Any source works: firewalls, WAF, EDR, OS, AD, cloud, DNS/DHCP, proxies, mail, containers
                    or your own application. FortiSIEM ships parsers for many common devices — check for an
                    existing system parser first.
                  </p>
                </div>
              </div>
              <div className="card">
                <div className="card-h">
                  <div className="card-t">Sanitization</div>
                  <Icon name="lock" className="h-4 w-4 text-slate-400" />
                </div>
                <div className="p-5 space-y-2 text-sm">
                  <p className="text-xs text-slate-500 mb-2">
                    Passwords, tokens, cookies, session IDs, JWTs and emails are always masked in your browser
                    before analysis. Placeholders keep the same shape so regexes still work.
                  </p>
                  {[
                    ['maskInternalIps', 'Also mask internal (RFC 1918) IPs'],
                    ['maskHostnames', 'Also mask hostnames'],
                    ['maskUsernames', 'Also mask usernames'],
                  ].map(([k, l]) => (
                    <label key={k} className="flex items-center gap-2 text-slate-700">
                      <input
                        type="checkbox"
                        className="rounded"
                        checked={sanOpts[k]}
                        onChange={(e) => {
                          setSanOpts({ ...sanOpts, [k]: e.target.checked });
                          setPreview(null);
                        }}
                      />
                      {l}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="card flex flex-col">
              <div className="card-h">
                <div className="card-t">3. Raw log samples</div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".txt,.log,.json,.csv,.xml"
                    className="hidden"
                    onChange={onFile}
                  />
                  <button className="btn-secondary !py-1.5" onClick={() => fileRef.current?.click()}>
                    <Icon name="upload" />
                    Upload file
                  </button>
                  <button
                    className="btn-ghost !py-1.5"
                    onClick={() => {
                      setLogs('');
                      setPreview(null);
                    }}
                  >
                    <Icon name="trash" />
                    Clear
                  </button>
                </div>
              </div>
              <div className="p-5 flex-1 flex flex-col gap-3">
                <textarea
                  className="input mono flex-1 min-h-[340px] text-[12.5px] leading-relaxed"
                  spellCheck={false}
                  value={logs}
                  onChange={(e) => {
                    setLogs(e.target.value);
                    setPreview(null);
                  }}
                  placeholder={
                    'Paste one or more raw log events from the same source (one per line; indented lines continue the previous event).\nMore samples of different event types give a better parser.'
                  }
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-500">
                    {eventsCount} event(s) · {logs.length.toLocaleString()} characters
                  </span>
                  {!preview && (
                    <button className="btn-primary" disabled={!logs.trim() || busy} onClick={onSanitize}>
                      {busy === 'sanitize' ? <Spinner /> : <Icon name="eye" />}Preview sanitized logs
                    </button>
                  )}
                </div>
                {preview && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50">
                    <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-slate-800">
                        Sanitized preview — this is what will be analyzed and stored
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {preview.findings.length ? (
                          preview.findings.map((f) => (
                            <Badge key={f.type} tone="amber">
                              {f.type} ×{f.count}
                            </Badge>
                          ))
                        ) : (
                          <Badge tone="green">No secrets detected</Badge>
                        )}
                      </div>
                    </div>
                    {preview.findings.length > 0 && (
                      <div className="px-4 pt-3">
                        <Alert tone="amber">
                          Sensitive values (passwords, cookies, tokens, session IDs) were found and masked.
                          Review the preview before continuing.
                        </Alert>
                      </div>
                    )}
                    <pre className="mono text-[12px] p-4 max-h-56 overflow-auto whitespace-pre-wrap break-all text-slate-700">
                      {preview.sanitized}
                    </pre>
                    <div className="px-4 py-3 border-t border-slate-200 flex justify-end gap-2">
                      <button className="btn-secondary" onClick={() => setPreview(null)}>
                        Edit logs
                      </button>
                      <button className="btn-primary" disabled={!!busy} onClick={onAnalyze}>
                        {busy === 'analyze' ? (
                          <>
                            <Spinner />
                            Analyzing…
                          </>
                        ) : (
                          <>
                            <Icon name="spark" />
                            Confirm & Analyze{engine === 'auto' && settings?.aiConfigured ? ' with AI' : ''}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {step === 2 && res && <AnalysisView res={res} onNext={() => go(3)} />}

        {step === 3 && res && (
          <MappingView
            mappings={mappings}
            setMappings={setMappings}
            catalog={catalog}
            filter={mapFilter}
            setFilter={setMapFilter}
            device={device}
            setDevice={setDevice}
            busy={busy}
            onGenerate={() => onGenerate('')}
            aiOn={engine === 'auto' && settings?.aiConfigured}
          />
        )}

        {step === 4 && out && (
          <OutputView
            out={out}
            xml={xml}
            setXml={setXml}
            validation={validation}
            tab={tab}
            setTab={setTab}
            busy={busy}
            onRevalidate={onRevalidate}
            onRegenerate={() => onGenerate(refine)}
            refine={refine}
            setRefine={setRefine}
            onEditMapping={() => go(3)}
            onAnother={reset}
            copy={async (t) => {
              if (await copy(t)) flash('Copied to clipboard');
            }}
            mappings={mappings}
            savedId={savedId}
          />
        )}
      </div>
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-navy-900 text-white text-sm px-4 py-2.5 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-[15px] font-semibold text-slate-900 break-words">{value}</div>
      {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
    </div>
  );
}

function AnalysisView({ res, onNext }) {
  const a = res.analysis;
  const ai = res.aiAnalysis;
  const meaning = new Map(res.mappings.map((m) => [m.fieldId, m]));
  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-3">
        <Stat
          label="Vendor / product"
          value={`${a.vendor.vendor} · ${a.vendor.model}`}
          sub={
            <span className="flex items-center gap-1.5 mt-1">
              <Badge
                tone={
                  a.vendor.confidence === 'high'
                    ? 'green'
                    : a.vendor.confidence === 'medium'
                      ? 'blue'
                      : 'amber'
                }
              >
                {a.vendor.confidence} confidence
              </Badge>
            </span>
          }
        />
        <Stat label="Category" value={a.vendor.category || '—'} sub={a.vendor.basis} />
        <Stat
          label="Log format"
          value={ai?.logFormat || a.formats.join(', ').replace(/_/g, ' ')}
          sub={`Header: ${a.headerTypes.join(', ')}`}
        />
        <Stat
          label="Events / layouts"
          value={`${a.eventCount} / ${a.layouts.length}`}
          sub={`${a.fields.length} fields detected`}
        />
        <Stat
          label="Timestamp"
          value={ai?.timestampFormat || a.timestampFormats.join(', ') || a.header.timestamp || 'Not found'}
          sub={ai?.headerDescription?.slice(0, 90)}
        />
      </div>
      {a.vendor.vendor === 'Unknown' && (
        <Alert tone="blue">
          The vendor could not be identified. Generic analysis was used — you can set the vendor and model on
          the next step.
        </Alert>
      )}
      <div className="grid xl:grid-cols-3 gap-5">
        <div className="card xl:col-span-1">
          <div className="card-h">
            <div className="card-t">Parsing hazards</div>
          </div>
          <div className="p-5 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {a.hazards.length ? (
                a.hazards.map((h) => (
                  <Badge key={h} tone="amber">
                    {HAZARD_TEXT[h] || h}
                  </Badge>
                ))
              ) : (
                <Badge tone="green">None detected</Badge>
              )}
            </div>
            {ai?.parsingHazards?.length > 0 && (
              <ul className="text-sm text-slate-600 list-disc pl-5 space-y-1">
                {ai.parsingHazards.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            )}
            {(a.hazards.includes('embedded-commas') ||
              a.hazards.includes('quoted-value-contains-separator')) && (
              <p className="text-xs text-slate-500">
                Quoted values contain the separator, so these fields are extracted with field-specific regexes
                or a quote-aware function instead of plain splitting.
              </p>
            )}
          </div>
        </div>
        <div className="card xl:col-span-2">
          <div className="card-h">
            <div className="card-t">Event layouts</div>
            <span className="text-xs text-slate-500">
              Each layout gets its own handling; event type comes from the identifier field
            </span>
          </div>
          <div className="overflow-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Layout</th>
                  <th>Format</th>
                  <th>Program tag</th>
                  <th>Events</th>
                  <th>Event-type field</th>
                  <th>Values seen</th>
                </tr>
              </thead>
              <tbody>
                {a.layouts.map((l) => (
                  <tr key={l.id}>
                    <td className="font-medium">{l.id}</td>
                    <td>{l.format.replace(/_/g, ' ')}</td>
                    <td className="mono text-xs">{l.tag || '—'}</td>
                    <td>{l.eventIdx.length}</td>
                    <td className="mono text-xs">
                      {l.classifierField || <span className="text-slate-400">none (static)</span>}
                    </td>
                    <td className="text-xs text-slate-600">
                      {(l.classifierValues || []).slice(0, 6).join(', ')}
                      {(l.classifierValues || []).length > 6 ? '…' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {ai?.separateParserAdvice && (
            <div className="px-5 py-3 border-t border-slate-100 text-sm text-slate-600">
              <span className="font-medium text-slate-800">Advice: </span>
              {ai.separateParserAdvice}
            </div>
          )}
        </div>
      </div>
      {ai?.missingOrAmbiguous?.length > 0 && (
        <Alert tone="amber" title="Missing or ambiguous information">
          <ul className="list-disc pl-5 space-y-0.5">
            {ai.missingOrAmbiguous.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </Alert>
      )}
      <div className="card">
        <div className="card-h">
          <div className="card-t">Detected fields ({a.fields.length})</div>
          <div className="flex gap-2 text-xs">
            <Badge tone="red">security</Badge>
            <Badge tone="slate">optional</Badge>
          </div>
        </div>
        <div className="overflow-auto max-h-[520px]">
          <table className="tbl">
            <thead>
              <tr>
                <th>Layout</th>
                <th>Log field</th>
                <th>Sample value</th>
                <th>Type</th>
                <th>Meaning</th>
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {a.fields.map((f) => {
                const m = meaning.get(f.id) || {};
                return (
                  <tr key={f.id}>
                    <td className="text-xs text-slate-500">{f.layout}</td>
                    <td className="mono text-xs font-medium text-slate-800">
                      {f.key}
                      {f.label && <div className="text-slate-500 font-normal">label: {f.label}</div>}
                    </td>
                    <td className="mono text-xs text-slate-600 max-w-[320px] break-all">
                      {String(f.samples[0] ?? '').slice(0, 140)}
                    </td>
                    <td>
                      <Badge>{f.type}</Badge>
                    </td>
                    <td className="text-slate-700">
                      {m.meaning || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="space-x-1">
                      {m.securityRelevant && <Badge tone="red">security</Badge>}
                      {f.optional && (
                        <Badge>
                          optional {f.presentIn}/{f.total}
                        </Badge>
                      )}
                      {f.quoted && <Badge tone="blue">quoted</Badge>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="flex justify-end">
        <button className="btn-primary" onClick={onNext}>
          Review attribute mapping
          <Icon name="chevron" />
        </button>
      </div>
    </div>
  );
}

function MappingView({
  mappings,
  setMappings,
  catalog,
  filter,
  setFilter,
  device,
  setDevice,
  busy,
  onGenerate,
  aiOn,
}) {
  const catMap = useMemo(() => new Map(catalog.map((a) => [a.name, a])), [catalog]);
  const selectable = catalog.filter((a) => !a.automatic);
  const update = (i, patch) => setMappings((ms) => ms.map((m, k) => (k === i ? { ...m, ...patch } : m)));
  const setAttr = (i, v) => {
    if (v === '__custom')
      return update(i, {
        status: 'custom',
        include: true,
        attr:
          mappings[i].attr && !catMap.has(mappings[i].attr)
            ? mappings[i].attr
            : mappings[i].key.replace(/[^A-Za-z0-9]+(.)?/g, (s, c) => (c ? c.toUpperCase() : '')),
        customType: mappings[i].customType || 'string',
      });
    if (v === '__none') return update(i, { status: 'unmapped', include: false, attr: null });
    if (v === '__time')
      return update(i, { status: 'standard', include: true, attr: 'deviceTime', role: 'timestamp' });
    const c = catMap.get(v);
    update(i, {
      attr: v,
      include: true,
      status: c?.verified ? 'standard' : 'manual',
      role:
        v === 'eventSeverity' ? 'severity' : mappings[i].role === 'timestamp' ? 'field' : mappings[i].role,
    });
  };
  const counts = mappings.reduce((c, m) => ((c[m.status] = (c[m.status] || 0) + 1), c), {});
  const rows = mappings.map((m, i) => ({ m, i })).filter(({ m }) => filter === 'all' || m.status === filter);
  const dupes = (() => {
    const s = new Map();
    mappings
      .filter((m) => m.include && m.attr && m.role !== 'timestamp')
      .forEach((m) => {
        const k = m.layout + m.attr;
        s.set(k, (s.get(k) || 0) + 1);
      });
    return s;
  })();

  return (
    <div className="space-y-5">
      <div className="card">
        <div className="card-h">
          <div className="card-t">Device type for the parser</div>
          <span className="text-xs text-slate-500">
            Must exist in Admin &gt; Device Support &gt; Devices/Apps
          </span>
        </div>
        <div className="p-5 grid sm:grid-cols-2 gap-3 max-w-2xl">
          <div>
            <label className="label">Vendor</label>
            <input
              className="input"
              value={device.vendor}
              onChange={(e) => setDevice({ ...device, vendor: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Model</label>
            <input
              className="input"
              value={device.model}
              onChange={(e) => setDevice({ ...device, model: e.target.value })}
            />
          </div>
        </div>
      </div>
      <div className="card">
        <div className="card-h flex-wrap">
          <div className="flex items-center gap-1 overflow-x-auto -mb-3.5">
            {[
              ['all', `All (${mappings.length})`],
              ['standard', `Verified standard (${counts.standard || 0})`],
              ['manual', `Manual verification (${counts.manual || 0})`],
              ['custom', `Custom (${counts.custom || 0})`],
              ['unmapped', `Unmapped (${counts.unmapped || 0})`],
            ].map(([k, l]) => (
              <button key={k} className={`tab ${filter === k ? 'tab-on' : ''}`} onClick={() => setFilter(k)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-auto max-h-[620px]">
          <table className="tbl">
            <thead>
              <tr>
                <th className="w-8">Use</th>
                <th>Log field</th>
                <th>Sample</th>
                <th>Meaning</th>
                <th className="min-w-[230px]">FortiSIEM attribute</th>
                <th>Role</th>
                <th>Mapping status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ m, i }) => {
                const isCustom = m.status === 'custom';
                const sel =
                  m.role === 'timestamp'
                    ? '__time'
                    : isCustom
                      ? '__custom'
                      : m.status === 'unmapped'
                        ? '__none'
                        : m.attr || '__none';
                const dup = m.include && m.attr && m.role !== 'timestamp' && dupes.get(m.layout + m.attr) > 1;
                return (
                  <tr key={m.fieldId} className={!m.include ? 'opacity-60' : ''}>
                    <td>
                      <input
                        type="checkbox"
                        className="rounded"
                        checked={!!m.include}
                        onChange={(e) => update(i, { include: e.target.checked })}
                      />
                    </td>
                    <td className="mono text-xs font-medium">
                      {m.key}
                      {m.label && <div className="text-slate-500 font-normal">{m.label}</div>}
                      <div className="text-slate-400 font-normal">{m.layout}</div>
                    </td>
                    <td className="mono text-xs text-slate-600 max-w-[220px] break-all">
                      {String(m.sample).slice(0, 80)}
                    </td>
                    <td className="text-slate-700 text-[13px] max-w-[220px]">
                      {m.meaning || '—'}
                      {(m.note || m.aiNote) && (
                        <div className="text-xs text-slate-500 mt-1">{m.note || m.aiNote}</div>
                      )}
                    </td>
                    <td>
                      <select
                        className="input !py-1.5 text-[13px]"
                        value={sel}
                        onChange={(e) => setAttr(i, e.target.value)}
                      >
                        <option value="__none">— Unmapped —</option>
                        <option value="__time">deviceTime (timestamp conversion)</option>
                        <option value="__custom">Custom attribute…</option>
                        <optgroup label="Standard attributes">
                          {selectable.map((a) => (
                            <option key={a.name} value={a.name}>
                              {a.name} ({a.type}){a.verified ? '' : ' *'}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                      {isCustom && (
                        <div className="mt-1.5 flex gap-1.5">
                          <input
                            className="input !py-1 mono text-xs"
                            value={m.attr || ''}
                            onChange={(e) =>
                              update(i, { attr: e.target.value.replace(/[^A-Za-z0-9_]/g, '') })
                            }
                            placeholder="customAttrName"
                          />
                          <select
                            className="input !py-1 !w-28 text-xs"
                            value={m.customType || 'string'}
                            onChange={(e) => update(i, { customType: e.target.value })}
                          >
                            {['string', 'IP', 'uint16', 'uint32', 'uint64', 'DATE'].map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </div>
                      )}
                      {dup && (
                        <div className="text-xs text-red-600 mt-1">Duplicate mapping in this layout</div>
                      )}
                    </td>
                    <td>
                      <select
                        className="input !py-1 text-xs !w-28"
                        value={m.role}
                        onChange={(e) => update(i, { role: e.target.value })}
                      >
                        {['field', 'timestamp', 'severity', 'classifier', 'action'].map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <Badge tone={STATUS[m.status]?.tone}>{STATUS[m.status]?.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-slate-100 text-xs text-slate-500">
          * = in the starter catalog but not confirmed against your FortiSIEM. Import your Event Attributes
          export on the Attribute Mapping page to verify. Role &ldquo;classifier&rdquo; picks the field used
          to assign eventType.
        </div>
      </div>
      <div className="flex flex-wrap justify-end items-center gap-3">
        <span className="text-sm text-slate-500">
          {mappings.filter((m) => m.include).length} fields will be extracted
        </span>
        <button className="btn-primary" disabled={!!busy} onClick={onGenerate}>
          {busy === 'generate' ? (
            <>
              <Spinner />
              Generating & reviewing…
            </>
          ) : (
            <>
              <Icon name="spark" />
              Generate parser XML{aiOn ? ' with AI' : ''}
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function CodeBlock({ title, text, copy }) {
  return (
    <div className="card">
      <div className="card-h">
        <div className="card-t">{title}</div>
        <button className="btn-secondary !py-1.5" onClick={() => copy(text)}>
          <Icon name="copy" />
          Copy
        </button>
      </div>
      <pre className="mono text-[12px] p-4 overflow-auto max-h-80 whitespace-pre text-slate-800 bg-slate-50/50">
        {text || '(empty)'}
      </pre>
    </div>
  );
}

function OutputView({
  out,
  xml,
  setXml,
  validation,
  tab,
  setTab,
  busy,
  onRevalidate,
  onRegenerate,
  refine,
  setRefine,
  onEditMapping,
  onAnother,
  copy,
  mappings,
  savedId,
}) {
  const v = validation || out.validation;
  const s = v?.summary || {};
  const review = out.ai?.review;
  const dirty = xml !== out.xml;
  const TABS = [
    ['xml', 'Parser XML'],
    ['sections', 'GUI sections'],
    ['validation', `Validation${s.errors ? ` (${s.errors})` : ''}`],
    ['mapping', 'Attribute mapping'],
    ['required', 'Required objects'],
    ['explain', 'Explanation'],
    ['tests', 'Test payload'],
    ['config', 'Configure in FortiSIEM'],
  ];
  const sections = useMemo(() => {
    const g = (t) => {
      const a = xml.indexOf(`<${t}`);
      const b = xml.indexOf(`</${t}>`);
      return a < 0 ? '' : xml.slice(a, b < 0 ? xml.indexOf('>', a) + 1 : b + t.length + 3);
    };
    return {
      patternDefinitions: g('patternDefinitions'),
      eventFormatRecognizer: g('eventFormatRecognizer'),
      parsingInstructions: g('parsingInstructions'),
      testEvents: g('testEvents'),
    };
  }, [xml]);
  const fileName = `${out.parserName || 'CustomParser'}.xml`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="card flex-1 min-w-[280px] p-4 flex flex-wrap items-center gap-x-6 gap-y-2">
          <div>
            <div className="text-xs text-slate-500">Parser</div>
            <div className="font-semibold mono text-sm">{out.parserName}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Device type</div>
            <div className="font-medium text-sm">
              {out.deviceType.vendor} · {out.deviceType.model}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Generated by</div>
            <Badge tone={out.engine === 'ai' ? 'blue' : 'slate'}>
              {out.engine === 'ai' ? `AI · ${out.ai?.model}` : 'Local engine'}
            </Badge>
          </div>
          <div>
            <div className="text-xs text-slate-500">Automatic checks</div>
            <div className="flex gap-1.5">
              <Badge tone={s.errors ? 'red' : 'green'}>{s.errors || 0} errors</Badge>
              <Badge tone="amber">{s.warnings || 0} warnings</Badge>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">FortiSIEM validation</div>
            <Badge tone="slate">Not tested in FortiSIEM</Badge>
          </div>
          {savedId && (
            <div className="text-xs text-emerald-700 flex items-center gap-1">
              <Icon name="check" />
              Saved to history
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => download(fileName, xml)}>
            <Icon name="download" />
            Download XML
          </button>
          <button className="btn-secondary" onClick={() => copy(xml)}>
            <Icon name="copy" />
            Copy XML
          </button>
          <button className="btn-secondary" onClick={onEditMapping}>
            <Icon name="edit" />
            Edit mapping
          </button>
          <button className="btn-secondary" onClick={onAnother}>
            <Icon name="plus" />
            Generate another
          </button>
        </div>
      </div>
      {out.ai?.error && (
        <Alert tone="amber" title="AI generation note">
          {out.ai.error.message}
        </Alert>
      )}
      {s.errors > 0 && (
        <Alert tone="red" title={`${s.errors} blocking issue(s) found by automatic checks`}>
          Open the Validation tab, fix the XML (or edit the mapping and regenerate), then re-run the checks.
        </Alert>
      )}

      <div className="card">
        <div className="px-3 border-b border-slate-200 flex overflow-x-auto">
          {TABS.map(([k, l]) => (
            <button key={k} className={`tab ${tab === k ? 'tab-on' : ''}`} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="p-5">
          {tab === 'xml' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-slate-500">
                  Edit directly — then re-run the automatic checks.
                  {dirty && <span className="text-amber-700 font-medium"> Unsaved edits.</span>}
                </p>
                <div className="flex gap-2">
                  {dirty && (
                    <button className="btn-ghost" onClick={() => setXml(out.xml)}>
                      Revert
                    </button>
                  )}
                  <button className="btn-secondary" disabled={!!busy} onClick={onRevalidate}>
                    {busy === 'validate' ? <Spinner /> : <Icon name="check" />}Re-run checks
                    {dirty ? ' & save' : ''}
                  </button>
                </div>
              </div>
              <XmlEditor value={xml} onChange={setXml} height={560} />
            </div>
          )}
          {tab === 'sections' && (
            <div className="space-y-4">
              <Alert tone="blue">
                The FortiSIEM parser editor has separate fields. Paste each block into the matching field, and
                choose Device Type{' '}
                <b>
                  {out.deviceType.vendor} {out.deviceType.model}
                </b>
                .
              </Alert>
              <CodeBlock title="Pattern Definitions" text={sections.patternDefinitions} copy={copy} />
              <CodeBlock title="Event Format Recognizer" text={sections.eventFormatRecognizer} copy={copy} />
              <CodeBlock title="Parsing Instructions" text={sections.parsingInstructions} copy={copy} />
            </div>
          )}
          {tab === 'validation' && <ValidationTab v={v} review={review} />}
          {tab === 'mapping' && (
            <div className="overflow-auto max-h-[600px]">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Log field</th>
                    <th>Meaning</th>
                    <th>FortiSIEM attribute</th>
                    <th>Mapping status</th>
                  </tr>
                </thead>
                <tbody>
                  {mappings.map((m) => (
                    <tr key={m.fieldId} className={!m.include ? 'opacity-50' : ''}>
                      <td className="mono text-xs">{m.key}</td>
                      <td>{m.meaning || '—'}</td>
                      <td className="mono text-xs">
                        {m.role === 'timestamp'
                          ? 'deviceTime'
                          : m.role === 'classifier'
                            ? `eventType selector${m.attr && m.status === 'custom' ? ` + ${m.attr}` : ''}`
                            : m.role === 'severity'
                              ? 'eventSeverity'
                              : m.attr || '—'}
                      </td>
                      <td>
                        <Badge tone={STATUS[m.status]?.tone}>{STATUS[m.status]?.label}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {tab === 'required' && (
            <div className="grid lg:grid-cols-3 gap-5">
              <div>
                <h3 className="font-semibold text-slate-800 mb-2">Device type</h3>
                <div className="rounded-lg border border-slate-200 p-3 text-sm">
                  <div>
                    Vendor: <b>{out.deviceType.vendor}</b>
                  </div>
                  <div>
                    Model: <b>{out.deviceType.model}</b>
                  </div>
                  <div>Version: ANY</div>
                  <p className="text-xs text-slate-500 mt-2">
                    Create in Admin &gt; Device Support &gt; Devices/Apps if it does not exist.
                  </p>
                </div>
              </div>
              <div>
                <h3 className="font-semibold text-slate-800 mb-2">
                  Custom event attributes ({out.customAttributes.length})
                </h3>
                {out.customAttributes.length ? (
                  <table className="tbl border border-slate-200 rounded-lg">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Display</th>
                        <th>Type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {out.customAttributes.map((c) => (
                        <tr key={c.name}>
                          <td className="mono text-xs">{c.name}</td>
                          <td>{c.displayName}</td>
                          <td>{c.type}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-sm text-slate-500">None.</p>
                )}
                {out.customAttributes.length > 0 && (
                  <button
                    className="btn-ghost mt-2 !px-2"
                    onClick={() =>
                      download(
                        `${out.parserName}-custom-attributes.csv`,
                        'Name,Display Name,Type\n' +
                          out.customAttributes
                            .map((c) => `${c.name},"${c.displayName}",${c.type}`)
                            .join('\n'),
                        'text/csv',
                      )
                    }
                  >
                    <Icon name="download" />
                    Download CSV
                  </button>
                )}
              </div>
              <div>
                <h3 className="font-semibold text-slate-800 mb-2">Event types ({out.eventTypes.length})</h3>
                <table className="tbl border border-slate-200 rounded-lg">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {out.eventTypes.map((e) => (
                      <tr key={e.name}>
                        <td className="mono text-xs">{e.name}</td>
                        <td className="text-xs">{e.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {tab === 'explain' && <Explain e={out.explanation} />}
          {tab === 'tests' && (
            <div className="space-y-3">
              <p className="text-sm text-slate-500">
                These sanitized samples are embedded in &lt;testEvents&gt; and are what FortiSIEM&rsquo;s Test
                button uses.
              </p>
              <CodeBlock title="testEvents" text={sections.testEvents} copy={copy} />
            </div>
          )}
          {tab === 'config' && (
            <ol className="space-y-2.5">
              {out.configSteps.map((st, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="h-6 w-6 shrink-0 rounded-full bg-blue-600 text-white grid place-items-center text-xs font-semibold">
                    {i + 1}
                  </span>
                  <span className="pt-0.5 text-slate-700">{st}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      <div className="card p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[260px]">
            <label className="label">Refine and regenerate</label>
            <input
              className="input"
              value={refine}
              onChange={(e) => setRefine(e.target.value)}
              placeholder="e.g. Use the support_id field as eventName; make the recognizer require 'ASM:'"
            />
          </div>
          <button className="btn-secondary" disabled={!!busy} onClick={onRegenerate}>
            {busy === 'generate' ? <Spinner /> : <Icon name="refresh" />}Regenerate parser
          </button>
        </div>
      </div>
    </div>
  );
}

function ValidationTab({ v, review }) {
  const issues = v?.issues || [];
  return (
    <div className="space-y-6">
      <Alert tone="blue" title="What these checks mean">
        Automatic checks and the AI review run outside FortiSIEM. They catch structural and mapping problems
        early, but only FortiSIEM&rsquo;s Validate and Test buttons confirm a parser works. The local
        simulation approximates FortiSIEM&rsquo;s regex engine.
      </Alert>
      <section>
        <h3 className="font-semibold text-slate-800 mb-2 flex items-center gap-2">
          <Icon name="check" />
          Automatic checks <span className="text-xs font-normal text-slate-500">(deterministic, no AI)</span>
        </h3>
        {issues.length ? (
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
            {issues.map((i, k) => (
              <div key={k} className="px-4 py-2.5 flex gap-3 text-sm">
                <Badge tone={LEVEL[i.level].tone}>
                  <Icon name={LEVEL[i.level].icon} className="h-3 w-3" />
                  {i.level}
                </Badge>
                <span className="text-slate-700 flex-1">{i.message}</span>
                {i.line && <span className="text-xs text-slate-400 mono">line {i.line}</span>}
                <span className="text-[11px] text-slate-400 mono">{i.code}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-emerald-700">No issues found.</p>
        )}
      </section>
      <section>
        <h3 className="font-semibold text-slate-800 mb-2 flex items-center gap-2">
          <Icon name="spark" />
          AI review
        </h3>
        {review ? (
          <>
            <p className="text-sm text-slate-600 mb-2">{review.summary}</p>
            {review.findings.length > 0 && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {review.findings.map((f, k) => (
                  <div key={k} className="px-4 py-2.5 text-sm">
                    <div className="flex gap-2 items-center">
                      <Badge tone={LEVEL[f.severity].tone}>{f.severity}</Badge>
                      <Badge>{f.area}</Badge>
                      <span className="text-slate-800">{f.message}</span>
                    </div>
                    {f.suggestion && <div className="text-xs text-slate-500 mt-1 pl-1">→ {f.suggestion}</div>}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-slate-500">Not run (local engine mode or AI not configured).</p>
        )}
      </section>
      <section>
        <h3 className="font-semibold text-slate-800 mb-2 flex items-center gap-2">
          <Icon name="play" />
          Local simulation on test events
        </h3>
        <div className="space-y-3">
          {(v?.simulation || []).map((s, k) => (
            <div key={k} className="border border-slate-200 rounded-lg">
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-2 text-sm">
                <span className="font-medium">Event {k + 1}</span>
                <Badge tone={s.recognized ? 'green' : 'red'}>
                  {s.recognized ? 'recognizer matched' : 'recognizer did not match'}
                </Badge>
                <Badge>{Object.keys(s.attrs).length} attributes set</Badge>
              </div>
              <div className="p-3 grid sm:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-1">
                {Object.entries(s.attrs).map(([a, val]) => (
                  <div key={a} className="text-xs flex gap-2 min-w-0">
                    <span className="mono text-blue-700 shrink-0">{a}</span>
                    <span className="mono text-slate-700 truncate" title={String(val)}>
                      {String(val)}
                    </span>
                  </div>
                ))}
              </div>
              {s.notes?.length > 0 && (
                <div className="px-4 pb-2 text-xs text-amber-700">{s.notes.join(' · ')}</div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Explain({ e }) {
  if (!e) return null;
  return (
    <div className="space-y-5 text-sm text-slate-700 max-w-4xl">
      <div>
        <h3 className="font-semibold text-slate-800 mb-2">XML sections</h3>
        <table className="tbl border border-slate-200 rounded-lg">
          <tbody>
            {e.sections.map((s) => (
              <tr key={s.section}>
                <td className="mono text-xs font-medium w-48">{s.section}</td>
                <td>{s.purpose}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {[
        ['How the device is recognized', e.recognizer],
        ['Syslog header', e.header],
        ['Timestamp', e.timestamp],
        ['Field extraction & mapping', e.fieldMapping],
        ['Event type assignment', e.eventType],
        ['Testing in FortiSIEM', e.testing],
      ].map(
        ([t, b]) =>
          b && (
            <div key={t}>
              <h3 className="font-semibold text-slate-800 mb-1">{t}</h3>
              <p className="leading-relaxed whitespace-pre-line">{b}</p>
            </div>
          ),
      )}
      {e.strategy?.length > 0 && (
        <div>
          <h3 className="font-semibold text-slate-800 mb-1">Parsing strategy (local engine)</h3>
          <ul className="list-disc pl-5 space-y-1">
            {e.strategy.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
