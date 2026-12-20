'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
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
  signedUrl: string | null;
}

const CATEGORIES: Array<{ id: VaultDocument['type']; label: string }> = [
  { id: 'resume', label: 'Resume' },
  { id: 'cover_letter', label: 'Cover Letter' },
  { id: 'certificate', label: 'Certificate' },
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
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [category, setCategory] = useState<VaultDocument['type']>('resume');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [previewDoc, setPreviewDoc] = useState<VaultDocument | null>(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/documents', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.status === 401) {
        setErrorMsg('Your session could not be verified for Documents Vault. Please retry or sign in again.');
        setDocs([]);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load documents.');
      }
      setDocs(Array.isArray(data.documents) ? data.documents : []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load documents.');
      setDocs([]);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const uploadFile = async (file: File) => {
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

      if (data.document) {
        setDocs((prev) => [data.document, ...prev]);
        setNoticeMsg(`Uploaded "${data.document.name}" successfully.`);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Upload failed.');
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 500);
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
    } catch (err: any) {
      setErrorMsg(err?.message || 'Rename failed.');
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
      setDocs((prev) => prev.map((d) => ({ ...d, is_primary: d.id === id })));
      setNoticeMsg('Primary resume updated.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not set primary resume.');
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
      setNoticeMsg(`Deleted "${doc.name}".`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Delete failed.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Documents Vault
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Private encrypted storage for your resumes, cover letters, and certificates (max 5 MB).
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {noticeMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Upload Box */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Upload Document
          </span>
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Category:</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as VaultDocument['type'])}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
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
            if (f) void uploadFile(f);
          }}
          className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-8 cursor-pointer transition-colors ${
            dragActive
              ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
              : 'border-slate-200 dark:border-slate-700 hover:border-blue-400'
          }`}
        >
          {uploading ? (
            <Loader2 className="h-8 w-8 text-blue-600 animate-spin mb-2" />
          ) : (
            <UploadCloud className="h-8 w-8 text-blue-600 mb-2" />
          )}
          <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {uploading ? 'Uploading document...' : 'Drag & drop or click to upload'}
          </span>
          <span className="text-xs text-slate-500 mt-1">
            PDF, DOCX, TXT, PNG, JPG (max 5 MB)
          </span>
          <input
            type="file"
            accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadFile(f);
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
      </div>

      {/* Documents List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
          Stored Documents ({docs.length})
        </h2>

        {loading ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        ) : docs.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <FileText className="h-8 w-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              No documents yet. Upload your resume
            </p>
            <p className="text-xs text-slate-500">
              Your uploaded resumes and certificates will appear here securely.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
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
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {doc.name}
                      </span>
                      {doc.is_primary && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-extrabold">
                          Primary Resume
                        </span>
                      )}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {doc.type.replace('_', ' ')} • {formatBytes(doc.size_bytes)} •{' '}
                    {new Date(doc.created_at).toLocaleDateString()}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {doc.signedUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(doc)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                      >
                        <Eye className="h-3.5 w-3.5" /> Preview
                      </button>
                      <a
                        href={doc.signedUrl}
                        download={doc.name}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </a>
                    </>
                  )}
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

      {/* Preview Modal */}
      {previewDoc && previewDoc.signedUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {previewDoc.name}
              </span>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 p-4 overflow-auto">
              {previewDoc.mime_type.startsWith('image/') ? (
                <img
                  src={previewDoc.signedUrl}
                  alt={previewDoc.name}
                  className="max-h-[70vh] mx-auto object-contain"
                />
              ) : (
                <iframe
                  src={previewDoc.signedUrl}
                  title={previewDoc.name}
                  className="w-full h-[70vh] rounded-xl border border-slate-200 dark:border-slate-800"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
