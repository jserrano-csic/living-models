// Living Models: semantic validation of a card.
// The JSON Schema checks structure. This module checks meaning.
// SPDX-License-Identifier: AGPL-3.0-or-later

import { symbols, functionsUsed, RANDOM_FUNCTIONS } from './expr.js';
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
  if (mech.type === 'sampler') { mech.variables.forEach((v) => known.add(v.id)); known.add('trial'); known.add('samples'); }
  if (mech.type === 'reactions' && mech.bins) { known.add('count'); known.add('samples'); }
  (card.observables ?? []).forEach((o) => known.add(o.id));
  (card.model?.curves ?? []).forEach((c) => {
    known.add(c.x.id);
    if (c.implicit) known.add(c.implicit.var);
  });
  if (card.data) known.add(card.data.xvar ?? 'x');

  const checkExpr = (where, src, { random = false } = {}) => {
    if (typeof src === 'number') return;
    try {
      for (const s of symbols(src)) if (!known.has(s)) err(`${where}: unknown symbol "${s}" in "${src}".`);
      if (!random) for (const f of functionsUsed(src)) if (RANDOM_FUNCTIONS.includes(f)) err(`${where}: random function "${f}" belongs only in sampler variables.`);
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
    if (mech.bins) {
      if (!ids.has(mech.bins.species)) err(`bins: unknown species "${mech.bins.species}".`);
      checkExpr('bins.width', mech.bins.width);
    }
  } else if (mech.type === 'sampler') {
    checkExpr('sampler rate', mech.rate);
    const seen = new Set();
    mech.variables.forEach((v) => {
      if (seen.has(v.id)) err(`Sampler variable "${v.id}" appears twice.`);
      checkExpr(`sampler variable ${v.id}`, v.expr, { random: true });
      for (const sym of symbols(v.expr)) if (mech.variables.some((w) => w.id === sym) && !seen.has(sym)) err(`Sampler variable "${v.id}" uses "${sym}" before it is drawn.`);
      seen.add(v.id);
    });
    const r = mech.render;
    for (const k of ['x', 'y', 'color_by', 'hits', 'total']) if (r[k]) checkExpr(`render.${k}`, r[k]);
    for (const k of ['circle', 'ellipse', 'vline']) if (r[k]) for (const [kk, vv] of Object.entries(r[k])) if (kk !== 'label') checkExpr(`render.${k}.${kk}`, vv);
    if (r.kind === 'scatter' && !(r.x && r.y)) err('render: a scatter needs x and y.');
    if (r.kind === 'buckets' && !(r.hits && r.total)) err('render: buckets need hits and total.');
  } else {
    mech.state.forEach((s) => { checkExpr(`state ${s.id} initial`, s.initial); checkExpr(`state ${s.id} rate`, s.rate); });
    if (mech.render.kind === 'chain') {
      if (!mech.render.disp) err('render: a chain needs disp.');
      known.add('n');
      checkExpr('render.disp', mech.render.disp);
      if (mech.render.class) checkExpr('render.class', mech.render.class);
    }
    if (mech.render.kind === 'bloch') {
      for (const k of ['u', 'v', 'w']) { if (!mech.render[k]) err(`render: a Bloch sphere needs ${k}.`); else checkExpr(`render.${k}`, mech.render[k]); }
    }
    if (mech.render.kind === 'bowtie') {
      for (const k of ['left', 'right']) if (!mech.state.some((s) => s.id === mech.render[k])) err(`render.${k} "${mech.render[k]}" names no state variable.`);
      if (mech.render.gap) checkExpr('render.gap', mech.render.gap); else err('render: a bowtie needs gap.');
    }
    (mech.render.forces ?? []).forEach((f) => checkExpr(`force "${f.label}"`, f.expr));
    if (mech.render.position && !mech.state.some((s) => s.id === mech.render.position)) err(`render.position "${mech.render.position}" names no state variable.`);
  }

  // Observables.
  for (const o of card.observables ?? []) {
    if (o.kind === 'expr' || o.kind === 'integral') {
      if (!o.expr) err(`Observable "${o.id}" needs an expr.`); else checkExpr(`observable ${o.id}`, o.expr);
    }
    if ((o.kind === 'rate' || o.kind === 'frequency') && !known.has(o.of)) err(`Observable "${o.id}": unknown variable "${o.of}".`);
    if (o.kind === 'sample') {
      if (!(mech.type === 'sampler' || mech.bins)) err(`Observable "${o.id}": sample statistics need a sampler or counting bins.`);
      if (o.of) checkExpr(`observable ${o.id} of`, o.of);
      if (o.where) checkExpr(`observable ${o.id} where`, o.where);
    }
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
    if (c.observable_x && !(card.observables ?? []).some((o) => o.id === c.observable_x)) err(`Curve "${c.id}": unknown observable "${c.observable_x}".`);
    for (const ov of c.overlays ?? []) checkExpr(`curve ${c.id} overlay "${ov.label}"`, ov.y);
  }

  // Views.
  for (const s of card.views?.timeseries?.series ?? []) if (!known.has(s)) err(`views.timeseries: unknown series "${s}".`);
  for (const s of card.views?.bars?.parts ?? []) if (!known.has(s)) err(`views.bars: unknown part "${s}".`);
  const hist = card.views?.histogram;
  if (hist) {
    if (!(mech.type === 'sampler' || mech.bins)) err('views.histogram needs a sampler or counting bins.');
    if (!(hist.min < hist.max)) err('views.histogram: min must be below max.');
    checkExpr('views.histogram.value', hist.value);
    if (hist.where) checkExpr('views.histogram.where', hist.where);
    if (hist.split) checkExpr('views.histogram.split', hist.split);
    known.add('x');
    for (const m of hist.models ?? []) checkExpr(`views.histogram model "${m.label}"`, m.density);
  }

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
