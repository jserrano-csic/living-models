# Card authoring guide

A card is one YAML file in `cards/`. It describes one concept at four levels. This guide lists every field. The annotated template, `templates/card-template.yaml`, shows them in use.

## Workflow

1. Copy the template to `cards/<id>.yaml`.
2. Edit the fields below.
3. Run `npm run validate`. Fix each problem it names.
4. Run `npm run build` and open `dist/<id>.html`.
5. Try every prompt. Check that the panels tell the story you intend.

## Header

| Field | Required | Meaning |
|---|---|---|
| `schema` | yes | Always `living-models/card@0.1`. |
| `id` | yes | Lowercase letters, digits, and hyphens. It names the output file. |
| `title` | yes | The page title. |
| `discipline` | yes | A list of fields, shown as tags. |
| `level` | no | `secondary`, `undergraduate`, or `graduate`. |
| `summary` | yes | Three to five short sentences. Name the cause and the effect. |
| `license` | no | Defaults to `CC-BY-SA-4.0`. |
| `authors` | no | Names, affiliations, and ORCID identifiers. |

## Parameters

Each parameter becomes a slider.

| Field | Meaning |
|---|---|
| `id` | The name used in expressions. Letters, digits, and underscores. |
| `label` | The name the student reads. |
| `symbol` | The symbol the student reads. Write subscripts as `k_{cat}` or `K_m`. |
| `unit` | The unit. Use `"1"` for a pure number. |
| `min`, `max`, `default` | The range and the starting value. |
| `step` | The slider step. |
| `scale` | `linear` or `log`. A log scale needs a positive minimum. |
| `integer` | `true` rounds the value to a whole number. |

## Expressions

Rates, initial values, curves, and checks are expressions. The language knows numbers, the parameters, the derived quantities in `model.where`, the species or state variables, the observables, and `t`. It supports `+ - * / ^`, parentheses, `pi`, `e`, and these functions: `exp`, `log` (natural), `ln`, `log10`, `sqrt`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`, `sinh`, `cosh`, `tanh`, `abs`, `min`, `max`, `pow`, `floor`, `ceil`, `round`, and `sign`. The parser never calls `eval`. A card cannot run arbitrary code.

Comparisons `<`, `>`, `<=`, `>=`, `==`, and `!=` give 1 or 0. `ifelse(c, a, b)` gives `a` when `c` is nonzero, and `b` otherwise.

Special functions: `lgamma` (log of the gamma function), `erf`, `normcdf` (the standard normal distribution), and `probit` (its inverse).

Random draws: `rand()` (uniform on 0 to 1), `gauss()` (standard normal), `bern(p)` (1 with probability p), `binom(n, p)`, and `poisson(mu)`. Only sampler variables may call them. The validator refuses them anywhere else, because checks must give the same answer every time.

## Mechanism

### Type `reactions`

Use it for anything that counts discrete agents: molecules, cells, people, nuclei, animals.

| Field | Meaning |
|---|---|
| `species` | Each kind of agent: `id`, `label`, `color`, and `initial` count. |
| `species[].clamp` | `true` holds the count fixed, as a buffer or a reservoir does. |
| `species[].fade` | `true` lets new agents fade from view. Use it for products that leave. |
| `reactions` | Each event: up to two `reactants`, any `products`, and a mass-action `rate`. |
| `max_agents` | The most agents drawn at once. Counts above it are drawn to scale. |

The engine runs two paths side by side. The stochastic path fires one event at a time (the Gillespie algorithm). The mean-field path integrates the mass-action equations. The emergence panel draws both. Rates act on counts, not concentrations. For `A + B → C` at rate `k`, the propensity is `k·A·B`. For `A + A → C`, it is `k·A(A−1)/2`.

Add `bins` to count arrivals. `bins: { species: P, width: T }` closes a window every `T` time units and records how many `P` agents appeared in it. Each window becomes one sample with the variable `count`. Statistics and histograms then work as they do for a sampler. Set `flash: false` on a reaction to hide the glow of frequent background events.

### Type `ode`

Use it for continuous state that a renderer can draw.

| Field | Meaning |
|---|---|
| `state` | Each variable: `id`, `label`, `unit`, `initial`, and `rate` (its time derivative). |
| `render.kind` | `spring`, `bowtie`, `chain`, or `bloch`. |
| `render.position` | The state variable that sets the drawn position. |
| `render.forces` | Arrows: a `label`, an `expr`, and a `color`. |
| `render.draggable` | `true` lets the student drag the object. Release sets the initial value. |
| `render.left`, `render.right`, `render.gap` | Bowtie only: the two electron displacements and the gap expression. |
| `render.count`, `render.disp`, `render.class` | Chain only: the number of masses, the displacement of mass `n`, and its class. Give `classes` with a label, color, and size. |
| `render.u`, `render.v`, `render.w` | Bloch sphere only: the three components of the arrow. |
| `state[].color` | The color of this variable's trace in the emergence panel. |

### Type `sampler`

Use it for repeated random trials: measurements, patients, photons split at a beam splitter.

| Field | Meaning |
|---|---|
| `rate` | Trials per unit of time. |
| `variables` | Each trial draws these in order. A variable may use the parameters, `model.where`, and the variables above it. |
| `max_samples` | How many recent trials the page keeps. |
| `render.kind` | `scatter` (each trial is a dot) or `buckets` (where the photons of the latest trial went). |

A scatter takes `x`, `y`, `xrange`, `yrange`, and labels. Optional parts: `equal: true` for equal axis scales, `color_by` with `classes`, a reference `circle`, a model `ellipse`, and a threshold `vline`. Buckets take `hits`, `total`, and two `labels`.

## Observables

Observables are numbers measured on the running simulation.

| `kind` | Meaning | Extra fields |
|---|---|---|
| `expr` | The value of a formula. | `expr` |
| `rate` | The production rate of a species over a time window. | `of`, `window` |
| `integral` | The running time integral of a formula. | `expr` |
| `frequency` | The frequency of a state variable, from its upward zero crossings. | `of` |
| `sample` | A statistic of an expression over recent trials. | `of`, `stat` (`mean`, `sd`, `var`, `frac`, `count`), `where`, `last` |

Observables are computed in the order listed. Put `sample` observables before any `expr` observable that uses them.

## Model

| Field | Meaning |
|---|---|
| `equation.lhs` | The left side, as text. |
| `equation.terms` | Each term: its `text`, its `meaning` in one or two sentences, and the `params` it depends on. Hovering a term highlights those sliders. |
| `where` | Derived quantities, evaluated in order. Names that start with `_` are helpers. The page computes them but does not list them. |
| `timeseries` | Closed-form solutions in `t`, drawn as dashed lines. |
| `curves` | A prediction against one quantity. Give `x` and either `y` or an `implicit` equation. Name an `observable` to draw the measured value as a live point. Add `observable_x` when the measurement also sets the point's x value. Add `overlays` to draw comparison curves, such as a limit or a baseline. |

A curve's y axis starts at zero. Set `yzero: false` to let it start near the smallest value, for a small shift on a large value such as a Raman line. The data panel takes the same field.

An implicit curve solves `f(var) = 0` by bisection inside `bracket`. Without a sign change it returns `fallback`. The epidemic card uses it for the final-size relation.

## Views

| Field | Meaning |
|---|---|
| `timeseries.series` | The species, state variables, or observables to trace. |
| `timeseries.window` | The time span of one run. The run pauses at its end. |
| `timeseries.tunit` | The time unit. |
| `bars.parts` | Observables shown as one stacked bar, for a conserved total. |
| `histogram` | Recent trials sorted into bins: `value`, `min`, `max`, `bins`, and `discrete` for whole numbers. `split` with `classes` separates groups. `models` draws expected counts from a density in `x`. |

## Data

Data are optional. Mark demonstration data with `synthetic: true`. The page then shows a warning badge. Give the model either as a `fit` expression in `xvar` or as a `series`, a species or state variable whose trajectory the engine computes. The page reports χ²/N when `yerr` is present.

Never present invented numbers as measurements. State the source in `source`.

## Prompts

Each prompt has a `question`, a list of `options`, the index of the right `answer` (from 0), an `explain` text, and a `set` of parameter values for the test. Write questions that a student can answer by watching the panels. Write explanations that point at what the panels show.

## Checks

Each check compares a computed value with an expected value. Use `curve` with `at`, or use `expr`. Set `tol` or `rtol`. A good check tests a limit, a symmetry, or a known exact result. It must be able to fail. The validator refuses a card whose checks fail.

## Sound

`sonify` maps one expression onto a pitch range. Give the value `range` and the `hz` range. Pitch rises with the value.
