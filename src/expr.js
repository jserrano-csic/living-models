// Living Models: a small, safe expression language.
// It parses arithmetic into closures. It never calls eval.
// SPDX-License-Identifier: AGPL-3.0-or-later

// ---------------------------------------------------------------- special functions

/** Natural log of the gamma function (Lanczos, g = 7). Accurate to about 1e-15. */
export function lgamma(x) {
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Error function. Series for small |x|, continued fraction for large |x|. Accurate to about 1e-14. */
export function erf(x) {
  if (Number.isNaN(x)) return NaN;
  if (!Number.isFinite(x)) return Math.sign(x);
  const ax = Math.abs(x);
  if (ax < 2.5) {
    let sum = 0, term = ax;
    for (let n = 0; n < 200; n++) {
      const add = term / (2 * n + 1);
      sum += add;
      if (Math.abs(add) < 1e-17 * Math.abs(sum)) break;
      term *= -ax * ax / (n + 1);
    }
    return Math.sign(x) * (2 / Math.sqrt(Math.PI)) * sum;
  }
  // erfc by Lentz's continued fraction.
  let f = ax, C = ax, D = 0;
  for (let n = 1; n < 300; n++) {
    const an = n / 2;
    D = ax + an * D; D = 1 / D;
    C = ax + an / C;
    const delta = C * D;
    f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  const erfc = Math.exp(-ax * ax) / Math.sqrt(Math.PI) / f;
  return Math.sign(x) * (1 - erfc);
}

/** Standard normal cumulative distribution. */
export const normcdf = (x) => 0.5 * (1 + erf(x / Math.SQRT2));

/** Inverse of normcdf (Acklam's rational approximation, then two Newton steps). */
export function probit(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  let x;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p > 1 - lo) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else {
    const q = p - 0.5, r = q * q;
    x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  for (let i = 0; i < 2; i++) x -= (normcdf(x) - p) * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2);
  return x;
}

// ---------------------------------------------------------------- random draws
// Only the sampler mechanism should call these. setRandom() seeds them for repeatable runs.

let RANDOM = Math.random;
export function setRandom(fn) { RANDOM = fn; }
let spare = null;
function gauss() {
  if (spare !== null) { const s = spare; spare = null; return s; }
  let u = 0, v = 0;
  while (u === 0) u = RANDOM();
  v = RANDOM();
  const r = Math.sqrt(-2 * Math.log(u));
  spare = r * Math.sin(2 * Math.PI * v);
  return r * Math.cos(2 * Math.PI * v);
}
function binom(n, p) {
  n = Math.round(n);
  if (n <= 2000) { let k = 0; for (let i = 0; i < n; i++) if (RANDOM() < p) k++; return k; }
  return Math.max(0, Math.min(n, Math.round(n * p + Math.sqrt(n * p * (1 - p)) * gauss())));
}
function poisson(mu) {
  if (mu < 50) { const L = Math.exp(-mu); let k = 0, q = 1; do { k++; q *= RANDOM(); } while (q > L); return k - 1; }
  return Math.max(0, Math.round(mu + Math.sqrt(mu) * gauss()));
}

export const RANDOM_FUNCTIONS = ['rand', 'gauss', 'binom', 'poisson', 'bern'];

const FUNCS = {
  exp: Math.exp, log: Math.log, ln: Math.log, log10: Math.log10,
  sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  abs: Math.abs, min: Math.min, max: Math.max, pow: Math.pow,
  floor: Math.floor, ceil: Math.ceil, sign: Math.sign, round: Math.round,
  lgamma, erf, normcdf, probit,
  ifelse: (c, a, b) => (c ? a : b),
  rand: () => RANDOM(), gauss, binom, poisson, bern: (p) => (RANDOM() < p ? 1 : 0),
};
const CONSTS = { pi: Math.PI, e: Math.E };

export const FUNCTION_NAMES = Object.keys(FUNCS);
export const CONSTANT_NAMES = Object.keys(CONSTS);

function tokenize(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) throw new SyntaxError(`Bad number at ${i} in "${src}"`);
      tokens.push({ t: 'num', v: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
      tokens.push({ t: 'id', v: m[0] });
      i += m[0].length;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (['<=', '>=', '==', '!='].includes(two)) { tokens.push({ t: two }); i += 2; continue; }
    if ('+-*/^(),<>'.includes(c)) { tokens.push({ t: c }); i++; continue; }
    throw new SyntaxError(`Unexpected "${c}" at ${i} in "${src}"`);
  }
  tokens.push({ t: 'end' });
  return tokens;
}

// Grammar:
//   compare := sum (('<'|'>'|'<='|'>='|'=='|'!=') sum)?     gives 1 or 0
//   sum     := product (('+'|'-') product)*
//   product := unary (('*'|'/') unary)*
//   unary   := '-' unary | '+' unary | power
//   power   := atom ('^' unary)?
//   atom    := number | id | id '(' args ')' | '(' sum ')'
function parse(src) {
  const tokens = tokenize(src);
  let p = 0;
  const peek = () => tokens[p];
  const take = (t) => {
    if (tokens[p].t !== t) throw new SyntaxError(`Expected "${t}" in "${src}"`);
    return tokens[p++];
  };

  function compare() {
    const a = sum();
    if (['<', '>', '<=', '>=', '==', '!='].includes(peek().t)) {
      const op = tokens[p++].t;
      return { op, a, b: sum() };
    }
    return a;
  }
  function sum() {
    let node = product();
    while (peek().t === '+' || peek().t === '-') {
      const op = tokens[p++].t;
      node = { op, a: node, b: product() };
    }
    return node;
  }
  function product() {
    let node = unary();
    while (peek().t === '*' || peek().t === '/') {
      const op = tokens[p++].t;
      node = { op, a: node, b: unary() };
    }
    return node;
  }
  function unary() {
    if (peek().t === '-') { p++; return { op: 'neg', a: unary() }; }
    if (peek().t === '+') { p++; return unary(); }
    return power();
  }
  function power() {
    const base = atom();
    if (peek().t === '^') { p++; return { op: '^', a: base, b: unary() }; }
    return base;
  }
  function atom() {
    const tok = peek();
    if (tok.t === 'num') { p++; return { op: 'num', v: tok.v }; }
    if (tok.t === '(') { p++; const n = compare(); take(')'); return n; }
    if (tok.t === 'id') {
      p++;
      if (peek().t === '(') {
        p++;
        if (!(tok.v in FUNCS)) throw new SyntaxError(`Unknown function "${tok.v}" in "${src}"`);
        const args = [];
        if (peek().t !== ')') {
          args.push(compare());
          while (peek().t === ',') { p++; args.push(compare()); }
        }
        take(')');
        return { op: 'call', f: tok.v, args };
      }
      if (tok.v in CONSTS) return { op: 'num', v: CONSTS[tok.v] };
      return { op: 'var', name: tok.v };
    }
    throw new SyntaxError(`Unexpected token "${tok.t}" in "${src}"`);
  }

  const tree = compare();
  if (peek().t !== 'end') throw new SyntaxError(`Trailing input in "${src}"`);
  return tree;
}

function build(node) {
  switch (node.op) {
    case 'num': { const v = node.v; return () => v; }
    case 'var': {
      const n = node.name;
      return (s) => {
        const v = s[n];
        if (v === undefined) throw new ReferenceError(`Unknown symbol "${n}"`);
        return v;
      };
    }
    case 'neg': { const a = build(node.a); return (s) => -a(s); }
    case '+': { const a = build(node.a), b = build(node.b); return (s) => a(s) + b(s); }
    case '-': { const a = build(node.a), b = build(node.b); return (s) => a(s) - b(s); }
    case '*': { const a = build(node.a), b = build(node.b); return (s) => a(s) * b(s); }
    case '/': { const a = build(node.a), b = build(node.b); return (s) => a(s) / b(s); }
    case '^': { const a = build(node.a), b = build(node.b); return (s) => Math.pow(a(s), b(s)); }
    case '<': { const a = build(node.a), b = build(node.b); return (s) => +(a(s) < b(s)); }
    case '>': { const a = build(node.a), b = build(node.b); return (s) => +(a(s) > b(s)); }
    case '<=': { const a = build(node.a), b = build(node.b); return (s) => +(a(s) <= b(s)); }
    case '>=': { const a = build(node.a), b = build(node.b); return (s) => +(a(s) >= b(s)); }
    case '==': { const a = build(node.a), b = build(node.b); return (s) => +(a(s) === b(s)); }
    case '!=': { const a = build(node.a), b = build(node.b); return (s) => +(a(s) !== b(s)); }
    case 'call': {
      const f = FUNCS[node.f];
      const args = node.args.map(build);
      return (s) => f(...args.map((g) => g(s)));
    }
    default: throw new Error(`Bad node ${node.op}`);
  }
}

/** Return the set of functions an expression calls. */
export function functionsUsed(src) {
  const out = new Set();
  const walk = (n) => { if (n.op === 'call') out.add(n.f); for (const k of ['a', 'b']) if (n[k]) walk(n[k]); (n.args ?? []).forEach(walk); };
  walk(parse(String(src)));
  return out;
}

function collect(node, out) {
  if (node.op === 'var') out.add(node.name);
  for (const k of ['a', 'b']) if (node[k]) collect(node[k], out);
  if (node.args) node.args.forEach((n) => collect(n, out));
  return out;
}

const cache = new Map();

/** Compile an expression string into a function of a scope object. */
export function compile(src) {
  const key = String(src);
  if (!cache.has(key)) cache.set(key, build(parse(key)));
  return cache.get(key);
}

/** Return the set of free symbols an expression uses. */
export function symbols(src) {
  return collect(parse(String(src)), new Set());
}

/** Evaluate an expression or pass a number through. */
export function evaluate(src, scope) {
  if (typeof src === 'number') return src;
  return compile(src)(scope);
}

/** Evaluate an ordered map of derived quantities into the scope. */
export function applyWhere(where, scope) {
  if (!where) return scope;
  for (const [k, v] of Object.entries(where)) scope[k] = evaluate(v, scope);
  return scope;
}

/** Find a root of f on [a, b] by bisection. Return null without a sign change. */
export function bisect(f, a, b, tol = 1e-12, maxIter = 200) {
  let fa = f(a), fb = f(b);
  if (!Number.isFinite(fa) || !Number.isFinite(fb) || fa * fb > 0) return null;
  for (let i = 0; i < maxIter; i++) {
    const m = 0.5 * (a + b);
    const fm = f(m);
    if (fm === 0 || (b - a) / 2 < tol) return m;
    if (fa * fm < 0) { b = m; fb = fm; } else { a = m; fa = fm; }
  }
  return 0.5 * (a + b);
}
