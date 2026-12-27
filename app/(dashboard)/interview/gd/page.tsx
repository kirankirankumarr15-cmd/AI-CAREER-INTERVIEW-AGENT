'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useProfileStore } from '@/store/useProfileStore';
import {
  Users,
  Sparkles,
  Play,
  Clock,
  Search,
  Shuffle,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { pickRandomTopic, type GDTopicRecord } from '@/lib/gd/topicsCatalog';

const RECENT_KEY = 'prism_gd_recent_topics';

const CATEGORIES = [
  'All',
  'Technology & AI',
  'Workplace & Careers',
  'Education',
  'Society & India',
  'Abstract',
] as const;

export default function GroupDiscussionSetupPage() {
  const router = useRouter();
  const { profile } = useProfileStore();

  const [topics, setTopics] = useState<GDTopicRecord[]>([]);
  const [loadingTopics, setLoadingTopics] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [recentTitles, setRecentTitles] = useState<string[]>([]);
  const [selectedTopic, setSelectedTopic] = useState<GDTopicRecord | null>(null);
  const [customTopic, setCustomTopic] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState<number>(10);
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) setRecentTitles(arr.slice(0, 5));
      }
    } catch {
      // ignore storage errors
    }

    fetch('/api/gd/topics', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const list: GDTopicRecord[] = Array.isArray(data?.topics) ? data.topics : [];
        setTopics(list);
        if (list.length > 0) setSelectedTopic(list[0]);
      })
      .catch(() => setError('Could not load GD topics.'))
      .finally(() => setLoadingTopics(false));
  }, []);

  const visibleTopics = useMemo(() => {
    const recentSet = new Set(recentTitles.map((r) => r.toLowerCase()));
    return topics.filter((t) => {
      if (!t.is_active) return false;
      if (recentSet.has(t.title.toLowerCase()) && !searchQuery.trim()) return false;
      if (selectedCategory !== 'All' && t.category !== selectedCategory) return false;
      if (searchQuery.trim() && !t.title.toLowerCase().includes(searchQuery.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [topics, selectedCategory, searchQuery, recentTitles]);

  const handleRandomTopic = () => {
    const pool = selectedCategory === 'All'
      ? topics
      : topics.filter((t) => t.category === selectedCategory);
    const chosen = pickRandomTopic(pool, recentTitles);
    if (chosen) {
      setSelectedTopic(chosen);
      setCustomTopic('');
    }
  };

  const handleStartGD = async () => {
    setIsStarting(true);
    setError(null);

    try {
      const ctrl = new AbortController();
      const timeoutId = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch('/api/gd/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          topicId: selectedTopic?.id,
          topicTitle: selectedTopic?.title,
          category: selectedTopic?.category,
          customTopic: customTopic.trim() || undefined,
          studentName: profile.fullName || 'Student',
          durationMinutes,
        }),
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error(`Failed to initialize session (${res.status})`);
      }

      const data = await res.json();
      if (data.sessionId) {
        const usedTitle = customTopic.trim() || selectedTopic?.title;
        if (usedTitle) {
          const nextRecent = [usedTitle, ...recentTitles.filter((r) => r !== usedTitle)].slice(0, 5);
          try {
            localStorage.setItem(RECENT_KEY, JSON.stringify(nextRecent));
          } catch {
            // ignore
          }
        }
        sessionStorage.setItem(`prism_gd_session_${data.sessionId}`, JSON.stringify(data));
        router.push(`/interview/gd/${data.sessionId}`);
      } else {
        throw new Error('No session ID returned');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to start GD session.');
      setIsStarting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="h-6 w-6 text-indigo-600" />
            Multi-Bot Group Discussion
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            PRISM Module 3.3 • Practice moderated peer discussions with Rohan, Sneha, and Dr. Sharma.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRandomTopic}
          className="px-4 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Shuffle className="h-3.5 w-3.5" /> Random Topic
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Category Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                selectedCategory === cat
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search GD topics..."
            className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
          />
        </div>
      </div>

      {/* Topic Picker Grid */}
      {loadingTopics ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[420px] overflow-y-auto pr-1">
          {visibleTopics.map((topic) => {
            const isSelected = selectedTopic?.id === topic.id && !customTopic.trim();
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => {
                  setSelectedTopic(topic);
                  setCustomTopic('');
                }}
                className={`text-left rounded-2xl border p-4 transition-all ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-50/40 dark:bg-indigo-950/30 ring-1 ring-indigo-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    {topic.category}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                    {topic.difficulty}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {topic.title}
                </p>
                <div className="mt-2.5 text-[11px] text-slate-600 dark:text-slate-400 space-y-0.5">
                  <div>
                    <strong className="text-slate-800 dark:text-slate-200">Rohan:</strong> {topic.stance_a_label}
                  </div>
                  <div>
                    <strong className="text-slate-800 dark:text-slate-200">Sneha:</strong> {topic.stance_b_label}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Custom Topic + Launch */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex-1 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={customTopic}
            onChange={(e) => setCustomTopic(e.target.value)}
            placeholder="Or enter a custom GD topic..."
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs"
          />
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-400" />
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-bold"
            >
              <option value={5}>5 min</option>
              <option value={10}>10 min</option>
              <option value={15}>15 min</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          disabled={isStarting || (!selectedTopic && !customTopic.trim())}
          onClick={handleStartGD}
          className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm"
        >
          {isStarting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Start Group Discussion
        </button>
      </div>
    </div>
  );
}
