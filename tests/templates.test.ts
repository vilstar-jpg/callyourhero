import { describe, expect, it } from "vitest";
import { TEMPLATES, getTemplate, pickTemplate, rollSchedule } from "@/lib/templates";
import { TemplateSchema, toPublic, type Template } from "@/lib/templates/schema";
import { buildSystemInstruction, BASE_RULES } from "@/lib/prompt";

const base = TEMPLATES[0];
const withWeight = (id: string, weight: number): Template => ({ ...base, id, weight });

describe("templates", () => {
  it("every bundled template is valid and ids are unique", () => {
    expect(TEMPLATES.length).toBeGreaterThan(0);
    for (const t of TEMPLATES) expect(() => TemplateSchema.parse(t)).not.toThrow();
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
  });

  it("every event fires within the call's time limit", () => {
    for (const t of TEMPLATES) for (const e of t.events) expect(e.atSec).toBeLessThan(t.maxMinutes * 60);
  });

  it("pickTemplate respects weights and skips disabled templates", () => {
    const list = [withWeight("a", 1), withWeight("off", 0), withWeight("b", 3)];
    expect(pickTemplate(list, () => 0).id).toBe("a");
    expect(pickTemplate(list, () => 0.24).id).toBe("a");
    expect(pickTemplate(list, () => 0.26).id).toBe("b");
    expect(pickTemplate(list, () => 0.9999).id).toBe("b");
    expect(() => pickTemplate([withWeight("off", 0)])).toThrow();
  });

  it("rollSchedule keeps events by probability, in time order", () => {
    const t: Template = {
      ...base,
      events: [
        { id: "late", atSec: 90, probability: 1, cue: "x" },
        { id: "never", atSec: 10, probability: 0, cue: "y" },
        { id: "early", atSec: 5, probability: 1, cue: "z" },
      ],
    };
    expect(rollSchedule(t, () => 0.5).map((e) => e.id)).toEqual(["early", "late"]);
  });

  it("getTemplate finds by id", () => {
    expect(getTemplate(base.id)?.id).toBe(base.id);
    expect(getTemplate("missing")).toBeUndefined();
  });
});

describe("prompts", () => {
  it("system instruction contains persona, goal, base and template rules", () => {
    const s = buildSystemInstruction(base);
    expect(s).toContain(base.persona.name);
    expect(s).toContain(base.goal);
    for (const r of [...BASE_RULES, ...base.rules]) expect(s).toContain(r);
  });

  it("public template never leaks prompt text", () => {
    const pub = JSON.stringify(toPublic(base));
    expect(pub).not.toContain(base.goal);
    expect(pub).not.toContain(base.persona.style);
  });
});
