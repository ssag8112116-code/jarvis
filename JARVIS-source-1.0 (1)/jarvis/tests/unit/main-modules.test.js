'use strict';
// Unit tests for main-process modules: network guard, workspace, settings, key vault, providers, persona, self-test.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createNetGuard, NetBlockedError } = require('../../src/main/net-guard');
const { Workspace, sanitizeFileName } = require('../../src/main/workspace');
const { SettingsStore, sanitize, DEFAULTS } = require('../../src/main/settings');
const { KeyVault } = require('../../src/main/keyvault');
const { runChat, listModels, trimHistory } = require('../../src/main/providers');
const { buildSystemPrompt } = require('../../src/main/persona');
const { runSelfTest, detectMode } = require('../../src/main/selftest');
const voice = require('../../src/main/voice');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-test-'));

function streamOf(text, chunk = 13) {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) { for (let i = 0; i < text.length; i += chunk) c.enqueue(enc.encode(text.slice(i, i + chunk))); c.close(); },
  });
}
function mockFetch(handler) {
  const calls = [];
  const fn = async (url, init) => { calls.push({ url, init }); return handler(url, init, calls.length); };
  fn.calls = calls;
  return fn;
}
const sse = (events) => events.map((e) => (e.event ? `event: ${e.event}\n` : '') + `data: ${typeof e.data === 'string' ? e.data : JSON.stringify(e.data)}\n\n`).join('');

// ---------------------------------------------------------------- network guard
test('net guard: allowlist, https, ports, credentials, look-alike hosts, offline', () => {
  const g = createNetGuard({ fetchImpl: async () => new Response('ok') });
  for (const ok of ['https://api.anthropic.com/v1/messages', 'https://api.openai.com/v1/responses', 'https://generativelanguage.googleapis.com/v1beta/models', 'https://api.open-meteo.com/v1/forecast', 'http://127.0.0.1:11434/api/chat', 'http://localhost:8080/inference']) {
    assert.doesNotThrow(() => g.check(ok), ok);
  }
  const bad = ['https://example.com', 'https://api.openai.com.evil.com/x', 'https://evil.com/api.openai.com', 'http://api.openai.com/v1', 'https://api.openai.com:444/', 'https://user:pass@api.openai.com/',
    'ftp://api.openai.com/', 'file:///C:/Users/me', 'https://API.OPENAI.COM.attacker.net', 'https://xn--pi-openai-com.evil/', 'https://192.168.1.5:11434/', 'not a url', 'https://169.254.169.254/latest/meta-data'];
  for (const b of bad) assert.throws(() => g.check(b), NetBlockedError, b);
  g.setOffline(true);
  assert.throws(() => g.check('https://api.anthropic.com/v1/messages'), (e) => e.reason === 'offline');
  assert.doesNotThrow(() => g.check('http://127.0.0.1:11434/api/chat'));
  g.setAllowLan(true);
  assert.doesNotThrow(() => g.check('http://192.168.1.5:11434/api/chat'));
});

test('net guard: refuses redirects, omits credentials, logs only metadata', async () => {
  let seen;
  const g = createNetGuard({ fetchImpl: async (u, init) => { seen = init; return new Response('ok'); } });
  await g.fetch('https://api.openai.com/v1/models', { headers: { authorization: 'Bearer SECRET' }, body: 'hello' }, 'test');
  assert.equal(seen.redirect, 'error');
  assert.equal(seen.credentials, 'omit');
  const log = g.getLog();
  assert.equal(log.at(-1).host, 'api.openai.com');
  assert.equal(log.at(-1).bytesOut, 5);
  assert.ok(!JSON.stringify(log).includes('SECRET') && !JSON.stringify(log).includes('hello'));
  await assert.rejects(g.fetch('https://example.com'), NetBlockedError);
  assert.equal(g.getLog().at(-1).blocked, true);
});

// ---------------------------------------------------------------- workspace
test('workspace: every path must stay inside the dedicated folder', () => {
  const root = tmp();
  const ws = new Workspace(path.join(root, 'ws'));
  const escapes = ['../x', '../../Documents/secret.txt', '/etc/passwd', 'outputs/../../keys', path.resolve(root, 'other'), '..\\..\\Windows'];
  for (const e of escapes) assert.throws(() => ws.resolveInside(e), (err) => err.code === 'PATH_ESCAPE', e);
  assert.ok(ws.resolveInside('outputs/a.txt').startsWith(ws.root));
  // symlink pointing outside is refused
  const outside = path.join(root, 'outside'); fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(ws.outputs, 'link'), 'junction'); // junction: works on Windows without admin rights
  assert.throws(() => ws.resolveInside('outputs/link/file.txt'), (err) => err.code === 'PATH_ESCAPE');
});

test('workspace: sanitised unique file names, never overwrites', () => {
  const ws = new Workspace(path.join(tmp(), 'ws'));
  assert.equal(sanitizeFileName('../../evil<>:"|?*name'), 'evil name');
  assert.equal(sanitizeFileName('CON'), 'file');
  assert.equal(sanitizeFileName('דוח\u202Egnp.exe'), 'דוח gnp.exe');
  const a = ws.writeOutput('דוח', 'md', 'x');
  const b = ws.writeOutput('דוח', 'md', 'y');
  assert.notEqual(a, b);
  assert.equal(path.basename(b), 'דוח (2).md');
  assert.equal(ws.writeOutput('a', 'e/x..e', '1').endsWith('.exe'), true); // extension cleaned to letters only
  assert.equal(ws.listOutputs().length, 3);
});

// ---------------------------------------------------------------- settings
test('settings: unknown keys dropped, values validated, no conversation fields', () => {
  const s = sanitize({ provider: 'evil', humor: 99, ttsRate: -5, ollamaUrl: 'http://evil.com:11434', whisperUrl: 'http://127.0.0.1:9000', models: { openai: 'gpt-x; rm -rf' , gemini: 'gemini-3.5-flash' }, history: ['secret'], offline: 'yes' }, DEFAULTS);
  assert.equal(s.provider, 'anthropic');
  assert.equal(s.humor, 3);
  assert.equal(s.ttsRate, 0.5);
  assert.equal(s.ollamaUrl, DEFAULTS.ollamaUrl);
  assert.equal(s.whisperUrl, 'http://127.0.0.1:9000');
  assert.equal(s.models.openai, DEFAULTS.models.openai);
  assert.equal(s.models.gemini, 'gemini-3.5-flash');
  assert.equal(s.offline, true);
  assert.ok(!('history' in s));
  const dir = tmp();
  const st = new SettingsStore(dir);
  st.set({ city: 'באר שבע' });
  assert.equal(new SettingsStore(dir).get().city, 'באר שבע');
});

// ---------------------------------------------------------------- key vault
test('key vault: keys encrypted on disk, never plain text', () => {
  const dir = tmp();
  const fake = {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from(Buffer.from(s).map((b) => b ^ 0x5a)),
    decryptString: (b) => Buffer.from(b.map((x) => x ^ 0x5a)).toString(),
  };
  const v = new KeyVault(dir, fake);
  v.set('anthropic', 'sk-ant-1234567890abcdef');
  const raw = fs.readFileSync(path.join(dir, 'keys.enc'));
  assert.ok(!raw.toString().includes('sk-ant'));
  assert.equal(new KeyVault(dir, fake).get('anthropic'), 'sk-ant-1234567890abcdef');
  assert.deepEqual(v.status(), { persistent: true, anthropic: true, openai: false, gemini: false });
  assert.throws(() => v.set('anthropic', 'bad key with spaces'));
  const mem = new KeyVault(tmp(), { isEncryptionAvailable: () => false });
  mem.set('openai', 'sk-proj-abcdefghijkl');
  assert.equal(mem.status().persistent, false);
  assert.equal(fs.readdirSync(path.dirname(mem.file)).length, 0); // nothing written without OS encryption
});

// ---------------------------------------------------------------- providers
const history = [{ role: 'user', content: 'שלום' }];

test('provider Claude: request shape + streaming text + citations', async () => {
  const body = sse([
    { data: { type: 'message_start', message: { usage: { input_tokens: 12 } } } },
    { data: { type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use' } } },
    { data: { type: 'content_block_start', index: 1, content_block: { type: 'web_search_tool_result', content: [{ url: 'https://a.com', title: 'A' }] } } },
    { data: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'שלום ' } } },
    { data: { type: 'content_block_delta', delta: { type: 'citations_delta', citation: { url: 'https://b.com', title: 'B' } } } },
    { data: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'אדוני' } } },
    { data: { type: 'message_delta', usage: { output_tokens: 5 } } },
    { data: { type: 'message_stop' } },
  ]);
  const f = mockFetch(() => new Response(streamOf(body), { status: 200 }));
  const guard = createNetGuard({ fetchImpl: f });
  const ev = [];
  await runChat({ provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'sk-ant-xxxxxxxxxxxx', system: 'S', messages: history, webSearch: true, guard, emit: (e) => ev.push(e) });
  const req = JSON.parse(f.calls[0].init.body);
  assert.equal(f.calls[0].url, 'https://api.anthropic.com/v1/messages');
  assert.equal(f.calls[0].init.headers['x-api-key'], 'sk-ant-xxxxxxxxxxxx');
  assert.equal(req.stream, true);
  assert.equal(req.tools[0].name, 'web_search');
  assert.equal(ev.filter((e) => e.type === 'text').map((e) => e.text).join(''), 'שלום אדוני');
  assert.ok(ev.some((e) => e.type === 'source' && e.url === 'https://b.com'));
  assert.ok(ev.some((e) => e.type === 'result' && e.url === 'https://a.com'));
  assert.ok(ev.some((e) => e.type === 'status'));
});

test('provider: falls back to no-search when the search tool is rejected (400)', async () => {
  const ok = sse([{ data: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } } }, { data: { type: 'message_stop' } }]);
  const f = mockFetch((u, init, n) => (n === 1 ? new Response(JSON.stringify({ error: { message: 'tool not supported' } }), { status: 400 }) : new Response(streamOf(ok))));
  const ev = [];
  const r = await runChat({ provider: 'anthropic', model: 'm', apiKey: 'sk-ant-xxxxxxxxxxxx', system: 'S', messages: history, webSearch: true, guard: createNetGuard({ fetchImpl: f }), emit: (e) => ev.push(e) });
  assert.equal(r.searchFallback, true);
  assert.equal(JSON.parse(f.calls[1].init.body).tools, undefined);
  assert.ok(ev.some((e) => e.type === 'notice'));
});

test('provider OpenAI: Responses API with store=false, text + url citations', async () => {
  const body = sse([
    { event: 'response.output_text.delta', data: { type: 'response.output_text.delta', delta: 'Hello' } },
    { event: 'response.output_text.annotation.added', data: { type: 'response.output_text.annotation.added', annotation: { type: 'url_citation', url: 'https://c.com', title: 'C' } } },
    { event: 'response.output_text.delta', data: { type: 'response.output_text.delta', delta: ' sir' } },
    { event: 'response.completed', data: { type: 'response.completed', response: { usage: { input_tokens: 3, output_tokens: 2 } } } },
  ]);
  const f = mockFetch(() => new Response(streamOf(body)));
  const ev = [];
  await runChat({ provider: 'openai', model: 'gpt-5.5', apiKey: 'sk-proj-xxxxxxxxxxxx', system: 'S', messages: history, webSearch: true, guard: createNetGuard({ fetchImpl: f }), emit: (e) => ev.push(e) });
  const req = JSON.parse(f.calls[0].init.body);
  assert.equal(f.calls[0].url, 'https://api.openai.com/v1/responses');
  assert.equal(req.store, false);
  assert.deepEqual(req.tools, [{ type: 'web_search' }]);
  assert.equal(req.instructions, 'S');
  assert.equal(ev.filter((e) => e.type === 'text').map((e) => e.text).join(''), 'Hello sir');
  assert.ok(ev.some((e) => e.type === 'source' && e.url === 'https://c.com'));
});

test('provider Gemini: key in header (not URL), roles mapped, grounding sources', async () => {
  const body = sse([
    { data: { candidates: [{ content: { parts: [{ text: 'שלום' }] } }] } },
    { data: { candidates: [{ content: { parts: [{ text: ' עולם' }] }, finishReason: 'STOP', groundingMetadata: { webSearchQueries: ['q'], groundingChunks: [{ web: { uri: 'https://g.com', title: 'g.com' } }] } }], usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 2 } } },
  ]);
  const f = mockFetch(() => new Response(streamOf(body)));
  const ev = [];
  await runChat({ provider: 'gemini', model: 'gemini-3.5-flash', apiKey: 'AIzaSyXXXXXXXXXXXX', system: 'S', messages: [...history, { role: 'assistant', content: 'a' }, { role: 'user', content: 'b' }], webSearch: true, guard: createNetGuard({ fetchImpl: f }), emit: (e) => ev.push(e) });
  assert.ok(!f.calls[0].url.includes('AIza'));
  assert.equal(f.calls[0].init.headers['x-goog-api-key'], 'AIzaSyXXXXXXXXXXXX');
  const req = JSON.parse(f.calls[0].init.body);
  assert.deepEqual(req.contents.map((c) => c.role), ['user', 'model', 'user']);
  assert.deepEqual(req.tools, [{ google_search: {} }]);
  assert.equal(ev.filter((e) => e.type === 'text').map((e) => e.text).join(''), 'שלום עולם');
  assert.ok(ev.some((e) => e.type === 'source' && e.url === 'https://g.com'));
});

test('provider Ollama: local NDJSON stream, works while offline, no key needed', async () => {
  const body = ['{"message":{"content":"מקומי"}}', '{"message":{"content":" לגמרי"}}', '{"done":true,"eval_count":3}'].join('\n');
  const f = mockFetch(() => new Response(streamOf(body, 5)));
  const guard = createNetGuard({ fetchImpl: f, offline: true });
  const ev = [];
  await runChat({ provider: 'ollama', model: 'llama3.2', baseUrl: 'http://127.0.0.1:11434', system: 'S', messages: history, webSearch: true, guard, emit: (e) => ev.push(e) });
  assert.equal(f.calls[0].url, 'http://127.0.0.1:11434/api/chat');
  assert.equal(ev.filter((e) => e.type === 'text').map((e) => e.text).join(''), 'מקומי לגמרי');
  const req = JSON.parse(f.calls[0].init.body);
  assert.equal(req.messages[0].role, 'system');
});

test('providers: offline mode blocks cloud engines before any byte is sent', async () => {
  const f = mockFetch(() => { throw new Error('must not be called'); });
  const guard = createNetGuard({ fetchImpl: f, offline: true });
  await assert.rejects(runChat({ provider: 'openai', model: 'x', apiKey: 'sk-proj-xxxxxxxxxxxx', system: 'S', messages: history, guard, emit() {} }), (e) => e.code === 'NET_BLOCKED');
  assert.equal(f.calls.length, 0);
});

test('providers: clear errors – missing key, bad key, rate limit', async () => {
  const g = (status) => createNetGuard({ fetchImpl: async () => new Response(JSON.stringify({ error: { message: 'nope' } }), { status }) });
  await assert.rejects(runChat({ provider: 'anthropic', model: 'm', apiKey: '', system: 'S', messages: history, guard: g(200), emit() {} }), (e) => e.code === 'NO_KEY');
  await assert.rejects(runChat({ provider: 'anthropic', model: 'm', apiKey: 'sk-ant-xxxxxxxxxxxx', system: 'S', messages: history, guard: g(401), emit() {} }), (e) => e.code === 'AUTH');
  await assert.rejects(runChat({ provider: 'openai', model: 'm', apiKey: 'sk-xxxxxxxxxxxx', system: 'S', messages: history, guard: g(429), emit() {} }), (e) => e.code === 'RATE_LIMIT');
});

test('providers: abort stops the stream', async () => {
  const ctrl = new AbortController();
  const f = async (url, init) => new Promise((resolve, reject) => { init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });
  const p = runChat({ provider: 'anthropic', model: 'm', apiKey: 'sk-ant-xxxxxxxxxxxx', system: 'S', messages: history, guard: createNetGuard({ fetchImpl: f }), signal: ctrl.signal, emit() {} });
  ctrl.abort();
  await assert.rejects(p, (e) => e.name === 'AbortError');
});

test('providers: history trimmed, first turn is user, only user/assistant roles', () => {
  const h = trimHistory([{ role: 'assistant', content: 'x' }, { role: 'system', content: 'inject' }, { role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: '' }]);
  assert.deepEqual(h, [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }]);
});

test('list models: parses and filters', async () => {
  const f = mockFetch(() => new Response(JSON.stringify({ models: [{ name: 'models/gemini-3.5-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] }] })));
  const m = await listModels({ provider: 'gemini', apiKey: 'AIzaSyXXXXXXXXXXXX', guard: createNetGuard({ fetchImpl: f }) });
  assert.deepEqual(m, ['gemini-3.5-flash']);
});

test('voice: rejects non-WAV / oversized audio, local whisper request shape', async () => {
  const guard = createNetGuard({ fetchImpl: async () => new Response(JSON.stringify({ text: ' [BLANK] שלום ' })) });
  await assert.rejects(voice.transcribe({ engine: 'whisper-local', wav: new Uint8Array(10), whisperUrl: 'http://127.0.0.1:8080', guard }));
  const { encodeWav } = require('../../src/shared/wav');
  const wav = new Uint8Array(encodeWav(new Float32Array(1600), 16000));
  assert.equal(await voice.transcribe({ engine: 'whisper-local', wav, language: 'he', whisperUrl: 'http://127.0.0.1:8080', guard }), 'שלום');
  await assert.rejects(voice.transcribe({ engine: 'off', wav, guard }), (e) => e.code === 'STT_OFF');
});

// ---------------------------------------------------------------- persona
test('persona: privacy facts, language rule, special block formats, date', () => {
  const p = buildSystemPrompt({ ...DEFAULTS }, { webSearch: false, now: new Date('2026-12-09T10:00:00Z') });
  assert.ok(p.includes('NO access to the user'));
  assert.ok(p.includes('reply in the language the user wrote in'));
  assert.ok(p.includes('```chart') && p.includes('```slides') && p.includes('```jarvis-action'));
  assert.ok(p.includes('2026'));
  assert.ok(p.includes('Web search is NOT available'));
});

// ---------------------------------------------------------------- self-test
test('self-test: modes detected and all guard checks pass in a fresh setup', () => {
  assert.equal(detectMode('WDAGUtilityAccount'), 'windows-sandbox');
  assert.equal(detectMode('JarvisUser'), 'isolated-user');
  assert.equal(detectMode('roi'), 'standard');
  const ws = new Workspace(path.join(tmp(), 'ws'));
  const fakeFs = { opendirSync: () => { const e = new Error('denied'); e.code = 'EACCES'; throw e; } };
  const r = runSelfTest({ workspace: ws, guard: createNetGuard(), settings: { probeFolder: 'C:\\Users\\roi\\Pictures' }, vaultStatus: { persistent: true },
    renderer: { noNode: true, cameraDenied: true }, fsImpl: fakeFs, username: 'JarvisUser', homedir: '/home/x', platform: 'linux' });
  const failed = r.results.filter((x) => !x.ok);
  assert.deepEqual(failed, []);
  assert.equal(r.mode, 'isolated-user');
  const r2 = runSelfTest({ workspace: ws, guard: createNetGuard(), settings: {}, vaultStatus: { persistent: false }, fsImpl: { opendirSync: () => ({ closeSync() {} }) }, username: 'roi', homedir: '/home/x', platform: 'linux' });
  assert.ok(r2.results.find((x) => x.id === 'os-probe:own-documents').ok === false); // honest: standard mode is not OS-isolated
});
