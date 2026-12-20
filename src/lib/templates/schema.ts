import { z } from "zod";

/** Voices offered by the Gemini Live API that the admin can pick from. */
export const VOICES = ["Kore", "Aoede", "Puck", "Charon", "Fenrir"] as const;

export const EnvironmentSchema = z.object({
  /** Short name shown in the call header, e.g. "Нощен офис". */
  name: z.string().min(1),
  /** What the assistant "sees" around itself; injected into the system prompt. */
  description: z.string().min(1),
  /** CSS background for the stage (gradient or url()). */
  background: z.string().min(1),
  /** One-word mood used for the avatar glow colour: calm | tense | alert | warm. */
  mood: z.enum(["calm", "tense", "alert", "warm"]).default("calm"),
});

export const EventSchema = z.object({
  id: z.string().min(1),
  /** Seconds after the call starts when the event may fire. */
  atSec: z.number().int().min(0),
  /** 0..1 chance that the event fires at all; gives every call a different course. */
  probability: z.number().min(0).max(1).default(1),
  /** What happens in the environment; told to the assistant as a stage cue. */
  cue: z.string().min(1),
  /** Optional change of the visible environment when the event fires. */
  environment: EnvironmentSchema.partial().optional(),
});

export const TemplateSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  /** Relative weight for the random pick; 0 disables the template. */
  weight: z.number().min(0).default(1),
  persona: z.object({
    name: z.string().min(1),
    role: z.string().min(1),
    voice: z.enum(VOICES),
    style: z.string().min(1),
  }),
  environment: EnvironmentSchema,
  /** What the conversation should achieve. */
  goal: z.string().min(1),
  /** How the assistant opens the call. */
  greeting: z.string().min(1),
  rules: z.array(z.string().min(1)).default([]),
  events: z.array(EventSchema).default([]),
  maxMinutes: z.number().int().min(1).max(30).default(10),
});

export type Environment = z.infer<typeof EnvironmentSchema>;
export type ScenarioEvent = z.infer<typeof EventSchema>;
export type Template = z.infer<typeof TemplateSchema>;

/** The part of a template that is safe to send to the browser (no prompt text). */
export type PublicTemplate = {
  id: string;
  title: string;
  persona: { name: string; role: string };
  environment: Environment;
  maxMinutes: number;
};

export function toPublic(t: Template): PublicTemplate {
  return {
    id: t.id,
    title: t.title,
    persona: { name: t.persona.name, role: t.persona.role },
    environment: t.environment,
    maxMinutes: t.maxMinutes,
  };
}
