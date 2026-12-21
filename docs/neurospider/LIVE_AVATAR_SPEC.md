# NeuroSpider — Live Avatar Foundation

## Current verified product state

The app is a Next.js client using Gemini Live audio. The default hero renderer is the **realistic live avatar** (`src/components/LiveAvatar.tsx`): the real recorded NEURO-SPIDER videos from the private clip store (full scenes or hero clips), or the parent's photo, or the original portrait as a last fallback. No drawn or cartoon animation is used; the parent asked for a realistic hero.

What is live:

- **State-driven video.** A pure state machine (`src/lib/avatar/state.ts`) follows the conversation from Gemini Live events and the microphone level. Each state picks a real clip (`src/lib/avatar/pose.ts`): listening, thinking, speaking, interrupted (listening clip, hard cut), reconnecting (dimmed, label „Свързвам отново…“). Scene signals from the schedule and the mood also pick clips.
- **Light follows the real voice.** The visor/aura light, brightness and a very small framing change are driven every animation frame by the actual output audio amplitude from an `AnalyserNode` on the playback graph, smoothed with an envelope follower (attack ~35 ms, release ~130 ms).
- **Listening reacts to the child.** A level meter on the microphone (an `AnalyserNode`, no recording) makes the hero "lean in" and detects the end of the child's utterance (hysteresis, 150 ms minimum speech, 700 ms hang time).
- **Barge-in.** Gemini's `interrupted` event (and Guardian distress) stops the audio queue at once, drops the speaking light to zero in the same frame, cuts the clip in 0.12 s, and a gate drops late audio chunks of the interrupted answer.
- **Autonomy.** The client keeps the latest `sessionResumptionUpdate` handle. On `goAway` the hero finishes the sentence (at most 60% of the warning time, max 15 s), then a new socket resumes with the same handle and the same ephemeral token (Google documents that this works even with `uses: 1`). An unexpected close with a handle reconnects at once; up to 3 attempts (0.4 / 1.2 / 2.5 s), then the call ends as before.

What is **not** true, stated plainly:

- This is **amplitude-driven, not phoneme-level lip sync.** Gemini Live returns audio and text transcription but no phoneme or viseme timing. NEURO-SPIDER has a visor, not a mouth, so the visor light is the speaking signal.
- The **video itself is pre-recorded.** Clips are switched by state in real time; the frames are not generated to match the words. Frame-accurate generated video would need a paid real-time avatar service, which is not part of this build (see the acceptance criteria below).
- **Audio-to-light latency has not been measured on a device.** It is one animation frame plus the analyser window (~21 ms at 24 kHz, 512 samples) by design, but no on-device measurement exists yet.
- Session resumption and `goAway` handling are written against the documented API and covered by unit tests of the pure helpers; a real `goAway` has not yet been observed in a test call.

Fallbacks: the earlier clip/portrait renderer is kept. The parent can switch it on in Setup („Жив герой“ off), and it is always used when the device asks for reduced motion.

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

## Heroes, intro and story (hero select)

- **Registry.** `src/lib/heroes.ts` lists the heroes: `neurospider` (default, original character, LiveAvatar with a public portrait and its own private call clip `live-neurospider`) and `classic` (the family's own hero: private clips, photo and intro from the gated clip store; offered only when the family has clips). The choice is saved in prefs (`hero`) on /start and sent to `/api/session`, which picks the hero's identity for the system prompt. Safety rules, Guardian and the parent gate are shared and unchanged.
- **First-call intro.** Before the first call with a hero, its intro plays full-screen (sound allowed by the tap; muted with a „Пусни звука“ button if the browser refuses; „Пропусни“ always visible). Seen-per-hero lives in prefs (`introSeen`); a missing file does not count as seen. „Пусни интрото отново“ in the lobby and on /start clears it. NeuroSpider: clip kind `intro-neurospider`. Family hero: clip kind `intro`. Both live in the private store and are uploaded in /setup. The last picture stays on screen while the call connects, and the drawn camera opening is skipped after an intro.
- **Story.** `/story` shows `public/story/neurospider-glava-1.pdf` (stable path; the file grows with new chapters) with open and download links, and a short message while the file is missing.
