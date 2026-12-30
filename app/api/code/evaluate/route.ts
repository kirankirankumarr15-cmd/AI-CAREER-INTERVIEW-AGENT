import { NextResponse } from 'next/server';
import { callGeminiJSON } from '@/lib/ai/gemini';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rag/rateLimit';

const JUDGE0_LANGUAGE_IDS: Record<string, number> = {
  c: 50,
  'c++': 54,
  cpp: 54,
  java: 62,
  javascript: 63,
  js: 63,
  node: 63,
  python: 71,
  python3: 71,
  py: 71,
  typescript: 74,
  ts: 74,
};

async function runOnJudge0(code: string, language: string, stdin = '') {
  const baseUrl = (process.env.JUDGE0_URL || '').replace(/\/+$/, '');
  if (!baseUrl) return null;

  const langId = JUDGE0_LANGUAGE_IDS[(language || '').toLowerCase().trim()];
  if (!langId) return null;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (baseUrl.includes('rapidapi.com') && process.env.RAPIDAPI_KEY) {
    headers['x-rapidapi-key'] = process.env.RAPIDAPI_KEY;
    headers['x-rapidapi-host'] = new URL(baseUrl).hostname;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => {
    if (!ctrl.signal.aborted) ctrl.abort('judge0_timeout');
  }, 10000);

  try {
    const res = await fetch(`${baseUrl}/submissions?base64_encoded=false&wait=true`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        source_code: code,
        language_id: langId,
        stdin,
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser();
    const rlKey = user ? `code-eval:${user.id}` : 'code-eval:anon';
    const rl = checkRateLimit(rlKey, 25, 60 * 1000);
    if (!rl.ok) return rateLimitResponse(rl.resetAt);

    const { code, language, title, description, examples, stdin } = await req.json();

    const codeWithoutComments = typeof code === 'string'
      ? code.replace(/\/\/.*$/gm, '').replace(/#.*$/gm, '').trim()
      : '';
    if (!code || codeWithoutComments.length < 10) {
      return NextResponse.json({
        passed: false,
        output: 'Compilation Error: No implementation found. Please write your solution before running.',
      });
    }

    // 1. Real sandboxed execution via Judge0 when JUDGE0_URL is configured
    const judgeResult = await runOnJudge0(code, String(language || ''), typeof stdin === 'string' ? stdin : '');
    if (judgeResult && judgeResult.status) {
      const statusId = Number(judgeResult.status.id || 0);
      const statusDesc = String(judgeResult.status.description || '');
      const stdout = String(judgeResult.stdout || '').trim();
      const stderr = String(judgeResult.stderr || '').trim();
      const compileOut = String(judgeResult.compile_output || '').trim();

      // Compilation or runtime error (Judge0 status id > 3 means not Accepted)
      if (statusId > 3) {
        return NextResponse.json({
          passed: false,
          engine: 'judge0',
          status: statusDesc,
          output: compileOut || stderr || `${statusDesc}${stdout ? `\n${stdout}` : ''}`,
        });
      }

      // If no problem description (standalone code execution), return real stdout directly
      if (!title && !description) {
        return NextResponse.json({
          passed: true,
          engine: 'judge0',
          status: statusDesc,
          output: stdout || 'Executed cleanly with no output.',
        });
      }
    }

    // 2. Logic & test-case evaluation via Gemini (with Judge0 execution context if available)
    const executionNote = judgeResult?.status
      ? `\nActual Judge0 Execution (${judgeResult.status.description}): stdout="${String(judgeResult.stdout || '').slice(0, 500)}"`
      : '';

    const prompt = `You are a Code Execution Engine for a platform like LeetCode.
You need to evaluate the student's code against the provided problem.
If the logic is clearly wrong, incomplete, or empty, return passed: false.

Problem Title: ${title || 'Coding Problem'}
Problem Description: ${description || ''}
Language: ${language}
Examples: ${JSON.stringify(examples || [])}${executionNote}

Student Code:
\`\`\`${language}
${code}
\`\`\`

Return a JSON object with:
- "passed": boolean (true if the code appears correct and solves the problem, false otherwise)
- "output": string (If passed, show something like "Test Case 1: Passed\\nTest Case 2: Passed". If failed, explain which testcase failed and why, or show a compilation error/stack trace style message.)
`;

    const fallbackResponse = {
      passed: false,
      output: 'SyntaxError: Unexpected end of input or failed to evaluate.',
    };

    const evaluation = await callGeminiJSON(prompt, fallbackResponse);

    return NextResponse.json({
      ...evaluation,
      engine: judgeResult?.status ? 'judge0+gemini' : 'gemini',
    });
  } catch (error) {
    console.error('Code Evaluation API Error:', error);
    return NextResponse.json({ passed: false, output: 'Internal Server Error during execution.' }, { status: 500 });
  }
}
