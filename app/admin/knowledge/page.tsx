'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Upload,
  RefreshCw,
  Trash2,
  Search,
  Filter,
  Save,
  AlertTriangle,
  CheckCircle2,
  X,
  Globe,
  Sparkles,
  Database,
  Activity,
  FileText,
} from 'lucide-react';
import { ALL_KNOWLEDGE_CATEGORIES } from '@/lib/rag/categories';

type Doc = {
  id: string;
  title: string;
  category: string;
  topic?: string | null;
  job_role?: string | null;
  company?: string | null;
  source_url?: string | null;
  source_type?: string | null;
  file_name?: string | null;
  status: string;
  error_message?: string | null;
  chunk_count?: number;
  version?: number;
  last_verified_date?: string | null;
  verification_status?: string | null;
  metadata?: any;
};

type KnowledgeStats = {
  totalDocs: number;
  indexedDocs: number;
  failedDocs: number;
  totalChunks: number;
  totalEmbeddings: number;
  totalQuestions: number;
  totalSources: number;
};

type IngestionJob = {
  id: string;
  job_type: string;
  status: string;
  documents_discovered: number;
  documents_indexed: number;
  documents_skipped: number;
  documents_failed: number;
  started_at: string;
  completed_at?: string;
  logs: string[];
};

const SOURCE_GROUPS = [
  'All',
  'Computer Science & Programming',
  'Language Documentation',
  'Database & Backend',
  'Interview Preparation',
  'Company Career Preparation',
  'Interview Skills',
];

const VERIFICATION = ['unverified', 'verified', 'needs_review', 'outdated'];

function badge(status: string) {
  const map: Record<string, string> = {
    indexed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    processing: 'bg-amber-100 text-amber-800 border-amber-200',
    pending: 'bg-slate-100 text-slate-700 border-slate-200',
    failed: 'bg-red-100 text-red-800 border-red-200',
    completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    running: 'bg-blue-100 text-blue-800 border-blue-200',
  };
  return map[status] || 'bg-slate-100 text-slate-700 border-slate-200';
}

function vBadge(s?: string | null) {
  const map: Record<string, string> = {
    verified: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    needs_review: 'bg-amber-100 text-amber-800 border-amber-200',
    outdated: 'bg-red-100 text-red-800 border-red-200',
    unverified: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return map[s || 'unverified'] || map.unverified;
}

export default function AdminKnowledgePage() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [stats, setStats] = useState<KnowledgeStats | null>(null);
  const [jobs, setJobs] = useState<IngestionJob[]>([]);
  const [capabilitiesNote, setCapabilitiesNote] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);
  const [discoveryGroup, setDiscoveryGroup] = useState('All');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [verification, setVerification] = useState('');

  const [tab, setTab] = useState<'upload' | 'manual' | 'search'>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState<any>({
    title: '',
    category: 'General',
    topic: '',
    jobRole: '',
    company: '',
    sourceUrl: '',
    sourceType: 'upload',
    lastVerifiedDate: '',
    verificationStatus: 'unverified',
    content: '',
  });
  const [editing, setEditing] = useState<Doc | null>(null);

  // RAG Search Tester state
  const [ragQuery, setRagQuery] = useState('');
  const [ragResults, setRagResults] = useState<any[]>([]);
  const [ragSearching, setRagSearching] = useState(false);
  const [evalMetrics, setEvalMetrics] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [docsRes, discRes, learnRes] = await Promise.all([
        fetch('/api/admin/knowledge', { cache: 'no-store' }),
        fetch('/api/admin/knowledge/discover', { cache: 'no-store' }),
        fetch('/api/admin/learning', { cache: 'no-store' }),
      ]);
      const docsData = await docsRes.json();
      if (!docsRes.ok) throw new Error(docsData.error || 'Failed to load knowledge documents');
      setDocs(docsData.documents || []);
      if (docsData.stats) setStats(docsData.stats);

      if (discRes.ok) {
        const discData = await discRes.json();
        if (discData.stats) setStats(discData.stats);
        if (Array.isArray(discData.jobs)) setJobs(discData.jobs);
        if (discData.capabilities?.searchProviderNote) {
          setCapabilitiesNote(discData.capabilities.searchProviderNote);
        }
      }
      if (learnRes.ok) {
        const learnData = await learnRes.json();
        if (learnData.metrics) setEvalMetrics(learnData.metrics);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      docs.filter((d) => {
        const hay = `${d.title} ${d.category} ${d.topic || ''} ${d.company || ''} ${d.job_role || ''}`.toLowerCase();
        if (q && !hay.includes(q.toLowerCase())) return false;
        if (category && d.category !== category) return false;
        if (status && d.status !== status) return false;
        if (verification && (d.verification_status || d.metadata?.verificationStatus || 'unverified') !== verification) return false;
        return true;
      }),
    [docs, q, category, status, verification]
  );

  async function runDiscovery(mode: 'discovery' | 'incremental_update') {
    setDiscovering(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/knowledge/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: mode,
          group: discoveryGroup === 'All' ? undefined : discoveryGroup,
          limit: 6,
          generateQuestions: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Discovery failed');
      const s = data.summary || {};
      setNotice(
        `Discovery finished: ${s.discovered ?? 0} checked, ${s.indexed ?? 0} indexed, ${s.skipped ?? 0} skipped/duplicate, ${s.failed ?? 0} failed, ${s.questionsCreated ?? 0} AI questions generated.`
      );
      await load();
    } catch (e: any) {
      setError(e.message || 'Discovery failed');
    } finally {
      setDiscovering(false);
    }
  }

  async function uploadDoc(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      let res: Response;
      if (tab === 'upload') {
        if (!file) throw new Error('Select a file to upload');
        const fd = new FormData();
        fd.append('file', file);
        Object.entries(form).forEach(([k, v]) => {
          if (v !== undefined && v !== null && String(v).length) fd.append(k, String(v));
        });
        if (!form.title) fd.append('title', file.name);
        res = await fetch('/api/admin/knowledge', { method: 'POST', body: fd });
      } else {
        res = await fetch('/api/admin/knowledge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...form, sourceType: form.sourceType || 'manual' }),
        });
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Operation failed');
      setNotice(data.duplicate ? data.message : `Ingested ${data.chunksIndexed ?? 0} chunks.`);
      setFile(null);
      setForm({
        title: '',
        category: 'General',
        topic: '',
        jobRole: '',
        company: '',
        sourceUrl: '',
        sourceType: tab === 'upload' ? 'upload' : 'manual',
        lastVerifiedDate: '',
        verificationStatus: 'unverified',
        content: '',
      });
      await load();
    } catch (e: any) {
      setError(e.message || 'Operation failed');
    }
  }

  async function testRagSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!ragQuery.trim()) return;
    setRagSearching(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/knowledge/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: ragQuery, matchCount: 5, minSimilarity: 0.25 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed');
      setRagResults(data.results || []);
    } catch (e: any) {
      setError(e.message || 'Search failed');
    } finally {
      setRagSearching(false);
    }
  }

  async function generateQAForDoc(id: string) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/knowledge/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: id, count: 4, includeCoding: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Q&A generation failed');
      setNotice(`Generated ${data.createdCount ?? 0} validated interview questions.`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  }

  async function removeDoc(id: string) {
    if (!confirm('Delete this knowledge document and its chunks?')) return;
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/knowledge?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      setNotice('Document deleted.');
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  }

  async function reprocessDoc(id: string) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reprocess', id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reprocess failed');
      setNotice(`Reprocessed. Chunks: ${data.chunksIndexed ?? 'n/a'}`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusyId(editing.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/knowledge', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editing.id,
          title: editing.title,
          category: editing.category,
          topic: editing.topic,
          jobRole: editing.job_role,
          company: editing.company,
          sourceUrl: editing.source_url,
          sourceType: editing.source_type,
          lastVerifiedDate: editing.last_verified_date,
          metadata: { ...(editing.metadata || {}), verificationStatus: editing.verification_status || 'unverified' },
          verificationStatus: editing.verification_status || 'unverified',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      setNotice('Document updated.');
      setEditing(null);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6 animate-fade-in-up pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <span className="text-[10px] font-extrabold text-blue-600 uppercase tracking-widest flex items-center gap-1.5 mb-1">
            <BookOpen className="h-3.5 w-3.5" /> Automated Interview Knowledge Engine
          </span>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Knowledge Management & Research</h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Discover public resources, ingest PDF/PPTX/DOCX/HTML, generate validated Q&amp;A, and test RAG retrieval.
          </p>
        </div>
        <button
          onClick={load}
          className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* KPI Cards */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Indexed Docs', value: stats.indexedDocs, icon: FileText },
            { label: 'Knowledge Chunks', value: stats.totalChunks, icon: Database },
            { label: 'Embeddings', value: stats.totalEmbeddings, icon: Sparkles },
            { label: 'AI Questions', value: stats.totalQuestions, icon: BookOpen },
            { label: 'Public Sources', value: stats.totalSources, icon: Globe },
            { label: 'Failed Docs', value: stats.failedDocs, icon: AlertTriangle },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm">
                <div className="flex items-center justify-between text-slate-400 text-[11px] font-bold uppercase">
                  <span>{k.label}</span>
                  <Icon className="h-3.5 w-3.5 text-blue-500" />
                </div>
                <div className="text-xl font-black text-slate-900 mt-1">{k.value}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Automated Public Resource Discovery Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Globe className="h-4 w-4 text-blue-600" /> Automated Public Resource Discovery
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {capabilitiesNote || 'Respects robots.txt, site terms, and content-hash deduplication.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={discoveryGroup}
              onChange={(e) => setDiscoveryGroup(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
            >
              {SOURCE_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <button
              disabled={discovering}
              onClick={() => runDiscovery('discovery')}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Globe className={`h-3.5 w-3.5 ${discovering ? 'animate-spin' : ''}`} />
              {discovering ? 'Discovering...' : 'Discover & Index'}
            </button>
            <button
              disabled={discovering}
              onClick={() => runDiscovery('incremental_update')}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Incremental Update
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex gap-2">
            {(['upload', 'manual', 'search'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTab(t);
                  if (t !== 'search') {
                    setForm((f: any) => ({ ...f, sourceType: t === 'upload' ? 'upload' : 'manual' }));
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                  tab === t ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {t === 'upload' ? 'Upload File' : t === 'manual' ? 'Manual Entry' : 'Test RAG Search'}
              </button>
            ))}
          </div>

          {tab === 'search' ? (
            <form onSubmit={testRagSearch} className="space-y-3">
              <input
                value={ragQuery}
                onChange={(e) => setRagQuery(e.target.value)}
                placeholder="Test hybrid RAG query (e.g. ACID properties in DBMS)..."
                className="w-full rounded-xl border border-slate-200 p-3 text-sm"
              />
              <button
                type="submit"
                disabled={ragSearching}
                className="w-full px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Search className="h-4 w-4" /> {ragSearching ? 'Searching...' : 'Run Hybrid Search'}
              </button>
              <div className="space-y-2 max-h-[380px] overflow-auto">
                {ragResults.map((r, idx) => (
                  <div key={r.id || idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span className="truncate">{r.documentTitle || 'Chunk'}</span>
                      <span className="text-blue-600">score {(r.hybridScore ?? r.similarity ?? 0).toFixed(2)}</span>
                    </div>
                    <p className="text-slate-600 line-clamp-3">{r.content}</p>
                    {r.sourceUrl && (
                      <a href={r.sourceUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline block truncate">
                        {r.sourceUrl}
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </form>
          ) : (
            <form onSubmit={uploadDoc} className="space-y-4">
              {tab === 'upload' ? (
                <input
                  type="file"
                  accept=".pdf,.pptx,.ppt,.docx,.doc,.txt,.md,.csv,.html,.htm"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-semibold"
                />
              ) : (
                <textarea
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  placeholder="Paste knowledge content..."
                  className="w-full min-h-[140px] rounded-xl border border-slate-200 p-3 text-sm"
                />
              )}
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Title"
                className="w-full rounded-xl border border-slate-200 p-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="rounded-xl border border-slate-200 p-3 text-sm"
                >
                  {ALL_KNOWLEDGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={form.verificationStatus}
                  onChange={(e) => setForm({ ...form, verificationStatus: e.target.value })}
                  className="rounded-xl border border-slate-200 p-3 text-sm"
                >
                  {VERIFICATION.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
                <input
                  value={form.topic}
                  onChange={(e) => setForm({ ...form, topic: e.target.value })}
                  placeholder="Topic"
                  className="rounded-xl border border-slate-200 p-3 text-sm"
                />
                <input
                  value={form.jobRole}
                  onChange={(e) => setForm({ ...form, jobRole: e.target.value })}
                  placeholder="Job role"
                  className="rounded-xl border border-slate-200 p-3 text-sm"
                />
                <input
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  placeholder="Company"
                  className="rounded-xl border border-slate-200 p-3 text-sm"
                />
                <input
                  value={form.lastVerifiedDate}
                  onChange={(e) => setForm({ ...form, lastVerifiedDate: e.target.value })}
                  placeholder="Last verified YYYY-MM-DD"
                  className="rounded-xl border border-slate-200 p-3 text-sm"
                />
              </div>
              <input
                value={form.sourceUrl}
                onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
                placeholder="Source URL (required for external/company info)"
                className="w-full rounded-xl border border-slate-200 p-3 text-sm"
              />
              <button
                type="submit"
                className="w-full px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2"
              >
                <Upload className="h-4 w-4" /> {tab === 'upload' ? 'Upload & Ingest' : 'Save & Ingest'}
              </button>
              <p className="text-[11px] text-slate-500">
                Supports PDF, PPTX, PPT, DOCX, DOC, TXT, MD, CSV, HTML (max 8MB). Prompt-injection sanitized.
              </p>
            </form>
          )}
        </div>

        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="grid md:grid-cols-4 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search title/topic/company..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-slate-200 p-2.5 text-sm"
            >
              <option value="">All categories</option>
              {ALL_KNOWLEDGE_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-xl border border-slate-200 p-2.5 text-sm"
            >
              <option value="">All statuses</option>
              {['indexed', 'processing', 'pending', 'failed'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-3">
            <Filter className="h-4 w-4 text-slate-400" />
            <select
              value={verification}
              onChange={(e) => setVerification(e.target.value)}
              className="rounded-xl border border-slate-200 p-2 text-sm"
            >
              <option value="">All verification</option>
              {VERIFICATION.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <span className="text-xs text-slate-500">{filtered.length} documents</span>
          </div>

          <div className="space-y-3 max-h-[540px] overflow-auto pr-1">
            {loading ? (
              <div className="text-sm text-slate-500">Loading...</div>
            ) : filtered.length === 0 ? (
              <div className="text-sm text-slate-500">No knowledge documents found. Click &quot;Discover &amp; Index&quot; or upload a file.</div>
            ) : (
              filtered.map((doc) => (
                <div key={doc.id} className="border border-slate-200 rounded-xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-slate-900 text-sm truncate">{doc.title}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge(doc.status)}`}>
                          {doc.status}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${vBadge(
                            doc.verification_status || doc.metadata?.verificationStatus
                          )}`}
                        >
                          {doc.verification_status || doc.metadata?.verificationStatus || 'unverified'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {doc.category}
                        {doc.topic ? ` • ${doc.topic}` : ''}
                        {doc.company ? ` • ${doc.company}` : ''}
                        {doc.job_role ? ` • ${doc.job_role}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Chunks: {doc.chunk_count ?? 0} • v{doc.version ?? 1} • {doc.source_type || 'upload'}
                        {doc.last_verified_date ? ` • verified ${String(doc.last_verified_date).slice(0, 10)}` : ''}
                      </p>
                      {doc.error_message && <p className="text-xs text-red-600 mt-2">{doc.error_message}</p>}
                      {doc.source_url && (
                        <a
                          href={doc.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-blue-600 hover:underline mt-1 inline-block"
                        >
                          Source: {doc.source_url}
                        </a>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        disabled={busyId === doc.id}
                        onClick={() => generateQAForDoc(doc.id)}
                        className="p-2 rounded-lg hover:bg-blue-50 disabled:opacity-50"
                        title="Generate AI Interview Q&A"
                      >
                        <Sparkles className="h-4 w-4 text-blue-600" />
                      </button>
                      <button
                        onClick={() =>
                          setEditing({
                            ...doc,
                            verification_status: doc.verification_status || doc.metadata?.verificationStatus || 'unverified',
                          })
                        }
                        className="p-2 rounded-lg hover:bg-slate-100"
                        title="Edit"
                      >
                        <Save className="h-4 w-4 text-slate-600" />
                      </button>
                      <button
                        disabled={busyId === doc.id}
                        onClick={() => reprocessDoc(doc.id)}
                        className="p-2 rounded-lg hover:bg-amber-50 disabled:opacity-50"
                        title="Reprocess / Retry"
                      >
                        <RefreshCw className={`h-4 w-4 text-amber-600 ${busyId === doc.id ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        disabled={busyId === doc.id}
                        onClick={() => removeDoc(doc.id)}
                        className="p-2 rounded-lg hover:bg-red-50 disabled:opacity-50"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Recent Ingestion Jobs */}
          {jobs.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-blue-600" /> Recent Ingestion Jobs
              </h3>
              <div className="space-y-1.5 max-h-36 overflow-auto">
                {jobs.slice(0, 6).map((j) => (
                  <div key={j.id} className="flex items-center justify-between text-[11px] bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                    <span className="font-semibold text-slate-700">
                      {j.job_type} • discovered {j.documents_discovered}, indexed {j.documents_indexed}, skipped {j.documents_skipped}, failed {j.documents_failed}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge(j.status)}`}>
                      {j.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AI Answer Quality & Fine-Tuning Dataset Pipeline */}
          {evalMetrics && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  AI Evaluation &amp; Fine-Tuning Dataset ({evalMetrics.approvedExamplesCount} verified)
                </h3>
                <a
                  href="/api/admin/learning/export?version=v1&download=1"
                  className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800"
                >
                  Export JSONL
                </a>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <div className="text-slate-500">Questions / Answers</div>
                  <div className="font-bold text-slate-900">{evalMetrics.totalQuestions} / {evalMetrics.totalAnswers}</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <div className="text-slate-500">Positive / Negative</div>
                  <div className="font-bold text-slate-900">{evalMetrics.positiveFeedbackPct}% / {evalMetrics.negativeFeedbackPct}%</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <div className="text-slate-500">RAG Support Rate</div>
                  <div className="font-bold text-slate-900">{evalMetrics.retrievalSuccessRatePct}%</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <div className="text-slate-500">Avg Latency</div>
                  <div className="font-bold text-slate-900">{evalMetrics.avgLatencyMs} ms</div>
                </div>
              </div>
              {Array.isArray(evalMetrics.pendingFeedback) && evalMetrics.pendingFeedback.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-auto">
                  {evalMetrics.pendingFeedback.slice(0, 5).map((fb: any) => (
                    <div key={fb.id} className="flex items-center justify-between gap-2 text-[11px] bg-amber-50/60 border border-amber-200 rounded-lg px-3 py-1.5">
                      <span className="truncate text-slate-700">
                        [{fb.feedback_type}] {fb.question_text}
                      </span>
                      <div className="flex gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch('/api/admin/learning', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ feedbackId: fb.id, decision: 'approved' }),
                            });
                            await load();
                          }}
                          className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch('/api/admin/learning', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ feedbackId: fb.id, decision: 'rejected' }),
                            });
                            await load();
                          }}
                          className="px-2 py-0.5 rounded bg-red-600 text-white font-bold"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={saveEdit} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Edit Document Metadata</h2>
              <button type="button" onClick={() => setEditing(null)} className="p-2 rounded-lg hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              value={editing.title}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              className="w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editing.category}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                className="rounded-xl border border-slate-200 p-3 text-sm"
              >
                {ALL_KNOWLEDGE_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                value={editing.verification_status || 'unverified'}
                onChange={(e) => setEditing({ ...editing, verification_status: e.target.value })}
                className="rounded-xl border border-slate-200 p-3 text-sm"
              >
                {VERIFICATION.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <input
                value={editing.topic || ''}
                onChange={(e) => setEditing({ ...editing, topic: e.target.value })}
                placeholder="Topic"
                className="rounded-xl border border-slate-200 p-3 text-sm"
              />
              <input
                value={editing.job_role || ''}
                onChange={(e) => setEditing({ ...editing, job_role: e.target.value })}
                placeholder="Job role"
                className="rounded-xl border border-slate-200 p-3 text-sm"
              />
              <input
                value={editing.company || ''}
                onChange={(e) => setEditing({ ...editing, company: e.target.value })}
                placeholder="Company"
                className="rounded-xl border border-slate-200 p-3 text-sm"
              />
              <input
                value={editing.last_verified_date ? String(editing.last_verified_date).slice(0, 10) : ''}
                onChange={(e) => setEditing({ ...editing, last_verified_date: e.target.value })}
                placeholder="Last verified date"
                className="rounded-xl border border-slate-200 p-3 text-sm"
              />
            </div>
            <input
              value={editing.source_url || ''}
              onChange={(e) => setEditing({ ...editing, source_url: e.target.value })}
              placeholder="Source URL"
              className="w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editing.id}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50"
              >
                {busyId === editing.id ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
