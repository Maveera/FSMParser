'use client';
import dynamic from 'next/dynamic';
import { loader } from '@monaco-editor/react';

if (typeof window !== 'undefined')
  loader.config({ paths: { vs: `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/monaco/vs` } });

const Monaco = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => <div className="h-full grid place-items-center text-sm text-slate-400">Loading editor…</div>,
});

export default function XmlEditor({ value, onChange, height = 520, readOnly = false, language = 'xml' }) {
  return (
    <div className="rounded-lg overflow-hidden border border-slate-200" style={{ height }}>
      <Monaco
        height="100%"
        language={language}
        value={value}
        theme="vs"
        onChange={(v) => onChange && onChange(v ?? '')}
        options={{
          readOnly,
          minimap: { enabled: false },
          fontSize: 12.5,
          wordWrap: 'on',
          scrollBeyondLastLine: false,
          renderWhitespace: 'boundary',
          tabSize: 2,
          automaticLayout: true,
          lineNumbersMinChars: 3,
        }}
      />
    </div>
  );
}
