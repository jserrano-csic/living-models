// Living Models: semantic validation of a card.
// The JSON Schema checks structure. This module checks meaning.
// SPDX-License-Identifier: AGPL-3.0-or-later

import { symbols } from './expr.js';
import { runCheck } from './sim.js';

/** Return a list of error strings. An empty list means the card passed. */
export function validateCard(card) {
  const errors = [];
  const err = (msg) => errors.push(msg);

  // Parameters.
  const params = new Map();
  for (const p of card.parameters) {
    if (params.has(p.id)) err(`Parameter "${p.id}" appears twice.`);
    params.set(p.id, p);
    if (!(p.min < p.max)) err(`Parameter "${p.id}": min must be below max.`);
    if (p.default < p.min || p.default > p.max) err(`Parameter "${p.id}": default ${p.default} lies outside [${p.min}, ${p.max}].`);
    if (p.scale === 'log' && p.min <= 0) err(`Parameter "${p.id}": a log scale needs a positive minimum.`);
  }

  // Every symbol a card may use.
  const known = new Set(['t', ...params.keys(), ...Object.keys(card.model?.where ?? {})]);
  const mech = card.mechanism;
  if (mech.type === 'reactions') mech.species.forEach((s) => known.add(s.id));
  if (mech.type === 'ode') mech.state.forEach((s) => known.add(s.id));
  (card.observables ?? []).forEach((o) => known.add(o.id));
  (card.model?.curves ?? []).forEach((c) => {
    known.add(c.x.id);
    if (c.implicit) known.add(c.implicit.var);
  });
  if (card.data) known.add(card.data.xvar ?? 'x');

  const checkExpr = (where, src) => {
    if (typeof src === 'number') return;
    try {
      for (const s of symbols(src)) if (!known.has(s)) err(`${where}: unknown symbol "${s}" in "${src}".`);
    } catch (e) {
      err(`${where}: ${e.message}`);
    }
  };

  for (const [k, v] of Object.entries(card.model?.where ?? {})) checkExpr(`where.${k}`, v);

  // Mechanism.
  if (mech.type === 'reactions') {
    const ids = new Set(mech.species.map((s) => s.id));
    mech.species.forEach((s) => checkExpr(`species ${s.id} initial`, s.initial));
    mech.reactions.forEach((r, i) => {
      [...r.reactants, ...r.products].forEach((s) => { if (!ids.has(s)) err(`Reaction ${i + 1}: unknown species "${s}".`); });
      checkExpr(`reaction ${i + 1} rate`, r.rate);
    });
  } else {
    mech.state.forEach((s) => { checkExpr(`state ${s.id} initial`, s.initial); checkExpr(`state ${s.id} rate`, s.rate); });
    (mech.render.forces ?? []).forEach((f) => checkExpr(`force "${f.label}"`, f.expr));
    if (mech.render.position && !mech.state.some((s) => s.id === mech.render.position)) err(`render.position "${mech.render.position}" names no state variable.`);
  }

  // Observables.
  for (const o of card.observables ?? []) {
    if (o.kind === 'expr' || o.kind === 'integral') {
      if (!o.expr) err(`Observable "${o.id}" needs an expr.`); else checkExpr(`observable ${o.id}`, o.expr);
    }
    if ((o.kind === 'rate' || o.kind === 'frequency') && !known.has(o.of)) err(`Observable "${o.id}": unknown variable "${o.of}".`);
  }

  // Model.
  for (const term of card.model.equation.terms) {
    for (const p of term.params ?? []) if (!params.has(p)) err(`Equation term "${term.text}": unknown parameter "${p}".`);
  }
  for (const ts of card.model.timeseries ?? []) {
    if (!known.has(ts.of)) err(`model.timeseries: unknown variable "${ts.of}".`);
    checkExpr(`model.timeseries ${ts.of}`, ts.expr);
  }
  for (const c of card.model.curves ?? []) {
    if (!(c.x.min < c.x.max)) err(`Curve "${c.id}": x.min must be below x.max.`);
    checkExpr(`curve ${c.id} x.current`, c.x.current);
    if (c.y) checkExpr(`curve ${c.id} y`, c.y);
    if (c.implicit) checkExpr(`curve ${c.id} implicit`, c.implicit.f);
    if (c.observable && !(card.observables ?? []).some((o) => o.id === c.observable)) err(`Curve "${c.id}": unknown observable "${c.observable}".`);
  }

  // Views.
  for (const s of card.views?.timeseries?.series ?? []) if (!known.has(s)) err(`views.timeseries: unknown series "${s}".`);
  for (const s of card.views?.bars?.parts ?? []) if (!known.has(s)) err(`views.bars: unknown part "${s}".`);

  // Data.
  if (card.data) {
    const d = card.data;
    if (d.x.length !== d.y.length) err(`data: x has ${d.x.length} values, y has ${d.y.length}.`);
    if (d.yerr && d.yerr.length !== d.y.length) err(`data: yerr has ${d.yerr.length} values, y has ${d.y.length}.`);
    if (d.fit) checkExpr('data.fit', d.fit);
    if (d.series && !known.has(d.series)) err(`data.series: unknown variable "${d.series}".`);
  }

  // Prompts.
  (card.prompts ?? []).forEach((q, i) => {
    if (q.answer >= q.options.length) err(`Prompt ${i + 1}: answer index ${q.answer} has no option.`);
    for (const [k, v] of Object.entries(q.set ?? {})) {
      const p = params.get(k);
      if (!p) err(`Prompt ${i + 1}: unknown parameter "${k}".`);
      else if (v < p.min || v > p.max) err(`Prompt ${i + 1}: ${k} = ${v} lies outside [${p.min}, ${p.max}].`);
    }
  });

  // Sonification.
  if (card.sonify) checkExpr('sonify', card.sonify.expr);

  // Checks run last, and only on a card free of symbol errors.
  if (errors.length === 0) {
    for (const c of card.checks ?? []) {
      try {
        const r = runCheck(card, c);
        if (!r.pass) err(`Check "${c.name}" failed: got ${r.got}, expected ${r.want}.${r.error ? ' ' + r.error : ''}`);
      } catch (e) {
        err(`Check "${c.name}" raised: ${e.message}`);
      }
    }
  }
  return errors;
}
