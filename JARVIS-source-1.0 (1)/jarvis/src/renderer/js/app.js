// J.A.R.V.I.S – UI controller.
import { $, $$, h, toast, uid } from './dom.js';
import { Orb } from './orb.js';
import { Mic, toWavBytes } from './audio.js';
import { Speaker } from './speaker.js';
import { Chat } from './chat.js';
import { Tools } from './tools.js';
import { Hud } from './hud.js';
import { SettingsUI } from './settings-ui.js';

const I18N = window.JarvisI18n;
let S = {};
let KEYS = {};
let lang = 'he';
const t = (k, vars) => I18N.t(lang, k, vars);

const mic = new Mic();
const speaker = new Speaker();
let state = 'idle';
let current = null;          // the answer being generated: { id, viaVoice, chunker, mode, provider }
let lastTurnViaVoice = false;
let translateMode = false;
let researchNext = false;

// ------------------------------------------------------------------ setup
const orb = new Orb($('#orb'), {
  getLevel: () => (mic.active ? mic.level : speaker.getLevel()),
  getWave: (out) => (mic.active ? mic.getWave(out) : speaker.getWave(out)),
});

const hud = new Hud({ t });
const tools = new Tools({ t, onFire: fireAlert });
const chat = new Chat({
  logEl: $('#log'), t,
  onAction: (a) => { tools.add(a); toast(t('tools.set') + ': ' + tools.describe(a), { kind: 'ok' }); },
  describeAction: (a) => tools.describe(a),
});
chat.onSpeak = (m) => { speaker.cancel(); speakText(window.JarvisMarkdown.toSpeechText(window.JarvisMarkdown.parse(m.content))); };
chat.onExported = () => tools.refreshFiles();

const settingsUI = new SettingsUI({
  t,
  getSpeaker: () => speaker,
  onChange: (s, keys) => applySettings(s, keys),
  runSelfTest: async () => window.jarvis.selfTest(await rendererChecks()),
});
settingsUI.onClearSession = () => newConversation(true);

function assistantName() { return lang === 'he' ? (S.assistantName || 'ג׳רוויס') : (S.assistantNameEn || 'JARVIS'); }

function setState(s) {
  state = s;
  for (const c of [...document.body.classList]) if (c.startsWith('state-')) document.body.classList.remove(c);
  document.body.classList.add('state-' + s);
  orb.setState(s);
  $('#state-label').textContent = t('state.' + s);
  $('#btn-stop').disabled = !(current || speaker.speaking || mic.active);
}

function applyI18n() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
  for (const el of $$('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of $$('[data-i18n-ph]')) el.placeholder = t(el.dataset.i18nPh);
  for (const el of $$('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  $('#log').dataset.empty = t('chat.emptyLog');
  const en = (S.assistantNameEn || 'JARVIS').trim();
  $('#brand-name').textContent = en.toUpperCase() === 'JARVIS' ? 'J.A.R.V.I.S' : en.toUpperCase();
  $('#state-label').textContent = t('state.' + state);
}

const PROVIDER_NAMES = { anthropic: 'Claude', openai: 'OpenAI', gemini: 'Gemini', ollama: 'Ollama' };

function voiceInputReady() {
  if (S.sttEngine === 'off') return false;
  if (S.sttEngine === 'openai') return !!KEYS.openai && !S.offline;
  return true;
}

function searchAvailable() { return S.provider !== 'ollama' && !S.offline; }

function updateStatus() {
  const net = $('#st-net');
  net.textContent = S.offline ? t('status.offline') : t('status.online');
  net.className = 'pill ' + (S.offline ? 'warn' : 'ok');
  const m = $('#st-model');
  const needsKey = S.provider !== 'ollama' && !KEYS[S.provider];
  m.textContent = `${PROVIDER_NAMES[S.provider]} · ${S.models[S.provider] || t('status.noModel')}${needsKey ? ' · ' + t('status.noKey') : ''}`;
  m.className = 'pill ' + (needsKey || (S.offline && S.provider !== 'ollama') ? 'warn' : '');
  const micPill = $('#st-mic');
  micPill.textContent = mic.active ? t('status.micLive') : (voiceInputReady() ? t('status.micOff') : t('status.micDisabled'));
  micPill.className = 'pill ' + (mic.active ? 'live' : '');
  $('#btn-net').setAttribute('aria-pressed', String(!!S.offline));
  $('#btn-search').setAttribute('aria-pressed', String(!!S.webSearch && searchAvailable()));
  $('#btn-search').disabled = !searchAvailable();
  for (const c of $$('[data-quick="news"], [data-quick="research"]')) c.disabled = !searchAvailable();
}

function applySettings(s, keys) {
  const langChanged = s.uiLang !== lang;
  S = s; if (keys) KEYS = keys;
  lang = s.uiLang;
  speaker.configure(s);
  orb.setFps(s.fps);
  hud.configure(s);
  if (langChanged) { applyI18n(); settingsUI.load({ ...settingsUI.info, settings: s, keys: KEYS }); tools._renderList(); }
  updateStatus();
}

// ------------------------------------------------------------------ conversation
function errorText(ev) {
  const prov = PROVIDER_NAMES[(current && current.provider) || S.provider];
  if (ev.code === 'NET_BLOCKED') return ev.reason === 'offline' ? t('err.offline') : t('err.NET_BLOCKED', { reason: ev.reason || '' });
  if (ev.code === 'ERROR' && /fetch failed|ECONNREFUSED/i.test(ev.message || '') && S.provider === 'ollama') return t('err.ollamaDown');
  if (ev.code === 'ERROR' && /fetch failed|ENOTFOUND|ETIMEDOUT|ECONNRESET/i.test(ev.message || '')) return t('err.network');
  const key = 'err.' + (ev.code || 'ERROR');
  const txt = t(key, { provider: prov, msg: ev.message || '' });
  return txt === key ? t('err.ERROR', { msg: ev.message || '' }) : txt;
}

async function send(text, opts = {}) {
  text = String(text || '').trim();
  if (!text) return;
  if (current) stopAll();
  speaker.cancel();
  let mode = opts.mode || (translateMode ? 'translate' : researchNext ? 'research' : 'chat');
  if (researchNext && mode === 'research') { researchNext = false; $('[data-quick="research"]').setAttribute('aria-pressed', 'false'); }
  chat.addUser(text, { mode });
  const id = uid();
  const speak = S.ttsEngine !== 'off' && (S.speakMode === 'always' || (S.speakMode === 'voice' && opts.viaVoice));
  current = { id, viaVoice: !!opts.viaVoice, chunker: speak ? new window.JarvisSpeechChunker.SpeechChunker() : null, mode, provider: S.provider };
  lastTurnViaVoice = !!opts.viaVoice;
  chat.startAssistant(id, assistantName());
  $('#caption').textContent = '';
  setState('thinking');
  try {
    await window.jarvis.chat({ id, messages: chat.history(), mode });
  } catch (e) {
    chat.fail(id, t('err.ERROR', { msg: String(e.message || e) }));
    current = null;
    setState('idle');
  }
}

function onAiEvent(ev) {
  if (!current || ev.id !== current.id) return;
  switch (ev.type) {
    case 'start': current.provider = ev.provider; break;
    case 'status': if (ev.status === 'searching') $('#caption').textContent = t('caption.searching'); break;
    case 'text':
      chat.append(ev.id, ev.text);
      if (current.chunker) for (const s of current.chunker.feed(ev.text)) speaker.enqueue(s);
      if (state === 'thinking' && speaker.speaking) setState('speaking');
      break;
    case 'source': case 'result': chat.addSource(ev.id, ev); break;
    case 'usage': chat.addUsage(ev.id, ev); break;
    case 'notice': chat.notice(t('notice.' + ev.notice)); break;
    case 'done':
      chat.finish(ev.id);
      if (current.chunker) for (const s of current.chunker.flush()) speaker.enqueue(s);
      endTurn();
      break;
    case 'error': chat.fail(ev.id, errorText(ev)); endTurn(); break;
    case 'aborted': chat.fail(ev.id, t('chat.stopped')); endTurn(); break;
    default: break;
  }
}

function endTurn() {
  current = null;
  if (speaker.speaking) setState('speaking');
  else afterIdle();
}

function afterIdle() {
  if (current || mic.active) return;
  setState('idle');
  $('#caption').textContent = '';
  if (S.conversationMode && lastTurnViaVoice && voiceInputReady()) setTimeout(() => { if (state === 'idle' && !current) startListening(true); }, 350);
}

speaker.onIdle = () => { if (!current) afterIdle(); };
speaker.onSentence = (text) => {
  $('#caption').textContent = text;
  if (state !== 'speaking' && !mic.active) setState('speaking');
};
speaker.onError = () => toast(t('err.tts'), { kind: 'err' });

function speakText(text) {
  if (!text || S.ttsEngine === 'off') return;
  const ch = new window.JarvisSpeechChunker.SpeechChunker();
  for (const s of [...ch.feed(text + '\n'), ...ch.flush()]) speaker.enqueue(s);
}

function stopAll() {
  if (current) window.jarvis.abort(current.id);
  speaker.cancel();
  if (mic.active) mic.stop(false);
  lastTurnViaVoice = false;
  if (!current) setState('idle');
}

function newConversation(silent) {
  stopAll();
  current = null;
  chat.clear();
  setState('idle');
  if (!silent) toast(t('chat.cleared'), { kind: 'ok' });
}

// ------------------------------------------------------------------ voice input
async function startListening(auto = false) {
  if (!voiceInputReady()) {
    toast(t('mic.notConfigured'), { action: { label: t('dock.settings'), fn: () => settingsUI.open('voice') }, ms: 8000 });
    return;
  }
  if (mic.active) return;
  speaker.cancel();
  $('#btn-mic').setAttribute('aria-pressed', 'true');
  $('#mic-live').classList.remove('hidden');
  setState('listening');
  $('#caption').textContent = auto ? t('caption.listeningAgain') : t('caption.listening');
  updateStatus();
  let samples = null;
  try {
    samples = await mic.listen({ silenceMs: S.silenceMs });
  } catch {
    toast(t('mic.denied'), { kind: 'err' });
  } finally {
    $('#btn-mic').setAttribute('aria-pressed', 'false');
    $('#mic-live').classList.add('hidden');
    updateStatus();
  }
  if (!samples || samples.length < 16000 * 0.35) { if (!current) { setState('idle'); $('#caption').textContent = ''; } return; }
  setState('transcribing');
  $('#caption').textContent = t('caption.transcribing');
  let wav = toWavBytes(samples);
  samples = null;
  const res = await window.jarvis.transcribe(wav);
  wav = null; // the recording is dropped here
  if (!res.ok) { toast(errorText(res), { kind: 'err', ms: 7000 }); setState('idle'); return; }
  const text = (res.text || '').trim();
  if (!text) { setState('idle'); $('#caption').textContent = t('caption.notHeard'); return; }
  $('#caption').textContent = text;
  send(text, { viaVoice: true });
}

function toggleMic() {
  if (mic.active) { mic.stop(true); return; }
  if (current || speaker.speaking) stopAll();   // barge-in: interrupt and listen
  startListening(false);
}

// ------------------------------------------------------------------ alerts
function fireAlert(item) {
  const kindName = t('tools.kind' + item.kind[0].toUpperCase() + item.kind.slice(1));
  $('#alert-title').textContent = kindName;
  $('#alert-text').textContent = item.label || t('tools.fired');
  $('#alert').classList.remove('hidden');
  if (S.ttsEngine !== 'off') speaker.enqueue(t('tools.firedSpeech', { kind: kindName, label: item.label || '' }));
}
$('#alert-ok').addEventListener('click', () => $('#alert').classList.add('hidden'));

// ------------------------------------------------------------------ self-test (UI part)
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
async function rendererChecks() {
  const r = {};
  r.noNode = typeof window.process === 'undefined';
  r.noRequire = typeof window.require === 'undefined' && typeof window.module === 'undefined';
  try { const st = await withTimeout(navigator.mediaDevices.getUserMedia({ video: true }), 3000); st.getTracks().forEach((x) => x.stop()); r.cameraDenied = false; } catch { r.cameraDenied = true; }
  try { const st = await withTimeout(navigator.mediaDevices.getDisplayMedia({ video: true }), 3000); st.getTracks().forEach((x) => x.stop()); r.screenDenied = false; } catch { r.screenDenied = true; }
  try { await withTimeout(fetch('https://example.com/', { mode: 'no-cors', cache: 'no-store' }), 5000); r.internetFetchBlocked = false; } catch { r.internetFetchBlocked = true; }
  try { r.noStorageUsed = window.localStorage.length === 0; } catch { r.noStorageUsed = true; }
  return r;
}

// ------------------------------------------------------------------ controls
const input = $('#input');
function autosize() { input.style.height = 'auto'; input.style.height = Math.min(160, input.scrollHeight) + 'px'; }
input.addEventListener('input', autosize);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); const v = input.value; input.value = ''; autosize(); send(v); }
});
$('#btn-send').addEventListener('click', () => { const v = input.value; input.value = ''; autosize(); send(v); input.focus(); });
$('#btn-stop').addEventListener('click', stopAll);
$('#btn-mic').addEventListener('click', toggleMic);
$('#btn-new').addEventListener('click', () => newConversation(false));
$('#btn-settings').addEventListener('click', () => settingsUI.open());
$('#btn-full').addEventListener('click', () => window.jarvis.toggleFullscreen());
$('#btn-panels').addEventListener('click', () => document.body.classList.toggle('panels-hidden'));
$('#btn-net').addEventListener('click', async () => {
  const s = await window.jarvis.setSettings({ offline: !S.offline });
  applySettings(s);
  settingsUI.load({ ...settingsUI.info, settings: s, keys: KEYS });
  toast(s.offline ? t('net.nowOffline') : t('net.nowOnline'), { kind: s.offline ? '' : 'ok' });
});
$('#btn-search').addEventListener('click', async () => {
  const s = await window.jarvis.setSettings({ webSearch: !S.webSearch });
  applySettings(s);
  settingsUI.load({ ...settingsUI.info, settings: s, keys: KEYS });
  toast(s.webSearch ? t('search.on') : t('search.off'));
});

for (const tab of $$('#panel-tools .tab')) {
  tab.addEventListener('click', () => {
    for (const x of $$('#panel-tools .tab')) x.classList.toggle('active', x === tab);
    for (const p of $$('#panel-tools .tabpane')) p.classList.toggle('active', p.dataset.pane === tab.dataset.tab);
    if (tab.dataset.tab === 'files') tools.refreshFiles();
  });
}

for (const chip of $$('[data-quick]')) {
  chip.addEventListener('click', () => {
    const q = chip.dataset.quick;
    if (q === 'news') send(t('quick.newsPrompt'), { mode: 'news' });
    else if (q === 'research') {
      researchNext = !researchNext;
      chip.setAttribute('aria-pressed', String(researchNext));
      if (researchNext) { toast(t('quick.researchArmed')); input.focus(); }
    } else if (q === 'translate') {
      translateMode = !translateMode;
      chip.setAttribute('aria-pressed', String(translateMode));
      toast(translateMode ? t('quick.translateOn') : t('quick.translateOff'));
    } else if (q === 'slides') {
      input.value = t('quick.slidesPrompt'); autosize(); input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  });
}

document.addEventListener('keydown', (e) => {
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);
  if (e.key === 'Escape') {
    if (!$('#alert').classList.contains('hidden')) $('#alert').classList.add('hidden');
    else if (settingsUI.isOpen) settingsUI.close();
    else stopAll();
  } else if (e.key === 'F11') { e.preventDefault(); window.jarvis.toggleFullscreen(); }
  else if (e.code === 'Space' && !typing && tag !== 'BUTTON' && !settingsUI.isOpen) { e.preventDefault(); toggleMic(); }
  else if (e.ctrlKey && e.key.toLowerCase() === 'l') { e.preventDefault(); input.focus(); }
  else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'n') { e.preventDefault(); newConversation(false); }
  else if (e.ctrlKey && e.key === ',') { e.preventDefault(); settingsUI.open(); }
});

window.jarvis.on('ai:event', onAiEvent);
window.jarvis.on('net:event', () => { if (settingsUI.isOpen) settingsUI.refreshNetLog(); });

// ------------------------------------------------------------------ boot
async function boot() {
  const info = await window.jarvis.getSettings();
  S = info.settings; KEYS = info.keys; lang = S.uiLang;
  speaker.configure(S);
  orb.setFps(S.fps);
  applyI18n();
  settingsUI.load(info);
  hud.configure(S);
  updateStatus();
  setState('idle');
  orb.start();

  const lines = [
    ['CORE SYSTEMS', 'ONLINE', 'ok'],
    ['UI SANDBOX', typeof window.process === 'undefined' ? 'ISOLATED' : 'WARNING', typeof window.process === 'undefined' ? 'ok' : 'warn'],
    ['NETWORK GUARD', S.offline ? 'OFFLINE MODE' : 'ALLOWLIST ACTIVE', 'ok'],
    ['API KEYS', KEYS.persistent ? 'OS-ENCRYPTED' : 'SESSION ONLY', 'ok'],
    ['AI ENGINE', `${PROVIDER_NAMES[S.provider].toUpperCase()} · ${S.models[S.provider] || '—'}`, S.provider === 'ollama' || KEYS[S.provider] ? 'ok' : 'warn'],
    ['MICROPHONE', 'OFF', 'ok'],
    ['MEMORY', 'CURRENT SESSION ONLY', 'ok'],
  ];
  const box = $('#boot-lines');
  lines.forEach(([k, v, cls], i) => {
    const row = h('div', null, `> ${k.padEnd(16, '.')} `, h('span', { class: cls, text: v }));
    row.style.animationDelay = (i * 0.14) + 's';
    box.append(row);
  });
  setTimeout(() => $('#boot').classList.add('done'), 1500);
  setTimeout(() => {
    $('#boot').remove();
    if (S.provider !== 'ollama' && !KEYS[S.provider]) toast(t('boot.needKey'), { ms: 10000, action: { label: t('dock.settings'), fn: () => settingsUI.open('ai') } });
  }, 2200);
  input.focus();
}

boot();
