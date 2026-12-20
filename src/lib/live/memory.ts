/**
 * Optional "memory": records the child's voice and the hero's voice into one audio file.
 * It only exists in this browser tab's memory until the parent saves it; nothing is
 * uploaded or stored on any server.
 */
import type { AudioPlayer } from "./audio-player";

export class MemoryRecorder {
  private rec: MediaRecorder;
  private chunks: Blob[] = [];
  private mime: string;

  constructor(player: AudioPlayer, mic: MediaStream) {
    const dest = player.ctx.createMediaStreamDestination();
    player.analyser.connect(dest);
    player.ctx.createMediaStreamSource(mic).connect(dest);
    this.mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    this.rec = new MediaRecorder(dest.stream, this.mime ? { mimeType: this.mime } : undefined);
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(1000);
  }

  stop(): Promise<{ blob: Blob; ext: string }> {
    return new Promise((resolve) => {
      const done = () =>
        resolve({
          blob: new Blob(this.chunks, { type: this.mime || "audio/webm" }),
          ext: this.mime.includes("mp4") ? "m4a" : "webm",
        });
      if (this.rec.state === "inactive") return done();
      this.rec.onstop = done;
      this.rec.stop();
    });
  }
}
