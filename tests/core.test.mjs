// Tests for the Living Models core. Run: npm test
// Each test can fail for the reason it names.
// SPDX-License-Identifier: AGPL-3.0-or-later

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { compile, symbols, evaluate } from '../src/expr.js';
import { rk4, ReactionSim, OdeSim, Observer, modelTrajectory, curveValue, paramScope } from '../src/sim.js';
import { checkFile, loadCard } from '../tools/validate.mjs';
import { validateCard } from '../src/validate.js';

const cardsDir = new URL('../cards/', import.meta.url).pathname;
const card = (id) => loadCard(`${cardsDir}${id}.yaml`);

// --------------------------------------------------------------- expressions
test('expressions follow the usual precedence', () => {
  assert.equal(evaluate('1 + 2*3', {}), 7);
  assert.equal(evaluate('2^3^2', {}), 512);          // right-associative power
  assert.equal(evaluate('-2^2', {}), -4);            // power binds tighter than minus
  assert.equal(evaluate('(1 + 2)*3', {}), 9);
  assert.equal(evaluate('max(1, 4, 2) + sqrt(9)', {}), 7);
  assert.ok(Math.abs(evaluate('sin(pi/2)', {}) - 1) < 1e-15);
  assert.equal(evaluate('2.5e-3*1e3', {}), 2.5);
});

test('expressions reject unknown names and stray input', () => {
  assert.throws(() => compile('x +')({ x: 1 }), SyntaxError);
  assert.throws(() => compile('foo(1)'), SyntaxError);
  assert.throws(() => compile('y')({}), ReferenceError);
  assert.throws(() => compile('alert(1); 2'), SyntaxError);
  assert.deepEqual([...symbols('k*x + exp(-b*t) + pi')].sort(), ['b', 'k', 't', 'x']);
});

// --------------------------------------------------------------- integrators
test('RK4 keeps a harmonic oscillator on its orbit', () => {
  let y = [1, 0];
  const f = (_t, [x, v]) => [v, -x];
  const h = 0.01, n = Math.round((2 * Math.PI) / h);
  for (let i = 0; i < n; i++) y = rk4(f, i * h, y, h);
  // After one period, x returns to 1 (to integrator accuracy and the rounded period).
  assert.ok(Math.abs(y[0] - Math.cos(n * h)) < 1e-8, `x = ${y[0]}`);
});

const decayCard = {
  schema: 'living-models/card@0.1', id: 'decay', title: 'Decay', discipline: ['test'], summary: 'test',
  parameters: [{ id: 'k', label: 'k', unit: '1/s', min: 0.1, max: 2, default: 1 }, { id: 'N0', label: 'N0', unit: '1', min: 1, max: 500, default: 100 }],
  mechanism: { type: 'reactions', species: [{ id: 'A', label: 'A', initial: 'N0' }], reactions: [{ reactants: ['A'], products: [], rate: 'k' }] },
  model: { equation: { lhs: 'dA/dt =', terms: [{ text: '−kA', meaning: 'decay', params: ['k'] }] } },
};

test('the mean-field path of a decay equals N0·exp(−kt)', () => {
  const [a] = modelTrajectory(decayCard, {}, 'A', [1.5]);
  assert.ok(Math.abs(a - 100 * Math.exp(-1.5)) < 1e-6, `A = ${a}`);
});

test('the stochastic path of a decay averages to N0·exp(−kt)', () => {
  let sum = 0;
  const runs = 400;
  for (let s = 1; s <= runs; s++) {
    const sim = new ReactionSim(decayCard, {}, s);
    sim.advance(1);
    sum += sim.counts.A;
  }
  const mean = sum / runs, want = 100 * Math.exp(-1);
  // Standard error is about 0.24 here. Four standard errors give the bound.
  assert.ok(Math.abs(mean - want) < 1.0, `mean ${mean} vs ${want}`);
});

// --------------------------------------------------------------- the cards
for (const f of readdirSync(cardsDir).filter((x) => x.endsWith('.yaml'))) {
  test(`card ${f} passes schema, semantic checks, and its own checks`, () => {
    assert.deepEqual(checkFile(`${cardsDir}${f}`), []);
  });
}

test('a card with a false check fails validation', () => {
  const c = structuredClone(card('michaelis-menten'));
  c.checks.push({ name: 'deliberately wrong', curve: 'mm', at: { S: 75 }, expect: 'kcat*E0' });
  const errs = validateCard(c);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /deliberately wrong/);
});

test('a card with an undeclared symbol fails validation', () => {
  const c = structuredClone(card('sir-epidemic'));
  c.mechanism.reactions[1].rate = 'gamma*delta';
  assert.ok(validateCard(c).some((e) => /unknown symbol "delta"/.test(e)));
});

test('a prompt that pushes a parameter outside its range fails validation', () => {
  const c = structuredClone(card('damped-oscillator'));
  c.prompts[0].set.m = 99;
  assert.ok(validateCard(c).some((e) => /outside/.test(e)));
});

// --------------------------------------------------------------- physics of the examples
test('Michaelis–Menten: the measured rate converges on the model curve', () => {
  const c = card('michaelis-menten');
  const sim = new ReactionSim(c, {}, 11);
  const obs = new Observer(c);
  sim.advance(5);                       // discard the transient
  const p0 = sim.produced.P, t0 = sim.t;
  for (let i = 0; i < 2000; i++) { sim.advance(0.05); obs.update(sim); }
  const measured = (sim.produced.P - p0) / (sim.t - t0);
  const curve = c.model.curves[0];
  const predicted = curveValue(curve, paramScope(c, {}), 100);
  assert.ok(Math.abs(measured / predicted - 1) < 0.05, `measured ${measured}, predicted ${predicted}`);
});

test('SIR: the mean-field outbreak ends near the final-size relation', () => {
  const c = card('sir-epidemic');
  const [R] = modelTrajectory(c, {}, 'R', [2000]);
  const z = curveValue(c.model.curves[0], paramScope(c, {}), 3);
  // I0 = 3 of N = 300 starts the outbreak with 1 % already infected, which shifts the final size slightly.
  assert.ok(Math.abs(R / 300 - z) < 0.02, `ODE ${R / 300} vs relation ${z}`);
});

test('oscillator: kinetic + spring + dissipated energy stays constant', () => {
  const c = card('damped-oscillator');
  const sim = new OdeSim(c, {});
  const obs = new Observer(c);
  obs.update(sim);
  const E0 = obs.out.KE + obs.out.PE;
  for (let i = 0; i < 8000; i++) { sim.advance(0.001); obs.update(sim); }
  const total = obs.out.KE + obs.out.PE + obs.out.Ed;
  assert.ok(Math.abs(total / E0 - 1) < 1e-4, `total ${total} vs ${E0}`);
});

test('oscillator: the simulated motion matches the closed-form solution', () => {
  const c = card('damped-oscillator');
  const sim = new OdeSim(c, {});
  sim.advance(3);
  const exact = evaluate(c.model.timeseries[0].expr, { ...paramScope(c, {}), t: 3 });
  assert.ok(Math.abs(sim.state.x - exact) < 1e-8, `${sim.state.x} vs ${exact}`);
});
