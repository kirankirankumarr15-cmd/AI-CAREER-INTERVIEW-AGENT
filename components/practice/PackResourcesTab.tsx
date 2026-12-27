'use client';

import { useMemo } from 'react';
import { ExternalLink, BookMarked, Sparkles } from 'lucide-react';
import type { VerifiedResource } from '@/lib/practice/oopResourcesAndPlan';

interface PackResourcesTabProps {
  title?: string;
  howToUse: string;
  resources: Array<Pick<VerifiedResource, 'id' | 'subtopic' | 'title' | 'url' | 'type' | 'isFree'>>;
}

export function PackResourcesTab({
  title = 'Curated Learning Resources',
  howToUse,
  resources,
}: PackResourcesTabProps) {
  const grouped = useMemo(() => {
    const map = new Map<string, typeof resources>();
    for (const r of resources) {
      const key = r.subtopic || 'General';
      const arr = map.get(key) || [];
      arr.push(r);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [resources]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <BookMarked className="h-5 w-5 text-blue-600" />
            {title} ({resources.length} verified links)
          </h2>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
            Free &amp; Live Checked
          </span>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed flex items-start gap-2 pt-1">
          <Sparkles className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
          <span>
            <strong className="text-slate-800">How to use these:</strong> {howToUse}
          </span>
        </p>
      </div>

      {grouped.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          No active resources available for this section yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {grouped.map(([subtopic, items]) => (
            <div key={subtopic} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2">
                {subtopic}
              </h3>
              <div className="space-y-2.5">
                {items.map((item) => (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 p-3 transition-colors group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 group-hover:text-blue-700 leading-snug">
                        {item.title}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-blue-600 shrink-0 mt-0.5" />
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      {item.isFree && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Free
                        </span>
                      )}
                      <span className="text-[10px] font-semibold text-slate-500 uppercase">{item.type}</span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
