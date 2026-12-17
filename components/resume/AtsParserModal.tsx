'use client';

import { useEffect, useState } from 'react';
import { X, Copy, Check, AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import { parseResumeForAts } from '@/lib/resume/atsParserSim';

interface AtsParserModalProps {
  open: boolean;
  plainText: string;
  onClose: () => void;
}

export function AtsParserModal({ open, plainText, onClose }: AtsParserModalProps) {
  const [tab, setTab] = useState<'plain' | 'fields' | 'problems'>('plain');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = (plainText || '').trim();
  const isEmpty = trimmed.length < 20;
  const sim = parseResumeForAts(trimmed);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(trimmed);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const renderStatusBadge = (status: 'found' | 'missing' | 'unclear') => {
    if (status === 'found') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
          <CheckCircle2 className="h-3 w-3" /> Found
        </span>
      );
    }
    if (status === 'unclear') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
          <HelpCircle className="h-3 w-3" /> Unclear
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
        <AlertTriangle className="h-3 w-3" /> Missing
      </span>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="What an ATS Parser Extracts"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              What an ATS Parser Extracts
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              ATS parsing score: <strong>Parsed {sim.sectionsParsed} of {sim.totalSections} sections</strong> • This is a simulation. Real ATS systems (Workday, Taleo, Greenhouse) parse differently.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 px-6 pt-3 border-b border-slate-200 dark:border-slate-800">
          {([
            { id: 'plain', label: 'Plain text' },
            { id: 'fields', label: 'Parsed fields' },
            { id: 'problems', label: `Problems detected (${sim.problems.length})` },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`pb-2.5 px-2 text-xs font-bold border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {isEmpty ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-900 p-4 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                No selectable text found. An ATS would see an empty resume. Upload a text-based PDF or DOCX.
              </span>
            </div>
          ) : tab === 'plain' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  {sim.wordCount} words • {sim.charCount} characters
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy Plain Text'}
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono whitespace-pre-wrap max-h-96 overflow-y-auto">
                {trimmed}
              </pre>
            </div>
          ) : tab === 'fields' ? (
            <div className="space-y-4">
              {Object.entries(sim.fields).map(([group, items]) => (
                <div key={group} className="space-y-2">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    {group}
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {items.map((item) => (
                      <div
                        key={item.label}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                            {item.label}
                          </span>
                          {renderStatusBadge(item.status)}
                        </div>
                        {item.value && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                            {item.value}
                          </p>
                        )}
                        {item.status !== 'found' && item.fix && (
                          <p className="text-[11px] text-rose-600 dark:text-rose-400">
                            Fix: {item.fix}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {sim.problems.map((p, i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{p.issue}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        p.severity === 'high'
                          ? 'bg-rose-100 text-rose-700'
                          : p.severity === 'medium'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {p.severity}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">Fix: {p.fix}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
