import { describe, expect, it } from "vitest";
import { parseDurationMs, goAwayDrainMs, retryDelayMs, onCloseAction, RETRY_DELAYS_MS, MAX_DRAIN_MS, DEFAULT_DRAIN_MS } from "@/lib/live/resume";

describe("parseDurationMs", () => {
  it("parses protobuf JSON durations", () => {
    expect(parseDurationMs("12s")).toBe(12000);
    expect(parseDurationMs("1.5s")).toBe(1500);
    expect(parseDurationMs("750ms")).toBe(750);
  });
  it("returns null for missing or odd input", () => {
    expect(parseDurationMs(undefined)).toBeNull();
    expect(parseDurationMs("")).toBeNull();
    expect(parseDurationMs("soon")).toBeNull();
  });
});

describe("goAwayDrainMs", () => {
  it("uses 60% of the warning time", () => {
    expect(goAwayDrainMs("10s")).toBe(6000);
  });
  it("never waits more than 15 s", () => {
    expect(goAwayDrainMs("60s")).toBe(MAX_DRAIN_MS);
  });
  it("uses a short default when the server gives no time", () => {
    expect(goAwayDrainMs(undefined)).toBe(DEFAULT_DRAIN_MS);
  });
});

describe("retryDelayMs", () => {
  it("tries three times: 0.4, 1.2, 2.5 s", () => {
    expect([0, 1, 2].map(retryDelayMs)).toEqual([...RETRY_DELAYS_MS]);
    expect(RETRY_DELAYS_MS).toEqual([400, 1200, 2500]);
  });
  it("then gives up", () => {
    expect(retryDelayMs(3)).toBeNull();
    expect(retryDelayMs(-1)).toBeNull();
  });
});

describe("onCloseAction", () => {
  it("reconnects an unexpected close when we have a handle", () => {
    expect(onCloseAction({ ended: false, swapping: false, handle: "h1" })).toBe("reconnect");
  });
  it("ends the call when there is no handle", () => {
    expect(onCloseAction({ ended: false, swapping: false, handle: null })).toBe("end");
  });
  it("ignores closes we caused or after the call ended", () => {
    expect(onCloseAction({ ended: true, swapping: false, handle: "h1" })).toBe("ignore");
    expect(onCloseAction({ ended: false, swapping: true, handle: "h1" })).toBe("ignore");
  });
});
