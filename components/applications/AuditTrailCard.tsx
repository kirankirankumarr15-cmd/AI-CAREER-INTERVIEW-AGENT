'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  PlusCircle,
  ArrowRightLeft,
  CheckCircle2,
  CalendarClock,
  XCircle,
  Bot,
  AlertTriangle,
  Search,
  ExternalLink,
  ChevronDown,
} from 'lucide-react';
import { CompanyLogo } from '@/components/jobs/CompanyLogo';

export interface AuditTimelineEvent {
  id: string;
  event_type: string;
  entity_type: 'application' | 'job' | 'resume' | 'agent';
  entity_id: string | null;
  job_id: string | null;
  application_id: string | null;
  company: string | null;
  job_title: string | null;
  from_status: string | null;
  to_status: string | null;
  metadata: Record<string, any>;
  created_at: string;
}

type FilterKey = 'all' | 'applications' | 'agent' | 'errors';

interface AuditTrailCardProps {
  refreshToken?: number;
  onViewApplication?: (applicationId: string) => void;
}

const IST_TIMEZONE = 'Asia/Kolkata';

function formatIstDateKey(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Unknown date';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt); // YYYY-MM-DD in IST
}

function getDayGroupLabel(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Earlier';

  const now = new Date();
  const todayKey = formatIstDateKey(now.toISOString());
  const yestKey = formatIstDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString());
  const eventKey = formatIstDateKey(iso);

  if (eventKey === todayKey) return 'Today';
  if (eventKey === yestKey) return 'Yesterday';

  return new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

function formatExactIst(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(dt);
  return `${formatted} IST (Asia/Kolkata)`;
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
}

function getVisualStyle(ev: AuditTimelineEvent) {
  const t = ev.event_type.toUpperCase();
  const toLower = (ev.to_status || '').toLowerCase();

  if (t.includes('ERROR') || t.includes('FAILED') || ev.metadata?.error) {
    return {
      icon: AlertTriangle,
      badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
      iconWrap: 'bg-rose-100 text-rose-600',
      label: 'Error',
    };
  }
  if (toLower.includes('rejected')) {
    return {
      icon: XCircle,
      badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
      iconWrap: 'bg-rose-100 text-rose-600',
      label: ev.to_status || 'Rejected',
    };
  }
  if (toLower.includes('interview') || toLower.includes('offer') || toLower.includes('selected')) {
    return {
      icon: CalendarClock,
      badgeCls: 'bg-purple-50 text-purple-700 border-purple-200',
      iconWrap: 'bg-purple-100 text-purple-600',
      label: ev.to_status || 'Interview',
    };
  }
  if (toLower.includes('submitted') || toLower === 'applied') {
    return {
      icon: CheckCircle2,
      badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      iconWrap: 'bg-emerald-100 text-emerald-600',
      label: ev.to_status || 'Applied',
    };
  }
  if (ev.entity_type === 'agent' || t.startsWith('AGENT_') || t.startsWith('AUTOMATION_')) {
    return {
      icon: Bot,
      badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      iconWrap: 'bg-indigo-100 text-indigo-600',
      label: 'AI Agent',
    };
  }
  if (t === 'APPLICATION_UPDATED') {
    return {
      icon: ArrowRightLeft,
      badgeCls: 'bg-amber-50 text-amber-700 border-amber-200',
      iconWrap: 'bg-amber-100 text-amber-600',
      label: ev.to_status || 'Updated',
    };
  }
  return {
    icon: PlusCircle,
    badgeCls: 'bg-blue-50 text-blue-700 border-blue-200',
    iconWrap: 'bg-blue-100 text-blue-600',
    label: ev.to_status || 'Saved',
  };
}

function buildSentence(ev: AuditTimelineEvent): { headline: string; subtext: string | null } {
  const t = ev.event_type.toUpperCase();
  const hasCompanyOrTitle = Boolean(ev.company || ev.job_title);

  if (t === 'APPLICATION_CREATED') {
    if (!hasCompanyOrTitle) {
      return { headline: 'Application created', subtext: 'Details not recorded' };
    }
    return {
      headline: `Saved application: ${ev.job_title || 'Role'} at ${ev.company || 'Company'}`,
      subtext: ev.metadata?.source ? `Source: ${ev.metadata.source}` : null,
    };
  }

  if (t === 'APPLICATION_UPDATED') {
    if (!hasCompanyOrTitle && !ev.from_status && !ev.to_status) {
      return { headline: 'Application updated', subtext: 'Details not recorded' };
    }
    if (ev.from_status && ev.to_status) {
      const target = hasCompanyOrTitle
        ? ` (${[ev.company, ev.job_title].filter(Boolean).join(', ')})`
        : '';
      return {
        headline: `Status changed: ${ev.from_status} → ${ev.to_status}${target}`,
        subtext: ev.metadata?.result || null,
      };
    }
    return {
      headline: `Updated application: ${ev.job_title || 'Role'} at ${ev.company || 'Company'}`,
      subtext: ev.to_status ? `Current status: ${ev.to_status}` : 'Details not recorded',
    };
  }

  if (t === 'AGENT_COVER_LETTER_GENERATED') {
    return {
      headline: ev.company
        ? `AI agent prepared a cover letter for ${ev.company}`
        : 'AI agent generated a cover letter',
      subtext: ev.job_title ? `Role: ${ev.job_title}` : null,
    };
  }

  if (t === 'AGENT_RESUME_MATCHED') {
    const score = typeof ev.metadata?.match_score === 'number' ? `${ev.metadata.match_score}%` : null;
    return {
      headline: `AI agent matched resume${score ? ` (${score})` : ''} for ${ev.job_title || 'role'} at ${ev.company || 'company'}`,
      subtext: ev.metadata?.source ? `Source: ${ev.metadata.source}` : null,
    };
  }

  if (t === 'AGENT_APPLICATION_PREPARED') {
    return {
      headline:
        ev.metadata?.result ||
        `AI agent prepared application for ${ev.job_title || 'role'} at ${ev.company || 'company'}`,
      subtext: ev.metadata?.source ? `Source: ${ev.metadata.source}` : null,
    };
  }

  if (t === 'AGENT_JOB_SEARCH') {
    return {
      headline:
        ev.metadata?.result ||
        `AI agent searched live jobs${ev.job_title ? ` for ${ev.job_title}` : ''}`,
      subtext: ev.metadata?.source ? `Feed: ${ev.metadata.source}` : null,
    };
  }

  if (t.includes('ERROR') || t.includes('FAILED') || ev.metadata?.error) {
    return {
      headline: `Agent error${ev.company ? ` for ${ev.company}` : ''}${ev.job_title ? ` (${ev.job_title})` : ''}`,
      subtext: ev.metadata?.error || 'Details not recorded',
    };
  }

  if (t === 'AUTOMATION_RULES_UPDATED') {
    return {
      headline: ev.metadata?.result || 'Updated placement automation rules',
      subtext: null,
    };
  }

  return {
    headline: ev.metadata?.result || ev.event_type.replace(/_/g, ' ').toLowerCase(),
    subtext: hasCompanyOrTitle ? `${ev.company || ''} ${ev.job_title || ''}`.trim() : 'Details not recorded',
  };
}

export function AuditTrailCard({ refreshToken = 0, onViewApplication }: AuditTrailCardProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [events, setEvents] = useState<AuditTimelineEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchEvents = useCallback(
    async (offset: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          auditFilter: filter,
          auditQ: debouncedSearch,
          auditLimit: '20',
          auditOffset: String(offset),
        });
        const res = await fetch(`/api/applications?${params.toString()}`, {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Could not load activity timeline.');
        }

        const incoming: AuditTimelineEvent[] = Array.isArray(data.auditEvents)
          ? data.auditEvents
          : Array.isArray(data.auditLogs)
          ? data.auditLogs
          : [];

        setEvents((prev) => (append ? [...prev, ...incoming] : incoming));
        setTotal(typeof data.auditTotal === 'number' ? data.auditTotal : incoming.length);
        setHasMore(Boolean(data.auditHasMore));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load activity.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filter, debouncedSearch]
  );

  useEffect(() => {
    void fetchEvents(0, false);
  }, [fetchEvents, refreshToken]);

  // Group events by IST calendar day, preserving newest-first order
  const groups: Array<{ dayLabel: string; items: AuditTimelineEvent[] }> = [];
  for (const ev of events) {
    const label = getDayGroupLabel(ev.created_at);
    const lastGroup = groups[groups.length - 1];
    if (!lastGroup || lastGroup.dayLabel !== label) {
      groups.push({ dayLabel: label, items: [ev] });
    } else {
      lastGroup.items.push(ev);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-blue-600" /> Agent &amp; Application Audit Trail ({total})
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Chronological activity log in IST (Asia/Kolkata)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search company, role, action..."
              aria-label="Search activity timeline"
              className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 w-52"
            />
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'applications', label: 'Applications' },
            { id: 'agent', label: 'Agent actions' },
            { id: 'errors', label: 'Errors' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
              filter === tab.id
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3" aria-label="Loading activity timeline">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="text-center py-8 px-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
          <p className="text-xs font-semibold text-slate-600">
            No activity yet. Apply to a job to see it here.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={group.dayLabel} className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                {group.dayLabel}
              </div>
              <div className="space-y-2">
                {group.items.map((ev) => {
                  const visual = getVisualStyle(ev);
                  const Icon = visual.icon;
                  const { headline, subtext } = buildSentence(ev);
                  const exactIst = formatExactIst(ev.created_at);
                  const relTime = formatRelativeTime(ev.created_at);

                  return (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/40 hover:bg-white px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${visual.iconWrap}`}>
                          <Icon className="h-4 w-4" />
                        </div>

                        {ev.company && <CompanyLogo company={ev.company} size="sm" />}

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 break-words">
                              {headline}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${visual.badgeCls}`}>
                              {visual.label}
                            </span>
                          </div>
                          {subtext && (
                            <p className="text-[11px] text-slate-500 truncate max-w-xl">
                              {subtext}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          title={exactIst}
                          className="text-[11px] font-medium text-slate-500 whitespace-nowrap cursor-help"
                        >
                          {relTime} · IST
                        </span>

                        {ev.job_id ? (
                          <Link
                            href={`/apply/prepare/${encodeURIComponent(ev.job_id)}`}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-blue-600 inline-flex items-center gap-1"
                          >
                            View <ExternalLink className="h-3 w-3" />
                          </Link>
                        ) : ev.application_id && onViewApplication ? (
                          <button
                            type="button"
                            onClick={() => onViewApplication(ev.application_id!)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-blue-600"
                          >
                            View
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => void fetchEvents(events.length, true)}
                disabled={loadingMore}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                {loadingMore ? 'Loading...' : 'Load more (20)'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
