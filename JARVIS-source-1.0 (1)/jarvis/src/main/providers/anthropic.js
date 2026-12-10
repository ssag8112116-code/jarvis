'use strict';
const { sseEvents, ensureOk } = require('./stream');

const BASE = 'https://api.anthropic.com';
const VERSION = '2023-06-01';

function buildChat({ apiKey, model, system, messages, webSearch, maxTokens }) {
  const body = {
    model,
    max_tokens: maxTokens || 4096,
    system,
    messages: messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
    stream: true,
  };
  if (webSearch) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }];
  return {
    url: `${BASE}/v1/messages`,
    init: {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': VERSION, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
  };
}

async function readStream(res, emit) {
  await ensureOk(res, 'Claude');
  for await (const { data } of sseEvents(res.body)) {
    let j;
    try { j = JSON.parse(data); } catch { continue; }
    switch (j.type) {
      case 'content_block_start': {
        const b = j.content_block || {};
        if (b.type === 'server_tool_use') emit({ type: 'status', status: 'searching' });
        if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
          for (const r of b.content) if (r && r.url) emit({ type: 'result', url: r.url, title: r.title || '' });
        }
        break;
      }
      case 'content_block_delta': {
        const d = j.delta || {};
        if (d.type === 'text_delta' && d.text) emit({ type: 'text', text: d.text });
        else if (d.type === 'citations_delta' && d.citation && d.citation.url) emit({ type: 'source', url: d.citation.url, title: d.citation.title || '' });
        break;
      }
      case 'message_delta':
        if (j.usage) emit({ type: 'usage', output: j.usage.output_tokens || 0 });
        break;
      case 'message_start':
        if (j.message && j.message.usage) emit({ type: 'usage', input: j.message.usage.input_tokens || 0 });
        break;
      case 'error':
        throw new Error((j.error && j.error.message) || 'Claude stream error');
      case 'message_stop':
        return;
      default: break;
    }
  }
}

function buildListModels(apiKey) {
  return { url: `${BASE}/v1/models?limit=100`, init: { headers: { 'x-api-key': apiKey, 'anthropic-version': VERSION } } };
}
async function parseModels(res) {
  await ensureOk(res, 'Claude');
  const j = await res.json();
  return (j.data || []).map((m) => m.id).filter(Boolean);
}

module.exports = { id: 'anthropic', buildChat, readStream, buildListModels, parseModels, supportsSearch: true };
