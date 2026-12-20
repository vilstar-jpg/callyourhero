import spaceMission from "../../../templates/space-mission.json";
import museumDetectives from "../../../templates/museum-detectives.json";
import jungleExpedition from "../../../templates/jungle-expedition.json";
import { TemplateSchema, type ScenarioEvent, type Template } from "./schema";

/** All scenario templates, validated once at module load so a broken JSON fails fast. */
export const TEMPLATES: readonly Template[] = [spaceMission, museumDetectives, jungleExpedition].map((raw) =>
  TemplateSchema.parse(raw),
);

export function getTemplate(id: string): Template | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** Weighted random pick. `rand` is injectable for tests. */
export function pickTemplate(
  templates: readonly Template[] = TEMPLATES,
  rand: () => number = Math.random,
): Template {
  const active = templates.filter((t) => t.weight > 0);
  if (active.length === 0) throw new Error("No active templates");
  const total = active.reduce((sum, t) => sum + t.weight, 0);
  let roll = rand() * total;
  for (const t of active) {
    roll -= t.weight;
    if (roll < 0) return t;
  }
  return active[active.length - 1];
}

/** Decides up front which events fire in this call, so every call takes a different course. */
export function rollSchedule(
  template: Template,
  rand: () => number = Math.random,
): ScenarioEvent[] {
  return template.events
    .filter((e) => rand() < e.probability)
    .sort((a, b) => a.atSec - b.atSec);
}
