/*
 * JARVIS – splits a streaming model answer into speakable sentences,
 * so speech can start before the whole answer arrives.
 * Skips code blocks, tables and special JSON blocks; strips Markdown symbols and URLs.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JarvisSpeechChunker = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function cleanLine(line) {
    let s = line;
    if (/^\s*\|/.test(s)) return '';                         // table row
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(s)) return '';     // hr
    s = s.replace(/^\s*#{1,6}\s+/, '');                       // heading marks
    s = s.replace(/^\s*>\s?/, '');                            // quote
    s = s.replace(/^\s*([-*+•]|\d{1,3}[.)])\s+/, '');         // list marker
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, '');               // images
    s = s.replace(/\[([^\]]*)\]\((?:[^)]*)\)/g, '$1');        // links → label
    s = s.replace(/https?:\/\/\S+/g, '');                     // bare urls
    s = s.replace(/[*_~`]+/g, '');                            // emphasis/code marks
    s = s.replace(/\s+/g, ' ');
    return s.trim();
  }

  class SpeechChunker {
    constructor(opts) {
      opts = opts || {};
      this.minLen = opts.minLen || 18;
      this.maxLen = opts.maxLen || 260;
      this.line = '';      // current incomplete raw line
      this.pending = '';   // cleaned text waiting for a sentence end
      this.inFence = false;
    }

    _takeSentences(force) {
      const out = [];
      const re = /[.!?;:…]+(?=\s)|\n/g;
      let last = 0;
      let m;
      const text = this.pending;
      while ((m = re.exec(text))) {
        const end = m.index + m[0].length;
        const piece = text.slice(last, end).trim();
        if (piece.length >= this.minLen) { out.push(piece); last = end; }
      }
      let rest = text.slice(last);
      while (rest.length > this.maxLen) {           // very long sentence: cut at a space
        let cut = rest.lastIndexOf(' ', this.maxLen);
        if (cut < this.minLen) cut = this.maxLen;
        out.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut);
      }
      if (force && rest.trim()) { out.push(rest.trim()); rest = ''; }
      this.pending = rest.replace(/^\s+/, '');
      return out.filter((s) => /[\p{L}\p{N}]/u.test(s));
    }

    _addCleaned(text) {
      if (!text) return;
      this.pending += (this.pending && !/\s$/.test(this.pending) ? ' ' : '') + text;
    }

    feed(delta) {
      if (!delta) return [];
      this.line += String(delta);
      let nl;
      while ((nl = this.line.indexOf('\n')) >= 0) {
        const raw = this.line.slice(0, nl);
        this.line = this.line.slice(nl + 1);
        if (/^\s*(`{3,}|~{3,})/.test(raw)) { this.inFence = !this.inFence; continue; }
        if (this.inFence) continue;
        const cleaned = cleanLine(raw);
        if (cleaned) { this._addCleaned(cleaned); this.pending += '\n'; }
      }
      // Speak inside a long, still-growing line once a sentence end appears.
      if (!this.inFence && this.line && !/^\s*(`|~|\|)/.test(this.line)) {
        const re = /[.!?…]+\s/g;
        let m; let cutAt = -1;
        while ((m = re.exec(this.line))) cutAt = m.index + m[0].length;
        if (cutAt > 0) {
          const head = this.line.slice(0, cutAt);
          const opens = (head.match(/\[/g) || []).length;
          const closes = (head.match(/\)/g) || []).length;
          if (opens <= closes) {
            this._addCleaned(cleanLine(head));
            this.pending += ' ';
            this.line = this.line.slice(cutAt);
          }
        }
      }
      return this._takeSentences(false);
    }

    flush() {
      if (!this.inFence && this.line) this._addCleaned(cleanLine(this.line));
      this.line = '';
      this.inFence = false;
      return this._takeSentences(true);
    }
  }

  return { SpeechChunker, cleanLine };
});
