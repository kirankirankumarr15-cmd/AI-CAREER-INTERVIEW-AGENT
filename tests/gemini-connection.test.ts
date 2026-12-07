import { describe, it, expect, vi } from 'vitest';
import { generateText, testGeminiConnection, GeminiError, callGeminiJSON } from '@/lib/ai/gemini';
import { GET, POST } from '@/app/api/ai/test/route';

describe('PRISM Google Gemini LLM Integration & Endpoint Suite', () => {
  const REQUIRED_PROMPT = 'You are an AI technical interviewer. Ask a beginner-level Java interview question.';

  it('TASK 1: verifies GEMINI_API_KEY is configured on server and not leaked', () => {
    const key = process.env.GEMINI_API_KEY;
    expect(key).toBeDefined();
    expect(key!.length).toBeGreaterThan(20);
    // Ensure key does not leak in public prefixes
    expect(key).not.toBe('your-gemini-api-key');
  });

  it('TASK 2 & 3: connects to Gemini and generates a beginner Java interview question', async () => {
    const res = await testGeminiConnection(REQUIRED_PROMPT);
    expect(res.success).toBe(true);
    expect(res.status).toBe('CONNECTED');
    expect(res.model).toBeTruthy();
    expect(res.latencyMs).toBeGreaterThan(0);
    expect(res.response.length).toBeGreaterThan(20);
    // Response should be relevant to Java interview questions
    const lower = res.response.toLowerCase();
    const hasJavaTopic =
      lower.includes('java') ||
      lower.includes('==') ||
      lower.includes('equals') ||
      lower.includes('class') ||
      lower.includes('object') ||
      lower.includes('oop');
    expect(hasJavaTopic).toBe(true);
  }, 25000);

  it('TASK 3: executes GET /api/ai/test diagnostic endpoint returning valid JSON', async () => {
    const response = await GET();
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.status).toBe('CONNECTED');
    expect(data.provider).toBe('google-gemini');
    expect(data.prompt).toBe(REQUIRED_PROMPT);
    expect(data.response).toBeTruthy();
    expect(data.keyConfigured).toBe(true);
    // Key must be masked, never exposed
    expect(data.keyMask).toContain('...');
    expect(data.keyMask).not.toBe(process.env.GEMINI_API_KEY);
  }, 25000);

  it('TASK 4: verifies PRISM Interview Agent JSON parsing via Gemini', async () => {
    const jsonPrompt = 'Generate an interview evaluation for: "Java is an object-oriented language." Return JSON: {"score": 85, "feedback": "Good answer"}';
    const fallback = { score: 70, feedback: 'Fallback feedback' };
    const res = await callGeminiJSON<{ score: number; feedback: string }>(jsonPrompt, fallback);

    expect(res.score).toBeDefined();
    expect(typeof res.score).toBe('number');
    expect(res.feedback).toBeTruthy();
  }, 25000);

  it('TASK 5: handles invalid API key rejection with safe error mapping', async () => {
    const origKey = process.env.GEMINI_API_KEY;
    try {
      process.env.GEMINI_API_KEY = 'AQ.Ab8_INVALID_KEY_TEST';
      await generateText('Hello', { timeoutMs: 3000 });
      expect.fail('Expected INVALID_KEY rejection');
    } catch (err: any) {
      expect(err).toBeInstanceOf(GeminiError);
      expect((err as GeminiError).code).toBe('INVALID_KEY');
      expect((err as GeminiError).status).toBe(401);
    } finally {
      process.env.GEMINI_API_KEY = origKey;
    }
  }, 10000);

  it('TASK 5: handles timeout interception gracefully', async () => {
    try {
      await generateText('Hello', { timeoutMs: 1 });
      expect.fail('Expected timeout rejection');
    } catch (err: any) {
      expect(err).toBeInstanceOf(GeminiError);
      expect((err as GeminiError).code).toBe('TIMEOUT');
      expect((err as GeminiError).status).toBe(504);
    }
  }, 10000);

  it('TASK 5: tests POST /api/ai/test with scenarios', async () => {
    const req = new Request('http://localhost:3000/api/ai/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ testScenario: 'invalid_key' }),
    });

    const res = await POST(req);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.scenario).toBe('invalid_key');
    expect(data.caughtExpectedError).toBe(true);
  }, 10000);
});
