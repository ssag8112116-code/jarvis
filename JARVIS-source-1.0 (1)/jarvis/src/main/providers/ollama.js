'use strict';
/* Ollama – fully local models. Nothing leaves the computer. */
const { ndjson, ensureOk } = require('./stream');

function buildChat({ baseUrl, model, system, messages }) {
  return {
    url: `${baseUrl}/api/chat`,
    init: {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: true,
        messages: [{ role: 'system', content: system }, ...messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }))],
      }),
    },
  };
}

async function readStream(res, emit) {
  await ensureOk(res, 'Ollama');
  for await (const j of ndjson(res.body)) {
    if (j.error) throw new Error(`Ollama: ${j.error}`);
    if (j.message && j.message.content) emit({ type: 'text', text: j.message.content });
    if (j.done) {
      emit({ type: 'usage', input: j.prompt_eval_count || 0, output: j.eval_count || 0 });
      return;
    }
  }
}

function buildListModels(baseUrl) { return { url: `${baseUrl}/api/tags`, init: {} }; }
async function parseModels(res) {
  await ensureOk(res, 'Ollama');
  const j = await res.json();
  return (j.models || []).map((m) => m.name).filter(Boolean);
}

module.exports = { id: 'ollama', buildChat, readStream, buildListModels, parseModels, supportsSearch: false };
