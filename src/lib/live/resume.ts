/**
 * Pure helpers for keeping a Gemini Live call alive across socket resets
 * (goAway notices and unexpected closes) with session resumption handles.
 */

/** Waits before attempt 1, 2 and 3. After that the call ends as before. */
export const RETRY_DELAYS_MS = [400, 1200, 2500] as const;
/** Upper bound for letting the hero finish the sentence after a goAway. */
export const MAX_DRAIN_MS = 15_000;
/** Share of the server's warning time we may spend finishing the sentence. */
export const DRAIN_SHARE = 0.6;
/** When the server gives no time left, finish the sentence for at most this long. */
export const DEFAULT_DRAIN_MS = 2000;

/** Parses a protobuf JSON duration such as "12s", "1.5s" or "750ms" into milliseconds. */
export function parseDurationMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(ms|s)\s*$/.exec(value);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === "ms" ? n : n * 1000;
}

/** How long to let the hero keep talking before switching to a new connection. */
export function goAwayDrainMs(timeLeft: string | null | undefined): number {
  const ms = parseDurationMs(timeLeft);
  if (ms === null) return DEFAULT_DRAIN_MS;
  return Math.max(0, Math.min(ms * DRAIN_SHARE, MAX_DRAIN_MS));
}

/** Delay before reconnect attempt number `attempt` (0-based), or null when we give up. */
export function retryDelayMs(attempt: number): number | null {
  return attempt >= 0 && attempt < RETRY_DELAYS_MS.length ? RETRY_DELAYS_MS[attempt] : null;
}

export type CloseContext = {
  /** The user, the hero or the time limit already ended the call. */
  ended: boolean;
  /** We closed this socket ourselves to swap it (goAway). */
  swapping: boolean;
  /** Latest resumption handle from sessionResumptionUpdate. */
  handle: string | null;
};

export type CloseAction = "ignore" | "reconnect" | "end";

/** What to do when a live socket closes. */
export function onCloseAction({ ended, swapping, handle }: CloseContext): CloseAction {
  if (ended || swapping) return "ignore";
  return handle ? "reconnect" : "end";
}
