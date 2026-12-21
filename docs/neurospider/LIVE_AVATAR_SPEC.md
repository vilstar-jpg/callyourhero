# NeuroSpider — Live Avatar Foundation

## Current verified product state

The current app is a Next.js client using Gemini Live audio over the existing live session. It can show a static portrait or optional parent-uploaded video clips. The current Gemini session is configured for audio output; there is no verified phoneme-level lip sync or continuous generated video avatar in this implementation.

## Character engine boundary

Keep these concerns separate:

1. **Character profile** — name, canon, visual identity, voice direction and behaviour.
2. **Conversation provider** — current Gemini Live session and future interchangeable providers.
3. **Media renderer** — static SVG fallback, optional owned clips and a future live animation renderer.
4. **Safety layer** — parent gate, child prompt, deterministic Guardian and session limits.

NeuroSpider is the first character profile. Future characters should reuse the same renderer and conversation pipeline without inheriting NeuroSpider's lore.

## Runtime states

`IDLE` → `LISTENING` → `THINKING` → `SPEAKING`; a user interruption transitions from `SPEAKING` to `INTERRUPTED`, then back to `LISTENING`. End-of-call moves to `IDLE`.

## Live speaking requirement

A future renderer must synchronise the avatar with the actual audio stream or phoneme/viseme timing. A pre-rendered talking loop is not accepted as live lip sync. Interruption must stop the speaking animation immediately and return the character to listening state.

## Acceptance criteria for a future live-video milestone

- Persistent, recognisable NeuroSpider identity across all states.
- Actual two-way conversation, not a prerecorded video presentation.
- Listening and speaking states visibly distinguishable.
- Audio and mouth/visor animation synchronised within a measured tolerance.
- Barge-in interrupts audio and animation without waiting for the current response to finish.
- No new third-party provider or recurring cost before latency, data processing terms, licensing and per-minute cost are documented.
- No child video/audio recording is introduced without a separate privacy and legal review.
