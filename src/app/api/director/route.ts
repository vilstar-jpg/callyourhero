import { z } from "zod";
import { getTemplate } from "@/lib/templates";
import { buildDirectorMessages, NO_CHANGE, parseDirective, TurnSchema } from "@/lib/agents/director";
import { teamJson } from "@/lib/server/llm";
import { isSafeDirective } from "@/lib/agents/guard";
import { allow, clientIp } from "@/lib/server/rate-limit";

const BodySchema = z.object({
  templateId: z.string(),
  elapsedSec: z.number().min(0).max(60 * 60),
  transcript: z.array(TurnSchema).max(200),
});

/**
 * The background "team": reads the conversation so far and may return one
 * stage cue for the live talker. Never blocks the call; on any failure the
 * answer is simply "no change".
 */
export async function POST(req: Request) {
  // A call asks every ~15 s; 300/h per IP covers a full call with room to spare.
  if (!allow(`director:${clientIp(req)}`, 300)) return Response.json(NO_CHANGE);

  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Bad request" }, { status: 400 });

  const template = getTemplate(body.data.templateId);
  if (!template) return Response.json({ error: "Unknown template" }, { status: 400 });

  try {
    const raw = await teamJson(
      buildDirectorMessages(template, body.data.elapsedSec, body.data.transcript),
      AbortSignal.timeout(8000),
    );
    const d = parseDirective(raw);
    // The Guardian has the last word: an unsafe cue never reaches a child's call.
    if (d.directive && !isSafeDirective(d.directive)) {
      console.warn("[director] blocked unsafe directive", d.reason);
      return Response.json(NO_CHANGE);
    }
    return Response.json(d);
  } catch (err) {
    console.warn("[director] failed", err);
    return Response.json(NO_CHANGE);
  }
}
