'use strict';
// Unit tests for the shared core: markdown, special blocks, calculator, speech chunker, WAV, i18n.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const MD = require('../../src/shared/markdown');
const Calc = require('../../src/shared/calc');
const { SpeechChunker } = require('../../src/shared/speech-chunker');
const { encodeWav, concatFloat32 } = require('../../src/shared/wav');
const I18N = require('../../src/shared/i18n');

const ROOT = path.resolve(__dirname, '../..');

test('markdown: headings, lists, tables, code, links', () => {
  const md = '# כותרת\n\nפסקה עם **מודגש** ו-*נטוי* ו-`קוד`.\n\n- אחד\n- שניים\n  - תת\n\n1. a\n2. b\n\n| שם | גיל |\n|---|---|\n| דנה | 7 |\n| יוסי | 9 |\n\n```js\nconst x = 1;\n```\n\n[קישור](https://example.com) and https://ynet.co.il/x.';
  const b = MD.parse(md);
  assert.deepEqual(b.map((x) => x.t), ['heading', 'paragraph', 'list', 'list', 'table', 'codeblock', 'paragraph']);
  assert.equal(b[0].level, 1);
  assert.ok(b[1].c.some((n) => n.t === 'strong') && b[1].c.some((n) => n.t === 'em') && b[1].c.some((n) => n.t === 'code'));
  assert.equal(b[2].items[2].level, 1);
  assert.equal(b[3].ordered, true);
  assert.deepEqual(MD.tables(b)[0], { header: ['שם', 'גיל'], rows: [['דנה', '7'], ['יוסי', '9']] });
  assert.equal(b[5].lang, 'js');
  const links = b[6].c.filter((n) => n.t === 'link').map((n) => n.href);
  assert.deepEqual(links, ['https://example.com', 'https://ynet.co.il/x']);
});

test('markdown: raw HTML and unsafe links are kept as plain text, never markup', () => {
  const b = MD.parse('<script>alert(1)</script> <img src=x onerror=alert(1)> [x](javascript:alert(1)) [y](file:///C:/Users)');
  const flat = JSON.stringify(b);
  assert.ok(!b[0].c.some((n) => n.t === 'link'));
  assert.ok(flat.includes('<script>alert(1)</script>'));          // present only as text
  const html = MD.toHtmlDocument(b, { title: '<b>t</b>' });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!/href="javascript/i.test(html) && !/href="file/i.test(html));
});

test('markdown: snake_case is not italic, nested emphasis works', () => {
  const b = MD.parse('my_var_name and **bold *it* text**');
  assert.ok(!b[0].c.some((n) => n.t === 'em'));
  const strong = b[0].c.find((n) => n.t === 'strong');
  assert.ok(strong.c.some((n) => n.t === 'em'));
});

test('special blocks: chart / slides / action are validated strictly', () => {
  const ok = MD.parse('```chart\n{"type":"bar","title":"T","labels":["a","b"],"series":[{"name":"s","values":[1,"2"]}]}\n```');
  assert.equal(ok[0].t, 'chart');
  assert.deepEqual(ok[0].spec.series[0].values, [1, 2]);
  const bad = MD.parse('```chart\n{"type":"bar","labels":["a","b"],"series":[{"name":"s","values":[1]}]}\n```');
  assert.equal(bad[0].t, 'codeblock');
  const sl = MD.parse('```slides\n{"title":"מצגת","slides":[{"title":"א","bullets":["1","2"]},{"title":""}]}\n```');
  assert.equal(sl[0].t, 'slides');
  assert.equal(sl[0].spec.slides.length, 1);
  assert.deepEqual(MD.validateAction({ type: 'timer', seconds: 300, label: 'פסטה' }), { type: 'timer', seconds: 300, label: 'פסטה' });
  assert.equal(MD.validateAction({ type: 'timer', seconds: 999999 }), null);
  assert.equal(MD.validateAction({ type: 'shell', cmd: 'rm -rf /' }), null);
  assert.deepEqual(MD.validateAction({ type: 'alarm', time: '7:05' }), { type: 'alarm', time: '07:05', label: '' });
  assert.equal(MD.validateAction({ type: 'alarm', time: '25:00' }), null);
  assert.equal(MD.parse('```jarvis-action\n{"type":"exec"}\n```')[0].t, 'action-invalid');
});

test('markdown: speech text skips code, tables and URLs', () => {
  const s = MD.toSpeechText(MD.parse('שלום רב.\n\n```\ncode\n```\n\n| a | b |\n|--|--|\n| 1 | 2 |\n\nראה https://x.com עכשיו.'));
  assert.equal(s, 'שלום רב. ראה עכשיו.');
});

test('markdown: huge input is capped and parses fast', () => {
  const big = ('## כותרת\n' + 'מילה '.repeat(200) + '\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n').repeat(400);
  const t0 = performance.now();
  const b = MD.parse(big);
  const ms = performance.now() - t0;
  assert.ok(b.length > 100);
  assert.ok(ms < 1500, `parse took ${ms}ms`);
});

test('calculator: arithmetic, precedence, functions, percent, factorial, errors', () => {
  const e = (s, o) => Calc.evaluate(s, o);
  assert.equal(e('2+3*4'), 14);
  assert.equal(e('(2+3)*4'), 20);
  assert.equal(e('2^3^2'), 512);
  assert.equal(e('-2^2'), -4);
  assert.equal(e('10 mod 3'), 1);
  assert.equal(e('200*10%'), 20);
  assert.equal(e('5!'), 120);
  assert.equal(e('sqrt(16)+abs(-3)'), 7);
  assert.equal(e('2pi'), 2 * Math.PI);
  assert.equal(e('3(4+1)'), 15);
  assert.ok(Math.abs(e('sin(30)', { degrees: true }) - 0.5) < 1e-12);
  assert.equal(e('max(1,7,3)'), 7);
  assert.equal(e('12×3÷4'), 9);
  assert.equal(Calc.format(e('0.1+0.2')), '0.3');
  for (const bad of ['1/0', '2+', 'sqrt(-1)', '(1', 'foo(2)', 'alert(1)', 'process.exit()', '171!', '1;2']) {
    assert.throws(() => e(bad), Calc.CalcError, bad);
  }
});

test('speech chunker: speaks sentences while streaming, skips code fences and tables', () => {
  const c = new SpeechChunker();
  const out = [];
  const stream = 'שלום אדוני, הנה התשובה המבוקשת. זה החלק השני של התשובה!\n```python\nprint("x")\n```\n| a | b |\n|---|---|\nמשפט אחרון עם [קישור](https://a.b) בסוף';
  for (let i = 0; i < stream.length; i += 7) out.push(...c.feed(stream.slice(i, i + 7)));
  out.push(...c.flush());
  const all = out.join(' | ');
  assert.ok(out.length >= 3, all);
  assert.ok(!all.includes('print'), all);
  assert.ok(!all.includes('|---'), all);
  assert.ok(!all.includes('https'), all);
  assert.ok(all.includes('קישור'), all);
  assert.ok(out[0].startsWith('שלום אדוני'), all);
});

test('speech chunker: does not split decimals', () => {
  const c = new SpeechChunker({ minLen: 5 });
  const out = [...c.feed('The value is 3.5 percent today. Next one'), ...c.flush()];
  assert.equal(out[0], 'The value is 3.5 percent today.');
});

test('WAV encoder: valid RIFF header and length', () => {
  const s = concatFloat32([new Float32Array([0, 0.5, -0.5]), new Float32Array([1, -1])]);
  const buf = new Uint8Array(encodeWav(s, 16000));
  const dv = new DataView(buf.buffer);
  assert.equal(String.fromCharCode(...buf.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...buf.slice(8, 12)), 'WAVE');
  assert.equal(dv.getUint32(24, true), 16000);
  assert.equal(dv.getUint32(40, true), 10);
  assert.equal(buf.length, 54);
  assert.equal(dv.getInt16(44 + 6, true), 32767);
  assert.equal(dv.getInt16(44 + 8, true), -32768);
});

test('i18n: Hebrew and English have the same keys, and every key used in the UI exists', () => {
  const he = Object.keys(I18N.DICTS.he).sort();
  const en = Object.keys(I18N.DICTS.en).sort();
  assert.deepEqual(he, en);
  const html = fs.readFileSync(path.join(ROOT, 'src/renderer/index.html'), 'utf8');
  const used = new Set();
  for (const m of html.matchAll(/data-i18n(?:-ph|-title)?="([^"]+)"/g)) used.add(m[1]);
  const jsDir = path.join(ROOT, 'src/renderer/js');
  for (const f of fs.readdirSync(jsDir)) {
    const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
    for (const m of src.matchAll(/\bt\('([a-zA-Z][\w.-]*)'\s*[,)]/g)) used.add(m[1]);
  }
  const dynamic = ['state.idle', 'state.listening', 'state.transcribing', 'state.thinking', 'state.speaking',
    'mode.chat', 'mode.translate', 'mode.research', 'mode.news', 'mode.os.windows-sandbox', 'mode.os.isolated-user', 'mode.os.standard',
    'disc.anthropic', 'disc.openai', 'disc.gemini', 'disc.ollama', 'notice.search-unavailable',
    'tools.kindTimer', 'tools.kindAlarm', 'tools.kindReminder',
    'err.NO_KEY', 'err.AUTH', 'err.RATE_LIMIT', 'err.NOT_FOUND', 'err.BAD_REQUEST', 'err.SERVER', 'err.NO_MODEL', 'err.ABORT', 'err.STT_OFF',
    'st.file-guard', 'st.net-guard', 'st.offline-switch', 'st.ui', 'st.keys-encrypted-by-os', 'st.os-mode', 'st.no-admin-rights', 'st.os-probe',
    'wx.clear', 'wx.partly', 'wx.cloudy', 'wx.fog', 'wx.drizzle', 'wx.rain', 'wx.snow', 'wx.storm'];
  for (const k of dynamic) used.add(k);
  const missing = [...used].filter((k) => !(k in I18N.DICTS.he));
  assert.deepEqual(missing, []);
  assert.equal(I18N.t('he', 'set.modelsFound', { n: 3 }), 'נמצאו 3 מודלים');
});
