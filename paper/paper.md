---
title: 'Living Models: linked mechanism, emergence, model, and data views for teaching science'
tags:
  - science education
  - interactive simulation
  - visualization
  - stochastic simulation
  - open educational resources
authors:
  - name: Jorge Serrano Gutiérrez
    orcid: 0000-0000-0000-0000
    affiliation: 1
affiliations:
  - name: Instituto de Microelectrónica de Barcelona, IMB-CNM (CSIC), Bellaterra, Spain
    index: 1
date: 3 December 2026
bibliography: paper.bib
---

# Summary

Living Models is an open-source tool for teaching scientific concepts. It shows each concept at four linked levels. The first panel animates the mechanism: molecules that bind, people who infect one another, or forces that act on a mass. The second panel shows a pattern emerging from many such events. The third panel gives the model equation and links each term to its cause. The fourth panel tests the model against data. One slider moves all four panels at once.

Lecturers describe each concept in a short YAML file, called a card. A card declares parameters, a mechanism, an equation, prompts, data, and checks. A build step turns each card into one self-contained HTML page. The page runs offline, inside an iframe, and inside a learning platform. The release includes three cards from three fields (a damped oscillator, Michaelis–Menten enzyme kinetics, and an SIR epidemic) and an annotated template.

# Statement of need

Students often read a graph without grasping the process behind it. A textbook shows a saturating curve. It rarely shows the busy enzymes that cause the saturation. Students then memorize the shape of the curve and miss its cause. Interactive simulations help, but most of them show a single view or a single field [CITATION NEEDED: evaluation studies of interactive science simulations]. Few let a lecturer build a new simulation without programming.

Living Models addresses three gaps.

1. **The link between cause and curve.** The mechanism and the curve run side by side. The measured value appears as a live point on the predicted curve.
2. **Breadth across fields.** Two mechanism types cover many concepts. The `reactions` type handles anything that counts agents: molecules, cells, people, nuclei. The `ode` type handles continuous state. The same card format serves physics, chemistry, biology, and epidemiology.
3. **Authoring without code.** A lecturer writes a card in YAML. A validator checks its structure, its symbols, its ranges, and its own checks of exact results. A lecturer may also draft a card with a large language model and review it with the validator.

The target audience is undergraduate and graduate students, and the lecturers who teach them.

# Learning objectives

Each card sets its own objectives. All cards share three:

- Explain how a macroscopic law arises from microscopic events.
- Predict how a change in one parameter alters the outcome, and test the prediction.
- Judge whether a model fits data, using the stated uncertainties.

# Instructional design

The design follows a predict, act, and compare cycle. A prompt asks a question. The student commits to an answer. The test sets the parameters and runs the simulation. The page explains the result only after the evidence appears.

Several devices help students sense the science.

- **Limit buttons** push each parameter to an extreme, where the physics often becomes clear.
- **Direct manipulation** lets students drag a mass and release it.
- **Sonification** maps one quantity onto pitch.
- **Conservation bars** show how a conserved total splits into parts.
- **Stochastic and mean-field paths** run together. Small populations look noisy. Large ones follow the equation.
- **Own data** may be pasted into the page and fitted by hand. The page reports χ²/N.
- **Shareable state** stores the slider values in the page address. A lecturer can link to an exact setting from a slide.

The interface draws identity with shape as well as color. Its palette passes checks for color-vision deficiency. Every plotted number also appears as text.

# Implementation

The engine is written in JavaScript with no runtime dependencies. A small parser compiles card expressions into closures. It never calls `eval`. Reaction networks run two paths at once. The stochastic path uses Gillespie's direct method [CITATION NEEDED: Gillespie, exact stochastic simulation of coupled chemical reactions]. The mean-field path integrates the mass-action equations with a fourth-order Runge–Kutta scheme. Ordinary differential equations use the same integrator.

A test suite checks the engine against exact results: exponential decay, the closed-form damped oscillator, energy conservation with friction, and the epidemic final-size relation [CITATION NEEDED: Kermack and McKendrick final-size relation]. Each card carries its own checks. Continuous integration runs all of them on every change.

# Experience of use

[TO BE COMPLETED AFTER THE PILOT. Describe the course, the number of students, how the cards were used, and what the pre- and post-tests showed. Report only measured results.]

# Story of the project

The author is a physicist who works on nanophotonics and phonons, and who coaches research leaders. Teaching across fields showed a common barrier: students see curves but not causes. Living Models began as a way to put the cause on screen in any field.

# AI usage disclosure

The author designed the project with the help of Claude (Anthropic), a large language model. Claude drafted code, cards, documentation, and this paper under the author's direction. The author reviewed every part and takes responsibility for it. The tests and the card checks verify the scientific content against exact results. No reference was generated by the model. Each citation marked in the text will be added only after the author verifies it.

# Acknowledgements

[TO BE COMPLETED.]

# References
