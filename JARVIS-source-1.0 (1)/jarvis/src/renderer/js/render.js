// Markdown AST → DOM. Only textContent is used; links open through a confirmation dialog.
import { h } from './dom.js';
import { drawChart } from './charts.js';

export function renderInline(nodes, parent, ctx) {
  for (const n of nodes || []) {
    switch (n.t) {
      case 'text': parent.append(document.createTextNode(n.v)); break;
      case 'code': parent.append(h('code', { text: n.v })); break;
      case 'strong': { const el = h('strong'); renderInline(n.c, el, ctx); parent.append(el); break; }
      case 'em': { const el = h('em'); renderInline(n.c, el, ctx); parent.append(el); break; }
      case 'del': { const el = h('del'); renderInline(n.c, el, ctx); parent.append(el); break; }
      case 'link': {
        const el = h('a', { title: n.href, onclick: (e) => { e.preventDefault(); window.jarvis.openExternal(n.href); } });
        renderInline(n.c, el, ctx);
        parent.append(el);
        break;
      }
      default: break;
    }
  }
}

export function renderBlocks(blocks, ctx = {}) {
  const frag = document.createDocumentFragment();
  for (const b of blocks) {
    switch (b.t) {
      case 'heading': { const el = h('h' + Math.min(4, b.level + 1), { dir: 'auto' }); renderInline(b.c, el, ctx); frag.append(el); break; }
      case 'paragraph': { const el = h('p', { dir: 'auto' }); renderInline(b.c, el, ctx); frag.append(el); break; }
      case 'quote': { const el = h('blockquote', { dir: 'auto' }); renderInline(b.c, el, ctx); frag.append(el); break; }
      case 'hr': frag.append(h('hr')); break;
      case 'codeblock': {
        const copy = h('button', { class: 'icon-btn copy', title: ctx.t ? ctx.t('chat.copy') : 'Copy', text: '⧉' });
        copy.style.width = '28px'; copy.style.height = '24px';
        copy.addEventListener('click', () => navigator.clipboard.writeText(b.v).then(() => ctx.toast && ctx.toast(ctx.t('chat.copied'), { kind: 'ok', ms: 1500 })).catch(() => {}));
        frag.append(h('div', { class: 'codeblock' }, b.lang ? h('span', { class: 'lang', text: b.lang }) : null, copy, h('pre', null, h('code', { text: b.v }))));
        break;
      }
      case 'list': {
        const rtl = window.JarvisMarkdown.hasHebrew(b.items.map((it) => window.JarvisMarkdown.inlineText(it.c)).join(' '));
        const el = h(b.ordered ? 'ol' : 'ul', { dir: rtl ? 'rtl' : 'ltr', start: b.ordered && b.start !== 1 ? b.start : null });
        let n = b.start;
        for (const it of b.items) {
          const li = h('li', !it.level && b.ordered ? { value: n++ } : null);
          if (it.level) { li.style.marginInlineStart = it.level * 18 + 'px'; li.style.listStyleType = 'disc'; }
          renderInline(it.c, li, ctx); el.append(li);
        }
        frag.append(el);
        break;
      }
      case 'table': {
        const thead = h('thead', null, h('tr', null, b.header.map((c) => { const th = h('th'); renderInline(c, th, ctx); return th; })));
        const tbody = h('tbody', null, b.rows.map((r) => h('tr', null, r.map((c) => { const td = h('td'); renderInline(c, td, ctx); return td; }))));
        const rtl = window.JarvisMarkdown.hasHebrew(b.raw.header.join(' ') + ' ' + (b.raw.rows[0] || []).join(' '));
        frag.append(h('div', { class: 'tbl-wrap', dir: rtl ? 'rtl' : 'ltr' }, h('table', null, thead, tbody)));
        break;
      }
      case 'chart': {
        const cv = h('canvas');
        const card = h('div', { class: 'chart-card' }, cv);
        frag.append(card);
        requestAnimationFrame(() => drawChart(cv, b.spec));
        break;
      }
      case 'slides': {
        const card = h('div', { class: 'slides-card' },
          h('div', { class: 's-title', text: `▣ ${b.spec.title} · ${b.spec.slides.length} ${ctx.t ? ctx.t('chat.slidesCount') : 'slides'}` }),
          h('ol', null, b.spec.slides.map((s) => h('li', { text: s.title }))),
          ctx.onSaveSlides ? h('button', { class: 'btn primary', text: ctx.t('chat.savePptx'), onclick: () => ctx.onSaveSlides() }) : null);
        frag.append(card);
        break;
      }
      case 'action':
        if (ctx.describeAction) frag.append(h('div', { class: 'action-card' }, h('span', { text: '◉' }), h('span', { text: ctx.describeAction(b.action) })));
        break;
      default: break;
    }
  }
  return frag;
}
