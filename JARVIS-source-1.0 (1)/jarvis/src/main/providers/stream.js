'use strict';
/* Stream helpers: Server-Sent Events and NDJSON over a WHATWG ReadableStream. */

async function* textChunks(body) {
  const decoder = new TextDecoder('utf-8');
  if (body && typeof body.getReader === 'function') {
    const reader = body.getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        yield decoder.decode(value, { stream: true });
      }
      const tail = decoder.decode();
      if (tail) yield tail;
    } finally {
      try { reader.releaseLock(); } catch { /* ignore */ }
    }
  } else if (body && body[Symbol.asyncIterator]) {
    for await (const chunk of body) yield typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
  }
}

async function* lines(body) {
  let buf = '';
  for await (const chunk of textChunks(body)) {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      let line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (line.endsWith('\r')) line = line.slice(0, -1);
      yield line;
    }
  }
  if (buf) yield buf.endsWith('\r') ? buf.slice(0, -1) : buf;
}

/** Yields { event, data } for each SSE message. */
async function* sseEvents(body) {
  let event = '';
  let data = [];
  for await (const line of lines(body)) {
    if (line === '') {
      if (data.length) yield { event: event || 'message', data: data.join('\n') };
      event = ''; data = [];
      continue;
    }
    if (line.startsWith(':')) continue;
    const idx = line.indexOf(':');
    const field = idx < 0 ? line : line.slice(0, idx);
    let value = idx < 0 ? '' : line.slice(idx + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }
  if (data.length) yield { event: event || 'message', data: data.join('\n') };
}

async function* ndjson(body) {
  for await (const line of lines(body)) {
    const t = line.trim();
    if (!t) continue;
    try { yield JSON.parse(t); } catch { /* skip malformed line */ }
  }
}

class ProviderError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code || 'PROVIDER_ERROR'; }
}

async function ensureOk(res, providerName) {
  if (res.ok) return res;
  let msg = '';
  try {
    const txt = await res.text();
    try {
      const j = JSON.parse(txt);
      msg = (j.error && (j.error.message || j.error)) || j.message || txt;
      if (Array.isArray(j) && j[0] && j[0].error) msg = j[0].error.message;
    } catch { msg = txt; }
  } catch { msg = ''; }
  const code = res.status === 401 || res.status === 403 ? 'AUTH' : res.status === 429 ? 'RATE_LIMIT'
    : res.status === 404 ? 'NOT_FOUND' : res.status >= 500 ? 'SERVER' : 'BAD_REQUEST';
  throw new ProviderError(`${providerName}: ${String(msg).slice(0, 400) || 'HTTP ' + res.status}`, res.status, code);
}

module.exports = { sseEvents, ndjson, lines, ensureOk, ProviderError };
