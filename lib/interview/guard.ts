import { textSimilarity } from './questionBank';

const BANNED_PHRASES = [
  'you said',
  'as you mentioned',
  'so you are saying',
  'thanks, i follow that',
  'i follow that',
  'i understand that you',
  'great answer',
  'excellent',
  'that is wrong',
  'the answer is',
];

export interface GuardResult {
  valid: boolean;
  reasons: string[];
}

function getFourWordNgrams(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const ngrams = new Set<string>();
  for (let i = 0; i <= words.length - 4; i++) {
    ngrams.add(words.slice(i, i + 4).join(' '));
  }
  return ngrams;
}

export function validateInterviewerOutput(
  reply: string,
  latestCandidateAnswer: string,
  previousInterviewerLines: string[]
): GuardResult {
  const reasons: string[] = [];
  const lower = reply.toLowerCase();

  // 1. Banned phrases
  for (const phrase of BANNED_PHRASES) {
    if (lower.includes(phrase)) {
      reasons.push(`Contains banned phrase: "${phrase}"`);
    }
  }

  // 2. 4-word sequence overlap with candidate's latest answer
  const candNgrams = getFourWordNgrams(latestCandidateAnswer);
  if (candNgrams.size > 0) {
    const replyNgrams = getFourWordNgrams(reply);
    for (const ng of replyNgrams) {
      if (candNgrams.has(ng)) {
        reasons.push(`Shares 4-word sequence with candidate answer: "${ng}"`);
        break;
      }
    }
  }

  // 3. Max 2 sentences and max 1 question mark
  const sentences = reply
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length > 2) {
    reasons.push(`Exceeds 2 sentences (${sentences.length})`);
  }
  const qMarks = (reply.match(/\?/g) || []).length;
  if (qMarks > 1) {
    reasons.push(`Contains more than 1 question mark (${qMarks})`);
  }

  // 4. Similarity > 0.85 to any previous interviewer line
  for (const prev of previousInterviewerLines) {
    if (textSimilarity(reply, prev) > 0.85) {
      reasons.push('Too similar (>0.85) to a previous interviewer line');
      break;
    }
  }

  // 5. Same opening word as previous reply
  if (previousInterviewerLines.length > 0) {
    const prevFirst = previousInterviewerLines[previousInterviewerLines.length - 1]
      .trim()
      .toLowerCase()
      .split(/\s+/)[0];
    const currFirst = lower.trim().split(/\s+/)[0];
    if (prevFirst && currFirst && prevFirst === currFirst) {
      reasons.push(`Starts with same opening word as previous reply: "${currFirst}"`);
    }
  }

  return { valid: reasons.length === 0, reasons };
}
