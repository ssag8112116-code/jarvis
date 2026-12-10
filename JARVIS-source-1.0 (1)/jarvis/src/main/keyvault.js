'use strict';
/*
 * JARVIS – API keys vault.
 * Keys are encrypted with the operating system (Windows DPAPI via Electron safeStorage),
 * bound to the current Windows user. Keys are NEVER sent to the UI (renderer) –
 * the UI only learns whether a key exists. If OS encryption is unavailable, keys are kept
 * in memory for this session only and never written to disk.
 */
const fs = require('node:fs');
const path = require('node:path');

const PROVIDERS = ['anthropic', 'openai', 'gemini'];

class KeyVault {
  constructor(dir, safeStorage) {
    this.file = path.join(dir, 'keys.enc');
    this.safe = safeStorage;
    this.mem = {};
    this.persistent = !!(safeStorage && safeStorage.isEncryptionAvailable && safeStorage.isEncryptionAvailable());
    if (this.persistent && fs.existsSync(this.file)) {
      try {
        const plain = this.safe.decryptString(fs.readFileSync(this.file));
        const obj = JSON.parse(plain);
        for (const p of PROVIDERS) if (typeof obj[p] === 'string') this.mem[p] = obj[p];
      } catch { this.mem = {}; }
    }
  }

  _save() {
    if (!this.persistent) return;
    const data = this.safe.encryptString(JSON.stringify(this.mem));
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, this.file);
  }

  set(provider, key) {
    if (!PROVIDERS.includes(provider)) throw new Error('unknown provider');
    const k = String(key || '').trim();
    if (k && (k.length < 10 || k.length > 400 || /\s/.test(k))) throw new Error('invalid key format');
    if (k) this.mem[provider] = k; else delete this.mem[provider];
    this._save();
    return this.status();
  }

  get(provider) { return this.mem[provider] || ''; }

  status() {
    const s = { persistent: this.persistent };
    for (const p of PROVIDERS) s[p] = !!this.mem[p];
    return s;
  }

  wipe() {
    this.mem = {};
    try { fs.rmSync(this.file, { force: true }); } catch { /* ignore */ }
    return this.status();
  }
}

module.exports = { KeyVault, PROVIDERS };
