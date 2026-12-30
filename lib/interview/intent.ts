import { z } from 'zod';

export const InterviewIntentEnum = z.enum([
  'GREETING',
  'THANKS',
  'SMALL_TALK',
  'READY',
  'ANSWER',
  'CLARIFY_QUESTION',
  'REPEAT_REQUEST',
  'HINT_REQUEST',
  'DONT_KNOW',
  'SKIP_REQUEST',
  'CANDIDATE_QUESTION',
  'META',
  'OFF_TOPIC',
  'NOISE',
  'END_REQUEST',
]);

export type InterviewIntent = z.infer<typeof InterviewIntentEnum>;

export const IntentResultSchema = z.object({
  intent: InterviewIntentEnum,
  confidence: z.number().min(0).max(1),
  needs_repeat: z.boolean(),
  language: z.enum(['en', 'hi', 'kn', 'mixed']).default('en'),
  cleaned_text: z.string(),
});

export type IntentResult = z.infer<typeof IntentResultSchema>;

export function normalizeSttText(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/\btq\b/gi, 'thank you')
    .replace(/\bthx\b/gi, 'thanks')
    .replace(/\bwonder\s+full\b/gi, 'wonderful')
    .replace(/\bopertunity\b/gi, 'opportunity')
    .replace(/\bplz\b/gi, 'please')
    .replace(/\bur\b/gi, 'your')
    .replace(/\bu\b/gi, 'you')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyIntentFallback(
  rawText: string,
  _currentQuestion: string
): IntentResult {
  const cleaned = normalizeSttText(rawText);
  const lower = cleaned.toLowerCase();

  if (!cleaned || cleaned.length < 2 || /^[^a-z0-9]+$/i.test(cleaned)) {
    return { intent: 'NOISE', confidence: 0.95, needs_repeat: true, language: 'en', cleaned_text: cleaned };
  }

  if (/\b(end|stop|quit|finish|wrap up|that'?s all|i want to stop)\b/i.test(lower) && lower.split(/\s+/).length <= 10) {
    return { intent: 'END_REQUEST', confidence: 0.9, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/\b(repeat|say again|come again|didn'?t hear|pardon)\b/i.test(lower) && lower.split(/\s+/).length <= 10) {
    return { intent: 'REPEAT_REQUEST', confidence: 0.92, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/\b(skip|next question|pass this|move on)\b/i.test(lower) && lower.split(/\s+/).length <= 10) {
    return { intent: 'SKIP_REQUEST', confidence: 0.9, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/\b(hint|clue|i'?m stuck|help me)\b/i.test(lower) && lower.split(/\s+/).length <= 12) {
    return { intent: 'HINT_REQUEST', confidence: 0.88, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/\b(don'?t know|do not know|no idea|not sure|forgot|can'?t recall)\b/i.test(lower) && lower.split(/\s+/).length <= 12) {
    return { intent: 'DONT_KNOW', confidence: 0.9, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/\b(what do you mean|explain the question|didn'?t understand|clarify|rephrase)\b/i.test(lower) && lower.split(/\s+/).length <= 14) {
    return { intent: 'CLARIFY_QUESTION', confidence: 0.88, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/\b(how many questions|how much time|time left|how am i doing|my score)\b/i.test(lower)) {
    return { intent: 'META', confidence: 0.9, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/\b(salary|ctc|package|stipend|work culture|remote|hybrid|interview process|rounds|notice period)\b/i.test(lower) && lower.includes('?')) {
    return { intent: 'CANDIDATE_QUESTION', confidence: 0.85, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/^(hi|hello|hey|good morning|good afternoon|good evening|namaste)[!.,\s]*$/i.test(lower)) {
    return { intent: 'GREETING', confidence: 0.95, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/\b(thank you|thanks|grateful|appreciate)\b/i.test(lower) && lower.split(/\s+/).length <= 14) {
    return { intent: 'THANKS', confidence: 0.92, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/^(how are you|nice to meet you|good to meet you|all good)[?!.,\s]*$/i.test(lower)) {
    return { intent: 'SMALL_TALK', confidence: 0.9, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  if (/^(ok|okay|yes|yeah|yep|ready|let'?s start|sure|go ahead)[!.,\s]*$/i.test(lower)) {
    return { intent: 'READY', confidence: 0.9, needs_repeat: false, language: 'en', cleaned_text: cleaned };
  }

  return { intent: 'ANSWER', confidence: 0.8, needs_repeat: false, language: 'en', cleaned_text: cleaned };
}

export async function classifyCandidateIntent(params: {
  rawText: string;
  currentQuestion: string;
  stage: string;
  recentTurns: Array<{ role: 'ai' | 'user'; text: string }>;
}): Promise<IntentResult> {
  const cleaned = normalizeSttText(params.rawText);
  if (!cleaned || cleaned.length < 2) {
    return { intent: 'NOISE', confidence: 0.98, needs_repeat: true, language: 'en', cleaned_text: cleaned };
  }

  // Fast deterministic path (<1ms): clear non-answers or substantial candidate answers skip extra LLM round-trip
  const heuristic = classifyIntentFallback(cleaned, params.currentQuestion);
  const wordCount = cleaned.split(/\s+/).filter(Boolean).length;
  if (heuristic.intent !== 'ANSWER' || wordCount >= 6) {
    return heuristic;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return heuristic;
  }

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      if (!ctrl.signal.aborted) ctrl.abort('intent_timeout');
    }, 650);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, responseMimeType: 'application/json' },
        }),
        signal: ctrl.signal,
      }
    );
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      const parsed = IntentResultSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        return { ...parsed.data, cleaned_text: cleaned };
      }
    }
  } catch {
    // fast timeout or offline -> fallback immediately
  }

  return heuristic;
}

export function buildAriaSystemPrompt(role: string, company?: string): string {
  const companyOrGeneric = company?.trim() || 'a leading tech company';
  return `You are Aria, a senior engineer conducting a placement interview for a fresher (${role}, ${companyOrGeneric}). You are a warm, professional, intelligent conversational partner who understands what the candidate really means, like a helpful human interviewer. You receive: the last 10 turns, the current question, the interview stage, the candidate's intent, and an ACTION chosen by code.
Write ONE spoken reply of at most 2 sentences (3 only when answering a candidate question), plain language, no markdown, no emojis.
Always: respond to what the candidate actually said; then, unless the interview is ending, move the interview forward with exactly one clear question or instruction.
Never: quote or paraphrase the candidate's words ('you said', 'as you mentioned', 'I follow that'); reveal answers, scores or whether an answer was right; flatter ('great answer'); repeat an earlier line; use the same opening word twice in a row; ask more than one question; invent facts.
If the candidate is greeting, thanking or chatting, answer like a friendly human would, in a different way each time.`;
}

export function buildNonAnswerReply(params: {
  intent: InterviewIntent;
  currentQuestion: string;
  questionsLeft: number;
}): { acknowledgment: string; nextQuestion: string; isInterviewComplete?: boolean } {
  const q = params.currentQuestion.trim();
  switch (params.intent) {
    case 'GREETING':
      return { acknowledgment: 'Hello, good to meet you.', nextQuestion: `Let's get started. ${q}` };
    case 'THANKS':
      return { acknowledgment: "You're welcome, glad to have you here.", nextQuestion: `Whenever you're ready, ${q}` };
    case 'SMALL_TALK':
      return { acknowledgment: "I'm doing well, thanks for asking.", nextQuestion: q };
    case 'READY':
      return { acknowledgment: "Great, let's begin.", nextQuestion: q };
    case 'REPEAT_REQUEST':
      return { acknowledgment: 'Sure, here is the question again.', nextQuestion: q };
    case 'CLARIFY_QUESTION':
      return {
        acknowledgment: 'No worries, let me put that in simpler words.',
        nextQuestion: `In short: ${q}`,
      };
    case 'HINT_REQUEST':
      return {
        acknowledgment: 'Sure, here is a quick hint.',
        nextQuestion: `Think about the core data flow or trade-off first, then walk me through it. ${q}`,
      };
    case 'DONT_KNOW':
      return {
        acknowledgment: "No problem, that's completely fine.",
        nextQuestion: q,
      };
    case 'SKIP_REQUEST':
      return {
        acknowledgment: "Sure, let's move on.",
        nextQuestion: q,
      };
    case 'CANDIDATE_QUESTION':
      return {
        acknowledgment: 'That is something HR or the recruiter will cover in detail.',
        nextQuestion: `For now, let's continue: ${q}`,
      };
    case 'META':
      return {
        acknowledgment: `We have ${params.questionsLeft} questions remaining in this session.`,
        nextQuestion: q,
      };
    case 'OFF_TOPIC':
      return {
        acknowledgment: "Let's keep our focus on the interview.",
        nextQuestion: q,
      };
    case 'END_REQUEST':
      return {
        acknowledgment: 'Do you want to end the interview now?',
        nextQuestion: 'Click Finish & Evaluate when you are ready to generate your report, or answer the current question to continue.',
      };
    case 'NOISE':
    default:
      return {
        acknowledgment: "Sorry, I didn't catch that.",
        nextQuestion: 'Could you say it again?',
      };
  }
}
