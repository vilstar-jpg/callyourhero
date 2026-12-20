import { describe, expect, it } from "vitest";
import { childLine, sanitizeChild } from "../src/lib/child";
import { buildSystemInstruction } from "../src/lib/prompt";
import { TEMPLATES } from "../src/lib/templates";

describe("child details", () => {
  it("cleans and limits input", () => {
    const c = sanitizeChild({ name: "  Ана\n<script>  ", age: "7", likes: "x".repeat(200) });
    expect(c.name).toBe("Ана script");
    expect(c.age).toBe(7);
    expect(c.likes.length).toBe(60);
  });
  it("rejects bad ages and non-objects", () => {
    expect(sanitizeChild({ age: 99 }).age).toBeNull();
    expect(sanitizeChild("hi")).toEqual({ name: "", age: null, likes: "" });
  });
  it("puts the name in the prompt as data, and nothing when empty", () => {
    const t = TEMPLATES[0];
    expect(buildSystemInstruction(t, sanitizeChild({ name: "Ана" }))).toContain("Ана");
    expect(childLine(sanitizeChild({}))).toBeNull();
    expect(buildSystemInstruction(t)).not.toContain("ДЕТЕТО (данни");
  });
});
