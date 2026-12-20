import { Type, type FunctionDeclaration } from "@google/genai";

/** Tools the live talker may call. Kept tiny on purpose: every tool is a place where the model could invent results. */
export const LIVE_TOOLS: FunctionDeclaration[] = [
  {
    name: "end_call",
    description: "Затваря разговора. Извиквай го само след като си се сбогувал с детето.",
    parameters: {
      type: Type.OBJECT,
      properties: { reason: { type: Type.STRING, description: "Кратка причина" } },
    },
  },
];
