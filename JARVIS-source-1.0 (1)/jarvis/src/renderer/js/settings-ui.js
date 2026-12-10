// Settings window. Every control is real and saved immediately (preferences only – never conversations).
import { $, $$, h, toast } from './dom.js';

export class SettingsUI {
  constructor({ t, getSpeaker, onChange, runSelfTest }) {
    this.t = t;
    this.getSpeaker = getSpeaker;
    this.onChange = onChange;
    this.runSelfTest = runSelfTest;
    this.s = {};
    this.keys = {};
    this.root = $('#settings');
    this._saveTimer = null;
    this._bind();
  }

  open(tab) {
    this.root.classList.remove('hidden');
    this._fillVoices();
    if (tab) this._tab(tab);
    this.refreshNetLog();
  }
  close() { this.root.classList.add('hidden'); }
  get isOpen() { return !this.root.classList.contains('hidden'); }

  load(info) {
    this.s = info.settings;
    this.keys = info.keys;
    this.info = info;
    for (const el of $$('[data-key]', this.root)) {
      const v = this.s[el.dataset.key];
      if (el.type === 'checkbox') el.checked = !!v;
      else if (v !== undefined) el.value = String(v);
    }
    $('#model-input').value = this.s.models[this.s.provider] || '';
    this._keysStatus();
    this._disclosure();
    $('#data-paths').textContent = `${this.t('set.dataDir')}: ${info.dataDir}`;
    this._renderHelp();
  }

  _tab(name) {
    for (const b of $$('[data-stab]', this.root)) b.classList.toggle('active', b.dataset.stab === name);
    for (const p of $$('[data-spane]', this.root)) p.classList.toggle('active', p.dataset.spane === name);
  }

  _bind() {
    $('#set-close').addEventListener('click', () => this.close());
    this.root.addEventListener('mousedown', (e) => { if (e.target === this.root) this.close(); });
    for (const b of $$('[data-stab]', this.root)) b.addEventListener('click', () => this._tab(b.dataset.stab));

    for (const el of $$('[data-key]', this.root)) {
      const ev = el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'range' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        const k = el.dataset.key;
        let v = el.type === 'checkbox' ? el.checked : el.value;
        if (el.type === 'range' || k === 'fps') v = Number(v);
        this._patch({ [k]: v }, ev === 'input' ? 700 : 0);
        if (k === 'provider') { $('#model-input').value = this.s.models[v] || ''; this._disclosure(); $('#model-list').replaceChildren(); }
        if (k === 'ttsEngine' || k === 'sttEngine') this._disclosure();
      });
    }

    $('#model-input').addEventListener('input', () => {
      const v = $('#model-input').value.trim();
      if (/^[\w.:\-/]{0,100}$/.test(v)) this._patch({ models: { ...this.s.models, [this.s.provider]: v } }, 600);
    });

    $('#model-refresh').addEventListener('click', async () => {
      const btn = $('#model-refresh'); btn.disabled = true;
      const res = await window.jarvis.listModels(this.s.provider);
      btn.disabled = false;
      if (!res.ok) { toast(this.t('err.' + (res.code || 'ERROR'), { msg: res.message }) || res.message, { kind: 'err', ms: 7000 }); return; }
      $('#model-list').replaceChildren(...res.models.map((m) => h('option', { value: m })));
      toast(this.t('set.modelsFound', { n: res.models.length }), { kind: 'ok' });
      if (!$('#model-input').value && res.models[0]) { $('#model-input').value = res.models[0]; $('#model-input').dispatchEvent(new Event('input')); }
    });

    for (const row of $$('.key-row', this.root)) {
      const btn = $('button', row); const inp = $('input', row);
      btn.addEventListener('click', async () => {
        try {
          this.keys = await window.jarvis.setKey(row.dataset.provider, inp.value.trim());
          inp.value = '';
          this._keysStatus();
          toast(this.t('set.keySaved'), { kind: 'ok' });
          if (this.onChange) this.onChange(this.s, this.keys);
        } catch { toast(this.t('set.keyInvalid'), { kind: 'err' }); }
      });
    }

    $('#voice-test').addEventListener('click', () => {
      const sp = this.getSpeaker();
      sp.cancel();
      sp.enqueue(this.s.uiLang === 'en' ? 'Good evening. All systems are online and ready, sir.' : 'ערב טוב. כל המערכות פועלות ומוכנות, אדוני.');
    });

    $('#selftest').addEventListener('click', () => this._selfTest());
    $('#clear-session').addEventListener('click', async () => { await window.jarvis.clearSession(); if (this.onClearSession) this.onClearSession(); toast(this.t('set.sessionCleared'), { kind: 'ok' }); this.refreshNetLog(); });
    $('#wipe-keys').addEventListener('click', async () => { this.keys = await window.jarvis.wipeKeys(); this._keysStatus(); toast(this.t('set.keysWiped'), { kind: 'ok' }); if (this.onChange) this.onChange(this.s, this.keys); });
    $('#netlog-refresh').addEventListener('click', () => this.refreshNetLog());
    $('#netlog-clear').addEventListener('click', async () => { await window.jarvis.clearNetLog(); this.refreshNetLog(); });
  }

  _patch(patch, delay) {
    Object.assign(this.s, patch);
    clearTimeout(this._saveTimer);
    const run = async () => {
      this.s = await window.jarvis.setSettings(patch);
      if (this.onChange) this.onChange(this.s, this.keys);
    };
    if (delay) this._saveTimer = setTimeout(run, delay); else run();
  }

  _keysStatus() {
    for (const row of $$('.key-row', this.root)) {
      const st = $('.key-status', row);
      const has = !!this.keys[row.dataset.provider];
      st.textContent = has ? (this.keys.persistent ? this.t('set.keyStoredEnc') : this.t('set.keyStoredMem')) : this.t('set.keyNone');
      st.classList.toggle('ok', has);
    }
  }

  _disclosure() {
    const p = this.s.provider;
    const lines = [this.t('disc.' + p)];
    if (this.s.ttsEngine === 'openai') lines.push(this.t('disc.ttsOpenai'));
    if (this.s.sttEngine === 'openai') lines.push(this.t('disc.sttOpenai'));
    if (this.s.sttEngine === 'whisper-local') lines.push(this.t('disc.sttLocal'));
    lines.push(this.t('disc.weather'));
    $('#provider-disclosure').textContent = lines.join('\n\n');
  }

  _fillVoices() {
    const sp = this.getSpeaker();
    const voices = sp.listVoices();
    for (const [id, lang, key] of [['#voice-he', 'he', 'ttsVoiceHe'], ['#voice-en', 'en', 'ttsVoiceEn']]) {
      const sel = $(id);
      const list = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
      sel.replaceChildren(h('option', { value: '', text: this.t('set.auto') + (list.length ? '' : ' – ' + this.t('set.noVoice')) }),
        ...list.map((v) => h('option', { value: v.name, text: `${v.name}${v.local ? '' : ' (online)'}` })));
      sel.value = this.s[key] || '';
    }
  }

  async refreshNetLog() {
    const log = await window.jarvis.netLog();
    const box = $('#netlog');
    box.replaceChildren(...log.slice(-150).reverse().map((e) => h('div', { class: e.blocked ? 'b' : '',
      text: `${e.time.slice(11, 19)}  ${e.blocked ? 'BLOCKED ' + (e.reason || '') : (e.service || '')}  ${e.host || ''}  ${e.purpose || ''}${e.bytesOut ? '  ↑' + e.bytesOut + 'B' : ''}` })));
    if (!log.length) box.append(h('div', { text: this.t('set.netLogEmpty') }));
  }

  async _selfTest() {
    const out = $('#selftest-out');
    out.replaceChildren(h('div', { class: 'hint', text: this.t('set.selfTestRunning') }));
    const report = await this.runSelfTest();
    const modeText = this.t('mode.os.' + report.mode);
    out.replaceChildren(
      h('div', { class: 'st-summary', text: `${this.t('set.selfTestSummary', { passed: report.passed, total: report.total })}\n${modeText}` }),
      ...report.results.map((r) => h('div', { class: 'st-item' },
        h('span', { class: 'r ' + (r.ok ? 'ok' : 'bad'), text: r.ok ? 'PASS' : 'FAIL' }),
        h('span', { text: this.t('st.' + r.id.split(':')[0]) }),
        h('span', { class: 'd', text: (r.id.includes(':') ? r.id.slice(r.id.indexOf(':') + 1) + ' → ' : '') + r.detail }))));
  }

  _renderHelp() {
    const box = $('#help');
    const sections = this.t('help.sections');
    box.replaceChildren(...(Array.isArray(sections) ? sections : []).map((s) => h('div', null, h('h3', { text: s.title }), ...s.lines.map((l) => h('p', { text: l })))));
  }
}
