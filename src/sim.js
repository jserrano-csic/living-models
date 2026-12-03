// Living Models: simulation core. No DOM code lives here.
// SPDX-License-Identifier: AGPL-3.0-or-later

import { evaluate, compile, applyWhere, bisect, symbols } from './expr.js';

/** Seeded random generator (mulberry32). */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One classical Runge-Kutta step for y' = f(t, y). */
export function rk4(f, t, y, h) {
  const k1 = f(t, y);
  const k2 = f(t + h / 2, y.map((v, i) => v + (h / 2) * k1[i]));
  const k3 = f(t + h / 2, y.map((v, i) => v + (h / 2) * k2[i]));
  const k4 = f(t + h, y.map((v, i) => v + h * k3[i]));
  return y.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

/** Parameter scope: defaults overridden by values, then derived quantities. */
export function paramScope(card, values = {}) {
  const s = {};
  for (const p of card.parameters) s[p.id] = values[p.id] ?? p.default;
  return applyWhere(card.model?.where, s);
}

// ---------------------------------------------------------------------------
// Reaction networks: stochastic agents (Gillespie) plus the mean-field ODE.
// ---------------------------------------------------------------------------

function propensity(rx, k, counts) {
  const [a, b] = rx.reactants;
  if (!a) return k;
  if (!b) return k * counts[a];
  if (a === b) return k * counts[a] * (counts[a] - 1) / 2;
  return k * counts[a] * counts[b];
}

function meanRate(rx, k, x) {
  const [a, b] = rx.reactants;
  if (!a) return k;
  if (!b) return k * x[a];
  if (a === b) return k * x[a] * x[a] / 2;
  return k * x[a] * x[b];
}

export class ReactionSim {
  constructor(card, values, seed = 1) {
    this.card = card;
    this.mech = card.mechanism;
    this.random = rng(seed);
    this.reset(values);
  }

  reset(values) {
    this.scope = paramScope(this.card, values);
    this.t = 0;
    this.counts = {};
    this.produced = {};
    this.clamped = new Set();
    for (const sp of this.mech.species) {
      this.counts[sp.id] = Math.max(0, Math.round(evaluate(sp.initial, this.scope)));
      this.produced[sp.id] = 0;
      if (sp.clamp) this.clamped.add(sp.id);
    }
    this.rates = this.mech.reactions.map((r) => evaluate(r.rate, this.scope));
    this.mean = { ...this.counts };
  }

  /** Change parameters without a restart. Rates and clamped counts follow. */
  update(values) {
    this.scope = paramScope(this.card, values);
    this.rates = this.mech.reactions.map((r) => evaluate(r.rate, this.scope));
    for (const sp of this.mech.species) {
      if (!sp.clamp) continue;
      const n = Math.max(0, Math.round(evaluate(sp.initial, this.scope)));
      this.counts[sp.id] = n;
      this.mean[sp.id] = n;
    }
  }

  /** Apply one reaction to a count map, respecting clamps. */
  apply(i, target, record) {
    const rx = this.mech.reactions[i];
    for (const s of rx.reactants) if (!this.clamped.has(s)) target[s] -= 1;
    for (const s of rx.products) {
      if (!this.clamped.has(s)) target[s] += 1;
      if (record) this.produced[s] += 1;
    }
  }

  /** Advance stochastic and mean-field states to time t + dt. Return fired events. */
  advance(dt, { stochastic = true } = {}) {
    const tEnd = this.t + dt;
    const events = [];
    let t = this.t;
    const rx = this.mech.reactions;
    // Stochastic path (Gillespie direct method).
    for (let guard = 0; stochastic && guard < 200000; guard++) {
      const a = rx.map((r, i) => propensity(r, this.rates[i], this.counts));
      const a0 = a.reduce((s, v) => s + v, 0);
      if (a0 <= 0) { t = tEnd; break; }
      const tau = -Math.log(1 - this.random()) / a0;
      if (t + tau > tEnd) { t = tEnd; break; }
      t += tau;
      let u = this.random() * a0, i = 0;
      while (u > a[i] && i < a.length - 1) { u -= a[i]; i++; }
      this.apply(i, this.counts, true);
      events.push({ reaction: i, t });
    }
    // Mean-field path (mass-action ODE, same clamps).
    const ids = this.mech.species.map((s) => s.id);
    const f = (_t, y) => {
      const x = Object.fromEntries(ids.map((id, j) => [id, y[j]]));
      const d = Object.fromEntries(ids.map((id) => [id, 0]));
      rx.forEach((r, i) => {
        const v = meanRate(r, this.rates[i], x);
        for (const s of r.reactants) if (!this.clamped.has(s)) d[s] -= v;
        for (const s of r.products) if (!this.clamped.has(s)) d[s] += v;
      });
      return ids.map((id) => d[id]);
    };
    const n = Math.max(1, Math.ceil(dt / this.odeStep()));
    let y = ids.map((id) => this.mean[id]);
    const h = dt / n;
    for (let k = 0; k < n; k++) y = rk4(f, this.t + k * h, y, h);
    ids.forEach((id, j) => { this.mean[id] = y[j]; });
    this.t = tEnd;
    return events;
  }

  odeStep() {
    // Keep the step well below the fastest first-order time scale.
    let fastest = 0;
    this.mech.reactions.forEach((r, i) => {
      const scale = r.reactants.reduce((m, s) => m * Math.max(1, this.mean[s] ?? 1), 1) / Math.max(1, ...r.reactants.map((s) => this.mean[s] ?? 1));
      fastest = Math.max(fastest, this.rates[i] * scale);
    });
    return fastest > 0 ? 0.02 / fastest : 0.01;
  }

  values() { return { ...this.scope, ...this.counts, t: this.t }; }
  meanValues() { return { ...this.scope, ...this.mean, t: this.t }; }
}

// ---------------------------------------------------------------------------
// Ordinary differential equations with a mechanical renderer.
// ---------------------------------------------------------------------------

export class OdeSim {
  constructor(card, values) {
    this.card = card;
    this.mech = card.mechanism;
    this.rateFns = this.mech.state.map((s) => compile(s.rate));
    this.reset(values);
  }

  reset(values) {
    this.scope = paramScope(this.card, values);
    this.t = 0;
    this.state = {};
    for (const s of this.mech.state) this.state[s.id] = evaluate(s.initial, this.scope);
    this.held = false;
  }

  /** Change parameters without a restart. The state keeps its values. */
  update(values) {
    this.scope = paramScope(this.card, values);
  }

  /** Hold a state variable at a value, as a hand holds the mass. */
  hold(id, value) {
    this.held = true;
    this.state[id] = value;
    for (const s of this.mech.state) if (s.id !== id) this.state[s.id] = 0;
  }

  advance(dt) {
    if (this.held) { this.t += dt; return []; }
    const ids = this.mech.state.map((s) => s.id);
    const f = (t, y) => {
      const sc = { ...this.scope, t };
      ids.forEach((id, j) => { sc[id] = y[j]; });
      return this.rateFns.map((g) => g(sc));
    };
    const n = Math.max(1, Math.ceil(dt / 0.002));
    let y = ids.map((id) => this.state[id]);
    for (let k = 0; k < n; k++) y = rk4(f, this.t + (k * dt) / n, y, dt / n);
    ids.forEach((id, j) => { this.state[id] = y[j]; });
    this.t += dt;
    return [];
  }

  values() { return { ...this.scope, ...this.state, t: this.t }; }
  meanValues() { return null; }
}

/** Parameters that set initial conditions. Changing one forces a restart. */
export function restartParams(card) {
  const out = new Set();
  const list = card.mechanism.type === 'reactions'
    ? card.mechanism.species.filter((s) => !s.clamp).map((s) => s.initial)
    : card.mechanism.state.map((s) => s.initial);
  for (const src of list) for (const sym of symbols(src)) out.add(sym);
  return out;
}

export function makeSim(card, values, seed) {
  return card.mechanism.type === 'reactions' ? new ReactionSim(card, values, seed) : new OdeSim(card, values);
}

/** Deterministic model trajectory of one variable, sampled at the given times. */
export function modelTrajectory(card, values, id, times) {
  const sim = makeSim(card, values, 1);
  const read = () => (card.mechanism.type === 'reactions' ? sim.mean[id] : sim.state[id]);
  const out = [];
  let t = 0;
  for (const tt of [...times].sort((a, b) => a - b)) {
    if (tt > t) {
      if (card.mechanism.type === 'reactions') advanceMean(sim, tt - t);
      else sim.advance(tt - t);
      t = tt;
    }
    out.push(read());
  }
  return out;
}

// Advance only the mean-field part of a reaction simulation.
function advanceMean(sim, dt) {
  sim.advance(dt, { stochastic: false });
}

// ---------------------------------------------------------------------------
// Observables measured on the running simulation.
// ---------------------------------------------------------------------------

export class Observer {
  constructor(card) {
    this.defs = card.observables ?? [];
    this.reset();
  }

  reset() {
    this.hist = [];          // samples of produced counts for rate observables
    this.integrals = {};
    this.lastScope = null;
    this.crossings = {};
    this.prevSign = {};
    this.out = {};
  }

  /** Update every observable. `sim` exposes values(), t, and (for reactions) produced. */
  update(sim) {
    const s = sim.values();
    const t = sim.t;
    if (sim.produced) this.hist.push({ t, produced: { ...sim.produced } });
    while (this.hist.length > 2 && this.hist[1].t < t - this.maxWindow()) this.hist.shift();

    for (const o of this.defs) {
      if (o.kind === 'expr') this.out[o.id] = evaluate(o.expr, { ...s, ...this.out });
      else if (o.kind === 'rate') {
        const w = o.window ?? 1;
        const old = this.hist.find((h) => h.t >= t - w) ?? this.hist[0];
        const span = t - old.t;
        this.out[o.id] = span > 0 ? (sim.produced[o.of] - old.produced[o.of]) / span : 0;
      } else if (o.kind === 'integral') {
        const v = evaluate(o.expr, s);
        const prev = this.lastScope ? evaluate(o.expr, this.lastScope) : v;
        const dt = this.lastScope ? t - this.lastScope.t : 0;
        this.integrals[o.id] = (this.integrals[o.id] ?? 0) + 0.5 * (v + prev) * dt;
        this.out[o.id] = this.integrals[o.id];
      } else if (o.kind === 'frequency') {
        const x = s[o.of];
        const sign = Math.sign(x);
        const list = (this.crossings[o.id] ??= []);
        if (this.prevSign[o.id] < 0 && sign > 0) list.push(t);
        this.prevSign[o.id] = sign || this.prevSign[o.id];
        while (list.length > 4) list.shift();
        this.out[o.id] = list.length >= 2 ? (list.length - 1) / (list[list.length - 1] - list[0]) : NaN;
      }
    }
    this.lastScope = s;
    return this.out;
  }

  maxWindow() {
    return Math.max(1, ...this.defs.filter((o) => o.kind === 'rate').map((o) => o.window ?? 1));
  }
}

// ---------------------------------------------------------------------------
// Model curves: explicit y(x) or implicit f(x, z) = 0.
// ---------------------------------------------------------------------------

export function curveValue(curve, scope, x) {
  const s = { ...scope, [curve.x.id]: x };
  if (curve.y) return evaluate(curve.y, s);
  const im = curve.implicit;
  const f = (z) => evaluate(im.f, { ...s, [im.var]: z });
  const root = bisect(f, im.bracket[0], im.bracket[1]);
  return root ?? im.fallback ?? NaN;
}

export function sampleCurve(curve, scope, n = 200) {
  const xs = [], ys = [];
  for (let i = 0; i <= n; i++) {
    const x = curve.x.min + ((curve.x.max - curve.x.min) * i) / n;
    xs.push(x);
    ys.push(curveValue(curve, scope, x));
  }
  return { xs, ys };
}

/** Evaluate one card check. Return { pass, got, want }. */
export function runCheck(card, check, values = {}) {
  const scope = paramScope(card, { ...values, ...(check.at ?? {}) });
  let got;
  if (check.curve) {
    const curve = card.model.curves.find((c) => c.id === check.curve);
    if (!curve) return { pass: false, got: NaN, want: NaN, error: `No curve "${check.curve}"` };
    const at = check.at ?? {};
    const x = at[curve.x.id] ?? evaluate(curve.x.current, scope);
    got = curveValue(curve, scope, x);
  } else {
    got = evaluate(check.expr, scope);
  }
  const want = evaluate(check.expect, scope);
  const tol = (check.tol ?? 1e-9) + (check.rtol ?? 0) * Math.abs(want);
  return { pass: Number.isFinite(got) && Math.abs(got - want) <= tol, got, want };
}
