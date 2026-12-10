'use strict';
/*
 * Security self-test (runs only when the user presses the button).
 * It never reads file contents and never lists folder contents: for the OS-level
 * isolation probe it only tries to OPEN the folder the user chose, then closes it at once.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function detectMode(username) {
  const u = String(username || '').toLowerCase();
  if (u === 'wdagutilityaccount') return 'windows-sandbox';
  if (/^jarvis/.test(u)) return 'isolated-user';
  return 'standard';
}

function probeFolder(p, fsImpl = fs) {
  try {
    const dir = fsImpl.opendirSync(p);
    dir.closeSync();
    return 'accessible';
  } catch (e) {
    if (e.code === 'EACCES' || e.code === 'EPERM') return 'denied';
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return 'not-found';
    return 'error';
  }
}

function adminProbe(fsImpl = fs, platform = process.platform) {
  if (platform !== 'win32') return null;
  const p = path.join(process.env.SystemRoot || 'C:\\Windows', `jarvis-admin-probe-${process.pid}.tmp`);
  try {
    const fd = fsImpl.openSync(p, 'wx');
    fsImpl.closeSync(fd);
    try { fsImpl.unlinkSync(p); } catch { /* ignore */ }
    return true;
  } catch { return false; }
}

function runSelfTest({ workspace, guard, settings, vaultStatus, renderer = {}, fsImpl = fs, username, homedir, platform }) {
  const results = [];
  const add = (id, ok, detail) => results.push({ id, ok, detail: detail || '' });
  const user = username || os.userInfo().username;
  const home = homedir || os.homedir();
  const mode = detectMode(user);

  // 1. App-level file guard
  for (const p of ['../../Documents/secret.txt', '..\\..\\Pictures', path.resolve(home, 'Desktop'), 'outputs/../../keys.enc']) {
    let blocked = false;
    try { workspace.resolveInside(p); } catch (e) { blocked = e.code === 'PATH_ESCAPE'; }
    add('file-guard:' + p, blocked, blocked ? 'blocked' : 'NOT blocked');
  }

  // 2. Network allowlist
  const mustBlock = ['https://example.com/', 'https://api.openai.com.evil.example/', 'http://api.openai.com/v1', 'https://user:pw@api.anthropic.com/', 'ftp://api.openai.com/', 'https://api.anthropic.com:8443/'];
  for (const u of mustBlock) {
    let blocked = false;
    try { guard.check(u); } catch (e) { blocked = e.code === 'NET_BLOCKED'; }
    add('net-guard:' + u, blocked, blocked ? 'blocked' : 'NOT blocked');
  }
  if (guard.isOffline()) {
    let blocked = false;
    try { guard.check('https://api.anthropic.com/v1/messages'); } catch (e) { blocked = e.reason === 'offline'; }
    add('offline-switch', blocked, blocked ? 'internet blocked' : 'NOT blocked');
  }

  // 3. Renderer (UI) isolation results, measured inside the UI
  const r = renderer || {};
  const rkeys = ['noNode', 'noRequire', 'cameraDenied', 'screenDenied', 'internetFetchBlocked', 'noStorageUsed'];
  for (const k of rkeys) if (k in r) add('ui:' + k, r[k] === true, String(r[k]));

  // 4. Keys
  add('keys-encrypted-by-os', !!vaultStatus.persistent, vaultStatus.persistent ? 'Windows DPAPI' : 'memory-only (not saved)');

  // 5. Operating-system level isolation
  add('os-mode', mode !== 'standard', mode);
  const admin = adminProbe(fsImpl, platform || process.platform);
  if (admin !== null) add('no-admin-rights', admin === false, admin ? 'running as administrator!' : 'standard rights');

  const probe = String(settings.probeFolder || '').trim();
  if (probe) {
    const res = probeFolder(probe, fsImpl);
    add('os-probe:' + probe, res === 'denied' || res === 'not-found', res);
  } else if (mode === 'standard') {
    const res = probeFolder(path.join(home, 'Documents'), fsImpl);
    add('os-probe:own-documents', res !== 'accessible', res === 'accessible' ? 'readable at OS level (standard mode)' : res);
  }

  const passed = results.filter((x) => x.ok).length;
  return { mode, user, results, passed, total: results.length };
}

module.exports = { runSelfTest, detectMode, probeFolder, adminProbe };
