import { GoogleGenAI, Modality } from "@google/genai";
import { env } from "@/lib/server/env";
import { allow, clientIp } from "@/lib/server/rate-limit";
import { pickTemplate, rollSchedule } from "@/lib/templates";
import { toPublic } from "@/lib/templates/schema";
import { buildSystemInstruction } from "@/lib/prompt";
import { logStart } from "@/lib/server/calllog";
import { sanitizeChild } from "@/lib/child";
import { LIVE_TOOLS } from "@/lib/live/tools";
import { DEFAULT_HERO_ID, HEROES, isHeroId } from "@/lib/heroes";

/**
 * Starts a call: picks a random scenario, rolls its events and mints a one-use
 * Gemini Live token with the model, voice and system prompt locked in, so the
 * browser can talk to Gemini directly without ever seeing the API key or prompt.
 * Nothing about the child is stored: no recording, no transcript on the server.
 */
export async function POST(req: Request) {
  // Children's calls start only after a parent or guardian has agreed (GDPR Art. 8).
  const body = (await req.json().catch(() => null)) as { parentConsent?: unknown; demo?: unknown; child?: unknown; hero?: unknown } | null;
  if (body?.parentConsent !== true) {
    return Response.json({ error: "Нужно е съгласие от родител." }, { status: 403 });
  }
  // The hero picked on /start; anything unknown falls back to the default character.
  const heroId = isHeroId(body.hero) ? body.hero : DEFAULT_HERO_ID;
  const withHero = <T extends { persona: { name: string } }>(t: T): T => ({ ...t, persona: { ...t.persona, name: HEROES[heroId].name } });
  // Free test mode: same scene and schedule, but no Gemini token and no budget used.
  if (body.demo === true) {
    const t = { ...pickTemplate() };
    t.maxMinutes = Math.min(t.maxMinutes, env.maxCallMinutes());
    const callId = crypto.randomUUID();
    await logStart({ id: callId, mode: "demo", templateId: t.id, templateName: t.environment.name, maxMinutes: t.maxMinutes });
    return Response.json({
      callId,
      token: "",
      model: "demo",
      template: withHero(toPublic(t)),
      schedule: rollSchedule(t).map(({ id, atSec, cue, environment }) => ({ id, atSec, cue, environment })),
    });
  }
  if (!allow(clientIp(req), env.callsPerHour())) {
    return Response.json({ error: "Твърде много разговори. Опитайте по-късно." }, { status: 429 });
  }

  if (!allow("global-day", env.callsPerDay(), 24 * 60 * 60 * 1000)) {
    return Response.json({ error: "Дневният лимит за разговори е достигнат. Опитайте утре." }, { status: 429 });
  }

  const picked = pickTemplate();
  // Budget guard: never longer than MAX_CALL_MINUTES (default 5).
  const template = { ...picked, maxMinutes: Math.min(picked.maxMinutes, env.maxCallMinutes()) };
  const schedule = rollSchedule(template);
  const model = env.geminiLiveModel();
  const now = Date.now();

  try {
    const ai = new GoogleGenAI({ apiKey: env.geminiApiKey(), httpOptions: { apiVersion: "v1beta" } });
    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        // The call may last maxMinutes plus a short goodbye.
        expireTime: new Date(now + (template.maxMinutes + 2) * 60_000).toISOString(),
        newSessionExpireTime: new Date(now + 60_000).toISOString(),
        liveConnectConstraints: {
          model,
          config: {
            responseModalities: [Modality.AUDIO],
            systemInstruction: buildSystemInstruction(template, sanitizeChild(body.child), heroId),
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: template.persona.voice } } },
            tools: [{ functionDeclarations: LIVE_TOOLS }],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            sessionResumption: {},
          },
        },
      },
    });

    const callId = crypto.randomUUID();
    await logStart({ id: callId, mode: "live", templateId: template.id, templateName: template.environment.name, maxMinutes: template.maxMinutes });
    return Response.json({
      callId,
      token: token.name,
      model,
      template: withHero(toPublic(template)),
      schedule: schedule.map(({ id, atSec, cue, environment }) => ({ id, atSec, cue, environment })),
    });
  } catch (err) {
    console.error("[session] token mint failed", err);
    return Response.json({ error: "Асистентът не е достъпен в момента." }, { status: 503 });
  }
}
