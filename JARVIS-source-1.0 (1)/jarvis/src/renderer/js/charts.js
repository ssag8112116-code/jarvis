// Local chart renderer (bar / line / pie) on canvas – no external libraries, no network.
const PALETTE = ['#5fd4ff', '#ffb547', '#46ffc8', '#ff6b8b', '#a98bff', '#ffe066', '#4d9dff', '#ff9f43'];

function fmt(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(0) + 'K';
  return String(Math.round(n * 100) / 100);
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

export function drawChart(canvas, spec) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth || 400; const H = canvas.clientHeight || 260;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.font = '12px Bahnschrift, "Segoe UI", sans-serif';
  ctx.textBaseline = 'middle';
  const text = '#a9c6e4'; const grid = 'rgba(95,212,255,0.12)';

  let top = 8;
  if (spec.title) { ctx.fillStyle = '#d8ecff'; ctx.font = '600 13px Bahnschrift, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(spec.title, W / 2, 12); top = 28; ctx.font = '12px Bahnschrift, "Segoe UI", sans-serif'; }

  // legend
  if (spec.type !== 'pie' && spec.series.length > 1) {
    let x = 10;
    ctx.textAlign = 'left';
    for (let i = 0; i < spec.series.length; i++) {
      ctx.fillStyle = PALETTE[i % PALETTE.length]; ctx.fillRect(x, top + 2, 10, 10);
      ctx.fillStyle = text; ctx.fillText(spec.series[i].name, x + 14, top + 7);
      x += ctx.measureText(spec.series[i].name).width + 32;
    }
    top += 20;
  }

  if (spec.type === 'pie') {
    const vals = spec.series[0].values; const total = vals.reduce((a, b) => a + b, 0) || 1;
    const r = Math.min(W * 0.32, (H - top) / 2 - 10); const cx = W * 0.36; const cy = top + (H - top) / 2;
    let a = -Math.PI / 2;
    vals.forEach((v, i) => {
      const da = (v / total) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a, a + da); ctx.closePath();
      ctx.fillStyle = PALETTE[i % PALETTE.length]; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#020812'; ctx.lineWidth = 2; ctx.stroke();
      a += da;
    });
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2); ctx.fillStyle = '#020812'; ctx.fill();
    ctx.textAlign = 'left';
    const lx = W * 0.68; let ly = top + 10;
    spec.labels.forEach((l, i) => {
      if (ly > H - 8) return;
      ctx.fillStyle = PALETTE[i % PALETTE.length]; ctx.fillRect(lx, ly - 5, 10, 10);
      ctx.fillStyle = text; ctx.fillText(`${l}  ${Math.round((vals[i] / total) * 1000) / 10}%`, lx + 16, ly);
      ly += 18;
    });
    return;
  }

  const all = spec.series.flatMap((s) => s.values);
  const minV = Math.min(0, ...all); const maxV = niceMax(Math.max(...all, 0));
  const L = 48; const R = 10; const B = 34; const T = top + 6;
  const ph = H - T - B; const pw = W - L - R;
  const y = (v) => T + ph - ((v - minV) / (maxV - minV || 1)) * ph;

  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const v = minV + ((maxV - minV) * i) / 4; const yy = y(v);
    ctx.strokeStyle = grid; ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(W - R, yy); ctx.stroke();
    ctx.fillStyle = text; ctx.fillText(fmt(v) + (spec.unit ? spec.unit : ''), L - 6, yy);
  }
  const n = spec.labels.length; const step = pw / n;
  ctx.textAlign = 'center';
  const every = Math.ceil(n / Math.max(1, Math.floor(pw / 60)));
  spec.labels.forEach((l, i) => {
    if (i % every) return;
    const s = l.length > 12 ? l.slice(0, 11) + '…' : l;
    ctx.fillStyle = text; ctx.fillText(s, L + step * i + step / 2, H - B + 14);
  });

  if (spec.type === 'bar') {
    const k = spec.series.length; const bw = Math.max(2, (step * 0.72) / k);
    spec.series.forEach((s, si) => {
      s.values.forEach((v, i) => {
        const x = L + step * i + step * 0.14 + si * bw; const y0 = y(0); const y1 = y(v);
        const grad = ctx.createLinearGradient(0, y1, 0, y0);
        const c = PALETTE[si % PALETTE.length];
        grad.addColorStop(0, c); grad.addColorStop(1, c + '33');
        ctx.fillStyle = grad; ctx.fillRect(x, Math.min(y0, y1), bw - 2, Math.abs(y0 - y1));
      });
    });
  } else {
    spec.series.forEach((s, si) => {
      const c = PALETTE[si % PALETTE.length];
      ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.shadowColor = c; ctx.shadowBlur = 6;
      ctx.beginPath();
      s.values.forEach((v, i) => { const x = L + step * i + step / 2; if (i) ctx.lineTo(x, y(v)); else ctx.moveTo(x, y(v)); });
      ctx.stroke(); ctx.shadowBlur = 0;
      ctx.fillStyle = c;
      s.values.forEach((v, i) => { ctx.beginPath(); ctx.arc(L + step * i + step / 2, y(v), 2.5, 0, Math.PI * 2); ctx.fill(); });
    });
  }
}
