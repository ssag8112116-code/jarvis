'use strict';
// Minimal fake of the Electron API, so main.js can be loaded and exercised in plain Node.
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const state = { handlers: {}, protocolHandlers: {}, windows: [], sessions: {}, paths: {}, events: {}, opened: [], external: [] };
let readyResolve;
const ready = new Promise((r) => { readyResolve = r; });
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-electron-'));

function makeSession(name) {
  const s = {
    name,
    perm: null, permCheck: null, display: null, device: null, beforeRequest: null, spell: true, listeners: {},
    setPermissionRequestHandler(fn) { this.perm = fn; },
    setPermissionCheckHandler(fn) { this.permCheck = fn; },
    setDisplayMediaRequestHandler(fn) { this.display = fn; },
    setDevicePermissionHandler(fn) { this.device = fn; },
    setSpellCheckerEnabled(v) { this.spell = v; },
    on(ev, fn) { this.listeners[ev] = fn; },
    webRequest: { onBeforeRequest(fn) { s.beforeRequest = fn; } },
    clearCache: async () => {}, clearStorageData: async () => {},
  };
  return s;
}
state.sessions.default = makeSession('default');

class BrowserWindow {
  constructor(opts) {
    this.opts = opts;
    this.full = false;
    this.destroyed = false;
    this.webContents = {
      sent: [],
      send: (ch, data) => this.webContents.sent.push({ ch, data }),
      isDestroyed: () => false,
      on() {}, setWindowOpenHandler() {},
      printToPDF: async () => Buffer.from('%PDF-1.7 fake'),
      getURL: () => this.url,
    };
    state.windows.push(this);
  }
  loadURL(u) { this.url = u; return Promise.resolve(); }
  once(ev, fn) { if (ev === 'ready-to-show') setImmediate(fn); }
  on() {}
  show() {}
  isDestroyed() { return this.destroyed; }
  destroy() { this.destroyed = true; }
  setFullScreen(v) { this.full = v; }
  isFullScreen() { return this.full; }
  isMinimized() { return false; }
}

module.exports = {
  __state: state,
  __ready: () => readyResolve(),
  app: {
    isPackaged: false,
    getPath: (n) => state.paths[n] || path.join(base, n),
    setPath: (n, p) => { state.paths[n] = p; },
    getVersion: () => '1.0.0-test',
    enableSandbox() { state.sandbox = true; },
    commandLine: { appendSwitch(k, v) { (state.switches = state.switches || []).push([k, v]); } },
    requestSingleInstanceLock: () => true,
    on(ev, fn) { state.events[ev] = fn; },
    whenReady: () => ready,
    quit() {},
  },
  BrowserWindow,
  ipcMain: { handle(ch, fn) { state.handlers[ch] = fn; } },
  session: {
    get defaultSession() { return state.sessions.default; },
    fromPartition(p) { if (!state.sessions[p]) state.sessions[p] = makeSession(p); return state.sessions[p]; },
  },
  protocol: {
    registerSchemesAsPrivileged(list) { state.schemes = list; },
    handle(scheme, fn) { state.protocolHandlers[scheme] = fn; },
  },
  shell: { openPath: async (p) => { state.opened.push(p); return ''; }, openExternal: async (u) => { state.external.push(u); } },
  Menu: { setApplicationMenu(m) { state.menu = m; } },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from(Buffer.from(s).map((b) => b ^ 0x33)),
    decryptString: (b) => Buffer.from(b.map((x) => x ^ 0x33)).toString(),
  },
  dialog: { showMessageBox: async () => ({ response: 0 }) },
};
