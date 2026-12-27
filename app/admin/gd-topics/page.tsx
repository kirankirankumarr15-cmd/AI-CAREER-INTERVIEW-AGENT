'use client';

import { useEffect, useState } from 'react';
import { Plus, Power, Sparkles, Loader2 } from 'lucide-react';
import type { GDTopicCategory, GDTopicDifficulty, GDTopicRecord } from '@/lib/gd/topicsCatalog';

export default function AdminGdTopicsPage() {
  const [topics, setTopics] = useState<GDTopicRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GDTopicCategory>('Technology & AI');
  const [difficulty, setDifficulty] = useState<GDTopicDifficulty>('medium');
  const [stanceA, setStanceA] = useState('');
  const [stanceB, setStanceB] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/gd/topics?includeInactive=1', { cache: 'no-store' });
      const data = await res.json();
      setTopics(Array.isArray(data?.topics) ? data.topics : []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/gd/topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          category,
          difficulty,
          stance_a_label: stanceA.trim() || 'Supports the proposal',
          stance_b_label: stanceB.trim() || 'Opposes / highlights risks',
          is_active: true,
        }),
      });
      if (res.ok) {
        setTitle('');
        setStanceA('');
        setStanceB('');
        await load();
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(topic: GDTopicRecord) {
    await fetch('/api/gd/topics', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: topic.id, is_active: !topic.is_active }),
    });
    await load();
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-indigo-600" />
          GD Topics Manager
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Add, enable/disable, and manage Group Discussion topics for students.
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-3"
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Topic title"
          required
          className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as GDTopicCategory)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
        >
          <option value="Technology & AI">Technology &amp; AI</option>
          <option value="Workplace & Careers">Workplace &amp; Careers</option>
          <option value="Education">Education</option>
          <option value="Society & India">Society &amp; India</option>
          <option value="Abstract">Abstract</option>
        </select>
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value as GDTopicDifficulty)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
        >
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <input
          value={stanceA}
          onChange={(e) => setStanceA(e.target.value)}
          placeholder="Rohan stance (Stance A)"
          className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
        />
        <input
          value={stanceB}
          onChange={(e) => setStanceB(e.target.value)}
          placeholder="Sneha stance (Stance B)"
          className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={saving}
          className="md:col-span-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Add GD Topic
        </button>
      </form>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading topics...</div>
        ) : (
          topics.map((t) => (
            <div key={t.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{t.title}</p>
                <p className="text-[11px] text-slate-500">
                  {t.category} • {t.difficulty} • Rohan: {t.stance_a_label} | Sneha: {t.stance_b_label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleActive(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${
                  t.is_active
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-500 border border-slate-200'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {t.is_active ? 'Active' : 'Disabled'}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
