# Changelog

This project follows [Semantic Versioning](https://semver.org). Before version 1.0, a minor release may change the card format.

## 0.2.0 (2026-12-03)

- Four cards on plasmon-enhanced quantum Raman sensing: biomarker binding (Langmuir), the plasmon as a driven oscillator, the Purcell effect, and spontaneous and stimulated Raman scattering.
- A reaction may set `flash: false` to hide the glow of frequent background events.
- The data panel starts its axis at the smallest measured value.
- Physics tests for the new cards in `tests/sensing.test.mjs`.
- Pages now publish through a `gh-pages` branch.
- Known limit: one call to `advance` handles at most 200 000 events. Tests step in short intervals.

## 0.1.0 (2026-12-03)

- First release.
- Card format `living-models/card@0.1`, with a JSON Schema and a validator.
- Mechanism types `reactions` (stochastic agents plus mean-field equations) and `ode` (with a spring renderer).
- Four linked panels: mechanism, emergence, model, and data.
- Predict-then-test prompts, limit buttons, sound, energy bars, shareable settings, and paste-your-own data.
- Example cards: damped oscillator, Michaelis–Menten kinetics, and SIR epidemic. An annotated template on radioactive decay.
- Tests against exact results. Continuous integration and GitHub Pages deployment.
