// Physics tests for the Raman cards of release 0.5. Run: npm test
// SPDX-License-Identifier: AGPL-3.0-or-later

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReactionSim, SamplerSim, OdeSim, Observer, paramScope, sampleStat, curveValue } from '../src/sim.js';
import { loadCard } from '../tools/validate.mjs';

const card = (id) => loadCard(new URL(`../cards/${id}.yaml`, import.meta.url).pathname);
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
const draws = (c, vals, n, seed = 3) => { const s = new SamplerSim(c, vals, seed); return Array.from({ length: n }, () => s.draw()); };
const curve = (c, id) => c.model.curves.find((k) => k.id === id);

function measuredWavenumber(c, vals, run = 3) {
  const sim = new OdeSim(c, vals), obs = new Observer(c);
  for (let i = 0; i < run * 500; i++) { sim.advance(0.002); obs.update(sim); }
  return obs.out.nu_meas;
}

test('isotopes: the chain rings at √(2K/μ), and ³⁰Si sits 17 cm⁻¹ below natural Si', () => {
  const c = card('isotope-phonons');
  close(measuredWavenumber(c, {}), 520.7, 0.5, 'natural Si');
  const heavy = { m1: 29.9738, m2: 29.9738 };
  close(measuredWavenumber(c, heavy), paramScope(c, heavy).nu_center, 0.5, '30Si');
  close(paramScope(c, {}).nu_center - paramScope(c, heavy).nu_center, 16.7, 0.1, 'isotope shift');
});

test('isotopes: at the zone edge each branch feels only one mass', () => {
  const c = card('isotope-phonons');
  const disp = curve(c, 'dispersion');
  const n14 = { m1: 69.723, m2: 14.0067, K: 133.12 }, n15 = { ...n14, m2: 15.0001 };
  const lower = (v) => curveValue(disp, paramScope(c, v), 1);
  close(lower(n14), lower(n15), 1e-9, 'gallium mode ignores the nitrogen isotope');
  const upper = (v) => paramScope(c, { ...v, q: 1, branch: 1 }).nu_cm;
  close(upper(n14) - upper(n15), 19.1, 0.2, 'nitrogen mode shift');
});

test('stress: the chain rings at the z-mode frequency, and the rules of thumb hold', () => {
  const c = card('stress-raman');
  for (const v of [{ kind: 1, sig: 1 }, { kind: 2, sig: -2 }, { kind: 0, sig: -1 }]) {
    close(measuredWavenumber(c, v), paramScope(c, v).nu_z, 0.5, `z mode for ${JSON.stringify(v)}`);
  }
  const s = (v) => paramScope(c, v);
  close(s({ kind: 1, sig: 1 }).nu_z - 520.7, -3.87, 0.02, 'biaxial');
  close(s({ kind: 2, sig: 1 }).nu_z - 520.7, -1.93, 0.02, 'uniaxial');
  close(s({ kind: 2, sig: 1 }).nu_x - 520.7, -0.75, 0.02, 'uniaxial, x mode');
  const h = s({ kind: 0, sig: -1 });
  close(h.nu_x, h.nu_z, 1e-12, 'hydrostatic x = z');
  close(h.nu_y, h.nu_z, 1e-12, 'hydrostatic y = z');
});

test('thermometry: the anti-Stokes/Stokes estimate recovers the hot-spot temperature', () => {
  const c = card('raman-thermometry');
  for (const v of [{ geom: 0, P: 1 }, { geom: 1, P: 0.2 }, { geom: 1, P: 0.8, d: 150 }]) {
    const sc = paramScope(c, v), a = draws(c, v, 4000);
    close(sampleStat(a, sc, { of: 'Test' }), sc.Ttrue, 2, `mean temperature for ${JSON.stringify(v)}`);
    close(sampleStat(a, sc, { of: 'Test', stat: 'sd' }) / sc.sd_model, 1, 0.08, `spread for ${JSON.stringify(v)}`);
  }
});

test('thermometry: a thin suspended wire heats far more than bulk', () => {
  const c = card('raman-thermometry');
  const bulk = paramScope(c, { geom: 0, P: 0.2 }).Ttrue - 293;
  const wire = paramScope(c, { geom: 1, P: 0.2, d: 100 }).Ttrue - 293;
  assert.ok(bulk < 1 && wire > 60 && wire < 80, `bulk ${bulk} K, wire ${wire} K`);
});

test('TERS: measured photon rates match the near- and far-field model', () => {
  const c = card('ters-near-field');
  const sim = new ReactionSim(c, {}, 7);
  sim.advance(200);
  const sc = paramScope(c, {});
  close(sim.produced.Pn / 200 / sc.rate_nf, 1, 0.03, 'near-field rate');
  close(sim.produced.Pf / 200 / sc.rate_ff, 1, 0.1, 'far-field rate');
  close(curveValue(curve(c, 'approach'), sc, 1), sc.rate_ff + sc.rate_nf, 1e-9, 'approach curve at the slider gap');
});

test('confinement: the implicit peak sits where the spectrum peaks', () => {
  const c = card('phonon-confinement');
  for (const L of [2.5, 4, 7, 15]) {
    const sc = paramScope(c, { L });
    let best = -1, at = 0;
    for (let x = 440; x <= 530; x += 0.02) { const y = curveValue(curve(c, 'spectrum'), sc, x); if (y > best) { best = y; at = x; } }
    close(curveValue(curve(c, 'peak'), paramScope(c, {}), L), at, 0.05, `peak at L = ${L} nm`);
  }
  close(measuredWavenumber(c, { L: 4 }), paramScope(c, { L: 4 }).nu_mean, 0.6, 'chain rings at the line center of mass');
});

test('phonon-plasmon: the coupled oscillators have the normal modes ω±', () => {
  const c = card('phonon-plasmon');
  for (const v of [{ logn: 18 }, { logn: 17.6 }, { mat: 1, logn: 18.5 }]) {
    const sc = paramScope(c, v);
    // Start each run on one normal mode and check that it rings at that frequency.
    for (const [nu, label] of [[sc.nu_plus, 'upper'], [sc.nu_minus, 'lower']]) {
      const w = 2 * Math.PI * 0.0299792458 * nu;
      const ratio = (w * w - sc.wL * sc.wL) / sc.kap;   // x2 / x1 on this mode
      const sim = new OdeSim(c, v);
      sim.state.x1 = 1; sim.state.v1 = 0; sim.state.x2 = ratio; sim.state.v2 = 0;
      let crossings = 0, prev = 1, first = null, last = null;
      for (let i = 0; i < 40000; i++) {
        sim.advance(0.0005);
        const x = sim.state.x1;
        if (prev < 0 && x >= 0) { crossings++; if (first === null) first = sim.t; last = sim.t; }
        prev = x;
      }
      const f = (crossings - 1) / (last - first);              // cycles per ps
      close(f / 0.0299792458, nu, 0.5, `${label} mode for ${JSON.stringify(v)}`);
    }
  }
});

test('polarization: counts follow sin²2θ with parallel and cos²2θ with crossed polarizers', () => {
  const c = card('raman-polarization');
  for (const v of [{ th: 0, conf: 0 }, { th: 45, conf: 0 }, { th: 30, conf: 1 }, { th: 67, conf: 0 }]) {
    const sc = paramScope(c, v), a = draws(c, v, 3000);
    close(sampleStat(a, sc, { of: 'cnt' }), curveValue(curve(c, 'pattern'), sc, v.th), 2, `mean counts for ${JSON.stringify(v)}`);
  }
});
