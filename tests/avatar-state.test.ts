import { describe, expect, it } from "vitest";
import { avatarReducer, timedEvent, LateAudioGate, INTERRUPT_HOLD_MS, THINK_TIMEOUT_MS, type AvatarEvent, type AvatarState } from "@/lib/avatar/state";

const run = (start: AvatarState, ...types: AvatarEvent["type"][]) =>
  types.reduce<AvatarState>((s, type) => avatarReducer(s, { type } as AvatarEvent), start);

describe("avatarReducer", () => {
  it("follows a normal turn IDLE -> LISTENING -> THINKING -> SPEAKING -> LISTENING", () => {
    expect(run("IDLE", "CALL_START")).toBe("LISTENING");
    expect(run("IDLE", "CALL_START", "CHILD_SPEECH_END")).toBe("THINKING");
    expect(run("IDLE", "CALL_START", "CHILD_SPEECH_END", "MODEL_AUDIO")).toBe("SPEAKING");
    expect(run("IDLE", "CALL_START", "CHILD_SPEECH_END", "MODEL_AUDIO", "MODEL_DONE")).toBe("LISTENING");
  });

  it("handles barge-in SPEAKING -> INTERRUPTED -> LISTENING", () => {
    expect(run("SPEAKING", "INTERRUPTED")).toBe("INTERRUPTED");
    expect(run("SPEAKING", "INTERRUPTED", "SETTLED")).toBe("LISTENING");
  });

  it("ignores late audio while interrupted", () => {
    expect(run("SPEAKING", "INTERRUPTED", "MODEL_AUDIO", "MODEL_AUDIO")).toBe("INTERRUPTED");
  });

  it("lets the hero greet first (LISTENING -> SPEAKING)", () => {
    expect(run("LISTENING", "MODEL_AUDIO")).toBe("SPEAKING");
  });

  it("goes back to listening when the child keeps talking while it thinks", () => {
    expect(run("THINKING", "CHILD_SPEECH_START")).toBe("LISTENING");
  });

  it("Guardian can interrupt a thinking hero", () => {
    expect(run("THINKING", "INTERRUPTED")).toBe("INTERRUPTED");
  });

  it("does nothing before the call starts", () => {
    expect(run("IDLE", "MODEL_AUDIO", "INTERRUPTED", "RECONNECTING")).toBe("IDLE");
  });

  it("reconnecting holds until reconnected, from any live state", () => {
    for (const s of ["LISTENING", "THINKING", "SPEAKING", "INTERRUPTED"] as AvatarState[]) {
      expect(run(s, "RECONNECTING", "MODEL_AUDIO", "CHILD_SPEECH_END")).toBe("RECONNECTING");
      expect(run(s, "RECONNECTING", "RECONNECTED")).toBe("LISTENING");
    }
  });

  it("CALL_END always returns to IDLE", () => {
    for (const s of ["LISTENING", "THINKING", "SPEAKING", "INTERRUPTED", "RECONNECTING"] as AvatarState[]) {
      expect(run(s, "CALL_END")).toBe("IDLE");
    }
  });
});

describe("timedEvent", () => {
  it("settles an interruption after the hold time", () => {
    expect(timedEvent("INTERRUPTED", 0, INTERRUPT_HOLD_MS - 1)).toBeNull();
    expect(timedEvent("INTERRUPTED", 0, INTERRUPT_HOLD_MS)).toEqual({ type: "SETTLED" });
  });
  it("gives up thinking after the timeout", () => {
    expect(timedEvent("THINKING", 1000, 1000 + THINK_TIMEOUT_MS - 1)).toBeNull();
    expect(timedEvent("THINKING", 1000, 1000 + THINK_TIMEOUT_MS)).toEqual({ type: "MODEL_DONE" });
  });
  it("never fires for other states", () => {
    expect(timedEvent("SPEAKING", 0, 1e9)).toBeNull();
    expect(timedEvent("LISTENING", 0, 1e9)).toBeNull();
  });
});

describe("LateAudioGate", () => {
  it("is open by default", () => {
    expect(new LateAudioGate().accept(0)).toBe(true);
  });
  it("drops chunks right after an interruption", () => {
    const g = new LateAudioGate(250, 2500);
    g.interrupt(1000);
    expect(g.accept(1010)).toBe(false);
    expect(g.accept(1500)).toBe(false);
    expect(g.closed).toBe(true);
  });
  it("opens on turnComplete", () => {
    const g = new LateAudioGate();
    g.interrupt(0);
    g.turnComplete();
    expect(g.accept(10)).toBe(true);
  });
  it("opens once the child spoke and the minimum time passed", () => {
    const g = new LateAudioGate(250, 2500);
    g.interrupt(0);
    g.childSpoke();
    expect(g.accept(100)).toBe(false);
    expect(g.accept(300)).toBe(true);
    expect(g.closed).toBe(false);
  });
  it("opens after the safety timeout", () => {
    const g = new LateAudioGate(250, 2500);
    g.interrupt(0);
    expect(g.accept(2499)).toBe(false);
    expect(g.accept(2500)).toBe(true);
  });
  it("childSpoke before an interruption does not open the next one early", () => {
    const g = new LateAudioGate(250, 2500);
    g.childSpoke();
    g.interrupt(0);
    expect(g.accept(300)).toBe(false);
  });
});
