// Voice output. Two engines:
//  - local: Windows voices through the built-in speech engine (nothing leaves the computer)
//  - openai: a deep natural cloud voice (sends the sentence text to OpenAI – disclosed in Settings)
// Speech starts sentence-by-sentence while the answer is still streaming, and can be interrupted.

const MALE_EN = /(david|mark|george|ryan|guy|james|brian|christopher|eric|roger|steffan|thomas|william|liam|daniel)/i;

export class Speaker {
  constructor() {
    this.settings = {};
    this.queue = [];
    this.busy = false;
    this.gen = 0;
    this.level = 0;
    this.pulse = 0;
    this.ctx = null;
    this.analyser = null;
    this.source = null;
    this.onIdle = null;
    this.onSentence = null;
    this.prefetch = new Map();
    this.voices = [];
    const load = () => { this.voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; };
    load();
    if (window.speechSynthesis) speechSynthesis.addEventListener('voiceschanged', load);
  }

  configure(s) { this.settings = s; }
  get speaking() { return this.busy || this.queue.length > 0; }

  listVoices() { return this.voices.map((v) => ({ name: v.name, lang: v.lang, local: v.localService })); }

  pickVoice(lang) {
    const wanted = lang === 'he' ? this.settings.ttsVoiceHe : this.settings.ttsVoiceEn;
    if (wanted) { const v = this.voices.find((x) => x.name === wanted); if (v) return v; }
    const cands = this.voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(lang));
    if (lang === 'he') return cands.find((v) => /asaf/i.test(v.name)) || cands[0] || null;
    return cands.find((v) => /en-gb/i.test(v.lang) && MALE_EN.test(v.name)) || cands.find((v) => MALE_EN.test(v.name)) || cands[0] || null;
  }

  hasVoiceFor(lang) { return !!this.pickVoice(lang); }

  enqueue(text) {
    const t = String(text || '').trim();
    if (!t || this.settings.ttsEngine === 'off') return;
    this.queue.push(t);
    if (this.settings.ttsEngine === 'openai') this._prefetch(t);
    if (!this.busy) this._next();
  }

  cancel() {
    this.gen++;
    this.queue = [];
    this.prefetch.clear();
    if (window.speechSynthesis) speechSynthesis.cancel();
    try { this.source && this.source.stop(); } catch { /* */ }
    this.source = null;
    const was = this.busy;
    this.busy = false;
    this.level = 0;
    if (was && this.onIdle) this.onIdle();
  }

  getLevel() {
    if (this.analyser && this.source) {
      const a = new Uint8Array(this.analyser.fftSize);
      this.analyser.getByteTimeDomainData(a);
      let s = 0; for (const v of a) { const d = (v - 128) / 128; s += d * d; }
      return Math.min(1, Math.sqrt(s / a.length) * 4);
    }
    this.pulse *= 0.9;
    return this.busy ? Math.max(0.18, this.pulse) : 0;
  }

  getWave(out) {
    if (!this.analyser || !this.source) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }

  _done(gen) {
    if (gen !== this.gen) return;
    this.busy = false;
    if (this.queue.length) this._next();
    else if (this.onIdle) this.onIdle();
  }

  _next() {
    const text = this.queue.shift();
    if (!text) { this.busy = false; return; }
    this.busy = true;
    const gen = this.gen;
    if (this.onSentence) this.onSentence(text);
    if (this.settings.ttsEngine === 'openai') this._speakCloud(text, gen);
    else this._speakLocal(text, gen);
  }

  _speakLocal(text, gen) {
    if (!window.speechSynthesis) return this._done(gen);
    const lang = /[֐-׿]/.test(text) ? 'he' : 'en';
    const u = new SpeechSynthesisUtterance(text);
    const v = this.pickVoice(lang);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lang === 'he' ? 'he-IL' : 'en-GB';
    u.rate = Number(this.settings.ttsRate) || 1;
    u.pitch = Number.isFinite(Number(this.settings.ttsPitch)) ? Number(this.settings.ttsPitch) : 0.8;
    u.onboundary = () => { this.pulse = 0.55 + Math.random() * 0.4; };
    u.onend = () => this._done(gen);
    u.onerror = () => this._done(gen);
    speechSynthesis.speak(u);
  }

  _prefetch(text) {
    if (!this.prefetch.has(text)) this.prefetch.set(text, window.jarvis.speak(text));
  }

  async _speakCloud(text, gen) {
    try {
      this._prefetch(text);
      const res = await this.prefetch.get(text);
      this.prefetch.delete(text);
      if (gen !== this.gen) return;
      if (!res || !res.ok) throw new Error((res && res.message) || 'tts failed');
      if (this.queue[0]) this._prefetch(this.queue[0]);
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.connect(this.ctx.destination);
      }
      const bytes = res.audio;
      const buf = await this.ctx.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      if (gen !== this.gen) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.analyser);
      src.onended = () => { if (this.source === src) this.source = null; this._done(gen); };
      this.source = src;
      src.start();
    } catch (e) {
      if (gen !== this.gen) return;
      if (this.onError) this.onError(e);
      this._speakLocal(text, gen); // fall back to the local voice
    }
  }
}
