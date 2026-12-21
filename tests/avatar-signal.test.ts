import { describe, expect, it } from "vitest";
import { smooth, levelToOpen, UtteranceDetector, rmsLevel } from "@/lib/avatar/signal";

describe("smooth", () => {
  it("rises fast (attack ~35 ms): ~63% after one time constant", () => {
    expect(smooth(0, 1, 35)).toBeCloseTo(1 - Math.exp(-1), 5);
  });
  it("falls slower (release ~130 ms)", () => {
    const down = 1 - smooth(1, 0, 35);
    const up = smooth(0, 1, 35);
    expect(down).toBeLessThan(up);
    expect(smooth(1, 0, 130)).toBeCloseTo(Math.exp(-1), 5);
  });
  it("converges and never overshoots", () => {
    let v = 0;
    for (let i = 0; i < 60; i++) v = smooth(v, 0.8, 16);
    expect(v).toBeGreaterThan(0.79);
    expect(v).toBeLessThanOrEqual(0.8);
  });
  it("ignores zero or bad frame times", () => {
    expect(smooth(0.3, 1, 0)).toBe(0.3);
    expect(smooth(0.3, 1, NaN)).toBe(0.3);
  });
});

describe("levelToOpen", () => {
  it("is shut below the noise gate", () => {
    expect(levelToOpen(0)).toBe(0);
    expect(levelToOpen(0.04)).toBe(0);
    expect(levelToOpen(NaN)).toBe(0);
  });
  it("is fully open at full level and clamps above", () => {
    expect(levelToOpen(1)).toBeCloseTo(1);
    expect(levelToOpen(3)).toBe(1);
  });
  it("is monotonic and lifts quiet sounds", () => {
    const a = levelToOpen(0.1);
    const b = levelToOpen(0.3);
    expect(b).toBeGreaterThan(a);
    expect(levelToOpen(0.2)).toBeGreaterThan((0.2 - 0.04) / 0.96);
  });
});

describe("UtteranceDetector", () => {
  const feed = (d: UtteranceDetector, level: number, from: number, to: number, step = 20) => {
    const out: { at: number; ev: string }[] = [];
    for (let t = from; t <= to; t += step) {
      const ev = d.feed(level, t);
      if (ev) out.push({ at: t, ev });
    }
    return out;
  };

  it("needs speech for at least minSpeechMs to start", () => {
    const d = new UtteranceDetector(0.08, 0.04, 150, 700);
    expect(feed(d, 0.2, 0, 100)).toEqual([]);
    expect(feed(d, 0, 120, 200)).toEqual([]);
    expect(d.active).toBe(false);
  });

  it("starts, survives a short pause, and ends after the hang time", () => {
    const d = new UtteranceDetector(0.08, 0.04, 150, 700);
    expect(feed(d, 0.3, 0, 200)).toEqual([{ at: 160, ev: "start" }]);
    expect(feed(d, 0.01, 220, 600)).toEqual([]); // short pause between words
    expect(feed(d, 0.3, 620, 800)).toEqual([]);
    const end = feed(d, 0.01, 820, 1700);
    expect(end).toEqual([{ at: 1520, ev: "end" }]);
    expect(d.active).toBe(false);
  });

  it("uses hysteresis: a level between stop and start keeps speech going", () => {
    const d = new UtteranceDetector(0.08, 0.04, 100, 300);
    feed(d, 0.2, 0, 200);
    expect(feed(d, 0.06, 220, 2000)).toEqual([]);
    expect(d.active).toBe(true);
  });

  it("reset clears the state", () => {
    const d = new UtteranceDetector();
    feed(d, 0.5, 0, 400);
    d.reset();
    expect(d.active).toBe(false);
  });
});

describe("rmsLevel", () => {
  it("is 0 for silence and empty data", () => {
    expect(rmsLevel(new Uint8Array(64).fill(128))).toBe(0);
    expect(rmsLevel(new Uint8Array(0))).toBe(0);
  });
  it("clamps loud signals to 1", () => {
    const d = new Uint8Array(64).map((_, i) => (i % 2 ? 255 : 0));
    expect(rmsLevel(d)).toBe(1);
  });
});
