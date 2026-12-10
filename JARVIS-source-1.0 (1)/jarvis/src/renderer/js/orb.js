// The J.A.R.V.I.S energy core: glowing sphere, 3D particle shell, rotating HUD rings,
// and a circular audio waveform that reacts to the microphone / voice output.
import { lerp, clamp } from './dom.js';

const STATE_COLORS = {
  idle:         { core: [95, 212, 255], ring: [70, 170, 255], glow: 0.55, speed: 1.0 },
  listening:    { core: [70, 255, 200], ring: [70, 240, 210], glow: 0.75, speed: 1.4 },
  transcribing: { core: [255, 190, 90], ring: [255, 170, 70], glow: 0.7, speed: 2.2 },
  thinking:     { core: [255, 181, 71], ring: [255, 150, 60], glow: 0.8, speed: 2.8 },
  speaking:     { core: [190, 240, 255], ring: [110, 210, 255], glow: 0.95, speed: 1.6 },
};

function fibSphere(n) {
  const pts = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    pts.push([Math.cos(th) * r, y, Math.sin(th) * r, Math.random()]);
  }
  return pts;
}

export class Orb {
  constructor(canvas, { getLevel, getWave }) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.getLevel = getLevel;    // () => 0..1
    this.getWave = getWave;      // (Uint8Array) => bool (filled with frequency data)
    this.state = 'idle';
    this.col = { ...STATE_COLORS.idle, core: [...STATE_COLORS.idle.core], ring: [...STATE_COLORS.idle.ring] };
    this.level = 0;
    this.t = 0;
    this.points = fibSphere(520);
    this.wave = new Uint8Array(128);
    this.smoothWave = new Float32Array(96);
    this.fps = 60;
    this.frameTimes = [];
    this.running = false;
    this._last = 0;
    this._resize = this.resize.bind(this);
    new ResizeObserver(this._resize).observe(canvas);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.running) this._loop(performance.now()); });
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.c.getBoundingClientRect();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.c.width = Math.round(this.w * dpr); this.c.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setState(s) { if (STATE_COLORS[s]) this.state = s; }
  setFps(f) { this.fps = f >= 60 ? 60 : 30; }

  start() { if (this.running) return; this.running = true; this._loop(performance.now()); }
  stop() { this.running = false; }

  /** Measured frames-per-second over the last second (for the performance test). */
  measuredFps() {
    const now = performance.now();
    this.frameTimes = this.frameTimes.filter((t) => now - t < 1000);
    return this.frameTimes.length;
  }

  _loop(now) {
    if (!this.running || document.hidden) return;
    requestAnimationFrame((t) => this._loop(t));
    const minDt = 1000 / this.fps - 2;
    if (now - this._last < minDt) return;
    const dt = Math.min(0.05, (now - this._last) / 1000 || 0.016);
    this._last = now;
    this.frameTimes.push(now);
    this.draw(dt);
  }

  draw(dt) {
    const ctx = this.ctx;
    const target = STATE_COLORS[this.state];
    const k = clamp(dt * 3, 0, 1);
    for (let i = 0; i < 3; i++) { this.col.core[i] = lerp(this.col.core[i], target.core[i], k); this.col.ring[i] = lerp(this.col.ring[i], target.ring[i], k); }
    this.col.glow = lerp(this.col.glow, target.glow, k);
    this.col.speed = lerp(this.col.speed, target.speed, k);
    const lvlTarget = clamp(this.getLevel ? this.getLevel() : 0, 0, 1);
    this.level = lerp(this.level, lvlTarget, lvlTarget > this.level ? 0.5 : 0.12);
    this.t += dt * this.col.speed;

    const { w, h } = this;
    const cx = w / 2; const cy = h / 2 - 10;
    const R = Math.max(40, Math.min(w, h) * 0.2);
    const [cr, cg, cb] = this.col.core.map(Math.round);
    const [rr, rg, rb] = this.col.ring.map(Math.round);
    const breathe = 1 + Math.sin(this.t * 1.3) * 0.02 + this.level * 0.12;

    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    // ---- outer glow
    let g = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 2.6);
    g.addColorStop(0, `rgba(${cr},${cg},${cb},${0.22 * this.col.glow + this.level * 0.15})`);
    g.addColorStop(0.45, `rgba(${rr},${rg},${rb},${0.07 * this.col.glow})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // ---- HUD rings (3D tilted)
    const rings = [
      { r: 1.55, tilt: 0.28, rot: this.t * 0.35, dash: [2, 10], width: 1.2, a: 0.55 },
      { r: 1.78, tilt: 0.95, rot: -this.t * 0.22, dash: [40, 18, 6, 18], width: 2, a: 0.5 },
      { r: 2.05, tilt: 0.62, rot: this.t * 0.12 + 1, dash: [120, 30], width: 1, a: 0.35 },
      { r: 2.35, tilt: 1.0, rot: -this.t * 0.06, dash: [1, 7], width: 3, a: 0.28 },
    ];
    for (const ring of rings) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ring.rot * 0.25);
      ctx.scale(1, ring.tilt);
      ctx.rotate(ring.rot);
      ctx.beginPath();
      ctx.setLineDash(ring.dash);
      ctx.lineWidth = ring.width / Math.max(0.3, ring.tilt);
      ctx.strokeStyle = `rgba(${rr},${rg},${rb},${ring.a * (0.7 + this.level * 0.6)})`;
      ctx.arc(0, 0, R * ring.r * breathe, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.setLineDash([]);

    // ---- tick dial
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-this.t * 0.05);
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const long = i % 10 === 0;
      const r0 = R * 2.62; const r1 = r0 + (long ? 10 : 4);
      ctx.strokeStyle = `rgba(${rr},${rg},${rb},${long ? 0.5 : 0.18})`;
      ctx.lineWidth = long ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();

    // ---- thinking comets
    if (this.state === 'thinking' || this.state === 'transcribing') {
      for (let i = 0; i < 3; i++) {
        const a0 = this.t * (1.6 + i * 0.4) + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.8)`;
        ctx.lineWidth = 2.5;
        ctx.arc(cx, cy, R * (1.28 + i * 0.08), a0, a0 + 0.9);
        ctx.stroke();
      }
    }

    // ---- circular waveform
    const hasWave = this.getWave && this.getWave(this.wave);
    const bars = this.smoothWave.length;
    for (let i = 0; i < bars; i++) {
      let v = 0;
      if (hasWave) {
        const idx = Math.floor((i < bars / 2 ? i : bars - i) / (bars / 2) * 64);
        v = this.wave[Math.min(127, idx + 2)] / 255;
      } else if (this.state === 'speaking') {
        v = this.level * (0.45 + 0.55 * Math.abs(Math.sin(i * 0.7 + this.t * 6)));
      }
      this.smoothWave[i] = lerp(this.smoothWave[i], v, 0.35);
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineWidth = 2;
    for (let i = 0; i < bars; i++) {
      const a = (i / bars) * Math.PI * 2 - Math.PI / 2;
      const v = this.smoothWave[i];
      const r0 = R * 1.12; const r1 = r0 + 4 + v * R * 0.55;
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${0.25 + v * 0.75})`;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();

    // ---- 3D particle shell
    const ay = this.t * 0.4; const ax = Math.sin(this.t * 0.2) * 0.4 + 0.3;
    const cyA = Math.cos(ay); const syA = Math.sin(ay); const cxA = Math.cos(ax); const sxA = Math.sin(ax);
    const shellR = R * 0.98 * breathe;
    for (const p of this.points) {
      const jitter = 1 + Math.sin(this.t * 3 + p[3] * 20) * 0.03 * (1 + this.level * 4);
      let x = p[0] * jitter; let y = p[1] * jitter; let z = p[2] * jitter;
      const x1 = x * cyA + z * syA; const z1 = -x * syA + z * cyA;
      const y2 = y * cxA - z1 * sxA; const z2 = y * sxA + z1 * cxA;
      const persp = 1 / (1.9 - z2 * 0.6);
      const px = cx + x1 * shellR * persp * 1.3; const py = cy + y2 * shellR * persp * 1.3;
      const depth = (z2 + 1) / 2;
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${0.08 + depth * 0.55})`;
      const s = 0.6 + depth * 1.5;
      ctx.fillRect(px - s / 2, py - s / 2, s, s);
    }

    // ---- core sphere
    const coreR = R * 0.62 * breathe;
    g = ctx.createRadialGradient(cx - coreR * 0.25, cy - coreR * 0.3, coreR * 0.05, cx, cy, coreR);
    g.addColorStop(0, `rgba(255,255,255,${0.85})`);
    g.addColorStop(0.25, `rgba(${cr},${cg},${cb},0.85)`);
    g.addColorStop(0.7, `rgba(${Math.round(rr * 0.4)},${Math.round(rg * 0.5)},${Math.round(rb * 0.8)},0.35)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, Math.PI * 2); ctx.fill();

    // plasma swirls inside the core
    for (let i = 0; i < 5; i++) {
      const a = this.t * (0.8 + i * 0.25) + i * 1.3;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${0.12 + this.level * 0.3})`;
      ctx.lineWidth = 1.5;
      ctx.ellipse(cx, cy, coreR * (0.5 + i * 0.09), coreR * (0.18 + i * 0.05), a, 0, Math.PI * 2);
      ctx.stroke();
    }
    // bright centre
    g = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 0.35);
    g.addColorStop(0, `rgba(255,255,255,${0.75 + this.level * 0.25})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, coreR * 0.35, 0, Math.PI * 2); ctx.fill();

    ctx.globalCompositeOperation = 'source-over';
  }
}
