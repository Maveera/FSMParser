'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon, api, SETTINGS_CHANGED } from './ui';

const NAV = [
  { href: '/', label: 'Dashboard', icon: 'grid' },
  { href: '/generate', label: 'Universal Parser Generator', icon: 'spark' },
  { href: '/history', label: 'Parser History', icon: 'clock' },
  { href: '/attributes', label: 'Attribute Mapping', icon: 'table' },
  { href: '/docs', label: 'Documentation', icon: 'book' },
  { href: '/settings', label: 'AI Settings', icon: 'gear' },
];

export default function Sidebar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [ai, setAi] = useState(null);
  useEffect(() => {
    const refresh = () =>
      api('/api/settings')
        .then(setAi)
        .catch(() => {});
    refresh();
    window.addEventListener(SETTINGS_CHANGED, refresh);
    return () => window.removeEventListener(SETTINGS_CHANGED, refresh);
  }, []);
  useEffect(() => setOpen(false), [path]);
  return (
    <>
      <button
        className="lg:hidden fixed top-3 left-3 z-40 btn-secondary !px-2.5"
        onClick={() => setOpen(!open)}
        aria-label="Menu"
      >
        <Icon name="menu" />
      </button>
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 bg-navy-900 text-slate-300 flex flex-col transition-transform ${open ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}
      >
        <div className="px-5 pt-6 pb-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-blue-600 grid place-items-center text-white shadow-lg shadow-blue-900/40">
              <Icon name="shield" />
            </div>
            <div className="leading-tight">
              <div className="text-white font-semibold text-[15px]">Parser Studio</div>
              <div className="text-[11px] text-slate-400">Universal FortiSIEM · AI</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV.map((n) => {
            const on = n.href === '/' ? path === '/' : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${on ? 'bg-blue-600 text-white shadow' : 'hover:bg-white/5 hover:text-white'}`}
              >
                <Icon name={n.icon} className="h-[18px] w-[18px] shrink-0" />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="m-3 rounded-lg bg-white/5 p-3 text-xs">
          <div className="flex items-center gap-2 text-slate-200 font-medium">
            <span
              className={`h-2 w-2 rounded-full ${ai?.aiConfigured ? 'bg-emerald-400' : 'bg-amber-400'}`}
            />
            {ai ? (ai.aiConfigured ? 'AI engine connected' : 'Local engine only') : 'Checking…'}
          </div>
          <div className="mt-1 text-slate-400 truncate">
            {ai?.aiConfigured ? `Model: ${ai.model}` : 'Add an API key in AI Settings'}
          </div>
        </div>
        <div className="px-5 pb-4 text-[10px] text-slate-500">
          Generates XML only. No FortiSIEM API access.
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-black/30 lg:hidden" onClick={() => setOpen(false)} />}
    </>
  );
}
