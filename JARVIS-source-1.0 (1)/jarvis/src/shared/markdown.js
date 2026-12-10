/*
 * JARVIS – Safe Markdown parser (shared by main + renderer).
 * Produces a plain AST. No HTML is ever passed through: every piece of text
 * is kept as text, so the renderer can build DOM nodes with textContent only.
 * Also contains strict validators for the special fenced blocks the model may emit:
 *   ```chart          – a chart spec rendered locally
 *   ```slides         – a slide deck spec that can be saved as PowerPoint
 *   ```jarvis-action  – timer / alarm / reminder (whitelisted, validated)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JarvisMarkdown = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_INPUT = 200000;
  const SAFE_URL = /^https?:\/\/[^\s<>"']+$/i;

  // ---------------------------------------------------------------- inline
  function findClosing(src, marker, from) {
    let i = from;
    while (i < src.length) {
      const idx = src.indexOf(marker, i);
      if (idx < 0) return -1;
      if (src[idx - 1] !== '\\') return idx;
      i = idx + marker.length;
    }
    return -1;
  }

  function parseInline(src, depth) {
    depth = depth || 0;
    const out = [];
    if (!src) return out;
    if (depth > 6) { out.push({ t: 'text', v: src }); return out; }
    let i = 0;
    let buf = '';
    const flush = () => { if (buf) { out.push({ t: 'text', v: buf }); buf = ''; } };

    while (i < src.length) {
      const c = src[i];
      const n = src[i + 1];

      if (c === '\\' && n && /[\\`*_[\]()#+\-.!|~>]/.test(n)) { buf += n; i += 2; continue; }

      if (c === '`') {
        const end = src.indexOf('`', i + 1);
        if (end > i) { flush(); out.push({ t: 'code', v: src.slice(i + 1, end) }); i = end + 1; continue; }
      }

      if ((c === '*' || c === '_') && n === c) {
        const end = findClosing(src, c + c, i + 2);
        if (end > i + 2) {
          flush(); out.push({ t: 'strong', c: parseInline(src.slice(i + 2, end), depth + 1) });
          i = end + 2; continue;
        }
      }

      if (c === '~' && n === '~') {
        const end = findClosing(src, '~~', i + 2);
        if (end > i + 2) {
          flush(); out.push({ t: 'del', c: parseInline(src.slice(i + 2, end), depth + 1) });
          i = end + 2; continue;
        }
      }

      if ((c === '*' || c === '_') && n && n !== ' ' && n !== c) {
        const prev = src[i - 1];
        const wordBefore = prev && /[\p{L}\p{N}]/u.test(prev);
        if (!(c === '_' && wordBefore)) {
          const end = findClosing(src, c, i + 1);
          if (end > i + 1 && src[end - 1] !== ' ') {
            const after = src[end + 1];
            if (!(c === '_' && after && /[\p{L}\p{N}]/u.test(after))) {
              flush(); out.push({ t: 'em', c: parseInline(src.slice(i + 1, end), depth + 1) });
              i = end + 1; continue;
            }
          }
        }
      }

      if (c === '[') {
        const close = src.indexOf('](', i + 1);
        if (close > i) {
          const end = src.indexOf(')', close + 2);
          if (end > close) {
            const href = src.slice(close + 2, end).trim();
            const label = src.slice(i + 1, close);
            flush();
            if (SAFE_URL.test(href)) out.push({ t: 'link', href, c: parseInline(label, depth + 1) });
            else out.push(...parseInline(label, depth + 1));
            i = end + 1; continue;
          }
        }
      }

      if ((c === 'h' || c === 'H') && /^https?:\/\//i.test(src.slice(i, i + 8))) {
        const m = src.slice(i).match(/^https?:\/\/[^\s<>()"']+/i);
        if (m) {
          let url = m[0].replace(/[.,;:!?]+$/, '');
          flush(); out.push({ t: 'link', href: url, c: [{ t: 'text', v: url }] });
          i += url.length; continue;
        }
      }

      buf += c; i++;
    }
    flush();
    return out;
  }

  // ---------------------------------------------------------------- validators
  const isStr = (v, max) => typeof v === 'string' && v.length <= max;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v)) ? v
    : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) ? Number(v) : null;

  function validateChart(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const type = String(obj.type || 'bar').toLowerCase();
    if (!['bar', 'line', 'pie'].includes(type)) return null;
    const labels = Array.isArray(obj.labels) ? obj.labels.slice(0, 100).map((l) => String(l).slice(0, 80)) : null;
    if (!labels || labels.length === 0) return null;
    let series = Array.isArray(obj.series) ? obj.series : (Array.isArray(obj.values) ? [{ name: obj.title || '', values: obj.values }] : null);
    if (!series || series.length === 0) return null;
    series = series.slice(0, 8).map((s) => {
      if (!s || !Array.isArray(s.values)) return null;
      const values = s.values.slice(0, labels.length).map(num);
      if (values.length !== labels.length || values.some((v) => v === null)) return null;
      return { name: String(s.name || '').slice(0, 80), values };
    });
    if (series.some((s) => s === null)) return null;
    if (type === 'pie') {
      series = [series[0]];
      if (series[0].values.some((v) => v < 0)) return null;
    }
    return {
      type,
      title: isStr(obj.title, 200) ? obj.title : '',
      unit: isStr(obj.unit, 20) ? obj.unit : '',
      labels,
      series,
    };
  }

  function validateSlides(obj) {
    if (!obj || typeof obj !== 'object' || !Array.isArray(obj.slides)) return null;
    const slides = obj.slides.slice(0, 40).map((s) => {
      if (!s || typeof s !== 'object') return null;
      const title = String(s.title || '').slice(0, 200);
      const bullets = Array.isArray(s.bullets) ? s.bullets.slice(0, 12).map((b) => String(b).slice(0, 500)) : [];
      const notes = isStr(s.notes, 2000) ? s.notes : '';
      if (!title && bullets.length === 0) return null;
      return { title, bullets, notes };
    }).filter(Boolean);
    if (slides.length === 0) return null;
    return {
      title: String(obj.title || slides[0].title).slice(0, 200),
      subtitle: isStr(obj.subtitle, 300) ? obj.subtitle : '',
      slides,
    };
  }

  const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;
  function validateAction(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const type = String(obj.type || '');
    const label = String(obj.label || obj.text || '').slice(0, 200);
    if (type === 'timer') {
      const s = num(obj.seconds);
      if (s === null || s < 1 || s > 86400) return null;
      return { type, seconds: Math.round(s), label };
    }
    if (type === 'alarm') {
      if (!isStr(obj.time, 5) || !HHMM.test(obj.time)) return null;
      return { type, time: obj.time.padStart(5, '0'), label };
    }
    if (type === 'reminder') {
      const m = num(obj.minutes);
      if (m !== null && m >= 1 && m <= 10080) return { type, minutes: Math.round(m), label };
      if (isStr(obj.time, 5) && HHMM.test(obj.time)) return { type, time: obj.time.padStart(5, '0'), label };
      return null;
    }
    return null;
  }

  function makeFenced(lang, text) {
    if (lang === 'chart' || lang === 'slides' || lang === 'jarvis-action') {
      let obj = null;
      try { obj = JSON.parse(text); } catch (e) { obj = null; }
      if (lang === 'chart') { const spec = validateChart(obj); if (spec) return { t: 'chart', spec }; }
      if (lang === 'slides') { const spec = validateSlides(obj); if (spec) return { t: 'slides', spec }; }
      if (lang === 'jarvis-action') { const action = validateAction(obj); return action ? { t: 'action', action } : { t: 'action-invalid' }; }
    }
    return { t: 'codeblock', lang: lang.slice(0, 20), v: text };
  }

  // ---------------------------------------------------------------- blocks
  const RE_FENCE = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;
  const RE_HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
  const RE_HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
  const RE_LIST = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
  const RE_TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

  function splitRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    const cells = [];
    let cur = '';
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue; }
      if (s[i] === '|') { cells.push(cur.trim()); cur = ''; continue; }
      cur += s[i];
    }
    cells.push(cur.trim());
    return cells;
  }

  function isBlockStart(lines, i) {
    const l = lines[i];
    return RE_FENCE.test(l) || RE_HEADING.test(l) || RE_HR.test(l) || /^\s*>/.test(l) || RE_LIST.test(l) ||
      (l.includes('|') && i + 1 < lines.length && RE_TABLE_SEP.test(lines[i + 1]));
  }

  function parse(md) {
    const text = String(md == null ? '' : md).slice(0, MAX_INPUT).replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    const blocks = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^\s*$/.test(line)) { i++; continue; }
      let m;

      if ((m = line.match(RE_FENCE))) {
        const fence = m[1];
        const lang = (m[2] || '').toLowerCase();
        const body = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence)) { body.push(lines[i]); i++; }
        i++;
        blocks.push(makeFenced(lang, body.join('\n')));
        continue;
      }

      if ((m = line.match(RE_HEADING))) {
        blocks.push({ t: 'heading', level: m[1].length, c: parseInline(m[2]) });
        i++; continue;
      }

      if (RE_HR.test(line)) { blocks.push({ t: 'hr' }); i++; continue; }

      if (/^\s*>/.test(line)) {
        const q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        blocks.push({ t: 'quote', c: parseInline(q.join(' ')) });
        continue;
      }

      if (line.includes('|') && i + 1 < lines.length && RE_TABLE_SEP.test(lines[i + 1])) {
        const header = splitRow(line).slice(0, 30);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && !/^\s*$/.test(lines[i]) && rows.length < 1000) {
          const cells = splitRow(lines[i]).slice(0, header.length);
          while (cells.length < header.length) cells.push('');
          rows.push(cells);
          i++;
        }
        blocks.push({
          t: 'table',
          header: header.map((h) => parseInline(h)),
          rows: rows.map((r) => r.map((c) => parseInline(c))),
          raw: { header, rows },
        });
        continue;
      }

      if ((m = line.match(RE_LIST))) {
        const ordered = /\d/.test(m[2]);
        const items = [];
        const start = ordered ? parseInt(m[2], 10) : 1;
        while (i < lines.length) {
          const lm = lines[i].match(RE_LIST);
          if (lm && lm[1].length < 2 && /\d/.test(lm[2]) !== ordered) break; // list type changed → new list
          if (lm) {
            const level = Math.min(3, Math.floor(lm[1].replace(/\t/g, '  ').length / 2));
            items.push({ level, text: lm[3] });
            i++; continue;
          }
          if (/^\s{2,}\S/.test(lines[i]) && items.length) { items[items.length - 1].text += ' ' + lines[i].trim(); i++; continue; }
          break;
        }
        blocks.push({ t: 'list', ordered, start, items: items.map((it) => ({ level: it.level, c: parseInline(it.text) })) });
        continue;
      }

      const para = [line.trim()];
      i++;
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !isBlockStart(lines, i)) { para.push(lines[i].trim()); i++; }
      blocks.push({ t: 'paragraph', c: parseInline(para.join('\n')) });
    }
    return blocks;
  }

  // ---------------------------------------------------------------- helpers
  function inlineText(nodes) {
    let s = '';
    for (const n of nodes || []) {
      if (n.t === 'text' || n.t === 'code') s += n.v;
      else if (n.c) s += inlineText(n.c);
    }
    return s;
  }

  /** Text suitable for reading aloud: no code, no tables, no URLs. */
  function toSpeechText(blocks) {
    const parts = [];
    for (const b of blocks) {
      if (b.t === 'heading' || b.t === 'paragraph' || b.t === 'quote') parts.push(inlineTextNoLinks(b.c));
      else if (b.t === 'list') for (const it of b.items) parts.push(inlineTextNoLinks(it.c));
    }
    return parts.join('\n').replace(/\s+/g, ' ').trim();
  }
  function inlineTextNoLinks(nodes) {
    let s = '';
    for (const n of nodes || []) {
      if (n.t === 'text') s += n.v.replace(/https?:\/\/\S+/g, '');
      else if (n.t === 'code') s += n.v;
      else if (n.t === 'link') { const lbl = inlineText(n.c); s += /^https?:/i.test(lbl) ? '' : lbl; }
      else if (n.c) s += inlineTextNoLinks(n.c);
    }
    return s;
  }

  function plainText(blocks) {
    const out = [];
    for (const b of blocks) {
      switch (b.t) {
        case 'heading': case 'paragraph': case 'quote': out.push(inlineText(b.c)); break;
        case 'list': b.items.forEach((it, k) => out.push((b.ordered ? (b.start + k) + '. ' : '• ') + inlineText(it.c))); break;
        case 'codeblock': out.push(b.v); break;
        case 'table': out.push(b.raw.header.join(' | ')); b.raw.rows.forEach((r) => out.push(r.join(' | '))); break;
        case 'chart': out.push(b.spec.title); break;
        case 'slides': out.push(b.spec.title); b.spec.slides.forEach((s) => { out.push(s.title); s.bullets.forEach((x) => out.push('• ' + x)); }); break;
        default: break;
      }
    }
    return out.join('\n');
  }

  function tables(blocks) {
    return blocks.filter((b) => b.t === 'table').map((b) => ({
      header: b.raw.header.map((h) => inlineText(parseInline(h))),
      rows: b.raw.rows.map((r) => r.map((c) => inlineText(parseInline(c)))),
    }));
  }

  function hasHebrew(s) { return /[֐-׿]/.test(String(s || '')); }

  // ---------------------------------------------------------------- HTML (export only, fully escaped)
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function inlineHtml(nodes) {
    return (nodes || []).map((n) => {
      switch (n.t) {
        case 'text': return esc(n.v).replace(/\n/g, '<br>');
        case 'code': return '<code>' + esc(n.v) + '</code>';
        case 'strong': return '<strong>' + inlineHtml(n.c) + '</strong>';
        case 'em': return '<em>' + inlineHtml(n.c) + '</em>';
        case 'del': return '<del>' + inlineHtml(n.c) + '</del>';
        case 'link': return '<a href="' + esc(n.href) + '">' + inlineHtml(n.c) + '</a>';
        default: return '';
      }
    }).join('');
  }
  function toHtmlDocument(blocks, opts) {
    opts = opts || {};
    const title = esc(opts.title || 'JARVIS');
    const dir = opts.dir === 'ltr' ? 'ltr' : 'rtl';
    const body = blocks.map((b) => {
      switch (b.t) {
        case 'heading': return `<h${b.level}>${inlineHtml(b.c)}</h${b.level}>`;
        case 'paragraph': return `<p>${inlineHtml(b.c)}</p>`;
        case 'quote': return `<blockquote>${inlineHtml(b.c)}</blockquote>`;
        case 'hr': return '<hr>';
        case 'codeblock': return `<pre dir="ltr"><code>${esc(b.v)}</code></pre>`;
        case 'list': {
          const tag = b.ordered ? 'ol' : 'ul';
          let n = b.start;
          return `<${tag}>` + b.items.map((it) => (it.level
            ? `<li style="margin-inline-start:${it.level * 1.2}em;list-style-type:disc">${inlineHtml(it.c)}</li>`
            : `<li${b.ordered ? ` value="${n++}"` : ''}>${inlineHtml(it.c)}</li>`)).join('') + `</${tag}>`;
        }
        case 'table':
          return '<table><thead><tr>' + b.header.map((h) => `<th>${inlineHtml(h)}</th>`).join('') + '</tr></thead><tbody>' +
            b.rows.map((r) => '<tr>' + r.map((c) => `<td>${inlineHtml(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
        case 'chart': {
          const s = b.spec;
          return `<h3>${esc(s.title)}</h3><table><thead><tr><th></th>` + s.series.map((x) => `<th>${esc(x.name)}</th>`).join('') +
            '</tr></thead><tbody>' + s.labels.map((l, k) => `<tr><th>${esc(l)}</th>` + s.series.map((x) => `<td>${esc(x.values[k])}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
        }
        case 'slides':
          return `<h2>${esc(b.spec.title)}</h2>` + b.spec.slides.map((s) => `<h3>${esc(s.title)}</h3><ul>` + s.bullets.map((x) => `<li>${esc(x)}</li>`).join('') + '</ul>').join('');
        default: return '';
      }
    }).join('\n');
    return `<!DOCTYPE html><html lang="${dir === 'rtl' ? 'he' : 'en'}" dir="${dir}"><head><meta charset="utf-8">` +
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">` +
      `<title>${title}</title><style>` +
      'body{font-family:"Segoe UI",Arial,sans-serif;font-size:12pt;line-height:1.6;color:#111;max-width:800px;margin:24px auto;padding:0 24px}' +
      'h1,h2,h3{color:#0b3d6b}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #9ab;padding:6px 8px;text-align:start}' +
      'th{background:#e8f1fa}pre{background:#f3f5f7;padding:10px;border-radius:6px;overflow:auto;font-family:Consolas,monospace;font-size:10pt}' +
      'code{font-family:Consolas,monospace;background:#f3f5f7;padding:0 3px}blockquote{border-inline-start:4px solid #6aa7d8;margin:8px 0;padding:4px 12px;color:#345}' +
      '.meta{color:#678;font-size:9pt;border-bottom:1px solid #ccd;padding-bottom:6px;margin-bottom:16px}' +
      `</style></head><body><div class="meta">${title}${opts.date ? ' · ' + esc(opts.date) : ''}</div>${body}</body></html>`;
  }

  return { parse, parseInline, inlineText, plainText, toSpeechText, tables, toHtmlDocument, validateChart, validateSlides, validateAction, hasHebrew, escapeHtml: esc };
});
