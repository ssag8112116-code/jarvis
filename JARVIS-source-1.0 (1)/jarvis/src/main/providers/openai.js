'use strict';
const { sseEvents, ensureOk } = require('./stream');

const BASE = 'https://api.openai.com';

function buildChat({ apiKey, model, system, messages, webSearch, maxTokens }) {
  const body = {
    model,
    instructions: system,
    input: messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
    stream: true,
    store: false,                     // privacy: do not keep the response on OpenAI's servers as app state
    max_output_tokens: maxTokens || 4096,
  };
  if (webSearch) body.tools = [{ type: 'web_search' }];
  return {
    url: `${BASE}/v1/responses`,
    init: {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
  };
}

async function readStream(res, emit) {
  await ensureOk(res, 'OpenAI');
  for await (const { data } of sseEvents(res.body)) {
    if (data === '[DONE]') return;
    let j;
    try { j = JSON.parse(data); } catch { continue; }
    switch (j.type) {
      case 'response.output_text.delta':
        if (j.delta) emit({ type: 'text', text: j.delta });
        break;
      case 'response.output_text.annotation.added': {
        const a = j.annotation || {};
        if (a.type === 'url_citation' && a.url) emit({ type: 'source', url: a.url, title: a.title || '' });
        break;
      }
      case 'response.web_search_call.in_progress':
      case 'response.web_search_call.searching':
        emit({ type: 'status', status: 'searching' });
        break;
      case 'response.completed':
        if (j.response && j.response.usage) emit({ type: 'usage', input: j.response.usage.input_tokens || 0, output: j.response.usage.output_tokens || 0 });
        return;
      case 'response.failed':
        throw new Error((j.response && j.response.error && j.response.error.message) || 'OpenAI response failed');
      case 'error':
        throw new Error(j.message || (j.error && j.error.message) || 'OpenAI stream error');
      default: break;
    }
  }
}

function buildListModels(apiKey) {
  return { url: `${BASE}/v1/models`, init: { headers: { authorization: `Bearer ${apiKey}` } } };
}
async function parseModels(res) {
  await ensureOk(res, 'OpenAI');
  const j = await res.json();
  return (j.data || []).map((m) => m.id)
    .filter((id) => /^(gpt|o\d|chatgpt)/i.test(id) && !/(audio|realtime|transcribe|tts|image|embedding|search|moderation|instruct)/i.test(id))
    .sort();
}

/* Speech-to-text (only used when the user selects OpenAI for speech recognition). */
function buildTranscribe({ apiKey, wav, language, model }) {
  const fd = new FormData();
  fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'speech.wav');
  fd.append('model', model || 'gpt-4o-mini-transcribe');
  fd.append('response_format', 'json');
  if (language === 'he' || language === 'en') fd.append('language', language);
  return { url: `${BASE}/v1/audio/transcriptions`, init: { method: 'POST', headers: { authorization: `Bearer ${apiKey}` }, body: fd } };
}

/* Text-to-speech (only used when the user selects the OpenAI voice). */
function buildSpeech({ apiKey, text, voice, speed, instructions, model }) {
  return {
    url: `${BASE}/v1/audio/speech`,
    init: {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini-tts',
        voice: voice || 'onyx',
        input: String(text).slice(0, 4000),
        instructions: instructions || 'Speak in a deep, calm, elegant and confident male voice, like a refined British AI butler.',
        response_format: 'mp3',
        speed: Math.min(2, Math.max(0.5, Number(speed) || 1)),
      }),
    },
  };
}

module.exports = { id: 'openai', buildChat, readStream, buildListModels, parseModels, buildTranscribe, buildSpeech, supportsSearch: true };
