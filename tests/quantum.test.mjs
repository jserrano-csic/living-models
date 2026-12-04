// Tests for the statistics engine and the quantum sensing cards. Run: npm test
// SPDX-License-Identifier: AGPL-3.0-or-later

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, erf, normcdf, probit, lgamma, setRandom } from '../src/expr.js';
import { ReactionSim, SamplerSim, OdeSim, Observer, paramScope, rng, sampleStat } from '../src/sim.js';
import { loadCard } from '../tools/validate.mjs';
import { validateCard } from '../src/validate.js';

const card = (id) => loadCard(new URL(`../cards/${id}.yaml`, import.meta.url).pathname);
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

// --------------------------------------------------------------- expression language
test('comparisons return 1 or 0 and bind looser than arithmetic', () => {
  assert.equal(evaluate('1 + 2 > 2', {}), 1);
  assert.equal(evaluate('2*3 <= 5', {}), 0);
  assert.equal(evaluate('ifelse(x != 0, 10, 20)', { x: 0 }), 20);
});

test('special functions match reference values', () => {
  // Reference values from Python's math and scipy.stats libraries.
  close(erf(0.5), 0.5204998778130465, 1e-14, 'erf(0.5)');
  close(erf(3), 0.9999779095030014, 1e-14, 'erf(3)');
  close(erf(-1.2), -0.9103139782296353, 1e-14, 'erf(-1.2)');
  close(normcdf(1.96), 0.9750021048517795, 1e-12, 'normcdf(1.96)');
  close(probit(0.975), 1.959963984540054, 1e-9, 'probit(0.975)');
  close(probit(1e-6), -4.753424308822899, 1e-7, 'probit(1e-6)');
  close(lgamma(10), 12.801827480081469, 1e-12, 'lgamma(10)');
  close(lgamma(0.5), 0.5723649429247001, 1e-12, 'lgamma(0.5)');
  assert.equal(normcdf(-Infinity), 0);
  assert.equal(normcdf(Infinity), 1);
});

test('random draws follow their distributions', () => {
  setRandom(rng(3));
  let s = 0, s2 = 0, b = 0, p = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) {
    const g = evaluate('gauss()', {}); s += g; s2 += g * g;
    b += evaluate('binom(20, 0.3)', {});
    p += evaluate('poisson(4)', {});
  }
  setRandom(Math.random);
  close(s / n, 0, 0.03, 'gauss mean');
  close(s2 / n, 1, 0.04, 'gauss variance');
  close(b / n, 6, 0.06, 'binom mean');
  close(p / n, 4, 0.06, 'poisson mean');
});

test('a random function outside a sampler fails validation', () => {
  const c = structuredClone(card('michaelis-menten'));
  c.mechanism.reactions[0].rate = 'k1*rand()';
  assert.ok(validateCard(c).some((e) => /random function "rand"/.test(e)));
});

// --------------------------------------------------------------- engine
test('one advance call stops its clock at the event limit instead of skipping time', () => {
  const c = structuredClone(card('shot-noise'));
  const sim = new ReactionSim(c, { Phi: 100 }, 2);
  sim.advance(5000);                     // would need about 500 000 events
  assert.ok(sim.t < 5000 && sim.t > 1900, `clock ${sim.t}`);
  close(sim.produced.P / sim.t, 100, 1.5, 'photon rate');
});

test('counting bins give a Poisson distribution: mean and variance both equal ΦT', () => {
  const c = card('shot-noise');
  const sim = new ReactionSim(c, {}, 7);
  for (let i = 0; i < 300; i++) sim.advance(1);
  const scope = paramScope(c, {});
  const m = sampleStat(sim.samples, scope, { of: 'count', stat: 'mean' });
  const v = sampleStat(sim.samples, scope, { of: 'count', stat: 'var' });
  // 600 windows: standard errors near 0.2 for the mean and 1.5 for the variance.
  close(m, 25, 1, 'mean');
  close(v, 25, 5, 'variance');
});

// --------------------------------------------------------------- cards
test('squeezed light: measured X variance matches ηe^{−2r} + 1 − η', () => {
  const c = card('squeezed-light');
  for (const [r, eta] of [[1, 1], [1, 0.5], [0, 1]]) {
    const sim = new SamplerSim(c, { r, eta }, 11);
    const xs = Array.from({ length: 20000 }, () => sim.draw().X);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const v = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1);
    const want = paramScope(c, { r, eta }).VX;
    close(v / want, 1, 0.04, `variance at r=${r}, eta=${eta}`);
  }
});

test('phase estimation: spread follows 1/√N, and e^{−r}/√N with squeezing', () => {
  const c = card('quantum-limits');
  for (const [Nph, r] of [[100, 0], [400, 0], [100, 0.69]]) {
    const sim = new SamplerSim(c, { Nph, r }, 5);
    const est = Array.from({ length: 4000 }, () => sim.draw().est);
    const mean = est.reduce((a, b) => a + b, 0) / est.length;
    const sd = Math.sqrt(est.reduce((a, b) => a + (b - mean) ** 2, 0) / (est.length - 1));
    const want = Math.exp(-r) / Math.sqrt(Nph);
    close(sd / want, 1, 0.06, `spread at N=${Nph}, r=${r}`);
    close(mean, 1.57, 0.01, 'unbiased estimate');
  }
});

test('ROC: measured rates converge on sensitivity, false-positive rate, and predictive value', () => {
  const c = card('diagnostic-roc');
  const vals = { prev: 0.2, dprime: 2, thr: 1 };
  const sim = new SamplerSim(c, vals, 13);
  const samples = Array.from({ length: 40000 }, () => sim.draw());
  const sc = paramScope(c, vals);
  close(sampleStat(samples, sc, { of: 'pos', where: 'D' }), sc.Se, 0.015, 'sensitivity');
  close(sampleStat(samples, sc, { of: 'pos', where: '1 - D' }), 1 - sc.Sp, 0.01, 'false-positive rate');
  close(sampleStat(samples, sc, { of: 'D', where: 'pos' }), sc.ppv_model, 0.02, 'predictive value');
});

test('bowtie: the clouds ring at the bonding or antibonding frequency', () => {
  const c = card('bowtie-coupling');
  for (const [sym, key] of [[1, 'wbd'], [-1, 'wad']]) {
    const sim = new OdeSim(c, { sym, d: 7 });
    const obs = new Observer(c);
    for (let i = 0; i < 4000; i++) { sim.advance(0.005); obs.update(sim); }
    const want = paramScope(c, { sym, d: 7 })[key] / (2 * Math.PI);
    close(obs.out.f_meas / want, 1, 0.003, `frequency for sym=${sym}`);
  }
});

test('bowtie: the simulated ringing matches the closed form', () => {
  const c = card('bowtie-coupling');
  for (const sym of [1, -1]) {
    const sim = new OdeSim(c, { sym });
    sim.advance(7.3);
    const exact = evaluate(c.model.timeseries[0].expr, { ...paramScope(c, { sym }), t: 7.3 });
    close(sim.state.x1, exact, 1e-7, `x1 at sym=${sym}`);
  }
});
