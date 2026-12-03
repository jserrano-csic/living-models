// Living Models: a small, safe expression language.
// It parses arithmetic into closures. It never calls eval.
// SPDX-License-Identifier: AGPL-3.0-or-later

const FUNCS = {
  exp: Math.exp, log: Math.log, ln: Math.log, log10: Math.log10,
  sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  abs: Math.abs, min: Math.min, max: Math.max, pow: Math.pow,
  floor: Math.floor, ceil: Math.ceil, sign: Math.sign,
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
    if ('+-*/^(),'.includes(c)) { tokens.push({ t: c }); i++; continue; }
    throw new SyntaxError(`Unexpected "${c}" at ${i} in "${src}"`);
  }
  tokens.push({ t: 'end' });
  return tokens;
}

// Grammar:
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
    if (tok.t === '(') { p++; const n = sum(); take(')'); return n; }
    if (tok.t === 'id') {
      p++;
      if (peek().t === '(') {
        p++;
        if (!(tok.v in FUNCS)) throw new SyntaxError(`Unknown function "${tok.v}" in "${src}"`);
        const args = [];
        if (peek().t !== ')') {
          args.push(sum());
          while (peek().t === ',') { p++; args.push(sum()); }
        }
        take(')');
        return { op: 'call', f: tok.v, args };
      }
      if (tok.v in CONSTS) return { op: 'num', v: CONSTS[tok.v] };
      return { op: 'var', name: tok.v };
    }
    throw new SyntaxError(`Unexpected token "${tok.t}" in "${src}"`);
  }

  const tree = sum();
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
    case 'call': {
      const f = FUNCS[node.f];
      const args = node.args.map(build);
      return (s) => f(...args.map((g) => g(s)));
    }
    default: throw new Error(`Bad node ${node.op}`);
  }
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
