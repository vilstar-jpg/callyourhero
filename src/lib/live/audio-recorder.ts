/**
 * Microphone -> 16 kHz PCM16 chunks for the Gemini Live API.
 * Adapted from google-gemini/live-api-web-console (Apache-2.0), see NOTICE.
 */
import { bytesToBase64 } from "./pcm";
import { rmsLevel } from "@/lib/avatar/signal";

// Runs in the audio thread. Sends ~100 ms chunks of PCM16.
const WORKLET = `
class PcmCapture extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(1600); this.i = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let k = 0; k < ch.length; k++) {
      const s = Math.max(-1, Math.min(1, ch[k]));
      this.buf[this.i++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.i === this.buf.length) {
        this.port.postMessage(this.buf.slice().buffer, []);
        this.i = 0;
      }
    }
    return true;
  }
}
registerProcessor('pcm-capture', PcmCapture);
`;

export class AudioRecorder {
  private ctx?: AudioContext;
  private node?: AudioWorkletNode;
  private source?: MediaStreamAudioSourceNode;
  /** Level meter only: reads the live mic loudness, never stores audio. */
  private analyser?: AnalyserNode;
  private levelBuf?: Uint8Array<ArrayBuffer>;
  muted = false;

  constructor(private onChunk: (base64Pcm: string) => void) {}

  async start(stream: MediaStream) {
    this.ctx = new AudioContext({ sampleRate: 16000 });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    await this.ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    this.node = new AudioWorkletNode(this.ctx, "pcm-capture");
    this.node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
      if (!this.muted) this.onChunk(bytesToBase64(new Uint8Array(e.data)));
    };
    this.source = this.ctx.createMediaStreamSource(stream);
    this.source.connect(this.node);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0;
    this.levelBuf = new Uint8Array(this.analyser.fftSize);
    this.source.connect(this.analyser);
  }

  /** 0..1 loudness of the child's microphone right now (0 when muted). */
  level(): number {
    if (this.muted || !this.analyser || !this.levelBuf) return 0;
    this.analyser.getByteTimeDomainData(this.levelBuf);
    return rmsLevel(this.levelBuf);
  }

  stop() {
    this.source?.disconnect();
    this.analyser?.disconnect();
    this.node?.disconnect();
    this.ctx?.close().catch(() => {});
  }
}
