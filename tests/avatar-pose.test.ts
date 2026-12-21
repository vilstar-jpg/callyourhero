import { describe, expect, it } from "vitest";
import { pickClip, framePose, type ClipInput } from "@/lib/avatar/pose";

const hasAll = (names: string[]) => (c: string) => names.includes(c);
const HERO = ["idle", "talk", "wave", "jump", "think", "celebrate"];
const SCENES = ["scene-idle", "scene-talk", "scene-wave", "scene-think", "scene-celebrate", "scene-alert", "scene-goodbye"];
const base: ClipInput = { state: "LISTENING", mood: "calm", oneShot: null, alert: false, scene: false, has: hasAll(HERO) };

describe("pickClip (hero clips)", () => {
  it("maps conversation states to real clips", () => {
    expect(pickClip({ ...base, state: "LISTENING" })).toBe("idle");
    expect(pickClip({ ...base, state: "SPEAKING" })).toBe("talk");
    expect(pickClip({ ...base, state: "THINKING" })).toBe("think");
    expect(pickClip({ ...base, state: "INTERRUPTED" })).toBe("idle");
    expect(pickClip({ ...base, state: "RECONNECTING" })).toBe("idle");
  });
  it("plays a gesture first, but an interruption cuts it", () => {
    expect(pickClip({ ...base, state: "SPEAKING", oneShot: "wave" })).toBe("wave");
    expect(pickClip({ ...base, state: "INTERRUPTED", oneShot: "wave" })).toBe("idle");
  });
  it("reacts to scene signals and mood", () => {
    expect(pickClip({ ...base, alert: true })).toBe("jump");
    expect(pickClip({ ...base, mood: "tense" })).toBe("think");
    expect(pickClip({ ...base, mood: "alert" })).toBe("jump");
    // speaking wins over the scene mood
    expect(pickClip({ ...base, state: "SPEAKING", alert: true })).toBe("talk");
  });
  it("falls back to what exists", () => {
    expect(pickClip({ ...base, state: "THINKING", has: hasAll(["idle", "talk"]) })).toBe("idle");
    expect(pickClip({ ...base, state: "SPEAKING", has: hasAll(["idle"]) })).toBe("idle");
    expect(pickClip({ ...base, has: hasAll(["talk"]) })).toBe("talk");
    expect(pickClip({ ...base, has: () => false })).toBeNull();
  });
});

describe("pickClip (full scenes)", () => {
  const sc: ClipInput = { ...base, scene: true, has: hasAll(SCENES) };
  it("uses scene clips", () => {
    expect(pickClip({ ...sc, state: "SPEAKING" })).toBe("scene-talk");
    expect(pickClip({ ...sc, state: "THINKING" })).toBe("scene-think");
    expect(pickClip({ ...sc, alert: true })).toBe("scene-alert");
    expect(pickClip({ ...sc, oneShot: "celebrate" })).toBe("scene-celebrate");
  });
  it("falls back through the scene chain for a partial pack", () => {
    const partial = hasAll(["scene-idle", "scene-talk", "scene-wave"]);
    expect(pickClip({ ...sc, has: partial, oneShot: "celebrate" })).toBe("scene-wave");
    expect(pickClip({ ...sc, has: partial, alert: true })).toBe("scene-talk");
    expect(pickClip({ ...sc, has: partial, state: "THINKING" })).toBe("scene-idle");
  });
});

describe("framePose", () => {
  it("speaking light follows the real voice level", () => {
    const quiet = framePose({ state: "SPEAKING", t: 0, voice: 0.05, mic: 0 });
    const loud = framePose({ state: "SPEAKING", t: 0, voice: 0.8, mic: 0 });
    expect(loud.glow).toBeGreaterThan(quiet.glow);
    expect(loud.brightness).toBeGreaterThan(quiet.brightness);
    expect(loud.glow).toBeLessThanOrEqual(1);
  });
  it("ignores the voice level when not speaking", () => {
    const a = framePose({ state: "LISTENING", t: 0, voice: 0, mic: 0 });
    const b = framePose({ state: "LISTENING", t: 0, voice: 1, mic: 0 });
    expect(b.glow).toBe(a.glow);
  });
  it("leans in when the child talks", () => {
    const silent = framePose({ state: "LISTENING", t: 0, voice: 0, mic: 0 });
    const talking = framePose({ state: "LISTENING", t: 0, voice: 0, mic: 0.6 });
    expect(talking.listen).toBeGreaterThan(0);
    expect(talking.scale).toBeGreaterThan(silent.scale);
  });
  it("breathes slowly and subtly", () => {
    const scales = [0, 1050, 2100, 3150].map((t) => framePose({ state: "IDLE", t, voice: 0, mic: 0 }).scale);
    expect(Math.max(...scales) - Math.min(...scales)).toBeGreaterThan(0.01);
    expect(Math.max(...scales)).toBeLessThan(1.02);
  });
  it("interrupted: light off and fast cut", () => {
    const p = framePose({ state: "INTERRUPTED", t: 0, voice: 1, mic: 0 });
    expect(p.glow).toBe(0);
    expect(p.fast).toBe(true);
  });
  it("reconnecting: calm dimmed pose with a label", () => {
    const p = framePose({ state: "RECONNECTING", t: 0, voice: 1, mic: 1 });
    expect(p.label).toBe("Свързвам отново…");
    expect(p.brightness).toBeLessThan(1);
  });
});
