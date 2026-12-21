"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveServerMessage, Session } from "@google/genai";
import { AudioRecorder } from "@/lib/live/audio-recorder";
import { AudioPlayer } from "@/lib/live/audio-player";
import type { Environment, PublicTemplate } from "@/lib/templates/schema";
import type { Turn } from "@/lib/agents/director";
import { checkChildTurn, GUARD_CUES, type GuardFlag } from "@/lib/agents/guard";
import { useHeroImage } from "@/lib/hero-image";
import { createDemoSession } from "@/lib/live/demo-talker";
import { useHeroClips, SCENE_KINDS, type AnyKind, type ClipKind } from "@/lib/hero-clips";
import HeroStage from "./HeroStage";
import LiveAvatar from "./LiveAvatar";
import { avatarReducer, timedEvent, LateAudioGate, type AvatarEvent, type AvatarState } from "@/lib/avatar/state";
import { UtteranceDetector } from "@/lib/avatar/signal";
import { goAwayDrainMs, onCloseAction, retryDelayMs } from "@/lib/live/resume";
import { PhoneFrame, WebSplat, SELFIE_AT_MS, type Shot } from "./Cinematic";
import { loadPrefs, updatePrefs, type AvatarMode } from "@/lib/prefs";
import { DEFAULT_HERO_ID, availableHeroes, heroClips, introUrl, resolveHero, type HeroId } from "@/lib/heroes";
import { introCountsAsSeen, markIntroSeen, resetIntro, shouldPlayIntro, type IntroEnd, type IntroSeen } from "@/lib/intro";
import IntroPlayer from "./IntroPlayer";
import { MemoryRecorder } from "@/lib/live/memory";
import styles from "./Call.module.css";

type ScheduledEvent = { id: string; atSec: number; cue: string; environment?: Partial<Environment> };
type SessionInfo = {
  callId: string;
  token: string;
  model: string;
  template: PublicTemplate;
  schedule: ScheduledEvent[];
};
type Phase = "lobby" | "intro" | "connecting" | "call" | "ended";

const DIRECTOR_EVERY_MS = 30_000;
/** How long a scene signal shows the hero's alert reaction. */
const ALERT_MS = 2500;
/** The hero counts as done speaking after this much silence from the player. */
const SPEECH_DONE_QUIET_MS = 250;
const STATE_STATUS: Record<AvatarState, string> = {
  IDLE: "Свързване…",
  LISTENING: "Слуша",
  THINKING: "Мисли",
  SPEAKING: "Говори",
  INTERRUPTED: "Слуша",
  RECONNECTING: "Свързвам отново…",
};
const VIDEO_FPS = 1;
const MOOD_COLOR: Record<Environment["mood"], string> = {
  calm: "61,220,151",
  warm: "255,184,77",
  alert: "77,166,255",
  tense: "255,92,92",
};

// Material-style icon paths, same as the original CodiVibes build.
const ICONS = {
  mic: "M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z",
  micOff: "M19 11h-2c0 .74-.16 1.43-.43 2.05l1.48 1.48A6.9 6.9 0 0 0 19 11zM15 11.16V5a3 3 0 0 0-5.94-.6L15 10.34v.82zM4.27 3 3 4.27l6 6V11a3 3 0 0 0 4.47 2.6l1.53 1.53A5 5 0 0 1 7 11H5a7 7 0 0 0 6 6.92V21h2v-3.08a6.9 6.9 0 0 0 2.5-.86L19.73 21 21 19.73 4.27 3z",
  cam: "M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z",
  camOff: "M21 6.5l-4 4V7a1 1 0 0 0-1-1H9.82L21 17.18V6.5zM3.27 2 2 3.27 4.73 6H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z",
  hangup: "M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85a1 1 0 0 1-1.41-.02L.29 13.08a1 1 0 0 1 0-1.41C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67a1 1 0 0 1 0 1.41l-2.48 2.48a1 1 0 0 1-1.41.02 11.3 11.3 0 0 0-2.67-1.85 1 1 0 0 1-.56-.9v-3.1A15 15 0 0 0 12 9z",
};

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
      <path fill="currentColor" d={d} />
    </svg>
  );
}

export default function Call() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [error, setError] = useState("");
  const [info, setInfo] = useState<SessionInfo | null>(null);
  const [env, setEnv] = useState<Environment | null>(null);
  const [status, setStatus] = useState("Свързване…");
  // Cinematic intro: wide shot -> web hits the screen -> pulled in -> selfie from the hero's phone.
  const [cineShot, setShot] = useState<Shot>("wide");
  const [elapsed, setElapsed] = useState(0);
  const [captions, setCaptions] = useState<Turn[]>([]);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [endReason, setEndReason] = useState("");
  const [closeInfo, setCloseInfo] = useState("");
  // Parent gate
  // Family demo: no consent screen; the family code/QR is the gate.
  const consent = true;
  const [allowCamera, setAllowCamera] = useState(false);
  const heroImg = useHeroImage();
  // The hero picked on /start, and which intros this device has already played.
  const [heroPref, setHeroPref] = useState<HeroId>(DEFAULT_HERO_ID);
  const [introSeen, setIntroSeen] = useState<IntroSeen>({});
  const [introSrc, setIntroSrc] = useState<string | null>(null);
  const clips = useHeroClips();
  const familyHasClips = clips.hasAny || clips.hasScene;
  // Until the clip list has loaded, trust the saved choice; then fall back if the family hero has no clips.
  const hero = resolveHero(heroPref, clips.ready ? familyHasClips : true);
  const family = hero.avatar === "family-clips";
  /** Clips of the chosen hero: the family's private ones, or the built-in character's own call clip. */
  const heroUrls: Partial<Record<AnyKind, string>> = heroClips(hero, clips.urls);
  const heroHasScene = Boolean(heroUrls["scene-idle"] || heroUrls["scene-talk"]);
  // A real intro video, or a hero already framed as a video call, replaces the drawn camera opening.
  const directOpening = Boolean(introSrc) || (!family && heroHasScene);
  const shot: Shot = directOpening ? "normal" : cineShot;
  const heroHasAny = family && clips.hasAny;
  // Without an uploaded photo, heroImg.src is the default portrait, so the family hero never shows an empty frame.
  // NeuroSpider's drawn portrait is not used as a poster once it has a real clip.
  const heroPhoto = family ? heroImg.src : heroHasScene ? undefined : hero.portrait.source === "public" ? hero.portrait.src : undefined;
  const [demo, setDemo] = useState(true);
  const parentReady = true;
  const [wantMemory, setWantMemory] = useState(false);
  const [memory, setMemory] = useState<{ audioUrl: string; ext: string; textUrl: string } | null>(null);
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const [oneShot, setOneShot] = useState<ClipKind | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const speakingRef = useRef(false);
  // Realistic live hero (default) vs the earlier clip switching; reduced motion uses the earlier one.
  const [avatarMode, setAvatarMode] = useState<AvatarMode>("live");
  const [avState, setAvState] = useState<AvatarState>("IDLE");
  const [alert, setAlert] = useState(false);
  useEffect(() => {
    const p = loadPrefs();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of device storage after mount */
    setHeroPref(p.hero);
    setIntroSeen(p.introSeen);
    setAvatarMode(reduce ? "classic" : p.avatar === "classic" ? "classic" : "live");
    setDemo(p.demo);
    setAllowCamera(p.camera);
    setWantMemory(p.memory);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (phase !== "call") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const steps: [Shot, number][] = reduce
      ? [["normal", 0], ["selfie", SELFIE_AT_MS]]
      : [["wide", 0], ["web", 2200], ["pull", 3000], ["normal", 3800], ["phone", SELFIE_AT_MS - 600], ["selfie", SELFIE_AT_MS]];
    const ids = steps.map(([k, at]) => window.setTimeout(() => setShot(k), at));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [phase]);

  const selfRef = useRef<HTMLVideoElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const r = useRef({
    session: null as Session | null,
    stream: null as MediaStream | null,
    recorder: null as AudioRecorder | null,
    player: null as AudioPlayer | null,
    transcript: [] as (Turn & { t: number; flag?: GuardFlag })[],
    timers: [] as ReturnType<typeof setTimeout>[],
    intervals: [] as ReturnType<typeof setInterval>[],
    raf: 0,
    startedAt: 0,
    ended: false,
    endRequested: false,
    lastError: "",
    demoSpeaking: false,
    memory: null as MemoryRecorder | null,
    callId: "",
    // Avatar state machine (mirrored in avState for rendering).
    av: "IDLE" as AvatarState,
    avAt: 0,
    gate: new LateAudioGate(),
    utter: new UtteranceDetector(),
    quietSince: 0,
    // Session resumption: latest handle, socket generation, retry count.
    token: "",
    model: "",
    handle: null as string | null,
    gen: 0,
    attempts: 0,
    reconnecting: false,
    draining: false,
    heroName: "NEURO-SPIDER",
  });

  /** Moves the hero to its next conversation state. */
  const send = useCallback((ev: AvatarEvent) => {
    const s = r.current;
    const next = avatarReducer(s.av, ev);
    if (next === s.av) return;
    s.av = next;
    s.avAt = performance.now();
    setAvState(next);
  }, []);

  /** Cuts the hero off at once: audio queue, speaking light and any late chunks of that answer. */
  const interruptHero = useCallback(() => {
    const s = r.current;
    s.player?.interrupt();
    s.gate.interrupt(performance.now());
    setOneShot(null);
    send({ type: "INTERRUPTED" });
  }, [send]);

  const voiceLevel = useCallback(() => {
    const s = r.current;
    // Demo mode has no real audio: a gentle synthetic level keeps the light alive.
    if (s.demoSpeaking) return 0.3 + 0.25 * Math.abs(Math.sin(performance.now() / 110));
    return s.player?.level() ?? 0;
  }, []);
  const micLevel = useCallback(() => r.current.recorder?.level() ?? 0, []);
  const reconnectRef = useRef<() => void>(() => {});

  /** Sends a stage cue the talker reacts to but never reads aloud. */
  const cue = useCallback((text: string, respondNow: boolean) => {
    r.current.session?.sendClientContent({
      turns: [{ role: "user", parts: [{ text }] }],
      turnComplete: respondNow,
    });
  }, []);

  const pushTranscript = useCallback((role: Turn["role"], text: string) => {
    if (!text.trim()) return;
    const list = r.current.transcript;
    const last = list[list.length - 1];
    // Transcriptions arrive in fragments; glue consecutive fragments of one speaker.
    if (last && last.role === role && Date.now() - last.t < 4000) {
      last.text = `${last.text}${text}`.replace(/\s+/g, " ");
      last.t = Date.now();
    } else {
      list.push({ role, text: text.trim(), t: Date.now() });
    }
    setCaptions(list.slice(-2).map(({ role, text }) => ({ role, text })));

    // The Guardian checks every child turn as it comes in; each flag fires once per turn.
    if (role === "user") {
      const turn = list[list.length - 1];
      const flag = checkChildTurn(turn.text);
      if (flag && turn.flag !== flag) {
        turn.flag = flag;
        if (flag === "distress") interruptHero();
        r.current.session?.sendClientContent({
          turns: [{ role: "user", parts: [{ text: GUARD_CUES[flag] }] }],
          turnComplete: true,
        });
      }
    }
  }, [interruptHero]);

  const endCall = useCallback((reason: string) => {
    const s = r.current;
    if (s.ended) return;
    s.ended = true;
    s.timers.forEach(clearTimeout);
    s.intervals.forEach(clearInterval);
    cancelAnimationFrame(s.raf);
    s.gen++; // later socket events belong to no call
    send({ type: "CALL_END" });
    if (s.callId) {
      void fetch(`/api/calls/${s.callId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durationSec: (Date.now() - s.startedAt) / 1000, reason }),
        keepalive: true,
      }).catch(() => {});
    }
    void wakeRef.current?.release().catch(() => {});
    try { s.session?.close(); } catch {}
    s.recorder?.stop();
    s.stream?.getTracks().forEach((t) => t.stop());
    const lines = s.transcript.map((t) => `${t.role === "user" ? "Дете" : s.heroName}: ${t.text}`).join("\n");
    const finish = () => s.player?.close();
    if (s.memory) {
      void s.memory.stop().then(({ blob, ext }) => {
        const text = `Спомен от приключението (${new Date().toLocaleDateString("bg-BG")})\n\n${lines}\n`;
        setMemory({
          audioUrl: URL.createObjectURL(blob),
          ext,
          textUrl: URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" })),
        });
        finish();
      });
    } else {
      finish();
    }
    setEndReason(reason);
    setPhase("ended");
  }, [send]);

  const onMessage = useCallback(
    (msg: LiveServerMessage) => {
      const s = r.current;
      const content = msg.serverContent;
      if (msg.setupComplete) s.attempts = 0; // the socket is healthy again
      const upd = msg.sessionResumptionUpdate;
      if (upd?.resumable && upd.newHandle) s.handle = upd.newHandle;
      if (content?.interrupted) interruptHero();
      for (const part of content?.modelTurn?.parts ?? []) {
        if (part.inlineData?.data && part.inlineData.mimeType?.startsWith("audio/")) {
          // Chunks of an answer the child already cut off are dropped, not played.
          if (!s.gate.accept(performance.now())) continue;
          s.player?.play(part.inlineData.data);
          send({ type: "MODEL_AUDIO" });
          setStatus("Говори");
        }
      }
      if (content?.inputTranscription?.text) {
        s.gate.childSpoke();
        pushTranscript("user", content.inputTranscription.text);
      }
      if (content?.outputTranscription?.text) pushTranscript("model", content.outputTranscription.text);
      if (content?.turnComplete) {
        s.gate.turnComplete();
        setStatus("Слуша");
        if (s.endRequested) s.timers.push(setTimeout(() => endCall("assistant"), 1500));
      }
      for (const fc of msg.toolCall?.functionCalls ?? []) {
        if (fc.name === "end_call") {
          s.endRequested = true;
          setOneShot("celebrate");
          s.timers.push(setTimeout(() => endCall("assistant"), 8000)); // fallback if no turnComplete
        }
        s.session?.sendToolResponse({
          functionResponses: [{ id: fc.id, name: fc.name, response: { status: "ok" } }],
        });
      }
      if (msg.goAway && !s.draining) {
        // Let the hero finish the sentence (at most 60% of the warning, 15 s), then resume on a new socket.
        s.draining = true;
        const gen = s.gen;
        const deadline = Date.now() + goAwayDrainMs(msg.goAway.timeLeft);
        const tick = () => {
          if (s.ended || s.gen !== gen) return void (s.draining = false);
          if (s.player?.speaking && Date.now() < deadline) return void s.timers.push(setTimeout(tick, 100));
          s.draining = false;
          // Without a handle there is nothing to resume: the server's close ends the call as before.
          if (s.handle) reconnectRef.current();
        };
        tick();
      }
    },
    [endCall, interruptHero, pushTranscript, send],
  );

  /** Opens a Gemini Live socket; with a handle it continues the same conversation. */
  const connectLive = useCallback(
    async (handle: string | null): Promise<Session> => {
      const s = r.current;
      const gen = ++s.gen;
      // Loaded only when a live call starts, so the start screen stays light.
      const { GoogleGenAI, Modality } = await import("@google/genai");
      // Resumption works with the same ephemeral token, even with uses: 1.
      const ai = new GoogleGenAI({ apiKey: s.token, httpOptions: { apiVersion: "v1beta" } });
      return ai.live.connect({
        model: s.model,
        // Everything else (prompt, voice, tools) is locked into the token on the server.
        config: { responseModalities: [Modality.AUDIO], ...(handle ? { sessionResumption: { handle } } : {}) },
        callbacks: {
          onmessage: (m) => {
            if (gen === r.current.gen) onMessage(m);
          },
          onerror: (e) => {
            console.warn("[live] error", e);
            r.current.lastError = e instanceof ErrorEvent ? e.message : "";
          },
          onclose: (e) => {
            const cur = r.current;
            // Keep the server's reason: it says whether the key, model or request was refused.
            const info = [e?.code, e?.reason || cur.lastError].filter(Boolean).join(" ");
            console.warn("[live] closed", info);
            const action = onCloseAction({ ended: cur.ended, swapping: gen !== cur.gen, handle: cur.handle });
            if (action !== "ignore") setCloseInfo(info);
            if (action === "reconnect") reconnectRef.current();
            else if (action === "end") endCall("disconnected");
          },
        },
      });
    },
    [endCall, onMessage],
  );

  /** Replaces the socket with a resumed one: up to 3 tries (0.4 / 1.2 / 2.5 s), then the call ends as before. */
  const reconnect = useCallback(async () => {
    const s = r.current;
    if (s.ended || s.reconnecting) return;
    s.reconnecting = true;
    send({ type: "RECONNECTING" });
    setStatus("Свързвам отново…");
    s.player?.interrupt();
    s.utter.reset();
    const old = s.session;
    s.session = null;
    s.gen++; // the old socket's late events are ignored from here on
    try { old?.close(); } catch {}
    for (;;) {
      const wait = retryDelayMs(s.attempts);
      if (wait === null || s.ended) break;
      s.attempts++;
      await new Promise<void>((res) => s.timers.push(setTimeout(res, wait)));
      if (s.ended) break;
      try {
        const session = await connectLive(s.handle);
        if (s.ended) {
          try { session.close(); } catch {}
          break;
        }
        s.session = session;
        s.reconnecting = false;
        send({ type: "RECONNECTED" });
        setStatus("Слуша");
        return;
      } catch (e) {
        console.warn("[live] reconnect failed", s.attempts, e);
      }
    }
    s.reconnecting = false;
    if (!s.ended) endCall("disconnected");
  }, [connectLive, endCall, send]);
  useEffect(() => {
    reconnectRef.current = () => void reconnect();
  }, [reconnect]);

  const startCall = useCallback(async () => {
    setError("");
    setPhase("connecting");
    const s = r.current;
    try {
      if (!demo) s.stream = await navigator.mediaDevices.getUserMedia({
        // The camera stays off unless the parent turned it on.
        video: allowCamera ? { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } : false,
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      setPhase("lobby");
      setError("Нямаме достъп до микрофона" + (allowCamera ? " или камерата" : "") + ". Разрешете го в настройките на браузъра и опитайте пак.");
      return;
    }
    // Created inside the click so the browser lets it play sound; after an intro it was made on that click.
    if (!s.player || s.player.ctx.state === "closed") s.player = new AudioPlayer();
    void s.player.ctx.resume().catch(() => {});
    s.heroName = hero.name;

    let data: SessionInfo;
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentConsent: consent, demo, hero: hero.id, child: demo ? undefined : loadPrefs().child }),
      });
      data = await res.json();
      if (!res.ok) throw new Error((data as unknown as { error?: string }).error || `HTTP ${res.status}`);
    } catch (e) {
      s.stream?.getTracks().forEach((t) => t.stop());
      s.player.close();
      setPhase("lobby");
      setError(e instanceof Error ? e.message : "Асистентът не е достъпен в момента.");
      return;
    }
    setInfo(data);
    s.callId = data.callId;
    setEnv(data.template.environment);

    try {
      if (demo) {
        s.session = createDemoSession({
          onSpeaking: (on) => {
            r.current.demoSpeaking = on;
            send({ type: on ? "MODEL_AUDIO" : "MODEL_DONE" });
            setStatus(on ? "Говори" : "Слуша");
          },
          onLine: (text) => pushTranscript("model", text),
          onEnd: () => endCall("assistant"),
        }, loadPrefs().child.name, family ? hero.name : "") as unknown as Session;
      } else {
        s.token = data.token;
        s.model = data.model;
        s.session = await connectLive(null);
      }
    } catch (e) {
      console.error(e);
      endCall("connect-failed");
      return;
    }

    setPhase("call");
    send({ type: "CALL_START" });
    // Keep the phone screen awake during the call (ignored where unsupported).
    try {
      void navigator.wakeLock?.request("screen").then((l) => { wakeRef.current = l; }).catch(() => {});
    } catch {}
    s.startedAt = Date.now();

    // Microphone -> Gemini
    if (!demo && s.stream) {
      s.recorder = new AudioRecorder((pcm) =>
        s.session?.sendRealtimeInput({ audio: { data: pcm, mimeType: "audio/pcm;rate=16000" } }),
      );
      await s.recorder.start(s.stream);
      if (wantMemory && s.player && typeof MediaRecorder !== "undefined") {
        try { s.memory = new MemoryRecorder(s.player, s.stream); } catch { /* recording unsupported: the call goes on */ }
      }
    }
    setOneShot("wave");

    // Camera -> Gemini, one small JPEG per second, only if the parent allowed it.
    const canvas = document.createElement("canvas");
    if (allowCamera && !demo) s.intervals.push(
      setInterval(() => {
        const v = selfRef.current;
        const track = s.stream?.getVideoTracks()[0];
        if (!v?.videoWidth || !track?.enabled) return;
        canvas.width = 320;
        canvas.height = Math.round((320 * v.videoHeight) / v.videoWidth);
        canvas.getContext("2d")?.drawImage(v, 0, 0, canvas.width, canvas.height);
        const b64 = canvas.toDataURL("image/jpeg", 0.6).split(",")[1];
        s.session?.sendRealtimeInput({ video: { data: b64, mimeType: "image/jpeg" } });
      }, 1000 / VIDEO_FPS),
    );

    // Timer
    s.intervals.push(setInterval(() => setElapsed(Math.floor((Date.now() - s.startedAt) / 1000)), 1000));

    // Scenario events rolled on the server for this call
    for (const ev of data.schedule) {
      s.timers.push(
        setTimeout(() => {
          if (ev.environment) setEnv((cur) => (cur ? { ...cur, ...ev.environment } : cur));
          // Scene signal: a short, visible reaction from the hero.
          setAlert(true);
          s.timers.push(setTimeout(() => setAlert(false), ALERT_MS));
          cue(`(СЦЕНА: ${ev.cue})`, true);
        }, ev.atSec * 1000),
      );
    }

    // The team: the director reviews the call in the background.
    s.intervals.push(
      setInterval(async () => {
        if (demo || s.ended || s.transcript.length === 0) return;
        try {
          const res = await fetch("/api/director", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              templateId: data.template.id,
              elapsedSec: (Date.now() - s.startedAt) / 1000,
              transcript: s.transcript.map(({ role, text }) => ({ role, text })),
            }),
          });
          const d = (await res.json()) as { directive: string | null; mood: Environment["mood"] | null };
          if (d.mood) setEnv((cur) => (cur ? { ...cur, mood: d.mood! } : cur));
          if (d.directive) cue(`(РЕЖИСЬОР: ${d.directive})`, false);
        } catch {
          /* the call goes on without the director */
        }
      }, DIRECTOR_EVERY_MS),
    );

    // Hard time limit: ask for a goodbye one minute before, cut off one minute after.
    const maxMs = data.template.maxMinutes * 60_000;
    s.timers.push(setTimeout(() => { setOneShot("celebrate"); cue("(СЦЕНА: Остава една минута. Обобщи и се сбогувай.)", true); }, maxMs - 60_000));
    s.timers.push(setTimeout(() => endCall("time-limit"), maxMs + 60_000));

    // Glow driven by the assistant's real voice level; also drives the hero's state from the audio.
    const step = () => {
      if (s.ended) return;
      const now = performance.now();
      // The child's mic level marks the start and end of their turn (level meter only, nothing stored).
      const heard = s.utter.feed(s.recorder?.level() ?? 0, now);
      if (heard === "start") {
        s.gate.childSpoke();
        send({ type: "CHILD_SPEECH_START" });
      } else if (heard === "end") send({ type: "CHILD_SPEECH_END" });
      // The hero is done once the queued audio has played out.
      if (s.av === "SPEAKING" && !s.demoSpeaking && !s.player?.speaking) {
        s.quietSince ||= now;
        if (now - s.quietSince >= SPEECH_DONE_QUIET_MS) send({ type: "MODEL_DONE" });
      } else s.quietSince = 0;
      const timed = timedEvent(s.av, s.avAt, now);
      if (timed) send(timed);
      const lvl = s.demoSpeaking ? 0.5 : (s.player?.level() ?? 0);
      if (glowRef.current) glowRef.current.style.setProperty("--lvl", lvl.toFixed(2));
      const talking = lvl > 0.04;
      if (talking !== speakingRef.current) {
        speakingRef.current = talking;
        setSpeaking(talking);
      }
      s.raf = requestAnimationFrame(step);
    };
    step();

    cue("(СЦЕНА: Клиентът се свърза по видео. Започни разговора.)", true);
  }, [allowCamera, connectLive, consent, cue, demo, endCall, family, hero, pushTranscript, send, wantMemory]);

  /** „Обади се“: before the first call with this hero, its intro plays full-screen; then the call starts. */
  const onCallClick = useCallback(() => {
    const url = introUrl(hero, clips.urls);
    if (!shouldPlayIntro(introSeen, hero.id, url)) {
      setIntroSrc(null);
      return void startCall();
    }
    // Unlock audio on this tap: the call starts later, after the video, without a new tap.
    const s = r.current;
    if (!s.player || s.player.ctx.state === "closed") s.player = new AudioPlayer();
    setIntroSrc(url);
    setPhase("intro");
  }, [clips.urls, hero, introSeen, startCall]);

  const onIntroDone = useCallback((end: IntroEnd) => {
    if (introCountsAsSeen(end)) {
      const next = updatePrefs((p) => ({ introSeen: markIntroSeen(p.introSeen, hero.id) }));
      setIntroSeen(next.introSeen);
    }
    // The player stays on the intro's last picture while the call connects.
    if (end === "missing") setIntroSrc(null);
    void startCall();
  }, [hero.id, startCall]);

  /** Switch hero right on the call screen; saved like the choice on /start. */
  const pickHero = (id: HeroId) => {
    setHeroPref(updatePrefs(() => ({ hero: id })).hero);
  };

  const replayIntro = () => {
    const next = updatePrefs((p) => ({ introSeen: resetIntro(p.introSeen, hero.id) }));
    setIntroSeen(next.introSeen);
  };

  // Attach the camera preview once the call screen is mounted.
  useEffect(() => {
    if (phase === "call" && allowCamera && selfRef.current && r.current.stream) {
      selfRef.current.srcObject = r.current.stream;
    }
  }, [phase, allowCamera]);

  // Leaving the page ends the call cleanly.
  useEffect(() => {
    const onHide = () => endCall("tab-closed");
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [endCall]);

  const toggleMic = () => {
    const on = !micOn;
    setMicOn(on);
    if (r.current.recorder) r.current.recorder.muted = !on;
  };
  const toggleCam = () => {
    const track = r.current.stream?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCamOn(track.enabled);
  };

  const mmss = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;

  if ((phase === "intro" || phase === "connecting") && introSrc) {
    return <IntroPlayer src={introSrc} heroName={hero.name} connecting={phase === "connecting"} onDone={onIntroDone} />;
  }

  if (phase === "lobby" || phase === "connecting" || phase === "intro") {
    return (
      <main className={styles.lobby}>
        {heroUrls["scene-idle"] && (
          <>
            <video src={heroUrls["scene-idle"]} className={styles.lobbyBg} autoPlay loop muted playsInline aria-hidden />
            <div className={styles.lobbyShade} aria-hidden />
          </>
        )}
        <div className={styles.card}>
          <div className={styles.portraitWrap}>
            {heroUrls.idle || heroUrls["scene-idle"] ? (
              <video src={heroUrls.idle ?? heroUrls["scene-idle"]} poster={heroPhoto} className={styles.portrait} autoPlay loop muted playsInline />
            ) : heroPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={heroPhoto} alt="" width={168} height={168} fetchPriority="high" decoding="async" className={styles.portrait} />
            ) : (
              <div className={`${styles.portrait} ${styles.portraitEmpty}`} aria-hidden />
            )}
            <span className={styles.onlineDot} aria-hidden />
          </div>
          <h1 className={styles.title}>{hero.name}</h1>
          {parentReady && clips.ready && family && !heroHasAny && !heroHasScene && !heroImg.isCustom ? (
            <p className={styles.muted}>Героят още няма видеа. Родител: отвори „Настройки“ и избери клиповете (само веднъж).</p>
          ) : (
            parentReady && <p className={styles.muted}>Готов е за ново приключение!</p>
          )}

          {parentReady && (
            <>
              <button className={`${styles.start} ${styles.big}`} onClick={onCallClick} disabled={phase !== "lobby" || !clips.ready}>
                <span aria-hidden>📞 </span>
                {phase === "connecting" ? "Свързване…" : "Обади се на героя"}
              </button>
              <div className={styles.heroSwitch} role="radiogroup" aria-label="Избери герой">
                {availableHeroes(familyHasClips).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    role="radio"
                    aria-checked={h.id === hero.id}
                    className={`${styles.heroChip} ${h.id === hero.id ? styles.heroChipOn : ""}`}
                    onClick={() => pickHero(h.id)}
                    disabled={phase !== "lobby"}
                  >
                    {h.name}
                  </button>
                ))}
              </div>
              <div className={styles.lobbyLinks}>
                <a href="/start" className={styles.heroLink}>Смени героя</a>
                {introSeen[hero.id] && introUrl(hero, clips.urls) && (
                  <button type="button" className={styles.heroLink} onClick={replayIntro}>Пусни интрото отново</button>
                )}
                <a href="/setup" className={styles.heroLink}>Настройки (за родителя)</a>
              </div>
            </>
          )}
          {error && <p className={styles.error}>{error}</p>}
        </div>
      </main>
    );
  }

  if (phase === "ended") {
    return (
      <main className={styles.lobby}>
        {heroUrls["scene-idle"] && (
          <>
            <video src={heroUrls["scene-idle"]} className={styles.lobbyBg} autoPlay loop muted playsInline aria-hidden />
            <div className={styles.lobbyShade} aria-hidden />
          </>
        )}
        <div className={styles.card}>
          <h1 className={styles.title}>Разговорът приключи</h1>
          <p className={styles.muted}>Браво! Беше страхотно приключение. Ела пак скоро!</p>
          {endReason === "connect-failed" && <p className={styles.error}>Връзката с асистента не успя.</p>}
          {endReason === "disconnected" && elapsed < 20 && (
            <p className={styles.error} role="alert">
              {/credit|prepayment|quota|billing/i.test(closeInfo)
                ? "Асистентът е временно спрян: кредитът на Gemini ключа е свършил. Кажи на родителя."
                : `Връзката се прекъсна веднага след началото${closeInfo ? ` (код: ${closeInfo})` : ""}. Покажи това на родителя.`}
            </p>
          )}
          {memory && (
            <div className={styles.heroPick}>
              <span className={styles.heroPickText}>Спомен от приключението (само за родителя):</span>
              <audio controls src={memory.audioUrl} style={{ width: "100%" }} />
              <a className={styles.heroBtn} href={memory.audioUrl} download={`spomen.${memory.ext}`}>Запази аудиото</a>
              <a className={styles.heroBtn} href={memory.textUrl} download="spomen.txt">Запази текста</a>
            </div>
          )}
          <button className={`${styles.start} ${styles.ghost}`} onClick={() => location.reload()}>
            Ново приключение
          </button>
        </div>
      </main>
    );
  }

  const mood = env?.mood ?? "calm";
  // The built-in character always uses the live avatar; the family hero follows the parent's setting.
  const liveAvatar = !family || avatarMode === "live";
  // Which clip plays: a one-shot gesture first, then speech, then the mood of the scene.
  const wanted: ClipKind = oneShot ?? (speaking ? "talk" : mood === "alert" ? "jump" : mood === "tense" ? "think" : "idle");
  const activeClip: ClipKind = [wanted, speaking ? "talk" : "idle", "idle", "talk"].find((k) => heroUrls[k as ClipKind]) as ClipKind ?? "idle";
  // Full-scene clips (hero already inside the city) replace the hero card and the background.
  const sceneWanted = (oneShot ? `scene-${oneShot === "jump" ? "alert" : oneShot}` : speaking ? "scene-talk" : mood === "alert" ? "scene-alert" : mood === "tense" ? "scene-think" : "scene-idle") as AnyKind;
  // Missing moments fall back to the closest clip that exists, so a partial pack still feels alive.
  const SCENE_FALLBACK: Partial<Record<AnyKind, AnyKind[]>> = {
    "scene-celebrate": ["scene-wave", "scene-talk"],
    "scene-goodbye": ["scene-wave", "scene-celebrate"],
    "scene-alert": ["scene-think", "scene-talk"],
    "scene-think": ["scene-idle"],
    "scene-wave": ["scene-talk"],
  };
  const sceneActive =
    ([sceneWanted, ...(SCENE_FALLBACK[sceneWanted] ?? []), speaking ? "scene-talk" : "scene-idle", "scene-idle", "scene-talk"] as AnyKind[]).find((k) => heroUrls[k]) ?? "scene-idle";
  const sceneBg = (info?.template.id ? clips.urls[`bg-${info.template.id}` as AnyKind] : undefined) ?? null;
  return (
    <main className={styles.call}>
      <div className={`${styles.stage} ${directOpening ? styles.stageDirect : ""}`} style={{ background: env?.background }}>
        <div className={`${styles.shake} ${shot === "web" ? styles.hit : ""}`}>
        {/* Wide-shot surround: the same scene, blurred, so the sky and light match the hero. */}
        {(heroHasScene ? heroUrls["scene-idle"] : sceneBg) && (
          <video src={(heroHasScene ? heroUrls["scene-idle"] : sceneBg) ?? undefined} className={styles.cineBack} autoPlay loop muted playsInline aria-hidden />
        )}
        <div className={styles.cine} data-shot={shot}>
        {liveAvatar ? (
          <>
            {!heroHasScene && (
              <>
                <div className={styles.backdropDark} aria-hidden />
                {sceneBg && <video key={sceneBg} src={sceneBg} className={styles.sceneBg} autoPlay loop muted playsInline aria-hidden />}
                <div className={styles.sceneShade} aria-hidden />
              </>
            )}
            <div className={styles.avatar}>
              <LiveAvatar
                name={hero.name}
                urls={heroUrls}
                scene={heroHasScene}
                photo={heroPhoto}
                state={avState}
                mood={mood}
                glowColor={MOOD_COLOR[mood]}
                oneShot={oneShot}
                alert={alert}
                voiceLevel={voiceLevel}
                micLevel={micLevel}
                onOneShotEnd={() => setOneShot(null)}
              />
            </div>
          </>
        ) : heroHasScene ? (
          <div className={styles.avatar} ref={glowRef} style={{ ["--glow" as string]: MOOD_COLOR[mood] }}>
            <HeroStage name={hero.name} urls={heroUrls} kinds={SCENE_KINDS} full active={sceneActive} onOneShotEnd={() => setOneShot(null)} />
          </div>
        ) : (
        <>
        <div className={styles.backdropDark} aria-hidden />
        {sceneBg && <video key={sceneBg} src={sceneBg} className={styles.sceneBg} autoPlay loop muted playsInline aria-hidden />}
        <div className={styles.sceneShade} aria-hidden />
        <div className={styles.avatar} ref={glowRef} style={{ ["--glow" as string]: MOOD_COLOR[mood] }}>
          {heroHasAny ? (
            <HeroStage name={hero.name} urls={heroUrls} active={activeClip} poster={heroPhoto} onOneShotEnd={() => setOneShot(null)} />
          ) : heroPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={heroPhoto} alt={hero.name} className={styles.avatarPhoto} />
          ) : null}
        </div>
        </>
        )}
        </div>
        </div>
        <WebSplat shot={shot} />
        {(shot === "selfie" || shot === "phone") && <PhoneFrame flash={shot === "phone"} />}
        <header className={styles.top}>
          <div className={styles.name}>{info?.template.persona.name}</div>
          <div className={styles.meta}>
            <span className={styles.recDot} /> {liveAvatar ? STATE_STATUS[avState] : status} · {mmss} · {env?.name}
          </div>
        </header>
        {allowCamera && (
          <video ref={selfRef} className={`${styles.self} ${camOn ? "" : styles.off}`} autoPlay playsInline muted />
        )}
        <div className={styles.captions} aria-live="polite">
          {captions.map((c, i) => (
            <div key={i} className={`${styles.cap} ${c.role === "user" ? styles.capUser : ""}`}>
              {c.text.length > 220 ? `…${c.text.slice(-220)}` : c.text}
            </div>
          ))}
        </div>
      </div>
      <nav className={styles.controls}>
        <button className={`${styles.ctl} ${micOn ? "" : styles.ctlOff}`} onClick={toggleMic} aria-label="Микрофон">
          <Icon d={micOn ? ICONS.mic : ICONS.micOff} />
        </button>
        {allowCamera && (
          <button className={`${styles.ctl} ${camOn ? "" : styles.ctlOff}`} onClick={toggleCam} aria-label="Камера">
            <Icon d={camOn ? ICONS.cam : ICONS.camOff} />
          </button>
        )}
        <button className={`${styles.ctl} ${styles.end}`} onClick={() => endCall("user")} aria-label="Затвори">
          <Icon d={ICONS.hangup} />
        </button>
      </nav>
    </main>
  );
}
