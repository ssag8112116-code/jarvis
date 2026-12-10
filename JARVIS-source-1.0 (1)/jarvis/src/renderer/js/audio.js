// Microphone capture with simple voice-activity detection.
// The microphone is OFF unless the user turns it on. Audio stays in memory and is
// discarded after it is transcribed. Nothing is recorded to disk.
const SAMPLE_RATE = 16000;

export class Mic {
  constructor() {
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
    this.node = null;
    this.chunks = [];
    this.active = false;
    this.level = 0;
  }

  /**
   * Starts listening. Resolves with Float32Array of the utterance, or null if no speech.
   * opts: { silenceMs, maxMs, noSpeechMs, onLevel }
   */
  async listen(opts = {}) {
    if (this.active) throw new Error('already listening');
    const silenceMs = opts.silenceMs || 1300;
    const maxMs = opts.maxMs || 30000;
    const noSpeechMs = opts.noSpeechMs || 9000;
    await window.jarvis.armMic(true);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    } catch (e) {
      await window.jarvis.armMic(false);
      throw e;
    }
    this.active = true;
    this.chunks = [];
    let src;
    try {
      this.ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
      src = this.ctx.createMediaStreamSource(this.stream);
    } catch {
      // Some audio drivers refuse a 16 kHz context – capture at the native rate and resample later.
      try { this.ctx && this.ctx.close(); } catch { /* */ }
      this.ctx = new AudioContext();
      src = this.ctx.createMediaStreamSource(this.stream);
    }
    this.rate = this.ctx.sampleRate;
    await this.ctx.audioWorklet.addModule('js/recorder-worklet.js');
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.6;
    this.node = new AudioWorkletNode(this.ctx, 'jarvis-recorder');
    src.connect(this.analyser);
    src.connect(this.node);

    return new Promise((resolve) => {
      const started = performance.now();
      let speechAt = 0; let lastVoice = 0; let floor = 0.006; let calib = 0; let aboveSince = 0;
      this._finish = (keep) => {
        let samples = keep && speechAt ? window.JarvisWav.concatFloat32(this.chunks) : null;
        if (samples && this.rate !== SAMPLE_RATE) samples = resample(samples, this.rate, SAMPLE_RATE);
        this._teardown();
        resolve(samples);
      };
      this.node.port.onmessage = (ev) => {
        if (!this.active) return;
        const buf = ev.data;
        this.chunks.push(buf);
        let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        this.level = Math.min(1, rms * 9);
        const now = performance.now();
        if (calib < 4) { floor = (floor * calib + rms) / (calib + 1); calib++; }  // ~0.5 s noise calibration
        const thr = Math.max(0.012, floor * 2.8);
        if (rms > thr) {
          if (!aboveSince) aboveSince = now;
          if (!speechAt && now - aboveSince > 120) speechAt = now;
          lastVoice = now;
        } else {
          aboveSince = 0;
          if (!speechAt) floor = floor * 0.97 + rms * 0.03;
        }
        const keepChunks = Math.ceil((this.rate * 1.5) / buf.length);
        if (!speechAt && this.chunks.length > keepChunks) this.chunks.splice(0, this.chunks.length - keepChunks); // ~1.5 s pre-roll only
        if (speechAt && now - lastVoice > silenceMs) return this._finish(true);
        if (!speechAt && now - started > noSpeechMs) return this._finish(false);
        if (now - started > maxMs) return this._finish(true);
      };
    });
  }

  /** Stop now. keep=true → return what was said so far. */
  stop(keep = true) { if (this.active && this._finish) this._finish(keep); }

  _teardown() {
    this.active = false;
    this.level = 0;
    try { this.node && (this.node.port.onmessage = null); } catch { /* */ }
    try { this.stream && this.stream.getTracks().forEach((t) => t.stop()); } catch { /* */ }
    try { this.ctx && this.ctx.close(); } catch { /* */ }
    this.stream = null; this.ctx = null; this.analyser = null; this.node = null; this.chunks = [];
    window.jarvis.armMic(false);
  }

  getWave(out) {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }
}

export function resample(input, from, to) {
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio); const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let s = 0; for (let j = start; j < end; j++) s += input[j];
    out[i] = end > start ? s / (end - start) : input[start] || 0;
  }
  return out;
}

export function toWavBytes(samples) {
  return new Uint8Array(window.JarvisWav.encodeWav(samples, SAMPLE_RATE));
}

// Short beeps for alarms – generated, no audio files.
export function beep(pattern = [880, 0, 880, 0, 1175], dur = 0.16) {
  const ctx = new AudioContext();
  let t = ctx.currentTime + 0.02;
  for (const f of pattern) {
    if (f) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
    }
    t += dur + 0.05;
  }
  setTimeout(() => ctx.close(), (t - ctx.currentTime + 0.3) * 1000);
}
