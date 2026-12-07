import "server-only";
// Adapter to your EXISTING Gemini integration. If your helper has a different name or signature, change only this file.
import { generateText } from "@/lib/ai/gemini";

export async function llmJson(system: string, prompt: string): Promise<string> {
  return generateText(prompt, { system, temperature: 0, maxOutputTokens: 2048 });
}
