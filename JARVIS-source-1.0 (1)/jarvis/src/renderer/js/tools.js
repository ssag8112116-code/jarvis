// Timers, alarms, internal reminders (in memory only), calculator and the outputs list.
import { $, $$, h, toast } from './dom.js';
import { beep } from './audio.js';

const pad = (n) => String(n).padStart(2, '0');
function fmtDur(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const hh = Math.floor(s / 3600); const mm = Math.floor((s % 3600) / 60); const ss = s % 60;
  return hh ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
}
function nextAt(hhmm) {
  const [hh, mm] = hhmm.split(':').map(Number);
  const d = new Date(); d.setHours(hh, mm, 0, 0);
  if (d.getTime() <= Date.now() + 500) d.setDate(d.getDate() + 1);
  return d.getTime();
}

export class Tools {
  constructor({ t, onFire }) {
    this.t = t;
    this.onFire = onFire;    // (item) => void   (speaks + shows the alert)
    this.items = [];
    this.seq = 1;
    this._bindTimers();
    this._bindCalc();
    this._bindFiles();
    setInterval(() => this._tick(), 250);
  }

  // ------------------------------------------------ timers / alarms / reminders
  add(action) {
    const now = Date.now();
    let item;
    if (action.type === 'timer') item = { kind: 'timer', start: now, due: now + action.seconds * 1000, label: action.label };
    else if (action.type === 'alarm') item = { kind: 'alarm', start: now, due: nextAt(action.time), label: action.label, time: action.time };
    else if (action.type === 'reminder') {
      const due = action.minutes ? now + action.minutes * 60000 : nextAt(action.time);
      item = { kind: 'reminder', start: now, due, label: action.label };
    } else return null;
    item.id = this.seq++;
    this.items.push(item);
    this.items.sort((a, b) => a.due - b.due);
    this._renderList();
    return item;
  }

  describe(action) {
    const t = this.t;
    if (action.type === 'timer') return `${t('tools.kindTimer')} · ${fmtDur(action.seconds * 1000)}${action.label ? ' · ' + action.label : ''}`;
    if (action.type === 'alarm') return `${t('tools.kindAlarm')} · ${action.time}${action.label ? ' · ' + action.label : ''}`;
    if (action.type === 'reminder') return `${t('tools.kindReminder')} · ${action.minutes ? t('tools.inMinutes', { n: action.minutes }) : action.time}${action.label ? ' · ' + action.label : ''}`;
    return '';
  }

  remove(id) { this.items = this.items.filter((x) => x.id !== id); this._renderList(); }

  _tick() {
    const now = Date.now();
    const due = this.items.filter((x) => x.due <= now);
    if (due.length) {
      this.items = this.items.filter((x) => x.due > now);
      for (const it of due) { beep(); this.onFire && this.onFire(it); }
      this._renderList();
    }
    for (const el of $$('#tm-list .tm')) {
      const it = this.items.find((x) => x.id === Number(el.dataset.id));
      if (!it) continue;
      $('.t', el).textContent = it.kind === 'timer' ? fmtDur(it.due - now) : new Date(it.due).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      const pct = Math.min(100, ((now - it.start) / (it.due - it.start)) * 100);
      $('.bar i', el).style.width = pct + '%';
    }
  }

  _renderList() {
    const list = $('#tm-list');
    list.replaceChildren(...this.items.map((it) => h('div', { class: 'tm', dataset: { id: it.id } },
      h('div', { class: 'k', text: this.t('tools.kind' + it.kind[0].toUpperCase() + it.kind.slice(1)) }),
      h('div', { class: 't', text: '' }),
      h('div', { class: 'l', text: it.label || '' }),
      h('button', { class: 'icon-btn', title: this.t('tools.cancel'), text: '✕', onclick: () => this.remove(it.id) }),
      h('div', { class: 'bar' }, h('i')))));
    if (!this.items.length) list.append(h('div', { class: 'hint', text: this.t('tools.none') }));
    this._tick();
  }

  _bindTimers() {
    const kind = $('#tm-kind'); const min = $('#tm-min'); const time = $('#tm-time'); const lbl = $('#tm-min-label');
    const sync = () => {
      const isAlarm = kind.value === 'alarm';
      min.classList.toggle('hidden', isAlarm); lbl.classList.toggle('hidden', isAlarm); time.classList.toggle('hidden', !isAlarm);
    };
    kind.addEventListener('change', sync); sync();
    $('#tm-add').addEventListener('click', () => {
      const label = $('#tm-label').value.trim().slice(0, 200);
      let action;
      if (kind.value === 'alarm') action = { type: 'alarm', time: time.value || '07:00', label };
      else {
        const m = Number(min.value);
        if (!Number.isFinite(m) || m <= 0 || m > 1440) { toast(this.t('tools.badMinutes'), { kind: 'err' }); return; }
        action = kind.value === 'timer' ? { type: 'timer', seconds: Math.round(m * 60), label } : { type: 'reminder', minutes: Math.max(1, Math.round(m)), label };
      }
      this.add(action);
      $('#tm-label').value = '';
    });
    this._renderList();
  }

  // ------------------------------------------------ calculator
  _bindCalc() {
    const keys = ['7', '8', '9', '/', 'sqrt(', '4', '5', '6', '*', '^', '1', '2', '3', '-', '(', '0', '.', '%', '+', ')', 'sin(', 'cos(', 'tan(', 'log(', 'ln(', 'pi', 'e', '!', 'C', '='];
    const box = $('#calc-keys');
    const inp = $('#calc-in'); const out = $('#calc-out'); const hist = $('#calc-hist');
    const run = (commit) => {
      const src = inp.value.trim();
      if (!src) { out.textContent = '0'; out.classList.remove('err'); return; }
      try {
        const v = window.JarvisCalc.evaluate(src, { degrees: $('#calc-deg').checked });
        out.textContent = window.JarvisCalc.format(v); out.classList.remove('err');
        if (commit) {
          hist.prepend(h('div', { text: `${src} = ${window.JarvisCalc.format(v)}`, onclick: () => { inp.value = src; run(false); } }));
          while (hist.children.length > 30) hist.lastChild.remove();
          inp.value = window.JarvisCalc.format(v);
        }
      } catch {
        if (commit) { out.textContent = this.t('tools.calcError'); out.classList.add('err'); }
      }
    };
    for (const k of keys) {
      const cls = k === '=' ? 'eq' : /[/*\-+^%()!]/.test(k) ? 'op' : '';
      box.append(h('button', { class: cls, text: k.length > 1 && k.endsWith('(') ? k.slice(0, -1) : k, onclick: () => {
        if (k === 'C') { inp.value = ''; run(false); }
        else if (k === '=') run(true);
        else { inp.value += k; run(false); }
        inp.focus();
      } }));
    }
    inp.addEventListener('input', () => run(false));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(true); } });
    $('#calc-deg').addEventListener('change', () => run(false));
  }

  // ------------------------------------------------ outputs list
  _bindFiles() {
    $('#files-open').addEventListener('click', () => window.jarvis.openOutputsFolder());
    $('#files-refresh').addEventListener('click', () => this.refreshFiles());
  }

  async refreshFiles() {
    const list = await window.jarvis.listOutputs();
    const box = $('#files-list');
    box.replaceChildren(...list.slice(0, 200).map((f) => h('div', { class: 'file', title: f.name, onclick: () => window.jarvis.openOutput(f.name) },
      h('span', { class: 'n', text: f.name }), h('span', { class: 's', text: f.size > 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.ceil(f.size / 1024) + ' KB' }))));
    if (!list.length) box.append(h('div', { class: 'hint', text: this.t('files.none') }));
  }
}
