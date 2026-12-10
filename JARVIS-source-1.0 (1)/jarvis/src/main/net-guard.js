'use strict';
/*
 * JARVIS – Network guard.
 * EVERY outgoing request of the app goes through here. Only an explicit allowlist
 * of hosts is reachable; HTTPS is mandatory for internet hosts; redirects are refused
 * (so an allowed host cannot bounce a request elsewhere); the "offline" switch blocks
 * all internet traffic (local Ollama / local Whisper still work).
 * A transparency log keeps WHAT was sent WHERE (service, host, purpose, size) – never content –
 * in memory only.
 */

const REMOTE_HOSTS = new Map([
  ['api.anthropic.com', 'Claude (Anthropic)'],
  ['api.openai.com', 'OpenAI'],
  ['generativelanguage.googleapis.com', 'Gemini (Google)'],
  ['geocoding-api.open-meteo.com', 'Open-Meteo (weather)'],
  ['api.open-meteo.com', 'Open-Meteo (weather)'],
]);

class NetBlockedError extends Error {
  constructor(reason, url) {
    super(`Network request blocked (${reason})`);
    this.code = 'NET_BLOCKED';
    this.reason = reason;
    this.url = url;
  }
}

function isLoopback(host) {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  return h === 'localhost' || h === '::1' || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h);
}

function isPrivateLan(host) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if ([m[1], m[2], m[3], m[4]].some((x) => Number(x) > 255)) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function bodySize(body) {
  if (body == null) return 0;
  if (typeof body === 'string') return Buffer.byteLength(body);
  if (body instanceof ArrayBuffer) return body.byteLength;
  if (ArrayBuffer.isView(body)) return body.byteLength;
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    let n = 0;
    for (const [, v] of body.entries()) n += typeof v === 'string' ? Buffer.byteLength(v) : (v.size || 0);
    return n;
  }
  return 0;
}

function createNetGuard(options = {}) {
  const fetchImpl = options.fetchImpl || ((...a) => globalThis.fetch(...a));
  let offline = !!options.offline;
  let allowLan = !!options.allowLan;
  const log = [];
  const listeners = new Set();

  function check(urlStr) {
    let u;
    try { u = new URL(String(urlStr)); } catch { throw new NetBlockedError('invalid-url', urlStr); }
    if (u.username || u.password) throw new NetBlockedError('credentials-in-url', urlStr);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new NetBlockedError('protocol', urlStr);
    const host = u.hostname.toLowerCase();

    if (isLoopback(host)) return { kind: 'local', service: 'Local (this computer)', host };
    if (isPrivateLan(host)) {
      if (!allowLan) throw new NetBlockedError('lan-disabled', urlStr);
      return { kind: 'lan', service: 'Local network', host };
    }
    if (offline) throw new NetBlockedError('offline', urlStr);
    if (u.protocol !== 'https:') throw new NetBlockedError('https-required', urlStr);
    if (u.port && u.port !== '443') throw new NetBlockedError('port', urlStr);
    const service = REMOTE_HOSTS.get(host);
    if (!service) throw new NetBlockedError('host-not-allowed', urlStr);
    return { kind: 'remote', service, host };
  }

  async function guardedFetch(url, init = {}, purpose = '') {
    let info;
    try {
      info = check(url);
    } catch (e) {
      record({ blocked: true, reason: e.reason, host: safeHost(url), purpose });
      throw e;
    }
    record({ blocked: false, service: info.service, host: info.host, kind: info.kind, purpose, bytesOut: bodySize(init.body) });
    return fetchImpl(url, { ...init, redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer' });
  }

  function safeHost(url) { try { return new URL(String(url)).hostname; } catch { return '?'; } }

  function record(entry) {
    const e = { time: new Date().toISOString(), ...entry };
    log.push(e);
    if (log.length > 300) log.shift();
    for (const fn of listeners) { try { fn(e); } catch { /* ignore */ } }
  }

  return {
    check,
    fetch: guardedFetch,
    setOffline(v) { offline = !!v; record({ blocked: false, service: 'JARVIS', host: '-', purpose: v ? 'offline-on' : 'offline-off', bytesOut: 0 }); },
    isOffline: () => offline,
    setAllowLan(v) { allowLan = !!v; },
    getLog: () => log.slice(),
    clearLog() { log.length = 0; },
    onRecord(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

module.exports = { createNetGuard, NetBlockedError, REMOTE_HOSTS, isLoopback, isPrivateLan };
