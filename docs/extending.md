# Add a new mechanism type

Three mechanism types cover many concepts. `reactions` handles anything that counts agents. `ode` handles continuous state. `sampler` handles repeated random trials. Some concepts need a new picture: a pendulum, a circuit, a wave on a string, a lattice of spins. This guide explains how to add one.

## The parts

| File | Role |
|---|---|
| `src/sim.js` | Simulation classes. No drawing code. |
| `src/render.js` | Views: `ParticleView`, `SpringView`, `BowtieView`, `ChainView`, `BlochView`, `ScatterView`, and `BucketsView`. Each draws one mechanism on a canvas. |
| `src/app.js` | The page. It links the simulation, the view, and the panels. |
| `schema/card.schema.json` | The card format. |
| `src/validate.js` | Checks of meaning that the schema cannot express. |

## A new renderer for `ode`

Most mechanics concepts fit the `ode` type. Only the picture changes. To add a pendulum:

1. In `src/render.js`, write a class `PendulumView` with a `draw(scope)` method. `scope` holds the parameters, the state, and `t`.
2. Add `pendulum` to the `render.kind` enum in the schema.
3. In `src/app.js`, choose the view by `render.kind`.
4. Write a card that uses it, with checks.
5. Add a test that compares the simulation with an exact result, such as the small-angle period.

## A new simulation type

A new type needs a class with this interface:

```js
class MySim {
  constructor(card, values, seed) {}
  reset(values) {}           // restart from initial conditions
  update(values) {}          // change parameters without a restart
  advance(dt) { return []; } // step forward and return events for the view
  values() {}                // parameters, state, and t, as one object
  meanValues() {}            // a deterministic reference path, or null
}
```

Register it in `makeSim` and `modelTrajectory`. Add its schema under `mechanism.oneOf`. Add its symbols to `validateCard`.

## Rules for contributions

- Keep simulation code free of drawing code. Tests run without a browser.
- Give every new type an exact-result test.
- Keep each page self-contained. Add no network requests and no trackers.
- Draw identity with shape as well as color. Some students cannot tell colors apart.
