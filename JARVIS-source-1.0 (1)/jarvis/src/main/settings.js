'use strict';
/*
 * JARVIS – settings. Only preferences live here (language, voice, provider, city…).
 * No conversation, no personal profile, no history.
 */
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = Object.freeze({
  uiLang: 'he',
  assistantName: 'ג׳רוויס',
  assistantNameEn: 'JARVIS',
  personality: 'butler',          // butler | friendly | concise | teacher
  humor: 2,                       // 0..3
  customStyle: '',
  provider: 'anthropic',          // anthropic | openai | gemini | ollama
  models: {
    anthropic: 'claude-sonnet-5-5',
    openai: 'gpt-5.5',
    gemini: 'gemini-3.5-flash',
    ollama: '',
  },
  webSearch: true,
  ollamaUrl: 'http://127.0.0.1:11434',
  allowLan: false,
  offline: false,
  ttsEngine: 'local',             // local | openai | off
  speakMode: 'always',            // always | voice | never
  ttsVoiceHe: '',
  ttsVoiceEn: '',
  ttsRate: 1.0,
  ttsPitch: 0.8,
  openaiVoice: 'onyx',
  openaiTtsModel: 'gpt-4o-mini-tts',
  openaiSttModel: 'gpt-4o-mini-transcribe',
  sttEngine: 'off',               // off | openai | whisper-local
  sttLang: 'auto',                // auto | he | en
  whisperUrl: 'http://127.0.0.1:8080',
  conversationMode: false,
  silenceMs: 1300,
  city: '',
  tempUnit: 'c',
  showHebrewDate: true,
  fps: 60,
  probeFolder: '',                // a personal folder path the user chooses, used ONLY by the isolation self-test
});

const ENUMS = {
  uiLang: ['he', 'en'],
  personality: ['butler', 'friendly', 'concise', 'teacher'],
  provider: ['anthropic', 'openai', 'gemini', 'ollama'],
  ttsEngine: ['local', 'openai', 'off'],
  speakMode: ['always', 'voice', 'never'],
  sttEngine: ['off', 'openai', 'whisper-local'],
  sttLang: ['auto', 'he', 'en'],
  openaiVoice: ['onyx', 'echo', 'ash', 'ballad', 'verse', 'sage', 'alloy', 'coral', 'fable', 'nova', 'shimmer'],
  tempUnit: ['c', 'f'],
};
const NUMS = { humor: [0, 3], ttsRate: [0.5, 2], ttsPitch: [0, 2], silenceMs: [600, 4000], fps: [30, 60] };
const STRS = { assistantName: 40, assistantNameEn: 40, customStyle: 1500, ttsVoiceHe: 200, ttsVoiceEn: 200, city: 80, probeFolder: 260 };
const BOOLS = ['webSearch', 'allowLan', 'offline', 'conversationMode', 'showHebrewDate'];
const LOCAL_URL = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):\d{2,5}\/?$/;

function sanitize(patch, base) {
  const out = JSON.parse(JSON.stringify(base));
  if (!patch || typeof patch !== 'object') return out;
  for (const [k, v] of Object.entries(patch)) {
    if (ENUMS[k]) { if (ENUMS[k].includes(v)) out[k] = v; continue; }
    if (NUMS[k]) { const n = Number(v); if (Number.isFinite(n)) out[k] = Math.min(NUMS[k][1], Math.max(NUMS[k][0], n)); continue; }
    if (STRS[k] !== undefined) { if (typeof v === 'string') out[k] = v.slice(0, STRS[k]); continue; }
    if (BOOLS.includes(k)) { out[k] = !!v; continue; }
    if (k === 'ollamaUrl' || k === 'whisperUrl') { if (typeof v === 'string' && LOCAL_URL.test(v.trim())) out[k] = v.trim().replace(/\/$/, ''); continue; }
    if (k === 'openaiTtsModel' || k === 'openaiSttModel') { if (typeof v === 'string' && /^[\w.:-]{1,60}$/.test(v.trim())) out[k] = v.trim(); continue; }
    if (k === 'models' && v && typeof v === 'object') {
      for (const p of ENUMS.provider) if (typeof v[p] === 'string' && /^[\w.:\-/]{0,100}$/.test(v[p])) out.models[p] = v[p];
    }
  }
  return out;
}

class SettingsStore {
  constructor(dir) {
    this.file = path.join(dir, 'settings.json');
    let loaded = {};
    try { loaded = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { loaded = {}; }
    this.data = sanitize(loaded, DEFAULTS);
  }
  get() { return JSON.parse(JSON.stringify(this.data)); }
  set(patch) {
    this.data = sanitize(patch, this.data);
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
    return this.get();
  }
}

module.exports = { SettingsStore, DEFAULTS, sanitize };
