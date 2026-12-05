# Contributing

Living Models welcomes new cards, fixes, translations, and classroom reports. This guide explains how to help.

## Propose a card

1. Open an issue with the **New card** template. Name the concept, the level, and the idea students should feel.
2. Copy `templates/card-template.yaml` to `cards/<id>.yaml`.
3. Run `npm run check`. It validates every card, runs the tests, and builds the pages.
4. Optional: run `python tools/og/render.py` after `npm run build` to give your card its own link-preview image.
5. Open a pull request. Describe how you tested the prompts with students, if you did.

A reviewer with knowledge of the field checks the science. A second reviewer checks the pedagogy and the writing.

## Change the engine

1. Open an issue first for any change to the card format.
2. Add a test that fails before your change and passes after it.
3. Keep pages self-contained. Add no network requests, fonts from other servers, or trackers.
4. Run `npm run check` before you push.

## Write well

Follow the [style guide](docs/style-guide.md). Use short sentences, the active voice, and no semicolons.

## Licenses of contributions

You keep the copyright in your work. By contributing, you license code under AGPL-3.0-or-later and cards and documentation under CC BY-SA 4.0. Add your name to the card's `authors` list.

## Use of AI tools

You may use AI tools to draft cards or code. Say so in the pull request. You remain responsible for every line. Never submit invented references or invented measurements.
