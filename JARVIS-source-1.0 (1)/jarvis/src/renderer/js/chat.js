// Conversation – kept ONLY in memory. Nothing here is ever written to disk.
// "New conversation" or closing the app erases it.
import { h, toast } from './dom.js';
import { renderBlocks } from './render.js';

const MD = () => window.JarvisMarkdown;

function domain(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } }

export class Chat {
  constructor({ logEl, t, onAction, describeAction }) {
    this.log = logEl;
    this.t = t;
    this.onAction = onAction;
    this.describeAction = describeAction;
    this.messages = [];
    this._pending = new Set();
    this._raf = 0;
  }

  history() {
    return this.messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content && !m.failed)
      .map((m) => ({ role: m.role, content: m.content }));
  }

  get isEmpty() { return this.messages.length === 0; }

  clear() {
    this.messages = [];
    this.log.replaceChildren();
  }

  _scroll() { this.log.scrollTop = this.log.scrollHeight; }

  addUser(text, { mode } = {}) {
    const el = h('div', { class: 'msg user' }, mode && mode !== 'chat' ? h('div', { class: 'who', text: this.t('mode.' + mode) }) : null, h('div', { class: 'body', dir: 'auto', text }));
    this.log.append(el);
    const m = { id: 'u' + this.messages.length, role: 'user', content: text, el };
    this.messages.push(m);
    this._scroll();
    return m;
  }

  notice(text) {
    this.log.append(h('div', { class: 'msg notice', text }));
    this._scroll();
  }

  startAssistant(id, name) {
    const body = h('div', { class: 'body' }, h('span', { class: 'typing' }, h('i'), h('i'), h('i')));
    const el = h('div', { class: 'msg assistant' }, h('div', { class: 'who', text: name }), body);
    this.log.append(el);
    const m = { id, role: 'assistant', content: '', el, body, sources: new Map(), results: new Map(), done: false, usage: {} };
    this.messages.push(m);
    this._scroll();
    return m;
  }

  get(id) { return this.messages.find((m) => m.id === id); }

  append(id, delta) {
    const m = this.get(id);
    if (!m || m.done) return;
    m.content += delta;
    this._pending.add(m);
    if (!this._raf) {
      this._raf = setTimeout(() => {
        this._raf = 0;
        for (const p of this._pending) this._render(p, false);
        this._pending.clear();
        this._scroll();
      }, 70);
    }
  }

  addSource(id, ev) {
    const m = this.get(id);
    if (!m || !ev.url) return;
    const map = ev.type === 'source' ? m.sources : m.results;
    if (!map.has(ev.url) && map.size < 30) map.set(ev.url, ev.title || '');
  }

  addUsage(id, ev) {
    const m = this.get(id);
    if (!m) return;
    if (ev.input) m.usage.input = ev.input;
    if (ev.output) m.usage.output = ev.output;
  }

  _render(m, final) {
    const blocks = MD().parse(m.content);
    const frag = renderBlocks(blocks, {
      t: this.t, toast,
      describeAction: this.describeAction,
      onSaveSlides: final ? () => this.exportAs(m, 'pptx') : null,
    });
    m.body.replaceChildren(frag);
    if (!final) {
      const last = m.body.lastElementChild;
      if (last) last.classList.add('cursor'); else m.body.append(h('span', { class: 'cursor' }));
    }
    return blocks;
  }

  finish(id) {
    const m = this.get(id);
    if (!m || m.done) return null;
    m.done = true;
    this._pending.delete(m);
    if (!m.content.trim()) { m.body.replaceChildren(h('span', { class: 'muted', text: this.t('chat.empty') })); m.failed = true; return null; }
    const blocks = this._render(m, true);

    // sources: citations first, otherwise the search results
    const list = m.sources.size ? m.sources : m.results;
    if (list.size) {
      const box = h('div', { class: 'sources' });
      let n = 0;
      for (const [url, title] of list) {
        if (n++ >= 8) break;
        box.append(h('span', { class: 'src', title: title ? `${title}\n${url}` : url, text: domain(url), onclick: () => window.jarvis.openExternal(url) }));
      }
      m.el.append(box);
    }

    // actions bar
    const has = (t) => blocks.some((b) => b.t === t);
    const bar = h('div', { class: 'msg-actions' },
      h('button', { text: this.t('chat.copy'), onclick: () => navigator.clipboard.writeText(m.content).then(() => toast(this.t('chat.copied'), { kind: 'ok', ms: 1500 })).catch(() => {}) }),
      h('button', { text: this.t('chat.speak'), onclick: () => this.onSpeak && this.onSpeak(m) }),
      h('button', { text: 'Word', onclick: () => this.exportAs(m, 'docx') }),
      h('button', { text: 'PDF', onclick: () => this.exportAs(m, 'pdf') }),
      (has('table') || has('chart')) ? h('button', { text: 'Excel', onclick: () => this.exportAs(m, 'xlsx') }) : null,
      has('slides') ? h('button', { text: 'PowerPoint', onclick: () => this.exportAs(m, 'pptx') }) : null,
      h('button', { text: 'Markdown', onclick: () => this.exportAs(m, 'md') }),
      m.usage.input || m.usage.output ? h('span', { class: 'meta', title: this.t('chat.tokens'), text: `↑${m.usage.input || 0} ↓${m.usage.output || 0}` }) : null,
    );
    m.el.append(bar);

    for (const b of blocks) if (b.t === 'action' && this.onAction) this.onAction(b.action);
    this._scroll();
    return blocks;
  }

  fail(id, text) {
    let m = this.get(id);
    if (!m) m = this.startAssistant(id, '');
    m.done = true; m.failed = true;
    this._pending.delete(m);
    m.el.classList.add('error');
    if (m.content.trim()) { this._render(m, true); m.el.append(h('div', { class: 'muted', text: text })); }
    else m.body.replaceChildren(h('span', { text }));
    this._scroll();
  }

  titleFor(m) {
    const blocks = MD().parse(m.content);
    const hd = blocks.find((b) => b.t === 'heading');
    if (hd) return MD().inlineText(hd.c).slice(0, 60);
    const idx = this.messages.indexOf(m);
    for (let i = idx - 1; i >= 0; i--) if (this.messages[i].role === 'user') return this.messages[i].content.replace(/\s+/g, ' ').slice(0, 50);
    return 'JARVIS';
  }

  async exportAs(m, format) {
    const res = await window.jarvis.exportFile({ format, markdown: m.content, title: this.titleFor(m) });
    if (res && res.ok) {
      toast(`${this.t('files.saved')}: ${res.name}`, { kind: 'ok', ms: 7000, action: { label: this.t('files.open'), fn: () => window.jarvis.openOutput(res.name) } });
      if (this.onExported) this.onExported();
    } else {
      const key = res && res.code === 'NO_TABLE' ? 'files.noTable' : res && res.code === 'NO_SLIDES' ? 'files.noSlides' : 'files.failed';
      toast(this.t(key) + (res && res.message && key === 'files.failed' ? ` (${res.message})` : ''), { kind: 'err' });
    }
  }
}
