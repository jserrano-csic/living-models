// Physics tests for the third batch of cards. Run: npm test
// SPDX-License-Identifier: AGPL-3.0-or-later

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../src/expr.js';
import { SamplerSim, OdeSim, Observer, paramScope, sampleStat } from '../src/sim.js';
import { loadCard } from '../tools/validate.mjs';

const card = (id) => loadCard(new URL(`../cards/${id}.yaml`, import.meta.url).pathname);
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
const draws = (c, vals, n, seed = 3) => { const s = new SamplerSim(c, vals, seed); return Array.from({ length: n }, () => s.draw()); };

test('SERS: small gap spreads follow the linear estimate, large ones are ruled by hot spots', () => {
  const c = card('sers-hotspots');
  const small = { sg: 0.25 }, sc = paramScope(c, small);
  const a = draws(c, small, 40000);
  const cv = sampleStat(a, sc, { of: 'G', stat: 'sd' }) / sampleStat(a, sc, { of: 'G', stat: 'mean' });
  close(cv / sc.cv_small, 1, 0.1, 'variation at 0.25 nm');
  const big = { sg: 2 }, sb = paramScope(c, big);
  const b = draws(c, big, 40000);
  const share = sampleStat(b, sb, { of: 'G*hot' }) / sampleStat(b, sb, { of: 'G' });
  const frac = sampleStat(b, sb, { of: 'hot' });
  assert.ok(frac < 0.06 && share > 0.5, `hot spots: ${frac} of bowties give ${share} of the signal`);
});

test('Raman linewidth: the ringing decays at the Klemens rate', () => {
  const c = card('raman-linewidth');
  for (const T of [4, 300, 600]) {
    const sim = new OdeSim(c, { T });
    const obs = new Observer(c);
    sim.advance(2000);
    obs.update(sim);
    const want = paramScope(c, { T }).Gam;
    close(obs.out.Gam_meas / want, 1, 0.02, `linewidth at ${T} K`);
  }
});

test('SRS spreads as 1/√N, background-free CARS about twice as much', () => {
  const c = card('srs-vs-cars');
  const vals = { B: 0, nbar: 25 }, sc = paramScope(c, vals);
  const a = draws(c, vals, 40000);
  close(sampleStat(a, sc, { of: 'sig', where: '1 - tech', stat: 'sd' }), 0.2, 0.01, 'SRS spread');
  close(sampleStat(a, sc, { of: 'sig', where: 'tech', stat: 'sd' }), 0.4, 0.03, 'CARS spread');
});

test('photodamage: measured information matches the model at the best dose', () => {
  const c = card('photodamage-budget');
  for (const r of [0, 0.69]) {
    const vals = { Np: 3, Nd: 3, r }, sc = paramScope(c, vals);
    const a = draws(c, vals, 40000);
    const info = sampleStat(a, sc, { of: 'alive' }) / sampleStat(a, sc, { of: 'est', where: 'alive', stat: 'var' });
    close(info / sc.info_model, 1, 0.06, `information at r = ${r}`);
  }
});

test('Fano: the driven pair settles on the steady-state solution', () => {
  const c = card('fano-resonance');
  for (const omega of [2.3, 2.5, 2.7]) {
    const sim = new OdeSim(c, { omega });
    sim.advance(600);                                // thirty dark-mode lifetimes would be 1500 fs; twelve suffice here
    const want = evaluate(c.model.timeseries[0].expr, { ...paramScope(c, { omega }), t: sim.t });
    close(sim.state.xb, want, 2e-3, `bright mode at ω = ${omega}`);
  }
});

test('phonon chain: the wave oscillates at the branch frequency, and optical neighbors move apart', () => {
  const c = card('phonon-chain');
  for (const [branch, q] of [[-1, 0.3], [1, 0], [1, 0.7]]) {
    const sim = new OdeSim(c, { branch, q });
    const obs = new Observer(c);
    for (let i = 0; i < 2000; i++) { sim.advance(0.001); obs.update(sim); }
    const sc = paramScope(c, { branch, q });
    close(obs.out.nu_meas / sc.nu_cm, 1, 0.01, `frequency, branch ${branch}, q ${q}`);
  }
  const s = paramScope(c, { branch: 1, q: 0 });
  close(s._A1 / s._B1, -12 / 28.09, 1e-9, 'optical amplitude ratio');
});

test('qubit: a π pulse excites fully, detuning caps the excitation, dephasing shrinks the arrow', () => {
  const c = card('qubit-bloch');
  let sim = new OdeSim(c, { Omega: Math.PI, Delta: 0, T1: 1e6, T2: 1e6 });
  sim.advance(1);
  close(sim.state.bw, 1, 1e-6, 'after a π pulse');
  sim = new OdeSim(c, { Omega: Math.PI, Delta: Math.PI, T1: 1e6, T2: 1e6 });
  let peak = -1;
  for (let i = 0; i < 2000; i++) { sim.advance(0.001); peak = Math.max(peak, sim.state.bw); }
  close((1 + peak) / 2, 0.5, 1e-4, 'largest excitation at Δ = Ω');
  sim = new OdeSim(c, { T2: 2 });
  sim.advance(20);
  const len = Math.hypot(sim.state.bu, sim.state.bv, sim.state.bw);
  assert.ok(len < 0.6, `arrow length after dephasing ${len}`);
});

test('random walk: mean squared distance grows as 2Nℓ²', () => {
  const c = card('diffusion-walk');
  for (const N of [10, 100, 400]) {
    const vals = { N }, sc = paramScope(c, vals);
    const msd = sampleStat(draws(c, vals, 20000), sc, { of: 'r2' });
    close(msd / (2 * N), 1, 0.04, `msd at N = ${N}`);
  }
});
