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
import { loadPrefs, savePrefs } from "@/lib/prefs";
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
type Phase = "lobby" | "connecting" | "call" | "ended";

const DIRECTOR_EVERY_MS = 30_000;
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
  const [elapsed, setElapsed] = useState(0);
  const [captions, setCaptions] = useState<Turn[]>([]);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [endReason, setEndReason] = useState("");
  const [closeInfo, setCloseInfo] = useState("");
  // Parent gate
  const [consent, setConsent] = useState(false);
  const [allowCamera, setAllowCamera] = useState(false);
  // Fixed on the server, randomised after mount so server and browser HTML match.
  const [gate, setGate] = useState({ a: 7, b: 8, answer: 56 });
  useEffect(() => {
    const a = 6 + Math.floor(Math.random() * 4);
    const b = 6 + Math.floor(Math.random() * 4);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time randomisation after hydration
    setGate({ a, b, answer: a * b });
  }, []);
  const [gateInput, setGateInput] = useState("");
  const hero = useHeroImage();
  const clips = useHeroClips();
  const [demo, setDemo] = useState(true);
  const [parentReady, setParentReady] = useState(false);
  const [wantMemory, setWantMemory] = useState(false);
  const [memory, setMemory] = useState<{ audioUrl: string; ext: string; textUrl: string } | null>(null);
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const [oneShot, setOneShot] = useState<ClipKind | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const speakingRef = useRef(false);
  useEffect(() => {
    const p = loadPrefs();
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of device storage after mount */
    setConsent(p.consent);
    setDemo(p.demo);
    setAllowCamera(p.camera);
    setWantMemory(p.memory);
    setParentReady(p.consent);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  const gateOk = Number(gateInput) === gate.answer;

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
  });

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
        if (flag === "distress") r.current.player?.interrupt();
        r.current.session?.sendClientContent({
          turns: [{ role: "user", parts: [{ text: GUARD_CUES[flag] }] }],
          turnComplete: true,
        });
      }
    }
  }, []);

  const endCall = useCallback((reason: string) => {
    const s = r.current;
    if (s.ended) return;
    s.ended = true;
    s.timers.forEach(clearTimeout);
    s.intervals.forEach(clearInterval);
    cancelAnimationFrame(s.raf);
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
    const lines = s.transcript.map((t) => `${t.role === "user" ? "Дете" : "NEURO-SPIDER"}: ${t.text}`).join("\n");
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
  }, []);

  const onMessage = useCallback(
    (msg: LiveServerMessage) => {
      const s = r.current;
      const content = msg.serverContent;
      if (content?.interrupted) s.player?.interrupt();
      for (const part of content?.modelTurn?.parts ?? []) {
        if (part.inlineData?.data && part.inlineData.mimeType?.startsWith("audio/")) {
          s.player?.play(part.inlineData.data);
          setStatus("Говори");
        }
      }
      if (content?.inputTranscription?.text) pushTranscript("user", content.inputTranscription.text);
      if (content?.outputTranscription?.text) pushTranscript("model", content.outputTranscription.text);
      if (content?.turnComplete) {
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
      if (msg.goAway) console.warn("[live] server will close soon", msg.goAway);
    },
    [endCall, pushTranscript],
  );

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
    // Created inside the click so the browser lets it play sound.
    s.player = new AudioPlayer();

    let data: SessionInfo;
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentConsent: consent, demo, child: demo ? undefined : loadPrefs().child }),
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
            setStatus(on ? "Говори" : "Слуша");
          },
          onLine: (text) => pushTranscript("model", text),
          onEnd: () => endCall("assistant"),
        }, loadPrefs().child.name) as unknown as Session;
      } else {
        // Loaded only when a live call starts, so the start screen stays light.
        const { GoogleGenAI, Modality } = await import("@google/genai");
        const ai = new GoogleGenAI({ apiKey: data.token, httpOptions: { apiVersion: "v1beta" } });
        s.session = await ai.live.connect({
          model: data.model,
          // Everything else (prompt, voice, tools) is locked into the token on the server.
          config: { responseModalities: [Modality.AUDIO] },
          callbacks: {
            onmessage: onMessage,
            onerror: (e) => {
              console.warn("[live] error", e);
              r.current.lastError = e instanceof ErrorEvent ? e.message : "";
            },
            onclose: (e) => {
              // Keep the server's reason: it says whether the key, model or request was refused.
              const info = [e?.code, e?.reason || r.current.lastError].filter(Boolean).join(" ");
              console.warn("[live] closed", info);
              setCloseInfo(info);
              endCall("disconnected");
            },
          },
        });
      }
    } catch (e) {
      console.error(e);
      endCall("connect-failed");
      return;
    }

    setPhase("call");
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

    // Glow driven by the assistant's real voice level
    const step = () => {
      if (s.ended) return;
      const lvl = s.demoSpeaking ? 0.5 : (s.player?.level() ?? 0);
      if (glowRef.current) glowRef.current.style.setProperty("--lvl", lvl.toFixed(2));
      const now = lvl > 0.04;
      if (now !== speakingRef.current) {
        speakingRef.current = now;
        setSpeaking(now);
      }
      s.raf = requestAnimationFrame(step);
    };
    step();

    cue("(СЦЕНА: Клиентът се свърза по видео. Започни разговора.)", true);
  }, [allowCamera, consent, cue, demo, endCall, onMessage, pushTranscript, wantMemory]);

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

  if (phase === "lobby" || phase === "connecting") {
    return (
      <main className={styles.lobby}>
        {clips.urls["scene-idle"] && (
          <>
            <video src={clips.urls["scene-idle"]} className={styles.lobbyBg} autoPlay loop muted playsInline aria-hidden />
            <div className={styles.lobbyShade} aria-hidden />
          </>
        )}
        <div className={styles.card}>
          <div className={styles.portraitWrap}>
            {clips.urls.idle || clips.urls["scene-idle"] ? (
              <video src={clips.urls.idle ?? clips.urls["scene-idle"]} poster={hero.src || undefined} className={styles.portrait} autoPlay loop muted playsInline />
            ) : hero.src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hero.src} alt="" width={168} height={168} fetchPriority="high" decoding="async" className={styles.portrait} />
            ) : (
              <div className={`${styles.portrait} ${styles.portraitEmpty}`} aria-hidden />
            )}
            <span className={styles.onlineDot} aria-hidden />
          </div>
          <h1 className={styles.title}>NEURO-SPIDER</h1>
          {parentReady && clips.ready && !clips.hasAny && !clips.hasScene && !hero.src ? (
            <p className={styles.muted}>Героят още няма видеа. Родител: отвори „Настройки“ и избери клиповете (само веднъж).</p>
          ) : (
            parentReady && <p className={styles.muted}>Готов е за ново приключение!</p>
          )}

          {parentReady ? (
            <>
              <button className={`${styles.start} ${styles.big}`} onClick={startCall} disabled={phase === "connecting"}>
                <span aria-hidden>📞 </span>
                {phase === "connecting" ? "Свързване…" : "Обади се на героя"}
              </button>
              <a href="/setup" className={styles.heroLink} style={{ display: "block", marginTop: 14 }}>Настройки (за родителя)</a>
            </>
          ) : (
            <>
          <section className={styles.parent} aria-labelledby="parent-title">
            <h2 id="parent-title" className={styles.parentTitle}>За родителя</h2>
            <p className={styles.parentText}>
              NEURO-SPIDER е AI робот, а не човек. Разговорът се обработва от Google Gemini и не се записва.
              Препоръчваме да сте наблизо по време на играта. <a href="/privacy" className={styles.heroLink}>Поверителност</a>
            </p>
            <label className={styles.check}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>Аз съм родител или настойник и разрешавам на детето си да говори с AI робота.</span>
            </label>
            <label className={styles.check}>
              <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
              <span>Тестов режим без Gemini (безплатно, без микрофон; героят казва готови реплики).</span>
            </label>
            <label className={styles.check}>
              <input type="checkbox" checked={wantMemory} onChange={(e) => setWantMemory(e.target.checked)} />
              <span>Запиши спомен от разговора (аудио и текст). Остава само на този телефон, докато го запазиш; не се качва никъде.</span>
            </label>
            <label className={styles.check}>
              <input type="checkbox" checked={allowCamera} onChange={(e) => setAllowCamera(e.target.checked)} />
              <span>Разрешавам и камерата (по желание; без нея играта работи само с глас).</span>
            </label>
            <label className={styles.gate}>
              <span>Проверка за възрастен: колко е {gate.a} × {gate.b}?</span>
              <input
                inputMode="numeric"
                value={gateInput}
                onChange={(e) => setGateInput(e.target.value.replace(/\D/g, ""))}
                aria-invalid={gateInput !== "" && !gateOk}
              />
            </label>
          </section>
              <button
                className={styles.start}
                disabled={!consent || !gateOk}
                onClick={() => {
                  savePrefs({ ...loadPrefs(), consent, demo, camera: allowCamera, memory: wantMemory });
                  setParentReady(true);
                }}
              >
                Запази и продължи
              </button>
              <p className={styles.hint}>Това се прави само веднъж на това устройство.</p>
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
        {clips.urls["scene-idle"] && (
          <>
            <video src={clips.urls["scene-idle"]} className={styles.lobbyBg} autoPlay loop muted playsInline aria-hidden />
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
  // Which clip plays: a one-shot gesture first, then speech, then the mood of the scene.
  const wanted: ClipKind = oneShot ?? (speaking ? "talk" : mood === "alert" ? "jump" : mood === "tense" ? "think" : "idle");
  const activeClip: ClipKind = [wanted, speaking ? "talk" : "idle", "idle", "talk"].find((k) => clips.urls[k as ClipKind]) as ClipKind ?? "idle";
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
    ([sceneWanted, ...(SCENE_FALLBACK[sceneWanted] ?? []), speaking ? "scene-talk" : "scene-idle", "scene-idle", "scene-talk"] as AnyKind[]).find((k) => clips.urls[k]) ?? "scene-idle";
  const sceneBg = (info?.template.id ? clips.urls[`bg-${info.template.id}` as AnyKind] : undefined) ?? null;
  return (
    <main className={styles.call}>
      <div className={styles.stage} style={{ background: env?.background }}>
        {clips.hasScene ? (
          <div className={styles.avatar} ref={glowRef} style={{ ["--glow" as string]: MOOD_COLOR[mood] }}>
            <HeroStage urls={clips.urls} kinds={SCENE_KINDS} full active={sceneActive} onOneShotEnd={() => setOneShot(null)} />
          </div>
        ) : (
        <>
        <div className={styles.backdropDark} aria-hidden />
        {sceneBg && <video key={sceneBg} src={sceneBg} className={styles.sceneBg} autoPlay loop muted playsInline aria-hidden />}
        <div className={styles.sceneShade} aria-hidden />
        <div className={styles.avatar} ref={glowRef} style={{ ["--glow" as string]: MOOD_COLOR[mood] }}>
          {clips.hasAny ? (
            <HeroStage urls={clips.urls} active={activeClip} poster={hero.src || undefined} onOneShotEnd={() => setOneShot(null)} />
          ) : hero.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hero.src} alt="NEURO-SPIDER" className={styles.avatarPhoto} />
          ) : null}
        </div>
        </>
        )}
        <header className={styles.top}>
          <div className={styles.name}>{info?.template.persona.name}</div>
          <div className={styles.meta}>
            <span className={styles.recDot} /> {status} · {mmss} · {env?.name}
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
