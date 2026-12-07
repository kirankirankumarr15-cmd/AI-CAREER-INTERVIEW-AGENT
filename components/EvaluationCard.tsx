"use client";
import { useEffect, useState } from "react";

// Colours come from CSS variables with fallbacks. Set --prism-success / --prism-warn / --prism-danger
// in your global CSS to match the PRISM theme; the card inherits text colour and font from its parent.

type Ev = {
  overall_score: number;
  strengths: { point: string; quote: string }[];
  weaknesses: string[];
  missing_concepts: string[];
  incorrect_statements: { claim: string; correction: string }[];
  improvement_suggestions: string[];
  feedback: string;
  stronger_answer_example: string | null;
  evaluation_confidence: "low" | "medium" | "high";
  insufficient_information: boolean;
  [k: string]: unknown;
};

const NOT_A_DIMENSION = new Set(["overall_score", "unverified_claims_removed"]);
const label = (k: string) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const tone = (s: number) => (s >= 7 ? "var(--prism-success,#2f9e6e)" : s >= 5 ? "var(--prism-warn,#d99a2b)" : "var(--prism-danger,#d2504b)");

function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setM(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return m;
}

function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setV(target);
    const t0 = performance.now();
    let id = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [target, ms]);
  return v;
}

function Ring({ score }: { score: number }) {
  const mounted = useMounted();
  const shown = useCountUp(score);
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-28 w-28 shrink-0" role="img" aria-label={`Score ${score} out of 10`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="7" />
        <circle
          cx="50" cy="50" r={r} fill="none" stroke={tone(score)} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={mounted ? c * (1 - score / 10) : c}
          className="transition-[stroke-dashoffset] duration-[900ms] ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums">{shown.toFixed(1)}</span>
        <span className="text-xs opacity-60">out of 10</span>
      </div>
    </div>
  );
}

function Bar({ name, value }: { name: string; value: number }) {
  const mounted = useMounted();
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span>{label(name)}</span>
        <span className="tabular-nums opacity-70">{value.toFixed(1)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
        <div
          className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
          style={{ width: mounted ? `${value * 10}%` : "0%", background: tone(value) }}
        />
      </div>
    </div>
  );
}

const List = ({ title, items }: { title: string; items: string[] }) =>
  items.length ? (
    <section>
      <h4 className="mb-1.5 text-sm font-medium">{title}</h4>
      <ul className="list-disc space-y-1 pl-5 text-sm opacity-90">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </section>
  ) : null;

export default function EvaluationCard({ evaluation: e }: { evaluation: Ev }) {
  const dims = Object.entries(e).filter(([k, v]) => typeof v === "number" && !NOT_A_DIMENSION.has(k)) as [string, number][];
  return (
    <article className="space-y-5 rounded-xl border border-black/15 dark:border-white/15 p-5">
      <header className="flex items-center gap-5">
        <Ring score={e.overall_score} />
        <div className="min-w-0">
          <p className="text-sm leading-relaxed">{e.feedback}</p>
          <p className="mt-2 text-xs opacity-60">
            Evaluation confidence: {e.evaluation_confidence}
            {e.insufficient_information ? " - The answer did not contain enough to judge fully." : ""}
          </p>
        </div>
      </header>

      {dims.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{dims.map(([k, v]) => <Bar key={k} name={k} value={v} />)}</div>}

      <div className="grid gap-5 sm:grid-cols-2">
        <List title="What you did well" items={e.strengths.map((s) => s.point)} />
        <List title="What to work on" items={e.weaknesses} />
      </div>

      {e.incorrect_statements.length > 0 && (
        <section>
          <h4 className="mb-1.5 text-sm font-medium">Corrections</h4>
          <ul className="space-y-2 text-sm">
            {e.incorrect_statements.map((s, i) => (
              <li key={i}><span className="opacity-70">{s.claim}</span> — {s.correction}</li>
            ))}
          </ul>
        </section>
      )}

      <List title="Concepts to add" items={e.missing_concepts} />
      <List title="Next steps" items={e.improvement_suggestions} />

      {e.stronger_answer_example && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">See a stronger answer</summary>
          <p className="mt-2 whitespace-pre-wrap opacity-90">{e.stronger_answer_example}</p>
        </details>
      )}
    </article>
  );
}
