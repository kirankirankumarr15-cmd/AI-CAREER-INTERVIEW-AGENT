'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Difficulty, Question } from '@/lib/practice/questions';
import {
  BookOpen,
  CheckCircle2,
  EyeOff,
  Loader2,
  Sparkles,
  Edit3,
  Save,
  X,
  AlertTriangle,
} from 'lucide-react';

const CATEGORIES = [
  'oop',
  'dsa',
  'dbms',
  'os',
  'cn',
  'web',
  'backend',
  'aptitude',
  'verbal',
  'microcontrollers',
  'system-design',
  'hr',
];

export default function AdminPracticeReviewPage() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [pendingCount, setPendingCount] = useState(0);
  const [category, setCategory] = useState('oop');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'disabled'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [genCount, setGenCount] = useState(5);
  const [generating, setGenerating] = useState(false);
  const [genBanner, setGenBanner] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDifficulty, setEditDifficulty] = useState<Difficulty>('Medium');
  const [editDescription, setEditDescription] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/practice/questions?category=${encodeURIComponent(category)}&status=${statusFilter}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load practice bank');
      setQuestions(Array.isArray(data.questions) ? data.questions : []);
      setCounts(data.counts || {});
      setPendingCount(Number(data.pendingCount || 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load practice bank.');
    } finally {
      setLoading(false);
    }
  }, [category, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async () => {
    setGenerating(true);
    setGenBanner(null);
    setError(null);
    try {
      const res = await fetch('/api/admin/practice/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, count: genCount }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Generation failed');
      setGenBanner(
        `Generated ${data.insertedCount} unreviewed question(s) for "${category}". Skipped ${data.skippedDuplicates?.length || 0} duplicates.`
      );
      setStatusFilter('pending');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate questions.');
    } finally {
      setGenerating(false);
    }
  };

  const patchQuestion = async (id: string, payload: Record<string, unknown>) => {
    setSavingId(id);
    setError(null);
    try {
      const res = await fetch('/api/admin/practice/questions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update question.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-blue-600" />
            Practice Bank Review &amp; Seeding
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Review AI-generated questions before students see them (`reviewed = true`), edit content, disable stale items, and generate new batches across categories.
          </p>
        </div>
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-xs font-bold text-amber-800">
          Pending Review: {pendingCount}
        </div>
      </div>

      {/* Category Health Chips */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
        {CATEGORIES.map((cat) => {
          const cnt = counts[cat] ?? 0;
          const active = category === cat;
          return (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-xl border px-3 py-2 text-left transition-all ${
                active
                  ? 'border-blue-600 bg-blue-50 text-blue-900'
                  : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="text-[11px] font-extrabold uppercase">{cat}</div>
              <div className={`text-xs font-bold mt-0.5 ${cnt < 25 ? 'text-amber-600' : 'text-emerald-600'}`}>
                {cnt} active
              </div>
            </button>
          );
        })}
      </div>

      {/* Controls & Gemini Generator */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat.toUpperCase()}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Review (unreviewed)</option>
            <option value="approved">Approved &amp; Live</option>
            <option value="disabled">Disabled</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={15}
            value={genCount}
            onChange={(e) => setGenCount(Math.max(1, Math.min(15, Number(e.target.value) || 5)))}
            className="w-16 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-bold text-center"
          />
          <button
            onClick={handleGenerate}
            disabled={generating || category === 'all'}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {generating ? 'Generating...' : `Generate ${genCount} via Gemini`}
          </button>
        </div>
      </div>

      {genBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {genBanner}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* List */}
      <div className="space-y-3">
        {loading ? (
          <div className="py-12 text-center text-slate-500 text-sm">Loading practice questions...</div>
        ) : questions.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            No questions match this filter.
          </div>
        ) : (
          questions.map((q) => {
            const isEditing = editingId === q.id;
            return (
              <div key={q.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black text-slate-400">#{q.number}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                        {q.category} • {q.subtopic}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {q.difficulty}
                      </span>
                      {q.aiGenerated && (
                        <span className="px-2 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200 text-[10px] font-bold">
                          AI Generated
                        </span>
                      )}
                      {q.reviewed ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                          Reviewed
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                          Needs Review (Hidden from students)
                        </span>
                      )}
                      {q.isActive === false && (
                        <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                          Disabled
                        </span>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 pt-2">
                        <input
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-bold"
                        />
                        <select
                          value={editDifficulty}
                          onChange={(e) => setEditDifficulty(e.target.value as Difficulty)}
                          className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold"
                        >
                          <option value="Easy">Easy</option>
                          <option value="Medium">Medium</option>
                          <option value="Hard">Hard</option>
                        </select>
                        <textarea
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          rows={4}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                        />
                      </div>
                    ) : (
                      <>
                        <h3 className="text-base font-extrabold text-slate-900">{q.title}</h3>
                        <p className="text-xs text-slate-600 line-clamp-2">{q.description}</p>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isEditing ? (
                      <>
                        <button
                          onClick={() =>
                            patchQuestion(q.id, {
                              title: editTitle,
                              difficulty: editDifficulty,
                              description: editDescription,
                            })
                          }
                          disabled={savingId === q.id}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Save className="h-3.5 w-3.5" /> Save
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <X className="h-3.5 w-3.5" /> Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setEditingId(q.id);
                            setEditTitle(q.title);
                            setEditDifficulty(q.difficulty);
                            setEditDescription(q.description);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                        {!q.reviewed && (
                          <button
                            onClick={() => patchQuestion(q.id, { reviewed: true, isActive: true })}
                            disabled={savingId === q.id}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                        )}
                        <button
                          onClick={() => patchQuestion(q.id, { isActive: q.isActive === false })}
                          disabled={savingId === q.id}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <EyeOff className="h-3.5 w-3.5" />
                          {q.isActive === false ? 'Enable' : 'Disable'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
