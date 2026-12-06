---
title: 'Living Models: linked mechanism, emergence, model, and data views for teaching science'
tags:
  - science education
  - interactive simulation
  - multiple representations
  - stochastic simulation
  - open educational resources
authors:
  - name: Jorge Serrano
    orcid: 0000-0002-5870-1462
    affiliation: 1
affiliations:
  - name: Instituto de Microelectrónica de Barcelona, IMB-CNM (CSIC), Bellaterra, Spain
    index: 1
date: 6 December 2026
bibliography: paper.bib
---

# Summary

Living Models is an open-source tool for teaching scientific concepts. It shows each concept in four linked views. The mechanism view animates the parts at work: molecules that bind, photons that arrive, atoms that vibrate. The emergence view shows the pattern that many such events produce. The model view gives the equation and links each term to its cause. The data view sets the model beside data. One slider moves all four views at once.

A lecturer describes each concept in a short YAML file, called a card. A card declares parameters, a mechanism, observables, curves, prompts, data, and checks. A build step turns each card into one self-contained HTML page. The page runs offline, inside an iframe, or inside a learning platform. The gallery holds 27 cards in physics, chemistry, biology, statistics, Raman spectroscopy, and quantum sensing. The gallery is live at <https://jserrano-csic.github.io/living-models/>.

# Statement of need

Students often read a graph without grasping the process behind it. A textbook shows a saturating curve. It rarely shows the busy enzymes that cause the saturation. Students then memorize the shape and miss the cause. Interactive simulations can improve learning [@wieman2008phet]. Learning from several linked representations helps most when students can translate between them [@ainsworth2006deft]. Yet most simulations show one view, and few let a lecturer build a new one without programming.

Living Models addresses three gaps.

1. **The link between cause and curve.** The mechanism and the curve run side by side. The measured value appears as a live point on the predicted curve.
2. **Breadth across fields.** Three mechanism types cover many concepts. The `reactions` type counts agents: molecules, photons, cells, or people. The `ode` type integrates continuous state, such as a mass on a spring, a chain of atoms, or a qubit on the Bloch sphere. The `sampler` type repeats random trials, for concepts such as shot noise, random walks, and diagnostic tests.
3. **Authoring without code.** A lecturer writes a card in YAML. A validator checks its structure, symbols, and ranges, and runs the card's own checks against exact results. A lecturer may draft a card with a large language model and then review it with the validator.

The audience is undergraduate and graduate students, and the lecturers who teach them.

# Learning objectives

Each card sets its own objectives. All cards share four:

- Describe how a mechanism at small scale produces a measurable pattern.
- Link each term of a model equation to a part of the mechanism.
- Predict how one parameter changes the pattern, then test the prediction.
- Compare a model with data and say where the model fails.

# Instructional design

Each card follows a predict, act, and compare cycle. A prompt asks a question. The student commits to an answer before the simulation runs. Asking students to predict before a demonstration improves what they learn from it [@crouch2004demonstrations]. The card explains the result only after the evidence appears.

Several devices help students sense the science.

- **Limit buttons** push a parameter to an extreme, where the physics often becomes clear.
- **Direct manipulation** lets students drag a mass and release it.
- **Sonification** maps one quantity onto pitch.
- **Stochastic and mean-field paths** run together. Small populations look noisy. Large ones follow the equation.
- **Histograms** collect repeated trials and overlay the model distribution.
- **Own data** may be pasted into the page and fitted by hand. The page reports χ²/N.
- **Shareable state** stores the slider values in the page address. A lecturer can link to an exact setting from a slide.

Cards can form a sequence. One such sequence follows a quantum-enhanced Raman biosensor from start to end: biomarker binding, plasmonic field enhancement, the Purcell effect, stimulated Raman gain, shot noise, squeezed light, and the final diagnostic decision.

The interface marks each series by shape as well as color. Its palette follows advice for readers with color-vision deficiency [@wong2011color; @crameri2020misuse]. Every plotted number also appears as text.

# Implementation

The engine is written in JavaScript and bundled with esbuild. It has no runtime dependencies. A small parser compiles card expressions into closures and never calls `eval`. Random draws are seeded and allowed only in sampler variables, so every run can be repeated. Reaction networks run two paths at once. The stochastic path uses Gillespie's direct method [@gillespie1977exact]. The mean-field path integrates the mass-action equations with a fourth-order Runge–Kutta scheme. The `ode` type uses the same integrator.

The test suite holds 73 tests. They check the engine against exact results: exponential decay, the closed-form damped oscillator, energy conservation with friction, and the epidemic final-size relation [@kermack1927contribution]. Each card carries its own checks. Continuous integration runs all of them on every change and publishes the gallery.

# Experience of use

[TO BE COMPLETED AFTER THE PILOT, planned for January to March 2027. Describe the course, the number of students, the cards used, and what the pre- and post-tests showed. Report only measured results.]

# Story of the project

The author is a physicist who works on nanophotonics, Raman spectroscopy, and phonons, and who coaches research leaders. Teaching across fields showed a common barrier: students see curves but not causes. Living Models began as a way to put the cause on screen, in any field.

# AI usage disclosure

The author designed the project with the help of Claude (Anthropic), a large language model. Claude drafted code, cards, documentation, and this paper under the author's direction. The author reviewed every part and takes responsibility for it. The tests and card checks verify the scientific content against exact results. Each reference was checked against its DOI record before inclusion. No AI runs when students use the cards.

# Acknowledgements

[TO BE COMPLETED.]

# References
