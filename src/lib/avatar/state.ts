/**
 * Conversation state of the hero, as a pure reducer.
 * IDLE -> LISTENING -> THINKING -> SPEAKING -> LISTENING ...
 * Barge-in: SPEAKING -> INTERRUPTED -> LISTENING.
 * RECONNECTING is entered from any live state while the socket is replaced.
 */
export type AvatarState = "IDLE" | "LISTENING" | "THINKING" | "SPEAKING" | "INTERRUPTED" | "RECONNECTING";

export type AvatarEvent =
  | { type: "CALL_START" }
  | { type: "CALL_END" }
  | { type: "CHILD_SPEECH_START" }
  | { type: "CHILD_SPEECH_END" }
  | { type: "MODEL_AUDIO" }
  | { type: "MODEL_DONE" }
  | { type: "INTERRUPTED" }
  | { type: "SETTLED" }
  | { type: "RECONNECTING" }
  | { type: "RECONNECTED" };

export function avatarReducer(state: AvatarState, ev: AvatarEvent): AvatarState {
  if (ev.type === "CALL_END") return "IDLE";
  if (state === "IDLE") return ev.type === "CALL_START" ? "LISTENING" : state;
  if (ev.type === "RECONNECTING") return "RECONNECTING";
  if (state === "RECONNECTING") return ev.type === "RECONNECTED" ? "LISTENING" : state;

  switch (state) {
    case "LISTENING":
      if (ev.type === "CHILD_SPEECH_END") return "THINKING";
      if (ev.type === "MODEL_AUDIO") return "SPEAKING";
      return state;
    case "THINKING":
      if (ev.type === "MODEL_AUDIO") return "SPEAKING";
      if (ev.type === "CHILD_SPEECH_START" || ev.type === "MODEL_DONE") return "LISTENING";
      if (ev.type === "INTERRUPTED") return "INTERRUPTED";
      return state;
    case "SPEAKING":
      if (ev.type === "INTERRUPTED") return "INTERRUPTED";
      if (ev.type === "MODEL_DONE") return "LISTENING";
      return state;
    case "INTERRUPTED":
      // Late audio of the cut-off answer must not bring the speaking pose back.
      return ev.type === "SETTLED" ? "LISTENING" : state;
  }
  return state;
}

/** How long the interrupted pose is held before the hero listens again. */
export const INTERRUPT_HOLD_MS = 350;
/** Thinking with no answer for this long (noise, a cough) falls back to listening. */
export const THINK_TIMEOUT_MS = 6000;

/** Events that come from time alone, so the call loop never leaves the hero stuck. */
export function timedEvent(state: AvatarState, enteredAt: number, now: number): AvatarEvent | null {
  const held = now - enteredAt;
  if (state === "INTERRUPTED" && held >= INTERRUPT_HOLD_MS) return { type: "SETTLED" };
  if (state === "THINKING" && held >= THINK_TIMEOUT_MS) return { type: "MODEL_DONE" };
  return null;
}

/**
 * Drops audio chunks that belong to an answer the child already interrupted.
 * Chunks already in flight can arrive right after the `interrupted` event; the
 * gate stays closed until the server finishes that turn, the child has clearly
 * started a new turn, or a safety timeout passes.
 */
export class LateAudioGate {
  private closedAt: number | null = null;
  private heardChild = false;

  constructor(
    private readonly minClosedMs = 250,
    private readonly maxClosedMs = 2500,
  ) {}

  get closed() {
    return this.closedAt !== null;
  }

  interrupt(now: number) {
    this.closedAt = now;
    this.heardChild = false;
  }

  /** The child's words came in after the interruption. */
  childSpoke() {
    if (this.closedAt !== null) this.heardChild = true;
  }

  /** The server closed the interrupted turn. */
  turnComplete() {
    this.closedAt = null;
  }

  /** May this audio chunk be played? */
  accept(now: number): boolean {
    if (this.closedAt === null) return true;
    const age = now - this.closedAt;
    if (age >= this.maxClosedMs || (this.heardChild && age >= this.minClosedMs)) {
      this.closedAt = null;
      return true;
    }
    return false;
  }
}
