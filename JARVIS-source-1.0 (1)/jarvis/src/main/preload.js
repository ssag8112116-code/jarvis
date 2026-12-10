'use strict';
/*
 * The ONLY bridge between the UI and the system. The UI gets a small, fixed set of
 * functions; it has no Node.js, no file system, no shell and cannot see API keys.
 */
const { contextBridge, ipcRenderer } = require('electron');

const EVENTS = new Set(['ai:event', 'net:event', 'app:fullscreen']);
const inv = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('jarvis', Object.freeze({
  getSettings: inv('settings:get'),
  setSettings: inv('settings:set'),
  setKey: inv('keys:set'),
  wipeKeys: inv('keys:wipe'),
  chat: inv('ai:chat'),
  abort: inv('ai:abort'),
  listModels: inv('ai:models'),
  transcribe: inv('voice:transcribe'),
  speak: inv('voice:speak'),
  weather: inv('weather:get'),
  exportFile: inv('files:export'),
  listOutputs: inv('files:list'),
  openOutput: inv('files:open'),
  openOutputsFolder: inv('files:open-folder'),
  netLog: inv('net:log'),
  clearNetLog: inv('net:clear-log'),
  armMic: inv('mic:arm'),
  selfTest: inv('security:selftest'),
  toggleFullscreen: inv('app:fullscreen'),
  openExternal: inv('app:open-external'),
  clearSession: inv('session:clear'),
  on(channel, fn) {
    if (!EVENTS.has(channel) || typeof fn !== 'function') throw new Error('Not allowed');
    const handler = (_event, data) => fn(data);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  },
}));
