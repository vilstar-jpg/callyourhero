/** Pure signal helpers that turn raw audio levels into calm, believable motion. */

/** One-pole envelope follower: fast attack (~35 ms), slower release (~130 ms). */
export function smooth(prev: number, target: number, dtMs: number, attackMs = 35, releaseMs = 130): number {
  if (!(dtMs > 0)) return prev;
  const tau = target > prev ? attackMs : releaseMs;
  const a = 1 - Math.exp(-dtMs / tau);
  return prev + (target - prev) * a;
}

/**
 * Maps a 0..1 loudness to how far the visor light "opens".
 * Below the noise gate it stays shut; a gamma < 1 lifts quiet syllables.
 */
export function levelToOpen(level: number, gate = 0.04, gamma = 0.6): number {
  if (!(level > gate)) return 0;
  const x = Math.min(1, (level - gate) / (1 - gate));
  return Math.pow(x, gamma);
}

export type UtteranceEvent = "start" | "end" | null;

/**
 * Finds where the child starts and stops talking from the mic level alone.
 * Hysteresis (start above one level, stop below a lower one), a minimum speech
 * length so a click does not count, and a hang time so short pauses between
 * words do not end the turn.
 */
export class UtteranceDetector {
  private speaking = false;
  private aboveSince: number | null = null;
  private belowSince: number | null = null;

  constructor(
    private readonly startLevel = 0.08,
    private readonly stopLevel = 0.04,
    private readonly minSpeechMs = 150,
    private readonly hangMs = 700,
  ) {}

  get active() {
    return this.speaking;
  }

  reset() {
    this.speaking = false;
    this.aboveSince = null;
    this.belowSince = null;
  }

  feed(level: number, now: number): UtteranceEvent {
    if (!this.speaking) {
      if (level >= this.startLevel) {
        this.aboveSince ??= now;
        if (now - this.aboveSince >= this.minSpeechMs) {
          this.speaking = true;
          this.belowSince = null;
          return "start";
        }
      } else {
        this.aboveSince = null;
      }
      return null;
    }
    if (level < this.stopLevel) {
      this.belowSince ??= now;
      if (now - this.belowSince >= this.hangMs) {
        this.speaking = false;
        this.aboveSince = null;
        return "end";
      }
    } else {
      this.belowSince = null;
    }
    return null;
  }
}

/** RMS loudness of 8-bit time-domain analyser data, scaled to roughly 0..1 for speech. */
export function rmsLevel(data: Uint8Array, gain = 4): number {
  if (data.length === 0) return 0;
  let sum = 0;
  for (const v of data) {
    const x = (v - 128) / 128;
    sum += x * x;
  }
  return Math.min(1, Math.sqrt(sum / data.length) * gain);
}
