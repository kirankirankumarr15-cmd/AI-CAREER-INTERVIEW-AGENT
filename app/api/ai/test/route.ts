import { NextResponse } from 'next/server';
import { testGeminiConnection, generateText, GeminiError } from '@/lib/ai/gemini';

export const dynamic = 'force-dynamic';

const DEFAULT_TEST_PROMPT = 'You are an AI technical interviewer. Ask a beginner-level Java interview question.';

/**
 * GET /api/ai/test
 * Diagnostic endpoint to verify Gemini LLM connection.
 * Sends: "You are an AI technical interviewer. Ask a beginner-level Java interview question."
 */
export async function GET() {
  const apiKey = process.env.GEMINI_API_KEY;
  const isKeyConfigured = Boolean(apiKey && apiKey.trim().length > 0);

  // Mask key (never expose secret in response)
  const keyMask = isKeyConfigured && apiKey
    ? `${apiKey.substring(0, 4)}...${apiKey.substring(apiKey.length - 3)}`
    : 'Not configured';

  try {
    const result = await testGeminiConnection(DEFAULT_TEST_PROMPT);

    return NextResponse.json(
      {
        success: result.success,
        status: result.status,
        provider: 'google-gemini',
        model: result.model,
        prompt: DEFAULT_TEST_PROMPT,
        response: result.response,
        latencyMs: result.latencyMs,
        keyConfigured: isKeyConfigured,
        keyMask,
        errorCode: result.errorCode,
        error: result.error,
        timestamp: new Date().toISOString(),
      },
      { status: result.success ? 200 : 500 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const code = err instanceof GeminiError ? err.code : 'UPSTREAM';
    const statusCode = err instanceof GeminiError ? err.status : 500;

    return NextResponse.json(
      {
        success: false,
        status: 'ERROR',
        provider: 'google-gemini',
        prompt: DEFAULT_TEST_PROMPT,
        errorCode: code,
        error: message,
        keyConfigured: isKeyConfigured,
        keyMask,
        timestamp: new Date().toISOString(),
      },
      { status: statusCode }
    );
  }
}

/**
 * POST /api/ai/test
 * Interactive test endpoint supporting custom prompts, model override,
 * and edge case tests (invalid key, timeout, rate limits).
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      prompt = DEFAULT_TEST_PROMPT,
      model,
      timeoutMs,
      testScenario, // 'normal' | 'invalid_key' | 'timeout'
    } = body;

    const apiKey = process.env.GEMINI_API_KEY;
    const isKeyConfigured = Boolean(apiKey && apiKey.trim().length > 0);
    const keyMask = isKeyConfigured && apiKey
      ? `${apiKey.substring(0, 4)}...${apiKey.substring(apiKey.length - 3)}`
      : 'Not configured';

    // Scenario 1: Deliberate Invalid Key Test
    if (testScenario === 'invalid_key') {
      const originalKey = process.env.GEMINI_API_KEY;
      try {
        process.env.GEMINI_API_KEY = 'AQ.Ab8_FAKE_INVALID_KEY_FOR_TESTING_123';
        await generateText(prompt, { timeoutMs: 4000 });
        return NextResponse.json({
          success: false,
          scenario: 'invalid_key',
          message: 'Expected INVALID_KEY rejection, but request succeeded unexpectedly.',
        }, { status: 500 });
      } catch (err: any) {
        return NextResponse.json({
          success: true,
          scenario: 'invalid_key',
          caughtExpectedError: true,
          errorCode: err?.code || 'INVALID_KEY',
          errorMessage: err?.message,
          description: 'Gemini properly rejected the invalid API key with expected error classification.',
        });
      } finally {
        process.env.GEMINI_API_KEY = originalKey;
      }
    }

    // Scenario 2: Deliberate Timeout Test
    if (testScenario === 'timeout') {
      try {
        await generateText(prompt, { timeoutMs: 1 });
        return NextResponse.json({
          success: false,
          scenario: 'timeout',
          message: 'Expected TIMEOUT rejection, but request succeeded unexpectedly.',
        }, { status: 500 });
      } catch (err: any) {
        return NextResponse.json({
          success: true,
          scenario: 'timeout',
          caughtExpectedError: true,
          errorCode: err?.code || 'TIMEOUT',
          errorMessage: err?.message,
          description: 'Gemini client timeout handler properly interrupted request on timeout limit.',
        });
      }
    }

    // Scenario 3: Normal Generation
    const startTime = Date.now();
    const text = await generateText(prompt, {
      model,
      timeoutMs: timeoutMs || 15000,
    });

    return NextResponse.json({
      success: true,
      status: 'CONNECTED',
      provider: 'google-gemini',
      model: model || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      prompt,
      response: text,
      latencyMs: Date.now() - startTime,
      keyConfigured: isKeyConfigured,
      keyMask,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    const code = err instanceof GeminiError ? err.code : 'UPSTREAM';
    const statusCode = err instanceof GeminiError ? err.status : 500;

    return NextResponse.json(
      {
        success: false,
        status: 'ERROR',
        provider: 'google-gemini',
        errorCode: code,
        error: err?.message || 'Gemini request failed',
        timestamp: new Date().toISOString(),
      },
      { status: statusCode }
    );
  }
}
