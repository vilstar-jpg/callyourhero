import { describe, expect, it } from "vitest";
import { buildDirectorMessages, NO_CHANGE, parseDirective } from "@/lib/agents/director";
import { TEMPLATES } from "@/lib/templates";

describe("director", () => {
  it("parses a valid directive", () => {
    expect(parseDirective('{"directive":"Попитай за телефон.","mood":"warm","reason":"near end"}')).toEqual({
      directive: "Попитай за телефон.",
      mood: "warm",
      reason: "near end",
    });
  });

  it("treats empty directive as no directive", () => {
    expect(parseDirective('{"directive":"   ","mood":null,"reason":""}').directive).toBeNull();
  });

  it("falls back to no change on garbage, bad mood or overlong text", () => {
    expect(parseDirective(null)).toEqual(NO_CHANGE);
    expect(parseDirective("not json")).toEqual(NO_CHANGE);
    expect(parseDirective('{"directive":"x","mood":"angry"}')).toEqual(NO_CHANGE);
    expect(parseDirective(JSON.stringify({ directive: "x".repeat(301) }))).toEqual(NO_CHANGE);
  });

  it("only sends the last 20 turns and labels speakers", () => {
    const turns = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "model" : "user", text: `t${i}` }) as const);
    const [, user] = buildDirectorMessages(TEMPLATES[0], 42, [...turns]);
    expect(user.content).not.toContain("t9\n");
    expect(user.content).toContain("ДЕТЕ: t10");
    expect(user.content).toContain("РОБОТ: t29");
  });
});
