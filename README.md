# Living Models

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24870828.svg)](https://doi.org/10.5281/zenodo.24870828) [![Live site](https://img.shields.io/badge/try%20it-live%20site-0b5cad)](https://jserrano-csic.github.io/living-models/)

Living Models shows a scientific concept at four linked levels. Students watch the mechanism, see a pattern emerge from it, read the equation that summarizes it, and test that equation against data. One slider moves all four views at once.

Most teaching graphs are static. A student sees the curve but not the cause. Living Models puts the cause on screen. The curve grows out of it in real time.

| Level | What the student sees | Michaelis–Menten example |
|---|---|---|
| 1 Mechanism | Agents, particles, or forces at work | Enzymes grab substrate and release product |
| 2 Emergence | Many events adding up to a trend | Busy enzymes fluctuate around a steady count |
| 3 Model | The equation, each term linked to its cause | v = k<sub>cat</sub>E₀ · S/(K<sub>m</sub> + S) |
| 4 Data | Measurements with error bars and a fit score | Initial-rate data, χ²/N |

## Try it

```bash
npm install
npm run build        # writes dist/<card>.html and dist/index.html
open dist/index.html
```

Each page is a single HTML file. It runs offline, inside an iframe, and inside a learning platform such as Moodle or Canvas.

## What a student does

1. **Predicts.** A question asks what will happen. The student commits to an answer.
2. **Acts.** The test sets the sliders and runs the simulation.
3. **Compares.** The four panels show the result. The page then explains it.

Other tools help the student sense the science:

- **Limits.** The `min` and `max` buttons push a parameter to an extreme.
- **Direct manipulation.** In mechanics cards the student drags the mass itself.
- **Sound.** Pitch follows a chosen quantity. Students hear a decay or a saturation.
- **Conservation.** A stacked bar shows how a conserved total splits into parts.
- **Chance.** Stochastic runs differ. Dashed lines show the large-population limit.
- **Own data.** Students paste their lab data and fit the model by hand.
- **Shareable state.** The page address stores the slider values. A lecturer can link to an exact setting.

## Example cards

| Card | Field | Mechanism type |
|---|---|---|
| `damped-oscillator` | Physics, engineering | `ode` with a spring renderer |
| `michaelis-menten` | Biochemistry | `reactions` (stochastic agents) |
| `sir-epidemic` | Epidemiology | `reactions` (stochastic agents) |
| `biomarker-binding` | Biosensing | `reactions` (stochastic agents) |
| `plasmon-oscillator` | Plasmonics | `ode` with a spring renderer |
| `purcell-effect` | Quantum optics | `reactions` (stochastic agents) |
| `stimulated-raman` | Spectroscopy | `reactions` (stochastic agents) |
| `bowtie-coupling` | Plasmonics | `ode` with a bowtie renderer |
| `shot-noise` | Quantum optics | `reactions` with counting bins |
| `squeezed-light` | Quantum optics | `sampler` with a phase-space scatter |
| `quantum-limits` | Quantum metrology | `sampler` with two detectors |
| `diagnostic-roc` | Medicine, statistics | `sampler` with a threshold |
| `sers-hotspots` | Plasmonics, nanofabrication | `sampler` with a scatter |
| `raman-linewidth` | Phonons, spectroscopy | `ode` with a spring renderer |
| `srs-vs-cars` | Nonlinear optics | `sampler` with a scatter |
| `photodamage-budget` | Biophotonics | `sampler` with a scatter |
| `fano-resonance` | Plasmonics | `ode` with a chain renderer |
| `phonon-chain` | Solid-state physics | `ode` with a chain renderer |
| `qubit-bloch` | Quantum physics | `ode` with a Bloch-sphere renderer |
| `diffusion-walk` | Physics, biology | `sampler` with a scatter |
| `isotope-phonons` | Phonons, spectroscopy | `ode` with a chain renderer |
| `stress-raman` | Spectroscopy, mechanics | `ode` with a chain renderer |
| `raman-polarization` | Spectroscopy, crystal symmetry | `sampler` with a scatter |
| `raman-thermometry` | Spectroscopy, heat transport | `sampler` with two buckets |
| `phonon-confinement` | Nanomaterials, spectroscopy | `ode` with a chain renderer |
| `phonon-plasmon` | Semiconductors, spectroscopy | `ode` with a chain renderer |
| `ters-near-field` | Nanophotonics, spectroscopy | `reactions` (photon arrivals) |
| `templates/card-template.yaml` | Radioactive decay | `reactions`, annotated for authors |

## Write your own card

A card is one YAML file. It declares parameters, a mechanism, an equation, optional data, prompts, and checks. No programming is needed for the `reactions` and `ode` types.

```bash
cp templates/card-template.yaml cards/my-concept.yaml
npm run validate     # checks structure, symbols, ranges, and the card's own checks
npm run build
```

- [Card authoring guide](docs/card-authoring.md)
- [Write a card with Claude](docs/author-with-claude.md)
- [Add a new mechanism type](docs/extending.md)
- [Embed a card in a course](docs/embedding.md)
- [Design principles](docs/design-principles.md)
- [Writing style for this project](docs/style-guide.md)

## Quality checks

Every card carries checks, for example "the rate at S = K<sub>m</sub> equals half the top speed." The validator runs them on every change. The test suite also checks the engine against exact results: an exponential decay, a closed-form oscillator, energy conservation, and the epidemic final-size relation. Continuous integration runs both on every pull request.

```bash
npm run check        # validate, test, and build
```

## Licenses

- **Code** (`src/`, `tools/`, `tests/`): [GNU Affero General Public License v3.0 or later](LICENSE). Anyone may use, study, change, and share it. A changed version offered over a network must share its source.
- **Cards and documentation** (`cards/`, `templates/`, `docs/`): [Creative Commons Attribution-ShareAlike 4.0](LICENSE-CONTENT). Lecturers may adapt them with credit and share the result under the same terms.

## Cite

Serrano, J. *Living Models: linked mechanism, emergence, model, and data views for teaching science.* Zenodo. https://doi.org/10.5281/zenodo.24870828

This DOI always points to the latest version. Each release also has its own DOI on Zenodo. GitHub reads [CITATION.cff](CITATION.cff) and offers the citation in other formats under **Cite this repository**.

## Status

Version 0.5.0. The card format may change before version 1.0. The [changelog](CHANGELOG.md) records every change.
