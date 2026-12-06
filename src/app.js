// Living Models: the viewer. It links mechanism, emergence, model, and data.
// SPDX-License-Identifier: AGPL-3.0-or-later

import { evaluate } from './expr.js';
import { makeSim, Observer, paramScope, sampleCurve, curveValue, modelTrajectory, restartParams, rng } from './sim.js';
import { compile } from './expr.js';
import { Plot, StickyRange, fmt } from './plot.js';
import { ParticleView, SpringView, BowtieView, ScatterView, BucketsView, ChainView, BlochView } from './render.js';
import { Sonifier } from './audio.js';

const FALLBACK = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#D55E00', '#56B4E9'];
const OVERLAY = ['#0072B2', '#D55E00', '#009E73'];
const VERSION = '0.4.0';

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
  return el;
}

export function mount(root, card) {
  const params = card.parameters;
  const pById = Object.fromEntries(params.map((p) => [p.id, p]));
  const values = Object.fromEntries(params.map((p) => [p.id, p.default]));
  readHash(values, pById);

  const tsView = card.views?.timeseries ?? {};
  const window_ = tsView.window ?? 10;
  const tunit = tsView.tunit ?? '';
  const restartSet = restartParams(card);
  const isReactions = card.mechanism.type === 'reactions';
  const isSampler = card.mechanism.type === 'sampler';
  const isStatistical = isSampler || !!card.mechanism.bins;

  // Colors by identity, never by rank.
  const colorOf = {};
  let fi = 0;
  if (isReactions) card.mechanism.species.forEach((s) => { colorOf[s.id] = s.color ?? FALLBACK[fi++ % FALLBACK.length]; });
  else if (isSampler) card.mechanism.variables.forEach((v) => { colorOf[v.id] = FALLBACK[fi++ % FALLBACK.length]; });
  else card.mechanism.state.forEach((s) => { colorOf[s.id] = s.color ?? FALLBACK[fi++ % FALLBACK.length]; });
  (card.observables ?? []).forEach((o) => { colorOf[o.id] = o.color ?? FALLBACK[fi++ % FALLBACK.length]; });
  const labelOf = {};
  if (isReactions) card.mechanism.species.forEach((s) => { labelOf[s.id] = s.label; });
  else if (isSampler) card.mechanism.variables.forEach((v) => { labelOf[v.id] = v.label ?? v.id; });
  else card.mechanism.state.forEach((s) => { labelOf[s.id] = s.label; });
  (card.observables ?? []).forEach((o) => { labelOf[o.id] = o.label; });

  // ------------------------------------------------------------------ layout
  root.innerHTML = '';
  root.classList.add('lm');
  const header = h('header', { class: 'lm-head' },
    h('div', { class: 'lm-tags' }, ...card.discipline.map((d) => h('span', { class: 'lm-tag' }, d)), card.level ? h('span', { class: 'lm-tag lm-tag-level' }, card.level) : null),
    h('h1', {}, card.title),
    h('p', { class: 'lm-summary', html: richText(card.summary) }));

  const controls = h('aside', { class: 'lm-controls', 'aria-label': 'Parameters and controls' });
  const grid = h('div', { class: 'lm-grid' });
  root.append(header, h('div', { class: 'lm-body' }, controls, grid),
    h('footer', { class: 'lm-foot' }, `Living Models v${VERSION} · code AGPL-3.0-or-later · card ${card.license ?? 'CC-BY-SA-4.0'}`,
      card.authors?.length ? ` · card by ${card.authors.map((a) => a.name).join(', ')}` : ''));

  // Run controls.
  const playBtn = h('button', { class: 'lm-btn lm-primary', type: 'button', onclick: () => (running ? pause() : play()) }, 'Pause');
  const resetBtn = h('button', { class: 'lm-btn', type: 'button', onclick: () => { resetRun(); play(); } }, 'Reset');
  const speedSel = h('select', { class: 'lm-select', 'aria-label': 'Speed', onchange: (e) => { speed = +e.target.value; } },
    ...[0.25, 0.5, 1, 2, 4].map((s) => h('option', { value: s, selected: s === 1 }, `${s}×`)));
  const sonifier = new Sonifier(card.sonify);
  const soundBtn = card.sonify ? h('button', { class: 'lm-btn', type: 'button', 'aria-pressed': 'false', title: card.sonify.label ?? '', onclick: toggleSound }, 'Sound: off') : null;
  const clock = h('div', { class: 'lm-clock', 'aria-live': 'off' }, '');
  controls.append(h('div', { class: 'lm-run' }, playBtn, resetBtn, speedSel, soundBtn), clock);
  if (card.sonify?.label) controls.append(h('p', { class: 'lm-hint' }, `Sound: ${card.sonify.label.toLowerCase()}.`));

  // Parameter sliders with limit buttons.
  const sliderRows = {};
  controls.append(h('h2', { class: 'lm-h2' }, 'Parameters'));
  for (const p of params) {
    const toSlider = (v) => (p.scale === 'log' ? (1000 * Math.log(v / p.min)) / Math.log(p.max / p.min) : v);
    const fromSlider = (u) => (p.scale === 'log' ? p.min * Math.pow(p.max / p.min, u / 1000) : u);
    const input = h('input', {
      type: 'range', id: `p-${p.id}`,
      min: p.scale === 'log' ? 0 : p.min, max: p.scale === 'log' ? 1000 : p.max,
      step: p.scale === 'log' ? 1 : (p.step ?? (p.max - p.min) / 200),
      value: toSlider(values[p.id]),
    });
    const out = h('output', { for: `p-${p.id}` }, '');
    const setVal = (v, from) => {
      v = Math.min(p.max, Math.max(p.min, v));
      if (p.integer) v = Math.round(v);
      values[p.id] = v;
      if (from !== 'slider') input.value = toSlider(v);
      out.textContent = `${fmt(v, 4)} ${p.unit === '1' ? '' : p.unit}`;
    };
    input.addEventListener('input', () => { setVal(fromSlider(+input.value), 'slider'); changed(p.id); });
    const row = h('div', { class: 'lm-param', 'data-param': p.id },
      h('label', { for: `p-${p.id}` }, rich(p.symbol ?? p.id, { class: 'lm-sym' }), ' ', p.label),
      h('div', { class: 'lm-slider' },
        h('button', { class: 'lm-limit', type: 'button', title: `Jump to the lower limit of ${p.label}`, onclick: () => { setVal(p.min); changed(p.id); } }, 'min'),
        input,
        h('button', { class: 'lm-limit', type: 'button', title: `Jump to the upper limit of ${p.label}`, onclick: () => { setVal(p.max); changed(p.id); } }, 'max')),
      out);
    row.addEventListener('mouseenter', () => highlightParam(p.id, true));
    row.addEventListener('mouseleave', () => highlightParam(p.id, false));
    row.addEventListener('focusin', () => highlightParam(p.id, true));
    row.addEventListener('focusout', () => highlightParam(p.id, false));
    sliderRows[p.id] = { row, setVal };
    setVal(values[p.id]);
    controls.append(row);
  }
  controls.append(h('button', { class: 'lm-btn lm-wide', type: 'button', onclick: copyLink }, 'Copy a link to these settings'));

  // Prediction prompts.
  const promptBox = h('section', { class: 'lm-prompt', 'aria-label': 'Predict, then test' });
  if (card.prompts?.length) controls.append(promptBox);

  // Panels.
  const panel = (n, title, sub) => {
    const body = h('div', { class: 'lm-panel-body' });
    const el = h('article', { class: 'lm-panel' }, h('h2', { class: 'lm-h2' }, h('span', { class: 'lm-step' }, n), title), sub ? h('p', { class: 'lm-sub', html: richText(sub) }) : null, body);
    grid.append(el);
    return body;
  };

  // 1 Mechanism.
  const mechBody = panel('1', 'Mechanism', card.mechanism.description ?? 'What happens at the smallest scale.');
  const mechCanvas = h('canvas', { class: 'lm-canvas lm-mech', role: 'img', 'aria-label': `Animation of the mechanism: ${card.mechanism.description ?? card.title}` });
  mechBody.append(mechCanvas);
  const mechLegend = h('div', { class: 'lm-legend' });
  mechBody.append(mechLegend);
  const visRandom = rng(7);
  let view;
  if (isReactions) {
    view = new ParticleView(mechCanvas, card, visRandom);
    card.mechanism.species.filter((s) => !s.hidden).forEach((s) => {
      mechLegend.append(h('span', { class: 'lm-key' }, swatchShape(view.style[s.id]), h('span', { 'data-count': s.id }, `${s.label}`)));
    });
  } else if (isSampler) {
    const r = card.mechanism.render;
    view = r.kind === 'buckets' ? new BucketsView(mechCanvas, card) : new ScatterView(mechCanvas, card);
    if (r.kind === 'buckets') (r.labels ?? ['Detector A', 'Detector B']).forEach((l, j) => mechLegend.append(h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw', style: `background:${['#0072B2', '#E69F00'][j]};${j === 0 ? 'border-radius:50%' : ''}` }), l)));
    else (r.classes ?? []).forEach((k, j) => mechLegend.append(h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw', style: `background:${k.color};${j === 0 ? 'border-radius:50%' : ''}` }), k.label)));
    if (r.circle?.label) mechLegend.append(h('span', { class: 'lm-key lm-muted' }, h('i', { class: 'lm-sw lm-sw-dash' }), r.circle.label));
    if (r.ellipse?.label) mechLegend.append(h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw lm-sw-line', style: 'background:#1f2328' }), r.ellipse.label));
    if (r.vline?.label) mechLegend.append(h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw lm-sw-line', style: 'background:#1f2328;width:3px;height:14px' }), r.vline.label));
  } else if (card.mechanism.render.kind === 'bowtie') {
    view = new BowtieView(mechCanvas, card);
  } else if (card.mechanism.render.kind === 'chain') {
    view = new ChainView(mechCanvas, card);
    (card.mechanism.render.classes ?? []).forEach((k, j) => mechLegend.append(h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw', style: `background:${k.color};${j === 0 ? 'border-radius:50%' : ''}` }), k.label)));
  } else if (card.mechanism.render.kind === 'bloch') {
    view = new BlochView(mechCanvas, card);
  } else {
    view = new SpringView(mechCanvas, card, { onDrag, onRelease });
    (card.mechanism.render.forces ?? []).forEach((f) => mechLegend.append(h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw lm-sw-line', style: `background:${f.color}` }), f.label)));
  }

  // 2 Emergence.
  const emBody = panel('2', 'Emergence', isStatistical
    ? 'Each trial is random. Statistics settle as trials pile up. Solid lines show this run. Dashed lines show the model.'
    : isReactions
      ? 'Many random events add up. Solid lines show this run. Dashed lines show the large-population limit.'
      : 'The motion builds up over time. The solid line shows the simulation. The dashed line shows the exact solution.');
  const tsCanvas = h('canvas', { class: 'lm-canvas', role: 'img', 'aria-label': 'Time series of the simulation and the model' });
  emBody.append(tsCanvas);
  const tsPlot = new Plot(tsCanvas, { xlabel: `Time t${tunit ? ` (${tunit})` : ''}`, ylabel: tsView.ylabel ?? '' });
  const series = tsView.series ?? (isReactions ? card.mechanism.species.map((s) => s.id) : isSampler ? (card.observables ?? []).slice(0, 1).map((o) => o.id) : [card.mechanism.state[0].id]);
  emBody.append(h('div', { class: 'lm-legend' }, ...series.map((id) => h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw lm-sw-line', style: `background:${colorOf[id]}` }), labelOf[id] ?? id)),
    h('span', { class: 'lm-key lm-muted' }, h('i', { class: 'lm-sw lm-sw-dash' }), 'model')));
  const readout = h('div', { class: 'lm-readout' });
  emBody.append(readout);
  // Histogram of recent trials, with the model's expected counts.
  let histo = null;
  if (card.views?.histogram) {
    const hv = card.views.histogram;
    const cv = h('canvas', { class: 'lm-canvas', role: 'img', 'aria-label': hv.title ?? 'Histogram of trials' });
    const legend = h('div', { class: 'lm-legend' },
      ...(hv.classes ?? [{ label: 'trials', color: '#0072B2' }]).map((k) => h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw', style: `background:${k.color}` }), k.label)),
      ...(hv.models ?? []).map((m, j) => h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw lm-sw-line', style: `background:${m.color ?? ['#1f2328', '#59636e'][j % 2]}` }), m.label)));
    emBody.append(h('div', { class: 'lm-curve-title' }, hv.title ?? 'Histogram of trials'), cv, legend);
    histo = { hv, plot: new Plot(cv, { xlabel: hv.xlabel ?? hv.value, ylabel: 'Trials' }), value: compile(hv.value), where: hv.where ? compile(hv.where) : null, split: hv.split ? compile(hv.split) : null, yr: new StickyRange(0, 1) };
  }
  let bars = null;
  if (card.views?.bars) {
    const b = card.views.bars;
    const track = h('div', { class: 'lm-bar-track', role: 'img', 'aria-label': b.title ?? 'Stacked bar' });
    const segs = b.parts.map((id) => { const s = h('div', { class: 'lm-bar-seg', style: `background:${colorOf[id]}` }); track.append(s); return s; });
    const keys = b.parts.map((id) => h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw', style: `background:${colorOf[id]}` }), h('span', {}, labelOf[id])));
    emBody.append(h('div', { class: 'lm-bars' }, h('div', { class: 'lm-bar-title' }, b.title ?? ''), track, h('div', { class: 'lm-legend' }, ...keys)));
    bars = { parts: b.parts, segs, keys };
  }

  // 3 Model.
  const modelBody = panel('3', 'Model', 'The equation that summarizes the mechanism. Point at a term to read its meaning.');
  const eq = card.model.equation;
  const termEls = eq.terms.map((t) => {
    const el = h('span', { class: 'lm-term', tabindex: '0', 'data-params': (t.params ?? []).join(' '), html: richText(t.text) });
    const show = () => { meaning.innerHTML = richText(t.meaning); (t.params ?? []).forEach((p) => sliderRows[p]?.row.classList.add('lm-hot')); el.classList.add('lm-hot'); };
    const hide = () => { meaning.innerHTML = richText(defaultMeaning); (t.params ?? []).forEach((p) => sliderRows[p]?.row.classList.remove('lm-hot')); el.classList.remove('lm-hot'); };
    el.addEventListener('mouseenter', show); el.addEventListener('mouseleave', hide);
    el.addEventListener('focus', show); el.addEventListener('blur', hide);
    return el;
  });
  const defaultMeaning = 'Each colored term is one cause from the mechanism panel.';
  const meaning = h('p', { class: 'lm-meaning', 'aria-live': 'polite' }, defaultMeaning);
  modelBody.append(h('div', { class: 'lm-eq' }, rich(eq.lhs, { class: 'lm-lhs' }), ' ', ...termEls), meaning);
  const derived = h('div', { class: 'lm-derived' });
  modelBody.append(derived);
  const curves = card.model.curves ?? [];
  const curvePlots = curves.map((c) => {
    const cv = h('canvas', { class: 'lm-canvas', role: 'img', 'aria-label': c.label });
    modelBody.append(h('div', { class: 'lm-curve-title' }, c.label), cv);
    const p = new Plot(cv, { xlabel: c.x.label, ylabel: c.ylabel ?? '' });
    if (c.overlays?.length) {
      modelBody.append(h('div', { class: 'lm-legend' },
        ...c.overlays.map((ov, j) => h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw lm-sw-dash', style: `border-top-color:${ov.color ?? OVERLAY[j % OVERLAY.length]}` }), ov.label))));
    }
    return { c, p, yr: c.yzero === false ? new StickyRange(Infinity, -Infinity) : new StickyRange(0, 0) };
  });
  if (curves.some((c) => c.observable)) {
    modelBody.append(h('div', { class: 'lm-legend' },
      h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw lm-sw-line', style: 'background:#1f2328' }), 'model prediction'),
      h('span', { class: 'lm-key' }, h('i', { class: 'lm-sw lm-sw-dot', style: `background:${colorOf[curves.find((c) => c.observable).observable]}` }), 'measured in the simulation')));
  }

  // 4 Data.
  let data = card.data ? { ...card.data } : null;
  const dataBody = panel('4', 'Data', 'Measurements against the model. Move the sliders until the line runs through the points.');
  const badge = h('span', { class: 'lm-badge' }, '');
  const fitInfo = h('p', { class: 'lm-fit' }, '');
  const dataCanvas = h('canvas', { class: 'lm-canvas', role: 'img', 'aria-label': 'Data points with error bars and the model line' });
  const dataPlot = data ? new Plot(dataCanvas, { xlabel: data.xlabel, ylabel: data.ylabel }) : null;
  const source = h('p', { class: 'lm-source' }, '');
  if (data) {
    const ta = h('textarea', { rows: '5', placeholder: 'x, y, error (one point per line)', 'aria-label': 'Paste your own data' });
    const load = h('button', { class: 'lm-btn', type: 'button', onclick: () => loadUserData(ta.value) }, 'Use these data');
    dataBody.append(h('div', { class: 'lm-data-head' }, badge), dataCanvas, fitInfo, source,
      h('details', { class: 'lm-own' }, h('summary', {}, 'Use your own data'), h('p', { class: 'lm-hint' }, 'Paste comma-separated values: x, y, and an optional error.'), ta, load));
  } else {
    dataBody.append(h('p', { class: 'lm-hint' }, 'This card ships no data set.'));
  }

  // ------------------------------------------------------------------ state
  let sim, obs, hist, overlayValid, running = true, speed = 1, last = 0, done = false, seed = 1;
  const tsRange = new StickyRange(0, 0);

  function resetRun() {
    sim = makeSim(card, values, seed++);
    obs = new Observer(card);
    obs.update(sim);
    hist = { t: [], sim: {}, model: {} };
    series.forEach((id) => { hist.sim[id] = []; hist.model[id] = []; });
    overlayValid = true;
    done = false;
    tsRange.reset();
    view.reset?.();
    histo?.yr.reset();
    record();
    refreshStatic();
  }

  function changed(pid) {
    writeHash();
    if (restartSet.has(pid)) { resetRun(); }
    else {
      sim.update(values);
      if (!isReactions) overlayValid = false;
      refreshStatic();
    }
  }

  function valueOf(id, scope) { return scope[id] ?? obs.out[id]; }

  function record() {
    const s = sim.values();
    hist.t.push(sim.t);
    const mean = sim.meanValues();
    const analytic = Object.fromEntries((card.model.timeseries ?? []).map((ts) => [ts.of, ts.expr]));
    for (const id of series) {
      hist.sim[id].push(valueOf(id, s));
      let m = NaN;
      if (mean && id in mean) m = mean[id];
      else if (analytic[id] && overlayValid) { try { m = evaluate(analytic[id], { ...paramScope(card, values), t: sim.t }); } catch { m = NaN; } }
      hist.model[id].push(m);
    }
  }

  // ------------------------------------------------------------------ loop
  function tick(ts) {
    const wall = Math.min(0.05, last ? (ts - last) / 1000 : 0);
    last = ts;
    if (running && !(view.dragging)) {
      const simDt = (window_ / 12) * speed * wall;
      const n = Math.max(1, Math.ceil(simDt / (window_ / 1500)));
      let events = [];
      for (let i = 0; i < n; i++) {
        events = events.concat(sim.advance(simDt / n));
        obs.update(sim);
      }
      if (isReactions) view.apply(events);
      if (isSampler) view.add(events, sim.scope);
      const dtRec = window_ / 400;
      if (sim.t - hist.t[hist.t.length - 1] >= dtRec) record();
      if (!done && sim.t >= window_) { done = true; pause(); onRunEnd(); }
    }
    if (isReactions) { view.reconcile(sim.counts); view.step(wall); view.draw(); }
    else if (isSampler) { view.step(wall); view.draw({ ...sim.values(), ...obs.out }); }
    else view.draw({ ...sim.values() });
    if (histo) drawHistogram();
    drawEmergence();
    drawCurves();
    if (sonifier.on) { try { sonifier.set(evaluate(card.sonify.expr, { ...sim.values(), ...obs.out })); } catch { /* ignore */ } }
    clock.textContent = `t = ${fmt(sim.t, 3)} ${tunit}${done ? ' · run complete' : ''}`;
    requestAnimationFrame(tick);
  }

  function drawEmergence() {
    const t1 = Math.max(window_, sim.t), t0 = t1 - window_;
    const vals = series.flatMap((id) => [...hist.sim[id], ...hist.model[id]]);
    const yr = tsRange.include(vals);
    tsPlot.begin([t0, t1], yr);
    for (const id of series) {
      tsPlot.line(hist.t, hist.model[id], colorOf[id], { dash: [6, 5], width: 2, label: `${labelOf[id] ?? id} (model)` });
      tsPlot.line(hist.t, hist.sim[id], colorOf[id], { width: 2, label: labelOf[id] ?? id });
    }
    tsPlot.end();
    // Text readout: numbers never ride on color alone.
    const s = sim.values();
    const items = [];
    if (isStatistical) items.push(`${isSampler ? 'Trials' : 'Counting windows'}: ${sim.sampleCount}`);
    if (isReactions) card.mechanism.species.filter((sp) => !sp.hidden).forEach((sp) => items.push(`${sp.label}: ${Math.round(sim.counts[sp.id])}`));
    (card.observables ?? []).forEach((o) => { const v = obs.out[o.id]; items.push(`${o.label}: ${fmt(v)}${o.unit && o.unit !== '1' ? ' ' + o.unit : ''}`); });
    readout.textContent = items.join(' · ');
    if (bars) {
      const vs = bars.parts.map((id) => Math.max(0, valueOf(id, s) ?? 0));
      const tot = vs.reduce((a, b) => a + b, 0) || 1;
      bars.segs.forEach((seg, i) => { seg.style.flexGrow = String(vs[i] / tot); });
      bars.keys.forEach((k, i) => { k.lastChild.textContent = `${labelOf[bars.parts[i]]}: ${fmt(vs[i])}`; });
    }
  }

  function drawHistogram() {
    const { hv, plot, value, where, split, yr } = histo;
    const nb = hv.bins;
    const width = hv.discrete ? 1 : (hv.max - hv.min) / nb;
    const centers = hv.discrete
      ? Array.from({ length: Math.round(hv.max - hv.min) + 1 }, (_, i) => hv.min + i)
      : Array.from({ length: nb }, (_, i) => hv.min + (i + 0.5) * width);
    const nClass = Math.max(1, (hv.classes ?? []).length);
    const counts = Array.from({ length: nClass }, () => new Array(centers.length).fill(0));
    let total = 0;
    for (const smp of sim.samples ?? []) {
      const sc = { ...sim.scope, ...smp };
      if (where && !where(sc)) continue;
      total++;
      const v = value(sc);
      const i = hv.discrete ? Math.round(v - hv.min) : Math.floor((v - hv.min) / width);
      if (i < 0 || i >= centers.length) continue;
      const k = split ? Math.min(nClass - 1, Math.max(0, Math.round(split(sc)))) : 0;
      counts[k][i]++;
    }
    const scope = paramScope(card, values);
    const fine = Array.from({ length: 241 }, (_, i) => hv.min + ((hv.max - hv.min) * i) / 240);
    const models = (hv.models ?? []).map((m) => {
      const f = compile(m.density);
      const xsM = hv.discrete ? centers : fine;
      return { m, xs: xsM, ys: xsM.map((x) => { try { return total * width * f({ ...scope, x }); } catch { return NaN; } }) };
    });
    const r = yr.include([...counts.flat(), ...models.flatMap((m) => m.ys).filter(Number.isFinite)]);
    plot.begin([hv.min - (hv.discrete ? 0.5 : 0), hv.max + (hv.discrete ? 0.5 : 0)], [0, r[1]]);
    const classes = hv.classes ?? [{ label: 'trials', color: '#0072B2' }];
    counts.forEach((cs, k) => plot.bars(centers, cs, width, classes[k].color, { outline: nClass > 1, label: classes[k].label }));
    models.forEach(({ m, xs, ys }, j) => {
      const col = m.color ?? ['#1f2328', '#59636e'][j % 2];
      if (hv.discrete) plot.points(xs, ys, col, { r: 2.5, label: m.label });
      else plot.line(xs, ys, col, { width: 2, label: m.label });
    });
    plot.end();
  }

  let curveCache = [];
  function refreshStatic() {
    const scope = paramScope(card, values);
    curveCache = curvePlots.map(({ c }) => sampleCurve(c, scope));
    curvePlots.forEach((cp) => cp.yr.reset());
    derived.textContent = Object.keys(card.model.where ?? {}).filter((k) => !k.startsWith('_')).map((k) => `${k} = ${fmt(scope[k], 4)}`).join(' · ');
    refreshData();
  }

  function drawCurves() {
    const scope = paramScope(card, values);
    curvePlots.forEach(({ c, p, yr }, i) => {
      const { xs, ys } = curveCache[i];
      const xNow = evaluate(c.x.current, scope);
      const live = c.observable ? obs.out[c.observable] : NaN;
      const liveX = c.observable_x ? obs.out[c.observable_x] : xNow;
      const ovs = (c.overlays ?? []).map((ov) => xs.map((x) => { try { return evaluate(ov.y, { ...scope, [c.x.id]: x }); } catch { return NaN; } }));
      // Early statistics swing wildly. Let the live point set the axis only once trials have piled up.
      const settled = !isStatistical || sim.sampleCount > 50;
      const r = yr.include([...ys, c.yzero === false ? NaN : 0, settled ? live : NaN, ...ovs.flat().filter((v) => Math.abs(v) < 1e6)]);
      p.begin([c.x.min, c.x.max], r);
      ovs.forEach((ys2, j) => p.line(xs, ys2, c.overlays[j].color ?? OVERLAY[j % OVERLAY.length], { dash: [6, 5], label: c.overlays[j].label }));
      p.line(xs, ys, '#1f2328', { label: 'model' });
      p.vline(xNow, '#59636e', 'now');
      if (Number.isFinite(live) && Number.isFinite(liveX)) p.points([liveX], [live], colorOf[c.observable] ?? '#D55E00', { r: 6, label: 'measured' });
      p.end();
    });
  }

  function refreshData() {
    if (!data) return;
    const scope = paramScope(card, values);
    badge.textContent = data.user ? 'Your data' : data.synthetic ? 'Synthetic demonstration data' : 'Measured data';
    badge.className = `lm-badge ${data.synthetic && !data.user ? 'lm-warn' : ''}`;
    source.innerHTML = richText(data.user ? 'Data pasted by you.' : data.source);
    const xv = data.xvar ?? 'x';
    const lo = Math.min(...data.x), hi = Math.max(...data.x);
    const grid_ = Array.from({ length: 201 }, (_, i) => lo + ((hi - lo) * i) / 200);
    let model, atData;
    if (data.fit) {
      const f = (x) => evaluate(data.fit, { ...scope, [xv]: x });
      model = grid_.map(f); atData = data.x.map(f);
    } else {
      model = modelTrajectory(card, values, data.series, grid_);
      atData = modelTrajectory(card, values, data.series, data.x);
    }
    const errs = data.yerr;
    const res = data.y.map((y, i) => (y - atData[i]) / (errs ? errs[i] : 1));
    const chi = res.reduce((a, r) => a + r * r, 0) / res.length;
    fitInfo.textContent = errs
      ? `Fit quality χ²/N = ${fmt(chi)}. A value near 1 means the line passes within the error bars.`
      : `Root-mean-square misfit = ${fmt(Math.sqrt(chi))}. Smaller means a closer fit.`;
    const yr = (data.yzero === false ? new StickyRange(Infinity, -Infinity) : new StickyRange(0, 0)).include([...data.y.map((y, i) => y + (errs ? errs[i] : 0)), ...data.y.map((y, i) => y - (errs ? errs[i] : 0)), ...model]);
    const draw = () => {
      dataPlot.begin([lo, hi], yr);
      dataPlot.line(grid_, model, '#1f2328', { label: 'model' });
      dataPlot.points(data.x, data.y, '#0072B2', { yerr: errs, label: 'data' });
      dataPlot.end();
    };
    dataPlot.onHover = draw;
    draw();
  }

  function loadUserData(text) {
    const rows = text.split(/\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
      .map((l) => l.split(/[,;\t ]+/).map(Number)).filter((r) => r.length >= 2 && r.every(Number.isFinite));
    if (rows.length < 2) { fitInfo.textContent = 'Paste at least two rows of numbers.'; return; }
    const hasErr = rows.every((r) => r.length >= 3 && r[2] > 0);
    data = { ...data, user: true, x: rows.map((r) => r[0]), y: rows.map((r) => r[1]), yerr: hasErr ? rows.map((r) => r[2]) : undefined };
    refreshData();
  }

  // ------------------------------------------------------------------ prompts
  let qi = 0, choice = null, phase = 'ask';
  function renderPrompt() {
    const q = card.prompts?.[qi];
    if (!q) return;
    promptBox.innerHTML = '';
    promptBox.append(h('h2', { class: 'lm-h2' }, `Predict, then test (${qi + 1}/${card.prompts.length})`), h('p', { class: 'lm-q', html: richText(q.question) }));
    const list = h('div', { class: 'lm-options', role: 'radiogroup' });
    q.options.forEach((o, i) => {
      const cls = ['lm-opt'];
      if (phase === 'revealed' && i === q.answer) cls.push('lm-right');
      if (phase === 'revealed' && i === choice && i !== q.answer) cls.push('lm-wrong');
      if (i === choice) cls.push('lm-chosen');
      list.append(h('button', { class: cls.join(' '), type: 'button', role: 'radio', 'aria-checked': String(i === choice), disabled: phase !== 'ask',
        onclick: () => { choice = i; renderPrompt(); }, html: richText(o) }));
    });
    promptBox.append(list);
    if (phase === 'ask') {
      promptBox.append(h('button', { class: 'lm-btn lm-primary lm-wide', type: 'button', disabled: choice === null, onclick: testPrompt }, 'Test my prediction'));
    } else if (phase === 'running') {
      promptBox.append(h('p', { class: 'lm-hint' }, 'Watch the four panels. The answer appears when the run ends.'),
        h('button', { class: 'lm-btn lm-wide', type: 'button', onclick: () => { phase = 'revealed'; renderPrompt(); } }, 'Show the answer now'));
    } else {
      const ok = choice === q.answer;
      promptBox.append(h('p', { class: `lm-verdict ${ok ? 'lm-right' : 'lm-wrong'}` }, ok ? '✓ Your prediction holds.' : '✗ The run tells a different story.'),
        h('p', { class: 'lm-explain', html: richText(q.explain) }),
        h('div', { class: 'lm-run' },
          h('button', { class: 'lm-btn', type: 'button', onclick: () => { qi = (qi + card.prompts.length - 1) % card.prompts.length; choice = null; phase = 'ask'; renderPrompt(); } }, '← Previous'),
          h('button', { class: 'lm-btn lm-primary', type: 'button', onclick: () => { qi = (qi + 1) % card.prompts.length; choice = null; phase = 'ask'; renderPrompt(); } }, 'Next question →')));
    }
  }
  function testPrompt() {
    const q = card.prompts[qi];
    for (const [k, v] of Object.entries(q.set ?? {})) sliderRows[k]?.setVal(v);
    writeHash();
    resetRun(); play();
    phase = 'running'; renderPrompt();
  }
  function onRunEnd() { if (phase === 'running') { phase = 'revealed'; renderPrompt(); } }

  // ------------------------------------------------------------------ helpers
  function play() { running = true; playBtn.textContent = 'Pause'; }
  function pause() { running = false; playBtn.textContent = 'Play'; }
  function toggleSound() {
    if (sonifier.on) { sonifier.stop(); soundBtn.textContent = 'Sound: off'; soundBtn.setAttribute('aria-pressed', 'false'); }
    else { sonifier.start(); soundBtn.textContent = 'Sound: on'; soundBtn.setAttribute('aria-pressed', 'true'); }
  }
  function highlightParam(pid, on) {
    termEls.forEach((el) => { if (el.dataset.params.split(' ').includes(pid)) el.classList.toggle('lm-hot', on); });
  }
  function onDrag(x) {
    const st = card.mechanism.render.position ?? 'x';
    sim.hold(st, x);
    pause();
  }
  function onRelease(x) {
    const st = card.mechanism.state.find((s) => s.id === (card.mechanism.render.position ?? 'x'));
    if (/^[A-Za-z_]\w*$/.test(st.initial) && pById[st.initial]) { sliderRows[st.initial].setVal(x); writeHash(); }
    resetRun(); play();
  }
  function writeHash() {
    const qs = params.filter((p) => values[p.id] !== p.default).map((p) => `${p.id}=${+values[p.id].toPrecision(6)}`).join('&');
    try { history.replaceState(null, '', qs ? `#${qs}` : location.pathname + location.search); } catch { /* sandboxed frames */ }
  }
  function copyLink() {
    writeHash();
    navigator.clipboard?.writeText(location.href).catch(() => {});
  }

  resetRun();
  renderPrompt();
  requestAnimationFrame(tick);
  return { values, get sim() { return sim; }, get obs() { return obs; } };
}

/** Escape HTML, then render _{sub}, _x, ^{sup}, and ^x as subscripts and superscripts. */
export function richText(text) {
  const esc = String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return esc
    .replace(/_\{([^}]*)\}/g, '<sub>$1</sub>').replace(/\^\{([^}]*)\}/g, '<sup>$1</sup>')
    .replace(/([A-Za-zα-ωΑ-Ω])_([A-Za-z0-9])/g, '$1<sub>$2</sub>').replace(/([A-Za-z0-9)])\^([0-9-])/g, '$1<sup>$2</sup>');
}
const rich = (text, attrs = {}) => h('span', { ...attrs, html: richText(text) });

function swatchShape(st) {
  const c = document.createElement('canvas');
  c.width = 28; c.height = 28; c.className = 'lm-sw-shape';
  const x = c.getContext('2d');
  x.scale(2, 2);
  x.fillStyle = st.color;
  x.beginPath();
  if (st.shape === 'square') x.rect(2.5, 2.5, 9, 9);
  else if (st.shape === 'diamond') { x.moveTo(7, 1); x.lineTo(13, 7); x.lineTo(7, 13); x.lineTo(1, 7); x.closePath(); }
  else if (st.shape === 'triangle') { x.moveTo(7, 1.5); x.lineTo(13, 12); x.lineTo(1, 12); x.closePath(); }
  else x.arc(7, 7, 5.5, 0, 2 * Math.PI);
  x.fill();
  return c;
}

function readHash(values, pById) {
  const hash = (typeof location !== 'undefined' ? location.hash : '').replace(/^#/, '');
  for (const kv of hash.split('&')) {
    const [k, v] = kv.split('=');
    const p = pById[k];
    if (p && Number.isFinite(+v)) values[k] = Math.min(p.max, Math.max(p.min, +v));
  }
}
