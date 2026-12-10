'use strict';
// Performance benchmarks of the core paths. Usage: npm run bench
const fs = require('node:fs');
const path = require('node:path');
const MD = require('../../src/shared/markdown');
const Calc = require('../../src/shared/calc');
const { SpeechChunker } = require('../../src/shared/speech-chunker');
const { sseEvents } = require('../../src/main/providers/stream');
const { createNetGuard } = require('../../src/main/net-guard');
const { exportContent } = require('../../src/main/exporters');

const time = async (fn, n = 1) => { const t0 = process.hrtime.bigint(); for (let i = 0; i < n; i++) await fn(); return Number(process.hrtime.bigint() - t0) / 1e6 / n; };

(async () => {
  const answer = ('## כותרת משנה\n\nזו פסקה ארוכה עם **הדגשה**, `קוד` וקישור https://example.com/page. ' .repeat(6) +
    '\n\n| עמודה א | עמודה ב | עמודה ג |\n|---|---|---|\n' + '| תא | 123 | 4.5 |\n'.repeat(15) + '\n- פריט\n- פריט נוסף\n\n').repeat(12);
  const r = {};
  r.answerChars = answer.length;
  r.markdownParseMs = +(await time(() => MD.parse(answer), 50)).toFixed(2);

  // streaming re-render cost: re-parse the growing answer ~14 times per second (what the UI does)
  r.streamingReparse_msPerFrame_atFullLength = r.markdownParseMs;

  r.speechChunker_msPerAnswer = +(await time(() => { const c = new SpeechChunker(); for (let i = 0; i < answer.length; i += 20) c.feed(answer.slice(i, i + 20)); c.flush(); }, 20)).toFixed(2);

  const ev = 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"שלום עולם"}}\n\n';
  const big = ev.repeat(20000);
  const enc = new TextEncoder().encode(big);
  r.sseMB = +(enc.length / 1048576).toFixed(2);
  r.sseParseMs = +(await time(async () => {
    const stream = new ReadableStream({ start(c) { for (let i = 0; i < enc.length; i += 4096) c.enqueue(enc.slice(i, i + 4096)); c.close(); } });
    let n = 0; for await (const e of sseEvents(stream)) { JSON.parse(e.data); n++; }
  }, 3)).toFixed(1);

  r.calc_usPerExpression = +((await time(() => { for (let i = 0; i < 10000; i++) Calc.evaluate('(12+3)*sqrt(16)-2^3+sin(30)', { degrees: true }); })) / 10).toFixed(2);
  const g = createNetGuard();
  r.netGuard_usPerCheck = +((await time(() => { for (let i = 0; i < 100000; i++) { try { g.check(i % 2 ? 'https://api.openai.com/v1/responses' : 'https://evil.example/'); } catch { /* */ } } })) / 100).toFixed(2);

  r.exportDocxMs = +(await time(() => exportContent({ format: 'docx', markdown: answer, title: 'bench', lang: 'he' }), 3)).toFixed(1);
  r.exportXlsxMs = +(await time(() => exportContent({ format: 'xlsx', markdown: answer, title: 'bench', lang: 'he' }), 3)).toFixed(1);
  r.exportPptxMs = +(await time(() => exportContent({ format: 'pptx', markdown: '```slides\n' + JSON.stringify({ title: 'x', slides: Array.from({ length: 20 }, (_, i) => ({ title: 'שקף ' + i, bullets: ['א', 'ב', 'ג'] })) }) + '\n```', title: 'b', lang: 'he' }), 3)).toFixed(1);

  const ui = path.resolve(__dirname, '../../test-output/ui/ui-report.json');
  if (fs.existsSync(ui)) { const u = JSON.parse(fs.readFileSync(ui, 'utf8')); r.ui_fps_headlessSoftwareRendering = u.fps; r.ui_orbDrawMsPerFrame = u.orbDrawMs; }
  const mem = process.memoryUsage();
  r.heapUsedMB = +(mem.heapUsed / 1048576).toFixed(1);

  const out = path.resolve(__dirname, '../../test-output/bench.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(r, null, 2));
  console.log(JSON.stringify(r, null, 2));
})();
