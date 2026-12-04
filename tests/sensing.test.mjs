// Physics tests for the quantum Raman sensing cards. Run: npm test
// Each test compares the simulation with the model the card displays.
// SPDX-License-Identifier: AGPL-3.0-or-later

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReactionSim, OdeSim, Observer, paramScope, curveValue } from '../src/sim.js';
import { loadCard } from '../tools/validate.mjs';

const card = (id) => loadCard(new URL(`../cards/${id}.yaml`, import.meta.url).pathname);

test('binding: the time-averaged occupancy matches the Langmuir isotherm', () => {
  const c = card('biomarker-binding');
  const sim = new ReactionSim(c, {}, 5);
  sim.advance(30);                                   // six settling times
  let sum = 0, n = 0;
  for (let i = 0; i < 4000; i++) { sim.advance(0.1); sum += sim.counts.C; n++; }
  const theta = sum / n / 100;
  const want = curveValue(c.model.curves[0], paramScope(c, {}), 50);
  assert.ok(Math.abs(theta - want) < 0.02, `θ ${theta} vs ${want}`);
});

test('plasmon: the driven motion settles on the steady-state amplitude', () => {
  const c = card('plasmon-oscillator');
  const sim = new OdeSim(c, {});
  const obs = new Observer(c);
  sim.advance(200);                                  // twenty damping times
  obs.update(sim);
  const want = paramScope(c, {}).A;
  assert.ok(Math.abs(obs.out.amp / want - 1) < 1e-3, `amplitude ${obs.out.amp} vs ${want}`);
});

test('plasmon: the phase flips across the resonance', () => {
  const c = card('plasmon-oscillator');
  const below = paramScope(c, { omega: 2.0 }).phi, above = paramScope(c, { omega: 3.4 }).phi;
  assert.ok(below < 0.1 && above > Math.PI - 0.2, `phi below ${below}, above ${above}`);
});

test('Purcell: the measured cavity lifetime matches 1/(Γ₀(1 + F_P))', () => {
  const c = card('purcell-effect');
  let sum = 0;
  const runs = 20;
  for (let s = 1; s <= runs; s++) {
    const sim = new ReactionSim(c, {}, s);
    const obs = new Observer(c);
    obs.update(sim);
    for (let i = 0; i < 1500; i++) { sim.advance(0.001); obs.update(sim); }
    sum += obs.out.tau_c;
  }
  const want = paramScope(c, {}).tau_cav;
  // 2000 emitters in all give a standard error near 2 %. The integration step adds under 1 %.
  assert.ok(Math.abs(sum / runs / want - 1) < 0.08, `tau ${sum / runs} vs ${want}`);
});

test('Raman: the event rate follows k P (1 + n_S) per molecule', () => {
  const c = card('stimulated-raman');
  const sim = new ReactionSim(c, {}, 9);
  sim.advance(10);
  const v0 = sim.produced.V, t0 = sim.t;
  // Advance in short steps. One call handles at most 200 000 events, a guard for the browser.
  for (let i = 0; i < 400; i++) sim.advance(1);
  const rate = (sim.produced.V - v0) / (sim.t - t0);
  const want = curveValue(c.model.curves[0], paramScope(c, {}), 10);
  // Raman photons add slightly to n_S, so the simulation runs about 2 % above the curve.
  assert.ok(Math.abs(rate / want - 1) < 0.06, `rate ${rate} vs ${want}`);
});

test('Raman: without a Stokes beam only spontaneous events remain', () => {
  const c = card('stimulated-raman');
  const sim = new ReactionSim(c, { seed: 0 }, 4);
  sim.advance(10);
  const v0 = sim.produced.V, t0 = sim.t;
  for (let i = 0; i < 1000; i++) sim.advance(1);
  const rate = (sim.produced.V - v0) / (sim.t - t0);
  const want = paramScope(c, { seed: 0 }).rate_spont;
  assert.ok(Math.abs(rate / want - 1) < 0.08, `rate ${rate} vs ${want}`);
});
