# Write a card with Claude

A lecturer describes a concept. Claude drafts the card. The validator checks it. The lecturer reviews the science and the pedagogy. The lecturer remains the author and answers for the content.

## Steps

1. Open a conversation with Claude. Attach `templates/card-template.yaml` and `docs/card-authoring.md`.
2. Paste the prompt below. Fill in the brackets.
3. Save the reply as `cards/<id>.yaml`.
4. Run `npm run validate`. Paste any errors back to Claude and ask for a fix.
5. Run `npm run build`. Open the page and try every prompt.
6. Check every number, every claim, and every explanation yourself.

## Prompt

```text
Write a Living Models card (schema living-models/card@0.1) for this concept:

Concept: [for example, Hardy–Weinberg drift in a small population]
Course and level: [for example, second-year genetics, undergraduate]
The one idea students should feel: [for example, chance alone changes allele frequencies, faster in small populations]
Common misconception: [for example, evolution always needs selection]
Data I can supply: [none / a CSV with columns ...]

Follow the attached template and authoring guide exactly.
Rules:
- Use only the mechanism types "reactions" or "ode" with the "spring" renderer.
- Write the mechanism so that the equation emerges from it.
- Give each equation term a one- or two-sentence meaning in plain words.
- Write three prompts. Each must be answerable by watching the four panels.
- Write at least two checks that test exact limits or known results. Each must be able to fail.
- If you include data, mark it synthetic: true, and say how you generated it.
- Never invent references or real measurements.
- Use short sentences, the active voice, and no semicolons.
Return only the YAML.
```

## What to review

| Question | Why it matters |
|---|---|
| Does the mechanism produce the equation, or only decorate it? | The card exists to show the cause. |
| Do the parameter ranges show every regime? | Students learn from the limits. |
| Can a student answer each prompt from the panels alone? | Prediction without evidence teaches nothing. |
| Do the checks test exact results? | A check that cannot fail protects nothing. |
| Is every synthetic data set labeled as such? | Students must know what they are fitting. |

## Disclosure

State in the card's `authors` list or in your course notes that an AI system helped draft the card. Name the person who reviewed it.
