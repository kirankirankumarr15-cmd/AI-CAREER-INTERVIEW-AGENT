'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  FileText,
  UploadCloud,
  Download,
  Eye,
  Pencil,
  Trash2,
  Star,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Check,
  X,
  Search,
  LayoutGrid,
  List,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ExternalLink,
  BarChart3,
  Upload,
} from 'lucide-react';

interface VaultDocument {
  id: string;
  name: string;
  type: 'resume' | 'cover_letter' | 'certificate' | 'other';
  file_path: string;
  mime_type: string;
  size_bytes: number;
  is_primary: boolean;
  created_at: string;
  updated_at?: string;
  signedUrl: string | null;
}

interface ReportItem {
  id: string;
  title: string;
  category: string;
  score: number | null;
  created_at: string;
  href: string;
}

type VaultTab =
  | 'all'
  | 'upload'
  | 'resume'
  | 'cover_letter'
  | 'certificate'
  | 'reports'
  | 'other';

const UPLOAD_CATEGORIES = [
  { id: 'resume', label: 'Resume' },
  { id: 'cover_letter', label: 'Cover Letter' },
  { id: 'certificate', label: 'Certificate' },
  { id: 'academic', label: 'Academic Document' },
  { id: 'project_report', label: 'Project Report' },
  { id: 'ats_report', label: 'ATS Report' },
  { id: 'interview_report', label: 'Interview Report' },
  { id: 'other', label: 'Other' },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentsPage() {
  const router = useRouter();
  const [docs, setDocs] = useState<VaultDocument[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<VaultTab>('all');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);

  // Upload form state
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [category, setCategory] = useState<string>('resume');
  const [customName, setCustomName] = useState<string>('');

  // List filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'date' | 'name' | 'size'>('date');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);

  // Viewer Modal State
  const [previewDoc, setPreviewDoc] = useState<VaultDocument | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(100);
  const [fullscreen, setFullscreen] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/documents', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.status === 401) {
        setErrorMsg('Session expired or could not be verified. Please click Retry or sign in again.');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.debug) console.error('[/api/documents] debug:', data.debug);
        const detail = data.debug?.message ? ` (${data.debug.message})` : '';
        throw new Error(`${data.error || 'Failed to load documents.'}${detail}`);
      }
      if (Array.isArray(data.documents)) {
        setDocs(data.documents);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load documents.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const res = await fetch('/api/documents/reports', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.reports)) {
        setReports(data.reports);
      }
    } catch {
      // keep existing reports
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
    loadReports();
  }, [loadDocuments, loadReports]);

  const openViewer = async (doc: VaultDocument) => {
    setPreviewDoc(doc);
    setPreviewError(null);
    setPreviewHtml(null);
    setPreviewText(null);
    setZoom(100);

    const lower = doc.name.toLowerCase();
    if (lower.endsWith('.docx') || doc.mime_type.includes('wordprocessingml') || lower.endsWith('.txt') || doc.mime_type.startsWith('text/')) {
      setPreviewLoading(true);
      try {
        const res = await fetch(`/api/documents/${encodeURIComponent(doc.id)}/file?mode=docx-html`, {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Preview conversion failed.');
        if (data.html) setPreviewHtml(data.html);
        else if (typeof data.text === 'string') setPreviewText(data.text);
      } catch (e: unknown) {
        setPreviewError(e instanceof Error ? e.message : 'Preview failed.');
      } finally {
        setPreviewLoading(false);
      }
    }
  };

  const uploadFile = async (file: File, options?: { replaceId?: string; redirectHome?: boolean }) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('File exceeds the 5 MB limit.');
      return;
    }

    setUploading(true);
    setUploadProgress(25);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', category);
      if (customName.trim() && !options?.replaceId) {
        formData.append('name', customName.trim());
      }
      if (options?.replaceId) {
        formData.append('replaceId', options.replaceId);
      }

      const timer = setInterval(() => {
        setUploadProgress((p) => (p < 85 ? p + 15 : p));
      }, 200);

      const res = await fetch('/api/documents', {
        method: 'POST',
        credentials: 'same-origin',
        body: formData,
      });
      clearInterval(timer);
      setUploadProgress(100);

      if (res.status === 401) {
        setErrorMsg('Your session could not be verified to upload documents. Please retry or sign in again.');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Upload failed.');
      }

      await loadDocuments();
      setNoticeMsg(
        options?.replaceId
          ? `Replaced document with "${data.document?.name || file.name}".`
          : `Uploaded "${data.document?.name || file.name}" successfully.`
      );
      setPendingFile(null);
      setCustomName('');
      if (options?.redirectHome) {
        setActiveTab('all');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      setReplaceTargetId(null);
      setTimeout(() => setUploadProgress(0), 400);
    }
  };

  const handleRename = async (id: string) => {
    if (!renameValue.trim()) return;
    setErrorMsg(null);
    try {
      const res = await fetch('/api/documents', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, name: renameValue.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Rename failed');
      setDocs((prev) => prev.map((d) => (d.id === id ? { ...d, name: renameValue.trim() } : d)));
      setRenamingId(null);
      setNoticeMsg('Document renamed.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Rename failed.');
    }
  };

  const handleSetPrimary = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await fetch('/api/documents', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, is_primary: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update primary resume');
      await loadDocuments();
      setNoticeMsg('Primary resume updated.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not set primary resume.');
    }
  };

  const handleDelete = async (doc: VaultDocument) => {
    if (!confirm(`Delete "${doc.name}" permanently?`)) return;
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/documents?id=${encodeURIComponent(doc.id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Delete failed.');
      }
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
      if (previewDoc?.id === doc.id) setPreviewDoc(null);
      setNoticeMsg(`Deleted "${doc.name}".`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const counts = useMemo(() => {
    return {
      all: docs.length,
      resume: docs.filter((d) => d.type === 'resume').length,
      cover_letter: docs.filter((d) => d.type === 'cover_letter').length,
      certificate: docs.filter((d) => d.type === 'certificate').length,
      other: docs.filter((d) => d.type === 'other').length,
      reports: reports.length,
    };
  }, [docs, reports]);

  const filteredDocs = useMemo(() => {
    let list = [...docs];
    if (activeTab === 'resume' || activeTab === 'cover_letter' || activeTab === 'certificate' || activeTab === 'other') {
      list = list.filter((d) => d.type === activeTab);
    } else if (activeTab === 'all' && categoryFilter !== 'all') {
      list = list.filter((d) => d.type === categoryFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((d) => d.name.toLowerCase().includes(q) || d.type.toLowerCase().includes(q));
    }
    list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'size') return (b.size_bytes || 0) - (a.size_bytes || 0);
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    });
    return list;
  }, [docs, activeTab, categoryFilter, searchQuery, sortBy]);

  const tabs: Array<{ id: VaultTab; label: string; count?: number }> = [
    { id: 'all', label: 'My Documents', count: counts.all },
    { id: 'upload', label: 'Upload Document' },
    { id: 'resume', label: 'Resumes', count: counts.resume },
    { id: 'cover_letter', label: 'Cover Letters', count: counts.cover_letter },
    { id: 'certificate', label: 'Certificates', count: counts.certificate },
    { id: 'reports', label: 'Reports', count: counts.reports },
    { id: 'other', label: 'Other Documents', count: counts.other },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Documents Vault
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Private encrypted storage for your resumes, cover letters, certificates, and reports (max 5 MB).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('upload')}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm shrink-0"
        >
          <Upload className="h-4 w-4" /> Upload New Document
        </button>
      </div>

      {/* Horizontal Navigation Tabs */}
      <nav aria-label="Documents Vault sections" className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-2 transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>{t.label}</span>
              {typeof t.count === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Hidden input for Replace Document */}
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && replaceTargetId) {
            void uploadFile(f, { replaceId: replaceTargetId });
          }
          e.target.value = '';
        }}
      />

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={loadDocuments}
            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        </div>
      )}

      {noticeMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Upload Document Tab */}
      {activeTab === 'upload' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                Document Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                {UPLOAD_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                Custom Document Name (optional)
              </label>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Kiran_SDE_Resume_2026.pdf"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) setPendingFile(f);
            }}
            className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-10 cursor-pointer transition-colors ${
              dragActive
                ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                : 'border-slate-200 dark:border-slate-700 hover:border-blue-400'
            }`}
          >
            {uploading ? (
              <Loader2 className="h-9 w-9 text-blue-600 animate-spin mb-2" />
            ) : (
              <UploadCloud className="h-9 w-9 text-blue-600 mb-2" />
            )}
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {pendingFile ? pendingFile.name : 'Drag & drop or click Browse Files'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              {pendingFile
                ? `${formatBytes(pendingFile.size)} • Ready to upload`
                : 'PDF, DOCX, TXT, PNG, JPG (max 5 MB)'}
            </span>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setPendingFile(f);
                e.target.value = '';
              }}
            />
          </label>

          {uploading && (
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setPendingFile(null);
                setCustomName('');
                setActiveTab('all');
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!pendingFile || uploading}
              onClick={() => pendingFile && void uploadFile(pendingFile, { redirectHome: true })}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Upload Document
            </button>
          </div>
        </div>
      )}

      {/* Reports Tab */}
      {activeTab === 'reports' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              Generated PRISM Reports ({reports.length})
            </h2>
            <button
              type="button"
              onClick={loadReports}
              className="text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>

          {reportsLoading ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800" />
              <div className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800" />
            </div>
          ) : reports.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No reports generated yet. Complete an ATS Analysis, Mock Interview, or Group Discussion to see your real reports here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {reports.map((r) => (
                <div key={r.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{r.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {r.category}
                      {r.score !== null ? ` • Score: ${r.score}%` : ''} •{' '}
                      {new Date(r.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Link
                    href={r.href}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Eye className="h-3.5 w-3.5" /> View Report
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Documents List / Grid (My Documents + Category Filters) */}
      {activeTab !== 'upload' && activeTab !== 'reports' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Stored Documents ({filteredDocs.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search documents..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>

              {activeTab === 'all' && (
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="all">All Categories</option>
                  <option value="resume">Resumes</option>
                  <option value="cover_letter">Cover Letters</option>
                  <option value="certificate">Certificates</option>
                  <option value="other">Other</option>
                </select>
              )}

              <select
                aria-label="Sort documents"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'date' | 'name' | 'size')}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold"
              >
                <option value="date">Newest first</option>
                <option value="name">Name (A-Z)</option>
                <option value="size">File size</option>
              </select>

              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  aria-label="List view"
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 ${viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-slate-500'}`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Grid view"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 ${viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-slate-500'}`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3 animate-pulse">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <FileText className="h-8 w-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No documents found
              </p>
              <p className="text-xs text-slate-500">
                Upload a document to access, preview, and reuse it across ATS Analyzer and Application Preparation.
              </p>
            </div>
          ) : (
            <div
              className={
                viewMode === 'grid'
                  ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                  : 'divide-y divide-slate-100 dark:divide-slate-800'
              }
            >
              {filteredDocs.map((doc) => (
                <div
                  key={doc.id}
                  className={
                    viewMode === 'grid'
                      ? 'rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3'
                      : 'py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3'
                  }
                >
                  <div className="min-w-0 flex-1 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center shrink-0">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      {renamingId === doc.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-white bg-white dark:bg-slate-800"
                          />
                          <button
                            type="button"
                            onClick={() => handleRename(doc.id)}
                            className="p-1.5 rounded-lg bg-emerald-600 text-white"
                            aria-label="Save name"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                            aria-label="Cancel rename"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openViewer(doc)}
                            className="text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 truncate text-left"
                          >
                            {doc.name}
                          </button>
                          {doc.is_primary && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-extrabold">
                              Primary Resume
                            </span>
                          )}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {doc.type.replace('_', ' ')} • {formatBytes(doc.size_bytes)} • Uploaded{' '}
                        {new Date(doc.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  {/* Always-visible action buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void openViewer(doc)}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
                    <a
                      href={`/api/documents/${encodeURIComponent(doc.id)}/file?mode=download`}
                      download={doc.name}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </a>
                    {doc.type === 'resume' && !doc.is_primary && (
                      <button
                        type="button"
                        onClick={() => handleSetPrimary(doc.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-xs font-semibold text-blue-700 dark:text-blue-300 inline-flex items-center gap-1"
                      >
                        <Star className="h-3.5 w-3.5" /> Set Primary
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setReplaceTargetId(doc.id);
                        replaceInputRef.current?.click();
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(doc.id);
                        setRenameValue(doc.name);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800"
                      aria-label="Rename document"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(doc)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600"
                      aria-label="Delete document"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Professional Document Viewer Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2 sm:p-4"
          onClick={() => setPreviewDoc(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewDoc.name}`}
        >
          <div
            className={`bg-white dark:bg-slate-900 rounded-2xl flex flex-col overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 ${
              fullscreen ? 'w-full h-full' : 'max-w-5xl w-full h-[88vh]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Viewer Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {previewDoc.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {previewDoc.type.replace('_', ' ')} • {formatBytes(previewDoc.size_bytes)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(50, z - 25))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="text-xs font-bold px-1.5">{zoom}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(200, z + 25))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen((f) => !f)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
                  aria-label="Toggle fullscreen"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
                <a
                  href={`/api/documents/${encodeURIComponent(previewDoc.id)}/file?mode=preview`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 hover:bg-white dark:hover:bg-slate-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open in new tab
                </a>
                <a
                  href={`/api/documents/${encodeURIComponent(previewDoc.id)}/file?mode=download`}
                  download={previewDoc.name}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800"
                  aria-label="Close preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Viewer Content */}
            <div className="flex-1 overflow-auto p-4 bg-slate-100 dark:bg-slate-950 flex justify-center">
              {previewLoading ? (
                <div className="flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                  Loading document preview...
                </div>
              ) : previewError ? (
                <div className="flex flex-col items-center justify-center gap-3 text-center max-w-sm">
                  <AlertTriangle className="h-8 w-8 text-amber-500" />
                  <p className="text-sm font-bold text-slate-800 dark:text-white">{previewError}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void openViewer(previewDoc)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                    >
                      Retry
                    </button>
                    <a
                      href={`/api/documents/${encodeURIComponent(previewDoc.id)}/file?mode=download`}
                      download={previewDoc.name}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold"
                    >
                      Download File
                    </a>
                  </div>
                </div>
              ) : previewDoc.mime_type.startsWith('image/') ||
                /\.(png|jpe?g)$/i.test(previewDoc.name) ? (
                <img
                  src={`/api/documents/${encodeURIComponent(previewDoc.id)}/file?mode=preview`}
                  alt={previewDoc.name}
                  style={{ width: `${zoom}%` }}
                  className="max-w-none object-contain rounded-lg shadow"
                />
              ) : previewHtml ? (
                <div
                  style={{ width: `${Math.min(100, zoom)}%` }}
                  className="bg-white dark:bg-slate-900 p-8 rounded-xl shadow text-sm text-slate-800 dark:text-slate-100 prose dark:prose-invert max-w-3xl overflow-auto"
                  dangerouslySetInnerHTML={{ __html: previewHtml }}
                />
              ) : typeof previewText === 'string' ? (
                <pre
                  style={{ width: `${Math.min(100, zoom)}%` }}
                  className="bg-white dark:bg-slate-900 p-6 rounded-xl shadow text-xs font-mono text-slate-800 dark:text-slate-100 whitespace-pre-wrap max-w-3xl overflow-auto"
                >
                  {previewText}
                </pre>
              ) : (
                <iframe
                  src={`/api/documents/${encodeURIComponent(previewDoc.id)}/file?mode=preview`}
                  title={previewDoc.name}
                  style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
                  className="w-full h-full min-h-[70vh] rounded-xl bg-white border border-slate-200 dark:border-slate-800"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
