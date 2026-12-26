/** Saves the 3D view as a video file, in the first format that the browser supports. */
const FORMATS = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
export const pickFormat = (ok: (t: string) => boolean) => FORMATS.find(ok) ?? null;

class Recorder {
  canvas: HTMLCanvasElement | null = null;
  private rec: MediaRecorder | null = null; private chunks: Blob[] = [];
  get supported() { return typeof MediaRecorder !== 'undefined' && !!this.canvas && 'captureStream' in this.canvas && !!pickFormat((t) => MediaRecorder.isTypeSupported(t)); }
  start(): boolean {
    if (!this.supported || !this.canvas || this.rec) return false;
    const type = pickFormat((t) => MediaRecorder.isTypeSupported(t))!;
    this.chunks = [];
    this.rec = new MediaRecorder(this.canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 12_000_000 });
    this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    this.rec.start(500); return true;
  }
  /** Stops and downloads the file. */
  stop(): Promise<number> {
    return new Promise((done) => {
      const r = this.rec; if (!r) return done(0);
      r.onstop = () => {
        const blob = new Blob(this.chunks, { type: r.mimeType }), a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = `ball-mill-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.${r.mimeType.includes('mp4') ? 'mp4' : 'webm'}`;
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); this.rec = null; done(blob.size);
      };
      r.stop(); r.stream.getTracks().forEach((t) => t.stop());
    });
  }
}
export const recorder = new Recorder();
