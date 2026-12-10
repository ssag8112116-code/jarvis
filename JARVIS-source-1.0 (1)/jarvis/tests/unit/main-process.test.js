'use strict';
// Loads the real main.js against a fake Electron and checks the security wiring end-to-end.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const stub = require('../stubs/electron');
const origLoad = Module._load;
Module._load = function (request, ...rest) { return request === 'electron' ? stub : origLoad.call(this, request, ...rest); };

const S = stub.__state;
const trusted = { senderFrame: { url: 'app://jarvis/renderer/index.html' }, sender: { send: (ch, d) => (S.sent = S.sent || []).push(d), isDestroyed: () => false } };
const evil = { senderFrame: { url: 'https://evil.example/' }, sender: trusted.sender };
const call = (ch, ...a) => S.handlers[ch](trusted, ...a);

let realFetch;
test.before(async () => {
  realFetch = globalThis.fetch;
  require('../../src/main/main.js');
  stub.__ready();
  await new Promise((r) => setTimeout(r, 30));
});
test.after(() => { globalThis.fetch = realFetch; Module._load = origLoad; });

test('process hardening: sandbox on, no menu, background networking disabled', () => {
  assert.equal(S.sandbox, true);
  assert.equal(S.menu, null);
  assert.ok(S.switches.some(([k]) => k === 'disable-background-networking'));
});

test('window: sandboxed, context isolation, no Node, no devtools, no webview', () => {
  const wp = S.windows[0].opts.webPreferences;
  assert.equal(wp.sandbox, true);
  assert.equal(wp.contextIsolation, true);
  assert.equal(wp.nodeIntegration, false);
  assert.equal(wp.webviewTag, false);
  assert.equal(wp.devTools, false);
  assert.equal(wp.spellcheck, false);
  assert.equal(S.windows[0].url, 'app://jarvis/renderer/index.html');
});

test('permissions: only microphone audio, only after the user turns the mic on', async () => {
  const ses = S.sessions.default;
  const ask = (perm, details) => new Promise((r) => ses.perm({ getURL: () => 'app://jarvis/renderer/index.html' }, perm, r, details));
  const audio = { mediaTypes: ['audio'], requestingUrl: 'app://jarvis/renderer/index.html' };
  assert.equal(await ask('media', audio), false, 'mic must be denied while switched off');
  await call('mic:arm', true);
  assert.equal(await ask('media', audio), true);
  assert.equal(await ask('media', { mediaTypes: ['video'], requestingUrl: audio.requestingUrl }), false, 'camera');
  assert.equal(await ask('media', { mediaTypes: ['audio', 'video'], requestingUrl: audio.requestingUrl }), false, 'camera+mic');
  assert.equal(await ask('media', { mediaTypes: ['audio'], requestingUrl: 'https://evil.example/' }), false, 'foreign origin');
  for (const p of ['geolocation', 'notifications', 'clipboard-read', 'midi', 'pointerLock', 'openExternal', 'hid', 'serial', 'usb', 'display-capture', 'idle-detection', 'storage-access']) {
    assert.equal(await ask(p, {}), false, p);
  }
  await call('mic:arm', false);
  assert.equal(await ask('media', audio), false);
  assert.equal(ses.permCheck(null, 'media', 'app://jarvis', { mediaType: 'audio' }), false);
  assert.equal(ses.device(), false);
  let screen; ses.display({}, (v) => { screen = v; });
  assert.deepEqual(screen, {}, 'screen capture refused');
  assert.equal(ses.spell, false);
});

test('UI cannot load anything from the internet', () => {
  const ses = S.sessions.default;
  const req = (url) => new Promise((r) => ses.beforeRequest({ url }, r));
  return Promise.all([
    req('https://example.com/x.js').then((r) => assert.deepEqual(r, { cancel: true })),
    req('http://127.0.0.1:11434/').then((r) => assert.deepEqual(r, { cancel: true })),
    req('file:///C:/Users/me/Pictures/a.jpg').then((r) => assert.deepEqual(r, { cancel: true })),
    req('app://jarvis/renderer/index.html').then((r) => assert.deepEqual(r, {})),
  ]);
});

test('app:// protocol serves only the UI folders, with CSP', async () => {
  const h = S.protocolHandlers.app;
  const ok = await h({ url: 'app://jarvis/renderer/index.html' });
  assert.equal(ok.status, 200);
  assert.ok(ok.headers.get('content-security-policy').includes("connect-src 'self'"));
  for (const bad of ['app://jarvis/main/keyvault.js', 'app://jarvis/renderer/../main/main.js', 'app://jarvis/renderer/%2e%2e/main/main.js', 'app://other/renderer/index.html', 'app://jarvis/renderer/js/app.exe', 'app://jarvis/../../package.json']) {
    assert.equal((await h({ url: bad })).status, 404, bad);
  }
});

test('IPC refuses callers that are not the app UI', async () => {
  await assert.rejects(S.handlers['settings:get'](evil), /Untrusted/);
  await assert.rejects(S.handlers['files:export'](evil, { format: 'md', markdown: 'x' }), /Untrusted/);
});

test('API keys never reach the UI', async () => {
  await call('keys:set', 'anthropic', 'sk-ant-TOPSECRET-123456');
  const info = await call('settings:get');
  assert.equal(info.keys.anthropic, true);
  assert.ok(!JSON.stringify(info).includes('TOPSECRET'));
  const raw = fs.readFileSync(path.join(info.dataDir, 'keys.enc'));
  assert.ok(!raw.toString().includes('TOPSECRET'));
});

test('chat: streams through the guard and reports events; no conversation is written to disk', async () => {
  const body = 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"כן אדוני"}}\n\ndata: {"type":"message_stop"}\n\n';
  const seen = [];
  globalThis.fetch = async (url, init) => { seen.push({ url, init }); return new Response(body); };
  S.sent = [];
  const r = await call('ai:chat', { id: 'abc', messages: [{ role: 'user', content: 'סוד: 1234' }] });
  assert.equal(r.ok, true);
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(seen[0].url, 'https://api.anthropic.com/v1/messages');
  assert.deepEqual(S.sent.map((e) => e.type), ['start', 'text', 'done']);
  const info = await call('settings:get');
  const all = [];
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else all.push(p); } };
  walk(info.dataDir);
  for (const f of all) assert.ok(!fs.readFileSync(f).toString().includes('סוד: 1234'), 'conversation leaked to ' + f);
});

test('offline switch blocks cloud chat immediately', async () => {
  globalThis.fetch = async () => { throw new Error('should not be called'); };
  await call('settings:set', { offline: true });
  S.sent = [];
  await call('ai:chat', { id: 'off1', messages: [{ role: 'user', content: 'hi' }] });
  await new Promise((res) => setTimeout(res, 30));
  const err = S.sent.find((e) => e.type === 'error');
  assert.equal(err.code, 'NET_BLOCKED');
  assert.equal(err.reason, 'offline');
  await call('settings:set', { offline: false });
});

test('files: exports go only into the workspace; open() cannot escape it', async () => {
  const r = await call('files:export', { format: 'md', markdown: '# שלום', title: '../../../etc/passwd' });
  assert.equal(r.ok, true);
  const info = await call('settings:get');
  assert.ok(fs.existsSync(path.join(info.outputsDir, r.name)));
  assert.ok(!r.name.includes('..') && !r.name.includes('/'));
  const pdf = await call('files:export', { format: 'pdf', markdown: '# PDF', title: 'דוח' });
  assert.equal(pdf.ok, true);
  S.opened.length = 0;
  assert.equal(await call('files:open', '../../keys.enc'), false);
  assert.equal(await call('files:open', 'C:\\Windows\\system32\\cmd.exe'), false);
  assert.equal(S.opened.length, 0);
});

test('external links: only https, only after confirmation', async () => {
  S.external.length = 0;
  assert.equal(await call('app:open-external', 'javascript:alert(1)'), false);
  assert.equal(await call('app:open-external', 'file:///C:/Windows/notepad.exe'), false);
  assert.equal(await call('app:open-external', 'http://example.com'), false);
  assert.equal(await call('app:open-external', 'https://example.com/page'), true);
  assert.deepEqual(S.external, ['https://example.com/page']);
});

test('security self-test via IPC passes every app-level check', async () => {
  const r = await call('security:selftest', { noNode: true, noRequire: true, cameraDenied: true, screenDenied: true, internetFetchBlocked: true, noStorageUsed: true });
  const appLevel = r.results.filter((x) => /^(file-guard|net-guard|ui|keys)/.test(x.id));
  assert.ok(appLevel.length >= 15);
  assert.deepEqual(appLevel.filter((x) => !x.ok), []);
});

test('the main process never spawns programs or runs shell commands', () => {
  const dir = path.resolve(__dirname, '../../src');
  const files = [];
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
  walk(dir);
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!/require\(['"](node:)?child_process['"]\)/.test(src), 'child_process in ' + f);
    assert.ok(!/\beval\s*\(|new Function\s*\(/.test(src), 'eval in ' + f);
    assert.ok(!/\.innerHTML\s*=|insertAdjacentHTML|document\.write/.test(src), 'raw HTML injection in ' + f);
    assert.ok(!/nodeIntegration:\s*true|contextIsolation:\s*false|sandbox:\s*false|webSecurity:\s*false/.test(src), 'unsafe webPreferences in ' + f);
    assert.ok(!/desktopCapturer|systemPreferences\.askForMediaAccess|globalShortcut|clipboard\.readText|robotjs|nut-js/.test(src), 'forbidden capability in ' + f);
    assert.ok(!/localStorage\.setItem|indexedDB\.open/.test(src), 'persistent browser storage in ' + f);
  }
});
