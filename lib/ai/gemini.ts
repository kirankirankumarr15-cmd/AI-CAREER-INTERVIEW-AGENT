// Ensure this file is never executed on the client
if (typeof window !== 'undefined') {
  throw new Error('This module cannot be imported from a Client Component. It can only be used on the server.');
}

import { GoogleGenerativeAI } from '@google/generative-ai';

export type GeminiCode =
  | "NO_KEY"
  | "INVALID_KEY"
  | "RATE_LIMIT"
  | "TIMEOUT"
  | "UNAVAILABLE"
  | "BAD_RESPONSE"
  | "UPSTREAM";

export class GeminiError extends Error {
  constructor(
    public code: GeminiCode,
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "GeminiError";
  }
}

export interface GenerateTextOptions {
  system?: string;
  temperature?: number;
  maxOutputTokens?: number;
  model?: string;
  timeoutMs?: number;
  onToken?: (token: string) => void;
}

/**
 * Server-side Gemini text generation with timeout handling,
 * retry on transient errors, and seamless 503/429 multi-model failover.
 */
export async function generateText(
  prompt: string,
  opts: GenerateTextOptions = {}
): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new GeminiError("NO_KEY", 500, "GEMINI_API_KEY is not configured on the server");
  }

  const envModel = process.env.GEMINI_MODEL && process.env.GEMINI_MODEL !== "gemini-3.8-flash"
    ? process.env.GEMINI_MODEL
    : null;
  const models = Array.from(new Set([
    opts.model,
    envModel,
    "gemini-2.5-flash",
    process.env.GEMINI_FALLBACK_MODEL && process.env.GEMINI_FALLBACK_MODEL !== "gemini-3.8-flash"
      ? process.env.GEMINI_FALLBACK_MODEL
      : null,
    "gemini-2.5-flash-lite",
  ].filter(Boolean) as string[]));

  const configuredTimeoutMs = Number(opts.timeoutMs ?? process.env.GEMINI_TIMEOUT_MS ?? 6500);
  const timeoutMs = Number.isFinite(configuredTimeoutMs) && configuredTimeoutMs > 0
    ? configuredTimeoutMs
    : 6500;
  const deadline = Date.now() + timeoutMs;

  const body = {
    contents: [{ role: "user" as const, parts: [{ text: prompt }] }],
    ...(opts.system && { systemInstruction: { role: "system", parts: [{ text: opts.system }] } }),
    generationConfig: {
      temperature: opts.temperature ?? 0.7,
      maxOutputTokens: opts.maxOutputTokens ?? 1024,
    },
  };

  let lastError: GeminiError | null = null;
  let emittedToken = false;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) break;

      const ctrl = new AbortController();
      const timer = setTimeout(() => {
        if (!ctrl.signal.aborted) ctrl.abort('gemini_timeout');
      }, remainingMs);

      try {
        if (opts.onToken) {
          const generativeModel = new GoogleGenerativeAI(key).getGenerativeModel({ model });
          const result = await generativeModel.generateContentStream(body, {
            timeout: remainingMs,
            signal: ctrl.signal,
          });
          let streamedText = '';
          for await (const chunk of result.stream) {
            const token = chunk.text();
            if (token) {
              emittedToken = true;
              streamedText += token;
              opts.onToken(token);
            }
          }
          const text = streamedText.trim() || (await result.response).text().trim();
          if (text) return text;
          throw new GeminiError("BAD_RESPONSE", 502, "Gemini returned no text");
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        });

        if (res.ok) {
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts
            ?.map((p: any) => p.text ?? "")
            .join("")
            .trim();

          if (!text) {
            throw new GeminiError("BAD_RESPONSE", 502, "Gemini returned no text");
          }
          return text;
        }

        const errorData = await res.json().catch(() => null);
        const msg = errorData?.error?.message ?? res.statusText;

        if (res.status === 400 && /API_KEY_INVALID|API key not valid/i.test(msg)) {
          throw new GeminiError("INVALID_KEY", 401, "Gemini API key is invalid");
        }
        if (res.status === 403 || /api key/i.test(msg)) {
          throw new GeminiError("INVALID_KEY", 401, "Gemini API key is invalid");
        }

        if ((res.status === 429 || res.status >= 500) && attempt === 0 && deadline - Date.now() > 300) {
          await new Promise((r) => setTimeout(r, 200));
          continue;
        }

        // On 429 or 5xx after retry: continue to the next model instead of throwing immediately
        if (res.status === 429 || res.status >= 500) {
          lastError = new GeminiError(
            res.status === 429 ? "RATE_LIMIT" : "UNAVAILABLE",
            res.status,
            `Model ${model} ${res.status === 429 ? "rate limit reached" : "unavailable"}: ${msg}`
          );
          break; // break attempt loop to try next model
        }

        lastError = new GeminiError("UPSTREAM", 502, msg);
        break;
      } catch (e: any) {
        if (e instanceof GeminiError) {
          if (e.code === "INVALID_KEY") throw e;
          lastError = e;
        } else if (e?.name === "AbortError") {
          lastError = new GeminiError("TIMEOUT", 504, `Gemini request timed out after ${timeoutMs}ms`);
        } else {
          const status = Number(e?.status || e?.statusCode);
          lastError = status === 429
            ? new GeminiError("RATE_LIMIT", 429, "Gemini rate limit reached")
            : status >= 500
              ? new GeminiError("UNAVAILABLE", status, "Gemini is temporarily unavailable")
              : new GeminiError("UPSTREAM", 502, e?.message || "Could not reach Gemini");
        }
        if (emittedToken || deadline - Date.now() <= 300) {
          throw lastError;
        }
        if (attempt === 1) break;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  // Throw UNAVAILABLE only after every model has failed
  throw lastError || new GeminiError("UNAVAILABLE", 503, "Gemini is temporarily unavailable across all models");
}

/**
 * Server-side JSON generator with type safety and markdown sanitization.
 */
export async function callGeminiJSON<T>(
  prompt: string,
  fallbackData: T,
  opts: GenerateTextOptions = {}
): Promise<T> {
  const jsonPrompt = `${prompt}\n\nIMPORTANT: Respond strictly with valid JSON only. Do not include markdown code fences or conversational text.`;

  try {
    const raw = await generateText(jsonPrompt, {
      ...opts,
      temperature: opts.temperature ?? 0.2,
    });

    const clean = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
    return JSON.parse(clean) as T;
  } catch (err) {
    console.warn("[Gemini] callGeminiJSON fallback engaged:", err instanceof Error ? err.message : err);
    return fallbackData;
  }
}

/**
 * Server-side Text generator with fallback string.
 */
export async function callGeminiText(
  prompt: string,
  fallbackText: string,
  opts: GenerateTextOptions = {}
): Promise<string> {
  try {
    return await generateText(prompt, opts);
  } catch (err) {
    console.warn("[Gemini] callGeminiText fallback engaged:", err instanceof Error ? err.message : err);
    return fallbackText;
  }
}

/**
 * Diagnostic connection test function.
 */
export async function testGeminiConnection(
  testPrompt: string = "You are an AI technical interviewer. Ask a beginner-level Java interview question.",
  opts: GenerateTextOptions = {}
): Promise<{
  success: boolean;
  status: "CONNECTED" | "ERROR" | "UNCONFIGURED";
  model: string;
  response: string;
  latencyMs: number;
  error?: string;
  errorCode?: GeminiCode;
  keyConfigured: boolean;
}> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return {
      success: false,
      status: "UNCONFIGURED",
      model: opts.model || (process.env.GEMINI_MODEL && process.env.GEMINI_MODEL !== "gemini-3.8-flash" ? process.env.GEMINI_MODEL : "gemini-2.5-flash"),
      response: "",
      latencyMs: 0,
      error: "GEMINI_API_KEY is not configured on the server",
      errorCode: "NO_KEY",
      keyConfigured: false,
    };
  }

  const startTime = Date.now();
  try {
    const response = await generateText(testPrompt, opts);
    return {
      success: true,
      status: "CONNECTED",
      model: opts.model || (process.env.GEMINI_MODEL && process.env.GEMINI_MODEL !== "gemini-3.8-flash" ? process.env.GEMINI_MODEL : "gemini-2.5-flash"),
      response,
      latencyMs: Date.now() - startTime,
      keyConfigured: true,
    };
  } catch (err: any) {
    return {
      success: false,
      status: "ERROR",
      model: opts.model || (process.env.GEMINI_MODEL && process.env.GEMINI_MODEL !== "gemini-3.8-flash" ? process.env.GEMINI_MODEL : "gemini-2.5-flash"),
      response: "",
      latencyMs: Date.now() - startTime,
      error: err?.message || "Unknown error",
      errorCode: err?.code || "UPSTREAM",
      keyConfigured: true,
    };
  }
}
