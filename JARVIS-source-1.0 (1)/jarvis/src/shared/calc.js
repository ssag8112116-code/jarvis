/*
 * JARVIS – advanced calculator. A real parser (no eval / new Function).
 * Supports + - * / ^ ( ) , %, factorial (!), mod, implicit multiplication,
 * constants pi, e, and functions: sin cos tan asin acos atan sqrt cbrt abs
 * ln log log2 exp round floor ceil min max pow.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JarvisCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  class CalcError extends Error {}

  const FUNCS = {
    sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1, sqrt: 1, cbrt: 1, abs: 1,
    ln: 1, log: 1, log2: 1, exp: 1, round: 1, floor: 1, ceil: 1, min: -1, max: -1, pow: 2,
  };
  const CONSTS = { pi: Math.PI, 'π': Math.PI, e: Math.E };

  function tokenize(src) {
    const s = String(src).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\*\*/g, '^');
    if (s.length > 500) throw new CalcError('too-long');
    const tokens = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9.]/.test(c)) {
        const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i);
        if (!m) throw new CalcError('bad-number');
        tokens.push({ k: 'num', v: parseFloat(m[0]) });
        i += m[0].length; continue;
      }
      if (/[a-zπ]/i.test(c)) {
        const m = s.slice(i).match(/^(π|[a-z][a-z0-9]*)/i);
        const w = m[0].toLowerCase();
        if (w === 'mod') tokens.push({ k: 'op', v: 'mod' });
        else if (Object.prototype.hasOwnProperty.call(CONSTS, w)) tokens.push({ k: 'num', v: CONSTS[w] });
        else if (Object.prototype.hasOwnProperty.call(FUNCS, w)) tokens.push({ k: 'fn', v: w });
        else throw new CalcError('unknown:' + w);
        i += m[0].length; continue;
      }
      if ('+-*/^(),!%'.includes(c)) { tokens.push({ k: c === '(' || c === ')' || c === ',' ? c : 'op', v: c }); i++; continue; }
      throw new CalcError('bad-char:' + c);
    }
    return tokens;
  }

  function factorial(n) {
    if (!Number.isInteger(n) || n < 0) throw new CalcError('factorial-domain');
    if (n > 170) throw new CalcError('overflow');
    let r = 1; for (let k = 2; k <= n; k++) r *= k; return r;
  }

  function evaluate(src, opts) {
    opts = opts || {};
    const deg = !!opts.degrees;
    const toRad = (x) => (deg ? (x * Math.PI) / 180 : x);
    const fromRad = (x) => (deg ? (x * 180) / Math.PI : x);
    const tokens = tokenize(src);
    if (tokens.length === 0) throw new CalcError('empty');
    let p = 0;
    const peek = () => tokens[p];
    const next = () => tokens[p++];
    const isOp = (v) => peek() && peek().k === 'op' && peek().v === v;
    let depth = 0;

    function expr() {
      let v = term();
      while (isOp('+') || isOp('-')) { const op = next().v; const r = term(); v = op === '+' ? v + r : v - r; }
      return v;
    }
    function term() {
      let v = unary();
      for (;;) {
        if (isOp('*') || isOp('/') || isOp('mod')) {
          const op = next().v; const r = unary();
          if (op === '*') v *= r;
          else if (op === '/') { if (r === 0) throw new CalcError('div-zero'); v /= r; }
          else { if (r === 0) throw new CalcError('div-zero'); v = ((v % r) + r) % r; }
        } else if (peek() && (peek().k === 'num' || peek().k === 'fn' || peek().k === '(')) {
          v *= unary(); // implicit multiplication: 2pi, 3(4+1), 2sqrt(9)
        } else break;
      }
      return v;
    }
    function unary() {
      if (isOp('-')) { next(); return -unary(); }
      if (isOp('+')) { next(); return unary(); }
      return power();
    }
    function power() {
      const base = postfix();
      if (isOp('^')) { next(); const ex = unary(); return Math.pow(base, ex); }
      return base;
    }
    function postfix() {
      let v = primary();
      for (;;) {
        if (isOp('!')) { next(); v = factorial(v); }
        else if (isOp('%')) { next(); v = v / 100; }
        else break;
      }
      return v;
    }
    function primary() {
      const t = next();
      if (!t) throw new CalcError('unexpected-end');
      if (t.k === 'num') return t.v;
      if (t.k === '(') {
        if (++depth > 64) throw new CalcError('too-deep');
        const v = expr();
        if (!peek() || peek().k !== ')') throw new CalcError('missing-paren');
        next(); depth--; return v;
      }
      if (t.k === 'fn') {
        if (!peek() || peek().k !== '(') throw new CalcError('fn-needs-paren');
        next();
        if (++depth > 64) throw new CalcError('too-deep');
        const args = [expr()];
        while (peek() && peek().k === ',') { next(); args.push(expr()); }
        if (!peek() || peek().k !== ')') throw new CalcError('missing-paren');
        next(); depth--;
        const want = FUNCS[t.v];
        if (want > 0 && args.length !== want) throw new CalcError('arg-count');
        const a = args[0];
        switch (t.v) {
          case 'sin': return Math.sin(toRad(a));
          case 'cos': return Math.cos(toRad(a));
          case 'tan': return Math.tan(toRad(a));
          case 'asin': return fromRad(Math.asin(a));
          case 'acos': return fromRad(Math.acos(a));
          case 'atan': return fromRad(Math.atan(a));
          case 'sqrt': if (a < 0) throw new CalcError('sqrt-domain'); return Math.sqrt(a);
          case 'cbrt': return Math.cbrt(a);
          case 'abs': return Math.abs(a);
          case 'ln': if (a <= 0) throw new CalcError('log-domain'); return Math.log(a);
          case 'log': if (a <= 0) throw new CalcError('log-domain'); return Math.log10(a);
          case 'log2': if (a <= 0) throw new CalcError('log-domain'); return Math.log2(a);
          case 'exp': return Math.exp(a);
          case 'round': return Math.round(a);
          case 'floor': return Math.floor(a);
          case 'ceil': return Math.ceil(a);
          case 'min': return Math.min.apply(null, args);
          case 'max': return Math.max.apply(null, args);
          case 'pow': return Math.pow(args[0], args[1]);
          default: throw new CalcError('unknown-fn');
        }
      }
      throw new CalcError('unexpected:' + t.v);
    }

    const result = expr();
    if (p < tokens.length) throw new CalcError('trailing:' + tokens[p].v);
    if (!Number.isFinite(result)) throw new CalcError('not-finite');
    return result;
  }

  function format(n) {
    if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
    const r = parseFloat(n.toPrecision(12));
    return Math.abs(r) >= 1e15 || (Math.abs(r) < 1e-9 && r !== 0) ? r.toExponential(8) : String(r);
  }

  return { evaluate, format, CalcError };
});
