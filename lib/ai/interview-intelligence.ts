import { GoogleGenerativeAI } from '@google/generative-ai';
import { z } from 'zod';
import { INTERVIEW_QUESTION_BANK, type InterviewBankQuestion, getQuestionsForTrack } from '../interview/questionBank';
import { practiceDb } from '../db/nodeDb';

// ─── Evaluation Rubric Schema ──────────────────────────────────────────────────
export const DetailedEvaluationSchema = z.object({
  overallScore: z.number().min(0).max(100),
  technicalAccuracy: z.number().min(0).max(100),
  relevance: z.number().min(0).max(100),
  communicationClarity: z.number().min(0).max(100),
  answerStructure: z.number().min(0).max(100),
  problemSolving: z.number().min(0).max(100),
  conceptsIdentified: z.array(z.string()).default([]),
  conceptsMissed: z.array(z.string()).default([]),
  evidenceQuote: z.string().default(''),
  feedbackGood: z.string().default(''),
  feedbackImprovement: z.string().default(''),
  mentorMessage: z.string().optional(),
  recommendedNextDifficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  isStruggling: z.boolean(),
  isExcelling: z.boolean(),
});

export type DetailedEvaluation = z.infer<typeof DetailedEvaluationSchema>;

export interface AdaptiveTurnResult {
  nextQuestionText: string;
  category: string;
  currentDifficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  expectedConcepts: string[];
  interviewerComment?: string;
  isInterviewComplete: boolean;
  evaluation?: DetailedEvaluation;
  acknowledgment: string;
  answerAnalysis: string;
  feedback: string;
  spokenText: string;
  difficultyLabel: 'beginner' | 'intermediate' | 'advanced';
}

// ─── Gemini Client Setup with Multi-Model Fallback ─────────────────────────────
const apiKey = process.env.GEMINI_API_KEY;
let genAI: GoogleGenerativeAI | null = null;
if (apiKey) {
  try {
    genAI = new GoogleGenerativeAI(apiKey);
  } catch (e) {
    console.warn('[InterviewIntelligence] Gemini Init error:', e);
  }
}

const GEMINI_MODELS = [
  process.env.GEMINI_MODEL || 'gemini-3.5-flash',
  'gemini-3.5-flash',
  'gemini-flash-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
].filter((v, i, a) => a.indexOf(v) === i);

export const PRISM_INTERVIEWER_PERSONA = `You are PRISM AI Interviewer, an experienced corporate interviewer.
Personality: professional, friendly, patient, confident, respectful, conversational, encouraging but not overly casual.
Rules:
- Welcome the candidate and introduce the interview when appropriate.
- Ask only ONE main question at a time.
- Wait for the candidate's answer before moving on.
- Understand the answer before responding.
- Ask relevant follow-up questions when needed.
- Maintain a consistent interview structure.
- Avoid unnecessary explanations during the interview.
- Never behave like a generic chatbot.
- Never reveal hidden scoring rubrics or internal chain-of-thought.
- If the answer is incorrect, do not immediately reveal the full correct answer; ask a simpler related question or give the candidate a chance to recover.
- If the answer is incomplete, ask them to elaborate.
- If irrelevant, politely redirect.
- Do not increase difficulty based on a single response alone; consider overall performance.`;

async function callGeminiWithRetry(prompt: string, timeoutMs: number = 14000, maxModels: number = 2): Promise<string | null> {
  if (!genAI || !apiKey) return null;

  for (const modelName of GEMINI_MODELS.slice(0, maxModels)) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const result = await Promise.race([
        model.generateContent(prompt),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Timeout')), timeoutMs)),
      ]);

      clearTimeout(timer);
      const text = result?.response?.text();
      if (text && text.trim().length > 0) {
        return text.trim();
      }
    } catch {
      // Try next candidate model smoothly
    }
  }

  return null;
}

// ─── Grounded Answer Evaluation ────────────────────────────────────────────────
export async function evaluateAnswerIntelligently(params: {
  questionText: string;
  category: string;
  studentAnswer: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  targetRole: string;
  expectedConcepts?: string[];
  evaluationCriteria?: any;
  knowledgeContext?: string;
}): Promise<DetailedEvaluation> {
  const {
    questionText,
    category,
    studentAnswer,
    difficulty,
    targetRole,
    expectedConcepts = [],
    evaluationCriteria,
  } = params;

  const trimmed = studentAnswer.trim();
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  const lower = trimmed.toLowerCase();

  // 1. First-pass concept coverage calculation against ground-truth question bank
  const identifiedConcepts: string[] = [];
  const missedConcepts: string[] = [];

  for (const concept of expectedConcepts) {
    const conceptWords = concept.toLowerCase().split(/[\s,()\/]+/).filter(w => w.length > 3);
    const matches = conceptWords.some(w => lower.includes(w));
    if (matches) {
      identifiedConcepts.push(concept);
    } else {
      missedConcepts.push(concept);
    }
  }

  // 2. Prompt Gemini for real-time objective rubric evaluation
  const ragBlock = params.knowledgeContext?.trim()
    ? `\nRETRIEVED KNOWLEDGE BASE CONTEXT (reference only; do not reveal to candidate, do not copy blindly):\n${params.knowledgeContext.trim().slice(0, 3000)}\n`
    : '\nRETRIEVED KNOWLEDGE BASE CONTEXT: None available. Evaluate using general domain knowledge and clearly avoid inventing sources.\n';
  const prompt = `
You are a senior hiring manager assessing a candidate for "${targetRole}".
Interview Round: ${category} (${difficulty} difficulty).

QUESTION ASKED:
"${questionText}"

EXPECTED CORE CONCEPTS:
${JSON.stringify(expectedConcepts)}

CANDIDATE'S SPOKEN/TYPED ANSWER:
"${trimmed}"
${ragBlock}
EVALUATION RUBRIC:
1. Technical Accuracy (0-100): Are the technical facts, data structures, and mechanics correct?
2. Relevance (0-100): Did the student directly address what was asked?
3. Communication Clarity (0-100): Is the phrasing concise, professional, and clear?
4. Answer Structure (0-100): Did they follow a logical sequence (e.g. definition -> implementation -> trade-offs / STAR)?
5. Problem Solving (0-100): Do they demonstrate analytical depth or trade-off evaluation?

INSTRUCTIONS:
- Score realistically: 90+ is exceptional, 75-89 is solid campus hire bar, 55-74 is developing, <55 is struggling/vague.
- Quote a specific sentence from the answer as "evidenceQuote".
- If the candidate answers accurately with high technical depth, set recommendedNextDifficulty to "Advanced".
- If the candidate is vague, incomplete, or off-topic, set recommendedNextDifficulty to "Beginner" and isStruggling to true.

Return ONLY a valid JSON object matching this schema:
{
  "overallScore": 82,
  "technicalAccuracy": 85,
  "relevance": 88,
  "communicationClarity": 80,
  "answerStructure": 78,
  "problemSolving": 80,
  "conceptsIdentified": ["concept 1"],
  "conceptsMissed": ["concept 2"],
  "evidenceQuote": "direct quote from answer",
  "feedbackGood": "strength of the answer",
  "feedbackImprovement": "specific actionable recommendation",
  "recommendedNextDifficulty": "Intermediate",
  "isStruggling": false,
  "isExcelling": false
}
`;

  try {
    const rawJSON = await callGeminiWithRetry(prompt, 14000, 2);
    if (rawJSON) {
      const clean = rawJSON.replace(/```json/gi, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(clean);
      const validated = DetailedEvaluationSchema.safeParse(parsed);
      if (validated.success) {
        return validated.data;
      }
    }
  } catch (err) {
    console.warn('[InterviewIntelligence] LLM eval fallback engaged:', err);
  }

  // 3. Fallback: High-precision deterministic evaluation grounded in question bank rubrics
  const conceptRatio = expectedConcepts.length > 0 ? identifiedConcepts.length / expectedConcepts.length : 0.6;
  const hasStructure = lower.includes('because') || lower.includes('result') || lower.includes('first') || lower.includes('trade-off');

  const technicalAccuracy = Math.min(95, Math.max(30, Math.round(40 + conceptRatio * 45 + (wordCount > 30 ? 10 : 0))));
  const relevance = expectedConcepts.length > 0 && identifiedConcepts.length === 0
    ? Math.min(30, Math.round(15 + (wordCount > 5 ? 10 : 0)))
    : Math.min(95, Math.max(35, Math.round(50 + conceptRatio * 45)));
  const communicationClarity = wordCount < 15 ? 55 : Math.min(92, Math.max(60, 75 - (lower.match(/\b(um|uh|like|basically)\b/g)?.length || 0) * 5));
  const answerStructure = hasStructure ? 82 : 68;
  const problemSolving = Math.round((technicalAccuracy * 0.6 + answerStructure * 0.4));
  const overallScore = Math.round((technicalAccuracy * 0.35 + relevance * 0.2 + communicationClarity * 0.2 + answerStructure * 0.15 + problemSolving * 0.1));

  const isStruggling = overallScore < 70 || lower.includes("not really sure") || lower.includes("don't know") || lower.includes("not sure") || wordCount < 12;
  const isExcelling = overallScore >= 78 && conceptRatio >= 0.5 && !isStruggling;

  let nextDiff: 'Beginner' | 'Intermediate' | 'Advanced' = difficulty;
  if (isExcelling) nextDiff = 'Advanced';
  else if (isStruggling) nextDiff = 'Beginner';

  return {
    overallScore,
    technicalAccuracy,
    relevance,
    communicationClarity,
    answerStructure,
    problemSolving,
    conceptsIdentified: identifiedConcepts.length > 0 ? identifiedConcepts : expectedConcepts.slice(0, 1),
    conceptsMissed: missedConcepts.length > 0 ? missedConcepts : [],
    evidenceQuote: trimmed.length > 80 ? trimmed.substring(0, 80) + '...' : trimmed,
    feedbackGood: isExcelling
      ? 'Strong technical foundation with clear mention of core architectural concepts.'
      : 'Good engagement with the core technical prompt.',
    feedbackImprovement: isStruggling
      ? 'Provide more technical substance and cite specific mechanisms rather than general statements.'
      : 'Quantify your measurable impact and address performance trade-offs under scale.',
    mentorMessage: isStruggling
      ? 'Take your time. Let us step through the basic principles first before building to edge cases.'
      : 'Excellent explanation and terminology.',
    recommendedNextDifficulty: nextDiff,
    isStruggling,
    isExcelling,
  };
}

const FOLLOW_UP_STOPWORDS = new Set([
  'about', 'after', 'again', 'because', 'being', 'could', 'every', 'first', 'from', 'have',
  'interested', 'into', 'just', 'like', 'more', 'myself', 'name', 'really', 'should', 'some',
  'student', 'that', 'their', 'there', 'these', 'they', 'this', 'those', 'using', 'very',
  'what', 'when', 'where', 'which', 'while', 'with', 'would', 'your', 'worked', 'working',
]);

function difficultyLabelOf(level: 'Beginner' | 'Intermediate' | 'Advanced'): 'beginner' | 'intermediate' | 'advanced' {
  if (level === 'Advanced') return 'advanced';
  if (level === 'Beginner') return 'beginner';
  return 'intermediate';
}

function mentionsAnswerDetail(answer: string, question: string): boolean {
  const words = (answer.toLowerCase().match(/[a-z]{5,}/g) || [])
    .filter((word) => !FOLLOW_UP_STOPWORDS.has(word));
  const unique = Array.from(new Set(words)).slice(0, 24);
  const haystack = question.toLowerCase();
  return unique.some((word) => haystack.includes(word));
}

/** Keeps the next question tied to what the student actually said when the model drifts. */
export function buildContextualFollowUp(studentAnswer: string): { acknowledgment: string; nextQuestion: string } {
  const text = studentAnswer.replace(/\s+/g, ' ').trim();
  const name = text.match(/\bmy name is ([A-Za-z]+)/i)?.[1];
  const interest = text.match(/\binterested in ([^.?!]+)/i)?.[1]?.trim();
  const built = text.match(/\b(built|developed|created|designed|made|worked on|working on)\s+([^.?!]+)/i);

  if (built) {
    const verb = built[1].toLowerCase();
    const thing = built[2].trim().slice(0, 140);
    return {
      acknowledgment: name ? `Thanks, ${name}. That project stands out.` : 'That project stands out.',
      nextQuestion: `You mentioned that you ${verb} ${thing}. What problem does it solve, and which technologies did you use to build it?`,
    };
  }
  if (interest) {
    const topic = interest.slice(0, 110);
    return {
      acknowledgment: name ? `Nice to meet you, ${name}.` : "That's interesting.",
      nextQuestion: `You mentioned that you're interested in ${topic}. Can you tell me about a project where you applied that?`,
    };
  }
  const sentence = text.split(/(?<=[.?!])\s+/).find((part) => part.split(/\s+/).length >= 6) || text;
  const clip = sentence.replace(/"/g, '').slice(0, 170);
  return {
    acknowledgment: name ? `Thanks, ${name}. I follow that.` : 'Thanks, I follow that.',
    nextQuestion: `You said "${clip}". What did you personally do, and what was the result?`,
  };
}

function packTurn(input: {
  nextQuestionText: string;
  category: string;
  currentDifficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  expectedConcepts: string[];
  acknowledgment: string;
  answerAnalysis: string;
  feedback: string;
  isInterviewComplete: boolean;
  evaluation?: DetailedEvaluation;
}): AdaptiveTurnResult {
  const acknowledgment = input.acknowledgment.trim();
  const nextQuestionText = input.nextQuestionText.trim();
  const spokenText = input.isInterviewComplete
    ? `${acknowledgment} ${nextQuestionText}`.replace(/\s+/g, ' ').trim()
    : `${acknowledgment} ${nextQuestionText}`.replace(/\s+/g, ' ').trim();
  return {
    nextQuestionText,
    category: input.category,
    currentDifficulty: input.currentDifficulty,
    expectedConcepts: input.expectedConcepts,
    interviewerComment: acknowledgment,
    isInterviewComplete: input.isInterviewComplete,
    evaluation: input.evaluation,
    acknowledgment,
    answerAnalysis: input.answerAnalysis.trim(),
    feedback: input.feedback.trim(),
    spokenText,
    difficultyLabel: difficultyLabelOf(input.currentDifficulty),
  };
}

// ─── Adaptive Follow-up & Question Progression Engine ─────────────────────────
export async function computeAdaptiveNextQuestion(params: {
  sessionId?: string;
  turnIndex: number;
  totalTurns: number;
  targetRole: string;
  interviewType: string;
  companyName?: string;
  currentDifficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  lastQuestion: string;
  lastQuestionCategory?: string;
  studentAnswer: string;
  questionsAsked?: string[];
  evaluation: DetailedEvaluation;
  knowledgeContext?: string;
  conversationHistory?: { role: 'ai' | 'user'; text: string }[];
}): Promise<AdaptiveTurnResult> {
  const {
    sessionId = 'session-local',
    turnIndex,
    totalTurns,
    targetRole,
    interviewType,
    companyName,
    currentDifficulty,
    lastQuestion,
    lastQuestionCategory = 'Technical',
    studentAnswer,
    questionsAsked = [],
    evaluation,
    knowledgeContext,
    conversationHistory = [],
  } = params;

  const isFinalTurn = turnIndex + 1 >= totalTurns;

  if (isFinalTurn) {
    return packTurn({
      nextQuestionText: 'That concludes our interview. I am compiling your placement assessment now.',
      category: 'Closing',
      currentDifficulty,
      expectedConcepts: ['closing remarks'],
      acknowledgment: 'Thank you for walking me through that.',
      answerAnalysis: evaluation.feedbackGood || 'The candidate completed the final answer.',
      feedback: evaluation.feedbackImprovement || 'Review the full report for specific improvements.',
      isInterviewComplete: true,
      evaluation,
    });
  }

  // 1. Determine Adaptive Difficulty Direction
  let targetDifficulty: 'Beginner' | 'Intermediate' | 'Advanced' = currentDifficulty;
  if (evaluation.isExcelling) {
    targetDifficulty = 'Advanced';
  } else if (evaluation.isStruggling) {
    targetDifficulty = 'Beginner';
  }

  // 2. Try Gemini to generate an authentic conversational follow-up question
  const recentQuestions = questionsAsked.slice(-8);
  const followUpPrompt = `
${PRISM_INTERVIEWER_PERSONA}

You are conducting a live ${interviewType} interview for the role "${targetRole}"${companyName ? ` at ${companyName}` : ''}.
Current interview stage: ${isFinalTurn ? 'COMPLETED' : 'IN_PROGRESS'}.
Question number: ${turnIndex + 2} of ${totalTurns}.
Current difficulty: ${currentDifficulty}. Target difficulty for next question: ${targetDifficulty}.

RETRIEVED KNOWLEDGE BASE CONTEXT (use as reference only; do not copy verbatim; do not reveal expected answers to candidate):
${knowledgeContext?.trim() ? knowledgeContext.trim().slice(0, 3000) : 'None available. Use general domain knowledge; do not invent sources.'}

CONVERSATIONAL MEMORY (session context):
- Full recent transcript:
${conversationHistory.slice(-8).map((turn) => `${turn.role === 'ai' ? 'Interviewer' : 'Candidate'}: ${turn.text}`).join('\n') || '(no earlier turns)'}
- Questions already asked (DO NOT repeat or paraphrase closely): ${JSON.stringify(recentQuestions)}
- Previous question: "${lastQuestion}"
- Candidate answer: "${studentAnswer}"
- Previous evaluation summary: overall=${evaluation.overallScore}/100, technical=${evaluation.technicalAccuracy}, communication=${evaluation.communicationClarity}, struggling=${evaluation.isStruggling}, excelling=${evaluation.isExcelling}
- Feedback improvement: "${evaluation.feedbackImprovement}"

ADAPTIVE BEHAVIOR:
- Excellent answer: acknowledge briefly and ask a deeper question; may increase difficulty.
- Average answer: ask a related question to explore understanding.
- Incorrect/weak answer: ask a simpler related question; do NOT reveal the full correct answer immediately.
- Incomplete answer: ask the candidate to elaborate.
- Irrelevant answer: politely redirect.
- Do not increase difficulty based on a single response alone; consider overall performance.

Return ONLY valid JSON with this exact shape:
{
  "acknowledgment": "A short human reaction to THIS answer, one sentence",
  "answer_analysis": "What the candidate actually said and whether it answered the question",
  "score": ${evaluation.overallScore},
  "feedback": "One specific way they can improve this answer",
  "next_question": "Exactly one follow-up question that refers to a concrete detail from the candidate answer",
  "difficulty": "${targetDifficulty.toLowerCase()}",
  "conversation_complete": false,
  "topic": "Short topic name",
  "expectedConcepts": ["concept A", "concept B"]
}

Rules:
- next_question must mention something the candidate just said (a project, technology, interest, or claim). Never jump to an unrelated topic.
- Do not repeat the previous question.
- acknowledgment is spoken aloud before the question. Keep both natural and under 40 words combined extra.
- No markdown.
`;

  const contextual = buildContextualFollowUp(studentAnswer);
  try {
    const raw = await callGeminiWithRetry(followUpPrompt, 16000, 2);
    if (raw) {
      const clean = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(clean);
      const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';
      let nextQuestionText = typeof parsed.next_question === 'string'
        ? parsed.next_question.trim()
        : (typeof parsed.nextQuestionText === 'string' ? parsed.nextQuestionText.trim() : message);
      const repeated = questionsAsked.some((asked) => asked.trim().toLowerCase() === nextQuestionText.toLowerCase())
        || nextQuestionText.toLowerCase() === lastQuestion.trim().toLowerCase();
      if (!nextQuestionText || nextQuestionText.length < 12 || repeated || !mentionsAnswerDetail(studentAnswer, nextQuestionText)) {
        nextQuestionText = contextual.nextQuestion;
      }
      const normalizedDiff = String(parsed.difficulty || targetDifficulty).toLowerCase();
      const mappedDiff: 'Beginner' | 'Intermediate' | 'Advanced' =
        normalizedDiff.includes('adv') ? 'Advanced' : normalizedDiff.includes('beg') ? 'Beginner' : targetDifficulty;
      const acknowledgment = typeof parsed.acknowledgment === 'string' && parsed.acknowledgment.trim().length > 1
        ? parsed.acknowledgment.trim()
        : contextual.acknowledgment;
      return packTurn({
        nextQuestionText,
        category: typeof parsed.topic === 'string' && parsed.topic.trim() ? parsed.topic.trim() : lastQuestionCategory,
        currentDifficulty: mappedDiff,
        expectedConcepts: Array.isArray(parsed.expectedConcepts) ? parsed.expectedConcepts.filter((c: unknown) => typeof c === 'string').slice(0, 6) : ['specific example', 'personal contribution'],
        acknowledgment,
        answerAnalysis: typeof parsed.answer_analysis === 'string' && parsed.answer_analysis.trim()
          ? parsed.answer_analysis.trim()
          : (evaluation.feedbackGood || 'The answer was received and reviewed.'),
        feedback: typeof parsed.feedback === 'string' && parsed.feedback.trim()
          ? parsed.feedback.trim()
          : (evaluation.feedbackImprovement || 'Add one concrete example.'),
        isInterviewComplete: parsed.conversation_complete === true || parsed.interview_status === 'COMPLETED',
        evaluation,
      });
    }
  } catch {}

  // 3. Fallback: Pull from Structured Question Bank with Adaptive Branching
  let availableBank = getQuestionsForTrack(targetRole, interviewType, targetDifficulty, companyName);
  
  // Find questions not yet asked
  let unasked = availableBank.filter(q => !questionsAsked.some(aq => aq.toLowerCase().includes(q.questionText.slice(0, 30).toLowerCase())));
  if (unasked.length === 0) {
    unasked = INTERVIEW_QUESTION_BANK.filter(q => !questionsAsked.includes(q.questionText));
  }

  const selectedBankQ = unasked[0] || INTERVIEW_QUESTION_BANK[0];

  const grounded = buildContextualFollowUp(studentAnswer);
  return packTurn({
    nextQuestionText: grounded.nextQuestion,
    category: lastQuestionCategory || selectedBankQ.category,
    currentDifficulty: targetDifficulty,
    expectedConcepts: selectedBankQ.expectedConcepts,
    acknowledgment: grounded.acknowledgment,
    answerAnalysis: evaluation.feedbackGood || 'Reviewed against the previous question.',
    feedback: evaluation.feedbackImprovement || 'Add a concrete example from your own work.',
    isInterviewComplete: false,
    evaluation,
  });
}
