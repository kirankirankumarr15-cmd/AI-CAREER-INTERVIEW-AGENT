'use client';

import React, { useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Code2,
  Download,
  ExternalLink,
  Globe,
  Layers,
  MessageSquare,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  UserCheck,
  BookOpen,
} from 'lucide-react';
import { CompanyLogo } from '@/components/jobs/CompanyLogo';
import type { CompanyPrepData } from '@/lib/jobs/companyPrepEngine';

interface CompanyPrepTabProps {
  snapshot: {
    id: string;
    title: string;
    company: string;
    location?: string;
    source?: string;
    apply_url?: string;
  };
  companyPrep: CompanyPrepData;
  refreshing: boolean;
  refreshError: string | null;
  onRefreshResearch: () => Promise<void> | void;
  onStartMockInterview: () => void;
}

type QuestionCategory =
  | 'technical'
  | 'coding'
  | 'hr'
  | 'behavioral'
  | 'companySpecific'
  | 'toAskInterviewer';

export function CompanyPrepTab({
  snapshot,
  companyPrep,
  refreshing,
  refreshError,
  onRefreshResearch,
  onStartMockInterview,
}: CompanyPrepTabProps) {
  const [qCategory, setQCategory] = useState<QuestionCategory>('technical');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [expandedPersonalIds, setExpandedPersonalIds] = useState<Record<string, boolean>>({
    'pers-1': true,
    'pers-ai-1': true,
  });

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const togglePersonal = (id: string) => {
    setExpandedPersonalIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const ov = companyPrep.overview;
  const qb = companyPrep.questionBank;
  const gap = companyPrep.techStackAndGap;

  const modeBadge =
    companyPrep.researchMode === 'live_grounded'
      ? { label: 'Live Web Grounded', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' }
      : companyPrep.researchMode === 'ai_role_tailored'
      ? { label: 'AI Role-Tailored', cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800' }
      : { label: 'JD & Role Fallback', cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800' };

  return (
    <div className="space-y-6" data-testid="company-prep-tab">
      {/* 1. Company Profile Header & Actions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <CompanyLogo company={ov.name || snapshot.company} domain={ov.domain} size="md" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {ov.name || snapshot.company}
                </h2>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${modeBadge.cls}`}>
                  {modeBadge.label}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Preparing for <strong>{snapshot.title}</strong> • {ov.headquarters || snapshot.location || 'Global / Remote'}
              </p>
              <div className="flex flex-wrap gap-3 pt-1 text-xs">
                {ov.officialWebsite && (
                  <a
                    href={ov.officialWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" /> Official Website <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {ov.careersPage && (
                  <a
                    href={ov.careersPage}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                  >
                    <Building2 className="h-3.5 w-3.5" /> Careers Page <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onStartMockInterview}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Mic className="h-3.5 w-3.5" /> Start Company Mock Interview
            </button>
            <button
              type="button"
              onClick={onRefreshResearch}
              disabled={refreshing}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Refreshing...' : 'Refresh Company Research'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 print:hidden"
            >
              <Download className="h-3.5 w-3.5" /> Download Preparation PDF
            </button>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-700 pt-2.5">
          {companyPrep.disclaimer}
        </p>

        {refreshError && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
            <span>{refreshError}</span>
            <button type="button" onClick={onRefreshResearch} className="font-bold underline">
              Retry
            </button>
          </div>
        )}
      </div>

      {refreshing ? (
        <div className="space-y-3 animate-pulse" data-testid="company-prep-loading">
          <div className="h-32 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
          <div className="h-48 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
        </div>
      ) : (
        <>
          {/* 2. Company Overview Cards */}
          <section className="space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-600" /> Company Overview
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {ov.about}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Founded', value: ov.foundedYear },
                { label: 'Headquarters', value: ov.headquarters },
                { label: 'Industry', value: ov.industry },
                { label: 'Company Size', value: ov.companySize },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30"
                >
                  <div className="text-[10px] font-bold uppercase text-slate-400">{stat.label}</div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mt-0.5 break-words">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  Products, Mission &amp; Culture
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{ov.missionAndValues}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ov.productsAndServices.map((p, i) => (
                    <span key={i} className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[11px] font-semibold">
                      {p}
                    </span>
                  ))}
                </div>
                <ul className="list-disc pl-4 text-xs text-slate-600 dark:text-slate-300 space-y-1 pt-1">
                  {ov.cultureHighlights.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  Recent Developments &amp; Verified Sources
                </div>
                {ov.recentDevelopments.length > 0 && (
                  <ul className="list-disc pl-4 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    {ov.recentDevelopments.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
                {ov.sources.length > 0 ? (
                  <div className="pt-2 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Clickable Sources</div>
                    {ov.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline truncate"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Click &ldquo;Refresh Company Research&rdquo; or open the Official Website / Careers links above to verify live updates.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* 3. Company-Specific Interview Process Timeline */}
          <section className="space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-600" /> Interview Process Timeline
            </h3>
            <div className="space-y-3">
              {companyPrep.interviewProcess.map((stage, idx) => (
                <div
                  key={`${stage.round}-${idx}`}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="h-6 w-6 rounded-full bg-blue-600 text-white text-xs font-extrabold inline-flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {stage.round}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          stage.sourceType === 'Verified'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {stage.sourceType}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                        {stage.difficulty}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                        {stage.duration}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{stage.description}</p>
                  {stage.topics.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {stage.topics.map((t, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  {stage.tips.length > 0 && (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                      Tip: {stage.tips[0]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 4. Tech Stack & Resume Skill Gap */}
          <section className="space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="h-4 w-4 text-blue-600" /> Tech Stack &amp; Skill Gap Analysis
            </h3>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Transparent Skill Match ({gap.hasResumeOrProfile ? 'Compared with your profile/resume' : 'No profile/resume skills added yet'})
                </span>
                <span className="text-xs font-extrabold text-blue-600 dark:text-blue-400">
                  {gap.matchPercentage}% Match
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, gap.matchPercentage))}%` }}
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 space-y-1.5">
                  <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                    JD Technologies ({gap.jdTechnologies.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {gap.jdTechnologies.map((t) => (
                      <span key={t} className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 space-y-1.5">
                  <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                    Company Stack Highlights ({gap.verifiedCompanyTech.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {gap.verifiedCompanyTech.length > 0 ? (
                      gap.verifiedCompanyTech.map((t) => (
                        <span key={t} className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[11px] font-semibold">
                          {t}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-500">Verify stack on company engineering blog.</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 space-y-1.5">
                  <div className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                    Matched Skills ({gap.matchedSkills.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {gap.matchedSkills.length > 0 ? (
                      gap.matchedSkills.map((s) => (
                        <span key={s} className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-[11px] font-semibold">
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-500">Upload a resume or add profile skills to compute matches.</span>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 space-y-1.5">
                  <div className="text-[11px] font-extrabold text-rose-700 dark:text-rose-300">
                    Missing / Focus Skills ({gap.missingSkills.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {gap.missingSkills.map((s) => (
                      <span key={s} className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-[11px] font-semibold">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {gap.learningResources.length > 0 && (
                <div className="pt-1 space-y-2">
                  <div className="text-[11px] font-extrabold uppercase text-slate-500 flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5" /> Recommended Learning Resources
                  </div>
                  <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {gap.learningResources.map((res, i) => (
                      <a
                        key={i}
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-400 transition-colors block"
                      >
                        <div className="text-[10px] font-bold text-blue-600 dark:text-blue-400">{res.skill} • {res.type}</div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mt-0.5 flex items-center justify-between gap-1">
                          <span className="truncate">{res.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 5. Company & Role-Specific Interview Questions */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Code2 className="h-4 w-4 text-blue-600" /> Company &amp; Role-Specific Question Bank
              </h3>
              <button
                type="button"
                onClick={onStartMockInterview}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" /> Start Practice
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {([
                { id: 'technical', label: `Technical (${qb.technical.length})` },
                { id: 'coding', label: `Coding (${qb.coding.length})` },
                { id: 'hr', label: `HR (${qb.hr.length})` },
                { id: 'behavioral', label: `Behavioral STAR (${qb.behavioral.length})` },
                { id: 'companySpecific', label: `Company-Specific (${qb.companySpecific.length})` },
                { id: 'toAskInterviewer', label: `Ask Interviewer (${qb.toAskInterviewer.length})` },
              ] as const).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setQCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    qCategory === cat.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {qCategory === 'technical' &&
                qb.technical.map((item, idx) => (
                  <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {idx + 1}. {item.question}
                        </div>
                        <div className="flex gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">{item.topic}</span>
                          <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold">{item.difficulty}</span>
                        </div>
                      </div>
                      {expandedIds[item.id] ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                    </button>
                    {expandedIds[item.id] && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 bg-slate-50/60 dark:bg-slate-800/20">
                        <strong className="text-slate-900 dark:text-white">Model Answer:</strong> {item.answer}
                      </div>
                    )}
                  </div>
                ))}

              {qCategory === 'coding' &&
                qb.coding.map((item, idx) => (
                  <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {idx + 1}. {item.question}
                        </div>
                        <div className="flex gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold">{item.difficulty}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">{item.complexity}</span>
                        </div>
                      </div>
                      {expandedIds[item.id] ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                    </button>
                    {expandedIds[item.id] && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-1.5 bg-slate-50/60 dark:bg-slate-800/20">
                        <div><strong>Approach:</strong> {item.approach}</div>
                        <div><strong>Solution Outline:</strong> {item.solution}</div>
                        <div><strong>Complexity:</strong> {item.complexity}</div>
                      </div>
                    )}
                  </div>
                ))}

              {qCategory === 'hr' &&
                qb.hr.map((item, idx) => (
                  <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {idx + 1}. {item.question}
                        </div>
                        <span className="inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">{item.focus}</span>
                      </div>
                      {expandedIds[item.id] ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                    </button>
                    {expandedIds[item.id] && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 bg-slate-50/60 dark:bg-slate-800/20">
                        <strong>Sample Answer:</strong> {item.sampleAnswer}
                      </div>
                    )}
                  </div>
                ))}

              {qCategory === 'behavioral' &&
                qb.behavioral.map((item, idx) => (
                  <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {idx + 1}. {item.question}
                      </div>
                      {expandedIds[item.id] ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                    </button>
                    {expandedIds[item.id] && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-1 bg-slate-50/60 dark:bg-slate-800/20">
                        <div><strong>Situation:</strong> {item.starAnswer.situation}</div>
                        <div><strong>Task:</strong> {item.starAnswer.task}</div>
                        <div><strong>Action:</strong> {item.starAnswer.action}</div>
                        <div><strong>Result:</strong> {item.starAnswer.result}</div>
                      </div>
                    )}
                  </div>
                ))}

              {qCategory === 'companySpecific' &&
                qb.companySpecific.map((item, idx) => (
                  <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {idx + 1}. {item.question}
                        </div>
                        <span className="inline-block px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[10px] font-semibold">
                          {item.context}
                        </span>
                      </div>
                      {expandedIds[item.id] ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                    </button>
                    {expandedIds[item.id] && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 bg-slate-50/60 dark:bg-slate-800/20">
                        <strong>Guidance:</strong> {item.answer}
                      </div>
                    )}
                  </div>
                ))}

              {qCategory === 'toAskInterviewer' &&
                qb.toAskInterviewer.map((item, idx) => (
                  <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <MessageSquare className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                        <span>{idx + 1}. {item.question}</span>
                      </div>
                      {expandedIds[item.id] ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                    </button>
                    {expandedIds[item.id] && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 bg-slate-50/60 dark:bg-slate-800/20">
                        <strong>Why ask this:</strong> {item.whyAsk}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </section>

          {/* 6. Personalised Interview Preparation */}
          <section className="space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-blue-600" /> Personalised Interview Preparation
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tailored strictly to your recorded profile, skills, and projects — no experience is fabricated.
            </p>
            <div className="space-y-2">
              {companyPrep.personalizedPrep.map((item, idx) => (
                <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => togglePersonal(item.id)}
                    className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {idx + 1}. {item.question}
                    </div>
                    {expandedPersonalIds[item.id] ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                  </button>
                  {expandedPersonalIds[item.id] && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-2 bg-slate-50/60 dark:bg-slate-800/20">
                      <p className="leading-relaxed">{item.tailoredAnswer}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase text-slate-400 inline-flex items-center gap-1">
                          <ShieldCheck className="h-3 w-3" /> Grounded in:
                        </span>
                        {item.groundedIn.map((g, i) => (
                          <span key={i} className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold">
                            {g}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
