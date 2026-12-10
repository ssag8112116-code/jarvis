// Test-only stand-in for the preload bridge, so the real UI can run in a normal browser for screenshots.
// NOT shipped in the app.
(() => {
  const listeners = { 'ai:event': [], 'net:event': [], 'app:fullscreen': [] };
  const emit = (ch, d) => listeners[ch].forEach((f) => f(d));
  let settings = {
    uiLang: 'he', assistantName: 'ג׳רוויס', assistantNameEn: 'JARVIS', personality: 'butler', humor: 2, customStyle: '',
    provider: 'anthropic', models: { anthropic: 'claude-sonnet-5-5', openai: 'gpt-5.5', gemini: 'gemini-3.5-flash', ollama: '' },
    webSearch: true, ollamaUrl: 'http://127.0.0.1:11434', allowLan: false, offline: false, ttsEngine: 'off', speakMode: 'always',
    ttsVoiceHe: '', ttsVoiceEn: '', ttsRate: 1, ttsPitch: 0.8, openaiVoice: 'onyx', sttEngine: 'whisper-local', sttLang: 'auto',
    whisperUrl: 'http://127.0.0.1:8080', conversationMode: false, silenceMs: 1300, city: 'באר שבע', tempUnit: 'c', showHebrewDate: true, fps: 60, probeFolder: '',
  };
  const keys = { persistent: true, anthropic: true, openai: false, gemini: false };
  const ANSWER = window.__JARVIS_ANSWER || '## השוואת מחירים\n\nבהחלט, אדוני. הנה **השוואה** בין שלוש חבילות סלולר:\n\n| חבילה | מחיר חודשי | גלישה |\n|---|---|---|\n| א | 29 ₪ | 100GB |\n| ב | 39 ₪ | 500GB |\n| ג | 49 ₪ | ללא הגבלה |\n\n```chart\n{"type":"bar","title":"מחיר חודשי (₪)","labels":["א","ב","ג"],"series":[{"name":"מחיר","values":[29,39,49]}]}\n```\n\nההמלצה שלי: חבילה **ב** – היחס הטוב ביותר בין מחיר לנפח.';
  // In the real app Electron refuses these instantly; emulate that here.
  const deny = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  if (navigator.mediaDevices) { navigator.mediaDevices.getDisplayMedia = deny; const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = (c) => (c && c.video ? deny() : gum(c)); }
  window.jarvis = {
    getSettings: async () => ({ settings: JSON.parse(JSON.stringify(settings)), keys, version: '1.0.0', dataDir: 'C:\\Users\\User\\AppData\\Roaming\\JARVIS', outputsDir: 'C:\\Users\\User\\AppData\\Roaming\\JARVIS\\workspace\\outputs', platform: 'win32' }),
    setSettings: async (p) => { settings = { ...settings, ...p }; return JSON.parse(JSON.stringify(settings)); },
    setKey: async () => keys, wipeKeys: async () => keys,
    chat: async ({ id }) => {
      setTimeout(() => emit('ai:event', { id, type: 'start', provider: settings.provider, model: 'm' }), 10);
      setTimeout(() => emit('ai:event', { id, type: 'status', status: 'searching' }), 30);
      const parts = ANSWER.match(/[\s\S]{1,18}/g);
      parts.forEach((p, i) => setTimeout(() => emit('ai:event', { id, type: 'text', text: p }), (window.__JARVIS_DELAY || 900) + i * 25));
      const end = (window.__JARVIS_DELAY || 900) + parts.length * 25 + 50;
      setTimeout(() => {
        emit('ai:event', { id, type: 'source', url: 'https://www.zap.co.il/cell', title: 'zap' });
        emit('ai:event', { id, type: 'source', url: 'https://www.ynet.co.il/digital', title: 'ynet' });
        emit('ai:event', { id, type: 'usage', input: 812, output: 214 });
        emit('ai:event', { id, type: 'done' });
      }, end);
      return { ok: true };
    },
    abort: async () => true,
    listModels: async () => ({ ok: true, models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'] }),
    transcribe: async () => ({ ok: true, text: 'מה מזג האוויר?' }),
    speak: async () => ({ ok: false }),
    weather: async () => ({ ok: true, data: { city: 'באר שבע', country: 'ישראל', temp: 19.4, feels: 18, humidity: 52, wind: 11, code: 1, isDay: true, unit: 'C',
      daily: [{ date: '2026-12-09', max: 21, min: 9, code: 1 }, { date: '2026-12-10', max: 20, min: 8, code: 3 }, { date: '2026-12-11', max: 18, min: 7, code: 61 }] } }),
    exportFile: async () => ({ ok: true, name: 'test.docx' }), listOutputs: async () => [{ name: 'השוואת מחירים.docx', size: 10800, mtime: '' }],
    openOutput: async () => true, openOutputsFolder: async () => true,
    netLog: async () => [{ time: '2026-12-09T09:50:01.000Z', blocked: false, service: 'Claude (Anthropic)', host: 'api.anthropic.com', purpose: 'chat+web-search', bytesOut: 2481 },
      { time: '2026-12-09T09:50:00.000Z', blocked: false, service: 'Open-Meteo (weather)', host: 'api.open-meteo.com', purpose: 'weather: forecast', bytesOut: 0 }],
    clearNetLog: async () => true, armMic: async (v) => v,
    selfTest: async () => ({ mode: 'isolated-user', passed: 3, total: 3, results: [{ id: 'file-guard:../../Documents', ok: true, detail: 'blocked' }, { id: 'net-guard:https://example.com/', ok: true, detail: 'blocked' }, { id: 'os-probe:C:\\Users\\Roi', ok: true, detail: 'denied' }] }),
    toggleFullscreen: async () => false, openExternal: async () => false, clearSession: async () => true,
    on: (ch, fn) => { listeners[ch].push(fn); return () => {}; },
  };
})();
