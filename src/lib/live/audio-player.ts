/**
 * Gapless playback of 24 kHz PCM16 chunks from the Gemini Live API, with an
 * analyser for the "speaking" glow and instant stop when the user interrupts.
 * Adapted from google-gemini/live-api-web-console (Apache-2.0), see NOTICE.
 */
import { base64ToInt16 } from "./pcm";

export class AudioPlayer {
  readonly ctx: AudioContext;
  readonly analyser: AnalyserNode;
  private nextAt = 0;
  private sources = new Set<AudioBufferSourceNode>();

  constructor(sampleRate = 24000) {
    this.ctx = new AudioContext({ sampleRate });
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.connect(this.ctx.destination);
  }

  get speaking() {
    return this.sources.size > 0;
  }

  play(base64Pcm: string) {
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    const pcm = base64ToInt16(base64Pcm);
    const buf = this.ctx.createBuffer(1, pcm.length, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.analyser);
    const at = Math.max(this.ctx.currentTime + 0.03, this.nextAt);
    src.start(at);
    this.nextAt = at + buf.duration;
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
  }

  /** Called when the user talks over the assistant. */
  interrupt() {
    for (const s of this.sources) {
      try { s.stop(); } catch {}
    }
    this.sources.clear();
    this.nextAt = 0;
  }

  /** 0..1 loudness of what is playing right now. */
  level(): number {
    const data = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const v of data) {
      const x = (v - 128) / 128;
      sum += x * x;
    }
    return Math.min(1, Math.sqrt(sum / data.length) * 4);
  }

  close() {
    this.interrupt();
    this.ctx.close().catch(() => {});
  }
}
