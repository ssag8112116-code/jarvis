'use strict';
/* Chooses the provider, applies the network guard, streams events, supports abort. */
const anthropic = require('./anthropic');
const openai = require('./openai');
const gemini = require('./gemini');
const ollama = require('./ollama');
const { ProviderError } = require('./stream');

const PROVIDERS = { anthropic, openai, gemini, ollama };
const MAX_HISTORY_CHARS = 120000;

function trimHistory(messages) {
  const clean = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, 60000) }));
  let total = 0;
  const out = [];
  for (let i = clean.length - 1; i >= 0; i--) {
    total += clean[i].content.length;
    if (total > MAX_HISTORY_CHARS && out.length) break;
    out.unshift(clean[i]);
  }
  while (out.length && out[0].role !== 'user') out.shift(); // APIs expect the first turn to be the user
  return out;
}

/**
 * Run one chat turn.
 * @returns {Promise<{searchFallback:boolean}>}
 */
async function runChat({ provider, model, apiKey, baseUrl, system, messages, webSearch, guard, signal, emit, maxTokens }) {
  const p = PROVIDERS[provider];
  if (!p) throw new ProviderError('Unknown provider', 0, 'BAD_REQUEST');
  if (!model) throw new ProviderError('No model selected', 0, 'NO_MODEL');
  if (provider !== 'ollama' && !apiKey) throw new ProviderError('Missing API key', 0, 'NO_KEY');
  const history = trimHistory(messages);
  if (!history.length) throw new ProviderError('Empty conversation', 0, 'BAD_REQUEST');

  const useSearch = !!webSearch && p.supportsSearch && !guard.isOffline();
  const attempt = async (search) => {
    const req = p.buildChat({ apiKey, baseUrl, model, system, messages: history, webSearch: search, maxTokens });
    const res = await guard.fetch(req.url, { ...req.init, signal }, search ? 'chat+web-search' : 'chat');
    await p.readStream(res, emit);
  };

  try {
    await attempt(useSearch);
    return { searchFallback: false };
  } catch (e) {
    // If the model/account doesn't support the search tool, retry once without it.
    if (useSearch && e instanceof ProviderError && e.status === 400 && !(signal && signal.aborted)) {
      emit({ type: 'notice', notice: 'search-unavailable' });
      await attempt(false);
      return { searchFallback: true };
    }
    throw e;
  }
}

async function listModels({ provider, apiKey, baseUrl, guard }) {
  const p = PROVIDERS[provider];
  if (!p) return [];
  if (provider !== 'ollama' && !apiKey) throw new ProviderError('Missing API key', 0, 'NO_KEY');
  const req = provider === 'ollama' ? p.buildListModels(baseUrl) : p.buildListModels(apiKey);
  const res = await guard.fetch(req.url, req.init, 'list-models');
  return p.parseModels(res);
}

module.exports = { runChat, listModels, trimHistory, PROVIDERS };
