'use strict';
const { sseEvents, ensureOk } = require('./stream');

const BASE = 'https://generativelanguage.googleapis.com';

function buildChat({ apiKey, model, system, messages, webSearch, maxTokens }) {
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    generationConfig: { maxOutputTokens: maxTokens || 4096 },
  };
  if (webSearch) body.tools = [{ google_search: {} }];
  return {
    url: `${BASE}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    init: {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' }, // key in header, never in the URL
      body: JSON.stringify(body),
    },
  };
}

async function readStream(res, emit) {
  await ensureOk(res, 'Gemini');
  const seen = new Set();
  for await (const { data } of sseEvents(res.body)) {
    let j;
    try { j = JSON.parse(data); } catch { continue; }
    if (j.error) throw new Error(j.error.message || 'Gemini error');
    const cand = (j.candidates || [])[0];
    if (!cand) continue;
    const parts = (cand.content && cand.content.parts) || [];
    for (const p of parts) if (p.text && !p.thought) emit({ type: 'text', text: p.text });
    const gm = cand.groundingMetadata;
    if (gm) {
      if (gm.webSearchQueries && gm.webSearchQueries.length) emit({ type: 'status', status: 'searching' });
      for (const ch of gm.groundingChunks || []) {
        const w = ch.web;
        if (w && w.uri && !seen.has(w.uri)) { seen.add(w.uri); emit({ type: 'source', url: w.uri, title: w.title || '' }); }
      }
    }
    if (j.usageMetadata && cand.finishReason) emit({ type: 'usage', input: j.usageMetadata.promptTokenCount || 0, output: j.usageMetadata.candidatesTokenCount || 0 });
  }
}

function buildListModels(apiKey) {
  return { url: `${BASE}/v1beta/models?pageSize=200`, init: { headers: { 'x-goog-api-key': apiKey } } };
}
async function parseModels(res) {
  await ensureOk(res, 'Gemini');
  const j = await res.json();
  return (j.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => String(m.name || '').replace(/^models\//, ''))
    .filter((id) => /^gemini/i.test(id) && !/(embedding|tts|image|live|audio)/i.test(id));
}

module.exports = { id: 'gemini', buildChat, readStream, buildListModels, parseModels, supportsSearch: true };
