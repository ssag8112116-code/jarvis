'use strict';
/*
 * J.A.R.V.I.S – main process.
 * Privacy first: sandboxed UI, strict network allowlist, single workspace folder,
 * no conversation storage, no telemetry, no child processes, no shell commands.
 */
const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, ipcMain, session, protocol, shell, Menu, safeStorage, dialog } = require('electron');

const { createNetGuard } = require('./net-guard');
const { Workspace, sanitizeFileName } = require('./workspace');
const { SettingsStore } = require('./settings');
const { KeyVault } = require('./keyvault');
const { runChat, listModels } = require('./providers');
const { buildSystemPrompt, buildTranslatePrompt, RESEARCH_ADDENDUM } = require('./persona');
const voice = require('./voice');
const { getWeather } = require('./weather');
const { exportContent } = require('./exporters');
const { runSelfTest } = require('./selftest');
const { hardenSession, hardenWebContents, CSP, isAppUrl } = require('./security');
const MD = require('../shared/markdown');

const DEV = !app.isPackaged && process.argv.includes('--dev');
const SRC_ROOT = path.resolve(__dirname, '..');
const SERVED_DIRS = new Set(['renderer', 'shared']);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json',
};

// ------------------------------------------------------------- data folder (must be set before 'ready')
(function configureDataDir() {
  const arg = process.argv.find((a) => a.startsWith('--jarvis-data-dir='));
  let dir = arg ? arg.slice('--jarvis-data-dir='.length).replace(/^"|"$/g, '') : '';
  if (!dir && process.env.PORTABLE_EXECUTABLE_DIR && process.argv.includes('--portable-data')) dir = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'JARVIS-Data');
  if (dir && path.isAbsolute(dir) && path.parse(dir).root !== path.resolve(dir)) app.setPath('userData', path.resolve(dir));
  else app.setPath('userData', path.join(app.getPath('appData'), 'JARVIS'));
})();

app.enableSandbox();
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('no-pings');
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess,MediaRouter,DialMediaRouteProvider');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;
let workspace; let settings; let vault; let guard;
let micArmed = false;
const activeChats = new Map();

// ------------------------------------------------------------- helpers
function trusted(event) {
  const url = event && event.senderFrame && event.senderFrame.url;
  return isAppUrl(url);
}
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!trusted(event)) throw new Error('Untrusted sender');
    return fn(event, ...args);
  });
}
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const errInfo = (e) => ({ code: (e && (e.code || (e.name === 'AbortError' ? 'ABORT' : ''))) || 'ERROR', reason: e && e.reason, status: e && e.status, message: String((e && e.message) || e).slice(0, 500) });

function currentKey(provider) { return provider === 'ollama' ? '' : vault.get(provider); }

function registerAppProtocol() {
  protocol.handle('app', async (request) => {
    try {
      const u = new URL(request.url);
      if (u.host !== 'jarvis') return new Response('Not found', { status: 404 });
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      const top = rel.split('/')[0];
      const full = path.resolve(SRC_ROOT, rel);
      const type = MIME[path.extname(full).toLowerCase()];
      if (!SERVED_DIRS.has(top) || !full.startsWith(SRC_ROOT + path.sep) || !type) return new Response('Not found', { status: 404 });
      const data = await fs.promises.readFile(full);
      const headers = { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
      if (type.startsWith('text/html')) headers['content-security-policy'] = CSP;
      return new Response(data, { headers });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function sendNet(entry) {
  if (win && !win.isDestroyed()) win.webContents.send('net:event', entry);
}

async function htmlToPdf(html) {
  const pdfSession = session.fromPartition('jarvis-pdf-export');
  const w = new BrowserWindow({
    show: false,
    webPreferences: { session: pdfSession, sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false, spellcheck: false },
  });
  try {
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    return await w.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
  } finally {
    w.destroy();
  }
}

// ------------------------------------------------------------- window
function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 660,
    backgroundColor: '#02060d',
    show: false,
    title: 'J.A.R.V.I.S',
    autoHideMenuBar: true,
    icon: path.join(SRC_ROOT, 'renderer', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
      navigateOnDragDrop: false,
      safeDialogs: true,
      devTools: DEV,
      backgroundThrottling: false,
    },
  });
  Menu.setApplicationMenu(null);
  win.loadURL('app://jarvis/renderer/index.html');
  win.once('ready-to-show', () => win.show());
  win.on('enter-full-screen', () => win.webContents.send('app:fullscreen', true));
  win.on('leave-full-screen', () => win.webContents.send('app:fullscreen', false));
  win.on('closed', () => { win = null; });
}

// ------------------------------------------------------------- IPC
function registerIpc() {
  handle('settings:get', () => ({
    settings: settings.get(),
    keys: vault.status(),
    version: app.getVersion(),
    dataDir: app.getPath('userData'),
    outputsDir: workspace.outputs,
    platform: process.platform,
  }));

  handle('settings:set', (_e, patch) => {
    const s = settings.set(patch);
    guard.setOffline(s.offline);
    guard.setAllowLan(s.allowLan);
    return s;
  });

  handle('keys:set', (_e, provider, key) => vault.set(str(provider, 20), str(key, 400)));
  handle('keys:wipe', () => vault.wipe());

  handle('ai:chat', (event, req) => {
    const id = str(req && req.id, 64);
    if (!id) throw new Error('missing id');
    const s = settings.get();
    const provider = s.provider;
    const model = s.models[provider];
    const mode = ['chat', 'translate', 'research', 'news'].includes(req.mode) ? req.mode : 'chat';
    let messages = Array.isArray(req.messages) ? req.messages.slice(-60) : [];
    const webSearch = mode !== 'translate' && (mode === 'research' || mode === 'news' || !!s.webSearch) && provider !== 'ollama' && !guard.isOffline();
    let system = buildSystemPrompt(s, { webSearch });
    if (mode === 'research') system += '\n' + RESEARCH_ADDENDUM;
    if (mode === 'translate') {
      system = buildTranslatePrompt();
      messages = messages.filter((m) => m && m.role === 'user').slice(-1);
    }
    const ctrl = new AbortController();
    activeChats.set(id, ctrl);
    const sender = event.sender;
    const send = (payload) => { if (!sender.isDestroyed()) sender.send('ai:event', { id, ...payload }); };

    (async () => {
      send({ type: 'start', provider, model, webSearch, mode });
      try {
        await runChat({
          provider, model, apiKey: currentKey(provider), baseUrl: s.ollamaUrl, system,
          messages, webSearch, guard, signal: ctrl.signal, emit: send,
          maxTokens: mode === 'research' ? 8000 : mode === 'translate' ? 1500 : 4096,
        });
        send({ type: 'done' });
      } catch (e) {
        send({ type: ctrl.signal.aborted ? 'aborted' : 'error', ...errInfo(e) });
      } finally {
        activeChats.delete(id);
      }
    })();
    return { ok: true, provider, model, webSearch };
  });

  handle('ai:abort', (_e, id) => {
    const c = activeChats.get(str(id, 64));
    if (c) c.abort();
    return !!c;
  });

  handle('ai:models', async (_e, provider) => {
    const s = settings.get();
    try { return { ok: true, models: await listModels({ provider: str(provider, 20), apiKey: currentKey(provider), baseUrl: s.ollamaUrl, guard }) }; }
    catch (e) { return { ok: false, ...errInfo(e) }; }
  });

  handle('voice:transcribe', async (_e, wav) => {
    const s = settings.get();
    const bytes = wav instanceof Uint8Array ? wav : (wav instanceof ArrayBuffer ? new Uint8Array(wav) : null);
    try {
      const text = await voice.transcribe({ engine: s.sttEngine, wav: bytes, language: s.sttLang, apiKey: vault.get('openai'), whisperUrl: s.whisperUrl, guard, model: s.openaiSttModel });
      return { ok: true, text };
    } catch (e) { return { ok: false, ...errInfo(e) }; }
    // `bytes` goes out of scope here – the recording is never stored.
  });

  handle('voice:speak', async (_e, text) => {
    const s = settings.get();
    try {
      const audio = await voice.synthesize({ text: str(text, 4000), apiKey: vault.get('openai'), voice: s.openaiVoice, speed: s.ttsRate, guard, model: s.openaiTtsModel });
      return { ok: true, audio };
    } catch (e) { return { ok: false, ...errInfo(e) }; }
  });

  handle('weather:get', async () => {
    const s = settings.get();
    if (!s.city) return { ok: true, data: null };
    try { return { ok: true, data: await getWeather({ city: s.city, lang: s.uiLang, unit: s.tempUnit, guard }) }; }
    catch (e) { return { ok: false, ...errInfo(e) }; }
  });

  handle('files:export', async (_e, req) => {
    try {
      const format = str(req && req.format, 8);
      const markdown = str(req && req.markdown, 400000);
      const title = sanitizeFileName(str(req && req.title, 100), 'JARVIS');
      const lang = MD.hasHebrew(markdown) ? 'he' : 'en';
      let data; let ext;
      if (format === 'pdf') {
        const html = MD.toHtmlDocument(MD.parse(markdown), { title, dir: lang === 'he' ? 'rtl' : 'ltr', date: new Date().toLocaleString(lang === 'he' ? 'he-IL' : 'en-GB') });
        data = await htmlToPdf(html); ext = 'pdf';
      } else {
        ({ data, ext } = await exportContent({ format, markdown, title, lang }));
      }
      const full = workspace.writeOutput(title, ext, data);
      return { ok: true, name: path.basename(full) };
    } catch (e) { return { ok: false, ...errInfo(e) }; }
  });

  handle('files:list', () => workspace.listOutputs());
  handle('files:open', async (_e, name) => {
    const safe = sanitizeFileName(str(name, 200), '');
    if (!safe) return false;
    const full = workspace.resolveInside(path.join('outputs', safe));
    if (!fs.existsSync(full)) return false;
    return (await shell.openPath(full)) === '';
  });
  handle('files:open-folder', async () => (await shell.openPath(workspace.outputs)) === '');

  handle('net:log', () => guard.getLog());
  handle('net:clear-log', () => { guard.clearLog(); return true; });

  handle('mic:arm', (_e, on) => { micArmed = !!on; return micArmed; });

  handle('security:selftest', (_e, rendererResults) => runSelfTest({
    workspace, guard, settings: settings.get(), vaultStatus: vault.status(),
    renderer: rendererResults && typeof rendererResults === 'object' ? rendererResults : {},
  }));

  handle('app:fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); return win ? win.isFullScreen() : false; });

  handle('app:open-external', async (_e, url) => {
    const u = str(url, 2000);
    if (!/^https:\/\/[^\s]+$/i.test(u)) return false;
    const { response } = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['פתח / Open', 'ביטול / Cancel'], defaultId: 1, cancelId: 1,
      title: 'JARVIS', message: 'לפתוח את הקישור בדפדפן?\nOpen this link in your browser?', detail: u,
    });
    if (response !== 0) return false;
    await shell.openExternal(u);
    return true;
  });

  handle('session:clear', async () => {
    for (const c of activeChats.values()) c.abort();
    guard.clearLog();
    await session.defaultSession.clearCache();
    await session.defaultSession.clearStorageData();
    return true;
  });
}

// ------------------------------------------------------------- lifecycle
app.on('web-contents-created', (_e, contents) => hardenWebContents(contents));

app.on('second-instance', () => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});

app.whenReady().then(() => {
  const userData = app.getPath('userData');
  workspace = new Workspace(path.join(userData, 'workspace'));
  settings = new SettingsStore(userData);
  vault = new KeyVault(userData, safeStorage);
  const s = settings.get();
  guard = createNetGuard({ offline: s.offline, allowLan: s.allowLan });
  guard.onRecord(sendNet);

  hardenSession(session.defaultSession, { isMicArmed: () => micArmed, onBlocked: (b) => sendNet({ time: new Date().toISOString(), blocked: true, reason: b.kind, host: b.permission || b.url || '' }) });
  hardenSession(session.fromPartition('jarvis-pdf-export'), { isMicArmed: () => false, allowData: true });
  registerAppProtocol();
  registerIpc();
  createWindow();
});

let cleaned = false;
app.on('before-quit', async (e) => {
  if (cleaned) return;
  e.preventDefault();
  cleaned = true;
  try {
    for (const c of activeChats.values()) c.abort();
    await session.defaultSession.clearCache();
    await session.defaultSession.clearStorageData();
  } catch { /* ignore */ }
  app.quit();
});

app.on('window-all-closed', () => app.quit());
