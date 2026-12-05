# Changelog

This project follows [Semantic Versioning](https://semver.org). Before version 1.0, a minor release may change the card format.

## Unreleased

- Link previews: every page carries Open Graph and Twitter tags with its own preview image, so shared links show a picture and a summary.
- A sitemap for search engines, and a robots file.
- Files placed in `static/` are copied to the root of the website.
- `tools/og/render.py` renders the preview images, and `assets/og/github-social-preview.png` serves as the repository's social preview.
- The citation now reads "Serrano, J." The README and CITATION.cff carry the Zenodo DOI.

## 0.4.0 (2026-12-04)

- Eight cards: SERS hot spots and reproducibility, Raman linewidth and phonon lifetime, SRS versus CARS, the photon budget of a living sample, Fano resonance, phonons in a diatomic chain, a qubit on the Bloch sphere, and diffusion as a random walk.
- Two renderers for the `ode` type: `chain` (masses joined by springs) and `bloch` (the Bloch sphere).
- State variables may set their trace color. Helper quantities whose names start with `_` stay off the readout.
- Panel descriptions accept subscripts and superscripts.
- 57 tests in all.

## 0.3.0 (2026-12-04)

- Five cards on quantum sensing and diagnosis: the bowtie as two coupled plasmons, photon shot noise, squeezed light in phase space, the quantum limits of phase measurement, and ROC analysis with predictive value.
- A new mechanism type, `sampler`, for repeated random trials, with `scatter` and `buckets` views.
- Counting bins for reaction networks, `sample` statistics, and a histogram view with model overlays.
- A `bowtie` renderer for the `ode` type.
- Curves accept `overlays` and `observable_x`.
- The expression language gains comparisons, `ifelse`, `lgamma`, `erf`, `normcdf`, `probit`, and seeded random draws.
- Fixed: one `advance` call that reaches its event limit now stops the clock instead of skipping time.
- 41 tests in all.

## 0.2.0 (2026-12-03)

- Four cards on plasmon-enhanced quantum Raman sensing: biomarker binding (Langmuir), the plasmon as a driven oscillator, the Purcell effect, and spontaneous and stimulated Raman scattering.
- A reaction may set `flash: false` to hide the glow of frequent background events.
- The data panel starts its axis at the smallest measured value.
- Physics tests for the new cards in `tests/sensing.test.mjs`.
- Pages now publish through a `gh-pages` branch.

## 0.1.0 (2026-12-03)

- First release.
- Card format `living-models/card@0.1`, with a JSON Schema and a validator.
- Mechanism types `reactions` (stochastic agents plus mean-field equations) and `ode` (with a spring renderer).
- Four linked panels: mechanism, emergence, model, and data.
- Predict-then-test prompts, limit buttons, sound, energy bars, shareable settings, and paste-your-own data.
- Example cards: damped oscillator, Michaelis–Menten kinetics, and SIR epidemic. An annotated template on radioactive decay.
- Tests against exact results. Continuous integration and GitHub Pages deployment.
