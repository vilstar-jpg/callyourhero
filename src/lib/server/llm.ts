import "server-only";
import { GoogleGenAI } from "@google/genai";
import { env } from "./env";

type Message = { role: "system" | "user"; content: string };

/**
 * One JSON answer from the background-team model.
 * Provider is chosen with DIRECTOR_PROVIDER: "gemini" (default, needs only the
 * Gemini key) or "deepseek". Returns null when the provider is not configured.
 */
export async function teamJson(messages: Message[], signal?: AbortSignal): Promise<string | null> {
  return env.directorProvider() === "deepseek" ? deepseek(messages, signal) : gemini(messages, signal);
}

async function gemini(messages: Message[], signal?: AbortSignal): Promise<string | null> {
  const ai = new GoogleGenAI({ apiKey: env.geminiApiKey() });
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
  const user = messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");
  const res = await ai.models.generateContent({
    model: env.geminiDirectorModel(),
    contents: user,
    config: {
      systemInstruction: system,
      responseMimeType: "application/json",
      maxOutputTokens: 300,
      abortSignal: signal,
    },
  });
  return res.text ?? null;
}

/** DeepSeek chat (OpenAI format). Thinking is off: the director must answer in about a second. */
async function deepseek(messages: Message[], signal?: AbortSignal): Promise<string | null> {
  const key = env.deepseekApiKey();
  if (!key) return null;
  const res = await fetch(`${env.deepseekBaseUrl()}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: env.deepseekModel(),
      messages,
      response_format: { type: "json_object" },
      thinking: { type: "disabled" },
      max_tokens: 300,
    }),
    signal,
  });
  if (!res.ok) throw new Error(`DeepSeek HTTP ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? null;
}
