import { describe, expect, it } from "vitest";
import { NEUROSPIDER_PROFILE, NEUROSPIDER_SYSTEM_IDENTITY } from "@/lib/character/neurospider";
import { buildSystemInstruction } from "@/lib/prompt";
import { TEMPLATES } from "@/lib/templates";

describe("NeuroSpider character identity", () => {
  it("defines the original visual silhouette and separates limbs from weapons", () => {
    expect(NEUROSPIDER_PROFILE.visualIdentity).toContain("точно осем");
    expect(NEUROSPIDER_PROFILE.visualIdentity).toContain("не оръжия");
  });

  it("marks the cosmic story as fictional", () => {
    expect(NEUROSPIDER_SYSTEM_IDENTITY).toContain("измислена научнофантастична вселена");
    expect(NEUROSPIDER_SYSTEM_IDENTITY).toContain("Не си човек");
  });

  it("injects the same character identity into every scenario prompt", () => {
    for (const template of TEMPLATES) {
      const prompt = buildSystemInstruction(template);
      expect(prompt).toContain(NEUROSPIDER_PROFILE.displayName);
      expect(prompt).toContain(NEUROSPIDER_PROFILE.visualIdentity);
      expect(prompt).toContain(template.goal);
    }
  });
});
