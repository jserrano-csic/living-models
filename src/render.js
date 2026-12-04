// Living Models: mechanism views. Each view draws the microscopic cause of the curve.
// SPDX-License-Identifier: AGPL-3.0-or-later

import { evaluate } from './expr.js';

const SHAPES = ['circle', 'square', 'diamond', 'triangle', 'ring', 'cross'];

function sizeCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function drawShape(c, shape, x, y, r) {
  c.beginPath();
  switch (shape) {
    case 'square': c.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7); break;
    case 'diamond': c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); break;
    case 'triangle': c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.1, y + r * 0.8); c.lineTo(x - r * 1.1, y + r * 0.8); c.closePath(); break;
    default: c.arc(x, y, r, 0, 2 * Math.PI);
  }
}

// ---------------------------------------------------------------------------
// Agents in a well-mixed box. Reactions fire as the simulation reports them.
// ---------------------------------------------------------------------------

export class ParticleView {
  constructor(canvas, card, random) {
    this.canvas = canvas;
    this.card = card;
    this.mech = card.mechanism;
    this.random = random;
    this.max = this.mech.max_agents ?? 600;
    this.style = {};
    this.mech.species.forEach((s, i) => { this.style[s.id] = { color: s.color ?? '#555', shape: SHAPES[i % SHAPES.length], fade: !!s.fade, clamp: !!s.clamp, hidden: !!s.hidden }; });
    this.agents = [];
    this.flashes = [];
  }

  reset() { this.agents = []; this.flashes = []; }

  spawn(species, x, y) {
    const sp = 18 + 18 * this.random();
    const a = 2 * Math.PI * this.random();
    const agent = { s: species, x: x ?? this.random(), y: y ?? this.random(), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0 };
    this.agents.push(agent);
    return agent;
  }

  pick(species) {
    const pool = this.agents.filter((a) => a.s === species && !a.dying);
    return pool.length ? pool[Math.floor(this.random() * pool.length)] : null;
  }

  /** Turn simulation events into visible transformations. */
  apply(events) {
    const shown = events.slice(-80);   // Bursts beyond 80 events per frame would only blur.
    for (const ev of shown) {
      const rx = this.mech.reactions[ev.reaction];
      const actors = rx.reactants.map((s) => this.pick(s));
      const anchor = actors.find(Boolean);
      const ax = anchor?.x ?? this.random(), ay = anchor?.y ?? this.random();
      if (actors[0] && actors[1]) { actors[1].x = actors[0].x + 0.01; actors[1].y = actors[0].y; }
      const n = Math.max(rx.reactants.length, rx.products.length);
      for (let i = 0; i < n; i++) {
        const a = actors[i], p = rx.products[i];
        if (a && p) { a.s = p; a.age = 0; }
        else if (a && !p) { a.gone = true; }
        else if (!a && p) { this.spawn(p, ax + (this.random() - 0.5) * 0.03, ay + (this.random() - 0.5) * 0.03); }
      }
      this.agents = this.agents.filter((a) => !a.gone);
      if (rx.flash === false) continue;
      this.flashes.push({ x: ax, y: ay, life: 1, color: this.style[rx.products[0] ?? rx.reactants[0]]?.color ?? '#999' });
    }
  }

  /** Match visible agents to the true counts. Fading species only grow through events. */
  reconcile(counts) {
    const total = Object.entries(counts).filter(([s]) => !this.style[s].fade && !this.style[s].hidden).reduce((t, [, n]) => t + n, 0);
    const scale = total > this.max ? this.max / total : 1;
    this.scale = scale;
    for (const [s, n] of Object.entries(counts)) {
      const st = this.style[s];
      if (st.hidden) continue;
      const live = this.agents.filter((a) => a.s === s && !a.dying);
      if (st.fade) continue;
      const want = Math.round(n * scale);
      for (let i = live.length; i < want; i++) {
        // Reservoir species enter from the edge of the box.
        if (st.clamp) this.spawn(s, this.random() < 0.5 ? 0.01 : 0.99, this.random());
        else this.spawn(s);
      }
      for (let i = want; i < live.length; i++) live[i].gone = true;
    }
    this.agents = this.agents.filter((a) => !a.gone);
  }

  step(dt) {
    for (const a of this.agents) {
      a.vx += (this.random() - 0.5) * 60 * dt;
      a.vy += (this.random() - 0.5) * 60 * dt;
      const sp = Math.hypot(a.vx, a.vy), cap = 40;
      if (sp > cap) { a.vx *= cap / sp; a.vy *= cap / sp; }
      a.x += (a.vx * dt) / Math.max(1, this.w ?? 400);
      a.y += (a.vy * dt) / Math.max(1, this.h ?? 300);
      if (a.x < 0.01 || a.x > 0.99) { a.vx *= -1; a.x = Math.min(Math.max(a.x, 0.01), 0.99); }
      if (a.y < 0.01 || a.y > 0.99) { a.vy *= -1; a.y = Math.min(Math.max(a.y, 0.01), 0.99); }
      a.age += dt;
      if (this.style[a.s].fade && a.age > 1.6) a.dying = true;
    }
    this.agents = this.agents.filter((a) => !(a.dying && a.age > 2.4));
    for (const f of this.flashes) f.life -= dt * 2.5;
    this.flashes = this.flashes.filter((f) => f.life > 0);
  }

  draw() {
    const { ctx: c, w, h } = sizeCanvas(this.canvas);
    this.w = w; this.h = h;
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#d0d7de'; c.lineWidth = 1;
    c.strokeRect(0.5, 0.5, w - 1, h - 1);
    for (const f of this.flashes) {
      c.globalAlpha = Math.max(0, f.life) * 0.35;
      c.fillStyle = f.color;
      c.beginPath(); c.arc(f.x * w, f.y * h, 10 + (1 - f.life) * 12, 0, 2 * Math.PI); c.fill();
    }
    c.globalAlpha = 1;
    const r = Math.max(3, Math.min(6, Math.sqrt((w * h) / Math.max(1, this.agents.length)) / 6));
    for (const a of this.agents) {
      const st = this.style[a.s];
      c.globalAlpha = a.dying ? Math.max(0, 1 - (a.age - 1.6) / 0.8) : 1;
      c.fillStyle = st.color;
      c.strokeStyle = '#ffffff'; c.lineWidth = 1.5;
      drawShape(c, st.shape, a.x * w, a.y * h, r);
      c.fill(); c.stroke();
    }
    c.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------
// A mass on a spring. Arrows show each force. The hand can drag the mass.
// ---------------------------------------------------------------------------

export class SpringView {
  constructor(canvas, card, { onDrag, onRelease } = {}) {
    this.canvas = canvas;
    this.card = card;
    this.r = card.mechanism.render;
    this.dragging = false;
    if (this.r.draggable !== false) {
      canvas.style.touchAction = 'none';
      canvas.addEventListener('pointerdown', (e) => {
        // Grab anywhere: the mass jumps to the pointer, which suits touch screens.
        this.dragging = true;
        canvas.setPointerCapture?.(e.pointerId);
        onDrag?.(this.toX(e));
      });
      canvas.addEventListener('pointermove', (e) => { if (this.dragging) onDrag?.(this.toX(e)); });
      canvas.addEventListener('pointerup', (e) => { if (this.dragging) { this.dragging = false; onRelease?.(this.toX(e)); } });
    }
  }

  toX(e) {
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    return Math.max(-1, Math.min(1, (px - this.cx) / this.unit));
  }

  draw(scope) {
    const { ctx: c, w, h } = sizeCanvas(this.canvas);
    c.clearRect(0, 0, w, h);
    const scale = evaluate(this.r.scale ?? '1', scope);
    const x = scope[this.r.position ?? 'x'] / scale;
    this.last = x;
    this.cx = w * 0.58; this.unit = w * 0.34;
    const y0 = h * 0.62, wallX = 18;
    const mx = this.cx + x * this.unit, size = 46;

    // Floor, wall, and rest line.
    c.fillStyle = '#eaeef2'; c.fillRect(0, y0 + size / 2, w, 6);
    c.fillStyle = '#8c959f'; c.fillRect(wallX - 8, y0 - 60, 8, 86);
    c.strokeStyle = '#8c959f'; c.setLineDash([4, 4]); c.lineWidth = 1;
    c.beginPath(); c.moveTo(this.cx, y0 - 70); c.lineTo(this.cx, y0 + size / 2); c.stroke();
    c.setLineDash([]);
    c.fillStyle = '#59636e'; c.font = '12px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText('rest', this.cx, y0 - 76);

    // Spring as a zigzag. Coils crowd together under compression.
    const coils = 14, x1 = wallX, x2 = mx - size / 2;
    c.strokeStyle = '#0072B2'; c.lineWidth = 2; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x1, y0);
    for (let i = 1; i < coils * 2; i++) {
      const px = x1 + ((x2 - x1) * i) / (coils * 2);
      c.lineTo(px, y0 + (i % 2 ? -12 : 12));
    }
    c.lineTo(x2, y0); c.stroke();

    // Mass.
    c.fillStyle = this.dragging ? '#424a53' : '#1f2328';
    c.beginPath(); c.roundRect(mx - size / 2, y0 - size / 2, size, size, 6); c.fill();
    c.fillStyle = '#ffffff'; c.fillText('m', mx, y0 + 4);

    // Force arrows, stacked above the mass.
    const forces = (this.r.forces ?? []).map((f) => ({ ...f, v: evaluate(f.expr, scope) }));
    const fmax = Math.max(1e-9, ...forces.map((f) => Math.abs(f.v)), this.fref ?? 0);
    this.fref = Math.max((this.fref ?? 0) * 0.995, fmax);
    forces.forEach((f, i) => {
      const len = (f.v / this.fref) * w * 0.28;
      const ay = y0 - size / 2 - 18 - i * 22;
      c.strokeStyle = f.color ?? '#333'; c.fillStyle = f.color ?? '#333'; c.lineWidth = 3;
      if (Math.abs(len) > 2) {
        c.beginPath(); c.moveTo(mx, ay); c.lineTo(mx + len, ay); c.stroke();
        const d = Math.sign(len);
        c.beginPath(); c.moveTo(mx + len + d * 8, ay); c.lineTo(mx + len - d * 2, ay - 6); c.lineTo(mx + len - d * 2, ay + 6); c.closePath(); c.fill();
      }
    });
    if (!this.dragging && this.r.draggable !== false) {
      c.fillStyle = '#59636e'; c.textAlign = 'center';
      c.fillText('Drag the mass, then let go.', w / 2, h - 10);
    }
  }
}

// ---------------------------------------------------------------------------
// A gold bowtie: two triangles tip to tip. Electron clouds slosh. The gap glows.
// ---------------------------------------------------------------------------

export class BowtieView {
  constructor(canvas, card) {
    this.canvas = canvas;
    this.r = card.mechanism.render;
    this.peak = 1e-9;
  }

  draw(scope) {
    const { ctx: c, w, h } = sizeCanvas(this.canvas);
    c.clearRect(0, 0, w, h);
    const r = this.r;
    const x1 = scope[r.left], x2 = scope[r.right];
    const gap = evaluate(r.gap, scope);
    const [gMin, gMax] = r.gap_range ?? [1, 50];
    const scale = evaluate(r.scale ?? '1', scope);
    const cy = h * 0.5, cx = w * 0.5;
    const size = Math.min(w * 0.36, h * 0.8);
    const gpx = 6 + ((gap - gMin) / (gMax - gMin)) * w * 0.16;   // drawn gap in pixels
    // Each triangle points at the gap.
    const tri = (tipX, dir) => {
      const base = tipX - dir * size;
      c.beginPath();
      c.moveTo(tipX, cy);
      c.lineTo(base, cy - size * 0.55);
      c.lineTo(base, cy + size * 0.55);
      c.closePath();
    };
    const leftTip = cx - gpx / 2, rightTip = cx + gpx / 2;
    // Gap field: both dipoles pile charge of opposite sign on the two tips.
    const field = Math.abs((x1 + x2) / 2) / scale * (gMin / gap) ** 0.5;
    this.peak = Math.max(this.peak * 0.995, field);
    const glow = Math.min(1, field / Math.max(this.peak, 1e-9));
    for (const [tip, dir] of [[leftTip, 1], [rightTip, -1]]) {
      tri(tip, dir);
      c.fillStyle = '#d4a72c'; c.fill();
      c.strokeStyle = '#8a6a12'; c.lineWidth = 1.5; c.stroke();
    }
    // Field in the gap, drawn over the tips.
    const grad = c.createRadialGradient(cx, cy, 0, cx, cy, Math.max(45, gpx * 3));
    grad.addColorStop(0, `rgba(255,236,150,${0.95 * glow})`);
    grad.addColorStop(0.5, `rgba(230,159,0,${0.55 * glow})`);
    grad.addColorStop(1, 'rgba(230,159,0,0)');
    c.fillStyle = grad;
    c.beginPath(); c.arc(cx, cy, Math.max(45, gpx * 3), 0, 2 * Math.PI); c.fill();
    // Charges: a positive x moves the electron cloud to the right.
    // The right end of each triangle then carries extra electrons (−), the left end exposed ions (+).
    const mark = (px, sign, q) => {
      const rad = 3 + 9 * Math.abs(q);
      c.fillStyle = sign < 0 ? '#0072B2' : '#D55E00';
      c.globalAlpha = 0.25 + 0.75 * Math.abs(q);
      c.beginPath(); c.arc(px, cy, rad, 0, 2 * Math.PI); c.fill();
      c.globalAlpha = 1;
      if (rad > 7) { c.fillStyle = '#ffffff'; c.font = 'bold 12px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(sign < 0 ? '−' : '+', px, cy + 4); }
    };
    for (const [tip, dir, x] of [[leftTip, 1, x1], [rightTip, -1, x2]]) {
      const q = Math.max(-1, Math.min(1, x / scale));
      if (Math.abs(q) < 0.02) continue;
      const base = tip - dir * size;
      const rightEnd = Math.max(tip, base) - 8, leftEnd = Math.min(tip, base) + 8;
      mark(rightEnd, q > 0 ? -1 : 1, q);
      mark(leftEnd, q > 0 ? 1 : -1, q);
    }
    c.fillStyle = '#1f2328'; c.font = '12px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText(`gap ${fmtNum(gap)} nm`, cx, cy + size * 0.55 + 18);
    c.fillStyle = '#59636e';
    c.fillText('Blue −: extra electrons.  Red +: exposed ions.  Glow: field in the gap.', cx, h - 10);
  }
}

function fmtNum(v) { return Number.isFinite(v) ? (+v.toPrecision(3)).toString() : '–'; }

// ---------------------------------------------------------------------------
// Scatter of recent trials, with optional reference circle, model ellipse, and threshold.
// ---------------------------------------------------------------------------

export class ScatterView {
  constructor(canvas, card) {
    this.canvas = canvas;
    this.r = card.mechanism.render;
    this.points = [];
  }

  reset() { this.points = []; }

  add(events, scope) {
    const r = this.r;
    for (const ev of events.slice(-200)) {
      const s = { ...scope, ...ev.sample };
      this.points.push({ x: evaluate(r.x, s), y: evaluate(r.y, s), k: r.color_by ? evaluate(r.color_by, s) : 0, age: 0 });
    }
    const keep = r.keep ?? 400;
    if (this.points.length > keep) this.points.splice(0, this.points.length - keep);
  }

  step(dt) { for (const p of this.points) p.age += dt; }

  draw(scope) {
    const { ctx: c, w, h } = sizeCanvas(this.canvas);
    c.clearRect(0, 0, w, h);
    const r = this.r;
    const pad = { l: 44, r: 10, t: 10, b: 34 };
    const [x0, x1] = r.xrange ?? [-4, 4], [y0, y1] = r.yrange ?? [-4, 4];
    if (r.equal) {
      // One unit spans the same pixels on both axes, so circles stay round.
      const unit = Math.min((w - pad.l - pad.r) / (x1 - x0), (h - pad.t - pad.b) / (y1 - y0));
      const extraX = (w - pad.l - pad.r) - unit * (x1 - x0), extraY = (h - pad.t - pad.b) - unit * (y1 - y0);
      pad.l += extraX / 2; pad.r += extraX / 2; pad.t += extraY / 2; pad.b += extraY / 2;
    }
    // Equal scales keep circles round when both ranges match.
    const X = (v) => pad.l + ((v - x0) / (x1 - x0)) * (w - pad.l - pad.r);
    const Y = (v) => h - pad.b - ((v - y0) / (y1 - y0)) * (h - pad.t - pad.b);
    c.strokeStyle = '#d0d7de'; c.lineWidth = 1;
    c.strokeRect(pad.l, pad.t, w - pad.l - pad.r, h - pad.t - pad.b);
    c.font = '12px system-ui, sans-serif'; c.fillStyle = '#59636e';
    c.textAlign = 'center'; c.fillText(r.xlabel ?? '', pad.l + (w - pad.l - pad.r) / 2, h - pad.b + 26);
    c.save(); c.translate(pad.l - 32, pad.t + (h - pad.t - pad.b) / 2); c.rotate(-Math.PI / 2); c.fillText(r.ylabel ?? '', 0, 0); c.restore();
    if (x0 < 0 && x1 > 0) { c.strokeStyle = '#eaeef2'; c.beginPath(); c.moveTo(X(0), pad.t); c.lineTo(X(0), h - pad.b); c.stroke(); }
    if (y0 < 0 && y1 > 0) { c.strokeStyle = '#eaeef2'; c.beginPath(); c.moveTo(pad.l, Y(0)); c.lineTo(w - pad.r, Y(0)); c.stroke(); }
    c.save();
    c.beginPath(); c.rect(pad.l, pad.t, w - pad.l - pad.r, h - pad.t - pad.b); c.clip();
    const classes = r.classes ?? [{ color: '#0072B2' }];
    for (const p of this.points) {
      c.globalAlpha = Math.max(0.15, 1 - p.age / 6);
      c.fillStyle = classes[Math.round(p.k)]?.color ?? '#0072B2';
      c.beginPath();
      if (Math.round(p.k) === 1) c.rect(X(p.x) - 3, Y(p.y) - 3, 6, 6); else c.arc(X(p.x), Y(p.y), 3, 0, 2 * Math.PI);
      c.fill();
    }
    c.globalAlpha = 1;
    const sx = (w - pad.l - pad.r) / (x1 - x0), sy = (h - pad.t - pad.b) / (y1 - y0);
    if (r.circle) {
      const rad = evaluate(r.circle.r, scope);
      c.beginPath(); c.ellipse(X(0), Y(0), rad * sx, rad * sy, 0, 0, 2 * Math.PI);
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 4; c.stroke();
      c.strokeStyle = '#424a53'; c.setLineDash([5, 4]); c.lineWidth = 2; c.stroke();
      c.setLineDash([]);
    }
    if (r.ellipse) {
      const e = r.ellipse;
      const a = evaluate(e.a, scope), b = evaluate(e.b, scope), ang = evaluate(e.angle ?? '0', scope);
      const ex = evaluate(e.cx ?? '0', scope), ey = evaluate(e.cy ?? '0', scope);
      c.beginPath();
      for (let i = 0; i <= 120; i++) {
        const u = (2 * Math.PI * i) / 120;
        const px = ex + a * Math.cos(u) * Math.cos(ang) - b * Math.sin(u) * Math.sin(ang);
        const py = ey + a * Math.cos(u) * Math.sin(ang) + b * Math.sin(u) * Math.cos(ang);
        if (i === 0) c.moveTo(X(px), Y(py)); else c.lineTo(X(px), Y(py));
      }
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 5; c.stroke();
      c.strokeStyle = '#1f2328'; c.lineWidth = 2.5; c.stroke();
    }
    if (r.vline) {
      const vx = evaluate(r.vline.x, scope);
      c.strokeStyle = '#1f2328'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(X(vx), pad.t); c.lineTo(X(vx), h - pad.b); c.stroke();
      if (r.vline.label) { c.fillStyle = '#1f2328'; c.textAlign = 'left'; c.fillText(r.vline.label, X(vx) + 5, pad.t + 14); }
    }
    c.restore();
    // Axis tick labels at the ends.
    c.fillStyle = '#59636e'; c.textAlign = 'center';
    c.fillText(fmtNum(x0), pad.l, h - pad.b + 14); c.fillText(fmtNum(x1), w - pad.r - 8, h - pad.b + 14);
    c.textAlign = 'right';
    c.fillText(fmtNum(y0), pad.l - 4, h - pad.b); c.fillText(fmtNum(y1), pad.l - 4, pad.t + 10);
  }
}

// ---------------------------------------------------------------------------
// Two buckets: where the photons of the latest trial went.
// ---------------------------------------------------------------------------

export class BucketsView {
  constructor(canvas, card) {
    this.canvas = canvas;
    this.r = card.mechanism.render;
    this.last = null;
  }

  reset() { this.last = null; }

  add(events, scope) {
    if (!events.length) return;
    const s = { ...scope, ...events[events.length - 1].sample };
    this.last = { hits: Math.round(evaluate(this.r.hits, s)), total: Math.round(evaluate(this.r.total, s)) };
  }

  step() {}

  draw() {
    const { ctx: c, w, h } = sizeCanvas(this.canvas);
    c.clearRect(0, 0, w, h);
    const labels = this.r.labels ?? ['Detector A', 'Detector B'];
    const colors = ['#0072B2', '#E69F00'];
    c.font = '12px system-ui, sans-serif';
    if (!this.last) { c.fillStyle = '#59636e'; c.textAlign = 'center'; c.fillText('Waiting for the first trial…', w / 2, h / 2); return; }
    const { hits, total } = this.last;
    const counts = [hits, total - hits];
    const colW = w * 0.36, top = 28, bottom = h - 34;
    counts.forEach((n, j) => {
      const x0 = j === 0 ? w * 0.08 : w * 0.56;
      c.strokeStyle = '#d0d7de'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(x0, top); c.lineTo(x0, bottom); c.lineTo(x0 + colW, bottom); c.lineTo(x0 + colW, top); c.stroke();
      // Dots fill the bucket from the bottom. Large trials draw at most 1000 dots.
      const shown = Math.min(n, 1000);
      const per = Math.max(1, Math.floor(Math.sqrt((shown * colW) / (bottom - top))) + 1);
      const cell = colW / per;
      c.fillStyle = colors[j];
      for (let i = 0; i < shown; i++) {
        const cx = x0 + cell * ((i % per) + 0.5), cy = bottom - cell * (Math.floor(i / per) + 0.5);
        if (cy < top) break;
        c.beginPath();
        if (j === 1) c.rect(cx - cell * 0.3, cy - cell * 0.3, cell * 0.6, cell * 0.6); else c.arc(cx, cy, Math.max(1, cell * 0.32), 0, 2 * Math.PI);
        c.fill();
      }
      c.fillStyle = '#1f2328'; c.textAlign = 'center';
      c.fillText(`${labels[j]}: ${n}`, x0 + colW / 2, h - 14);
    });
    c.fillStyle = '#59636e'; c.textAlign = 'center';
    c.fillText(`Latest trial: ${total} photons`, w / 2, 16);
  }
}

// ---------------------------------------------------------------------------
// A chain of masses joined by springs. Each mass's displacement is an expression in n.
// ---------------------------------------------------------------------------

export class ChainView {
  constructor(canvas, card) {
    this.canvas = canvas;
    this.r = card.mechanism.render;
    this.count = this.r.count ?? 10;
  }

  draw(scope) {
    const { ctx: c, w, h } = sizeCanvas(this.canvas);
    c.clearRect(0, 0, w, h);
    const r = this.r;
    const n = this.count;
    const scale = evaluate(r.scale ?? '1', scope);
    const transverse = r.transverse !== false;
    const left = w * 0.08, right = w * 0.92, cy = h * 0.5;
    const step = n > 1 ? (right - left) / (n - 1) : 0;
    const amp = transverse ? h * 0.3 : step * 0.35;
    const classes = r.classes ?? [{ color: '#0072B2', size: 9 }];
    const pts = [];
    for (let i = 0; i < n; i++) {
      const s = { ...scope, n: i };
      const d = Math.max(-1.2, Math.min(1.2, evaluate(r.disp, s) / scale));
      const k = r.class ? Math.round(evaluate(r.class, s)) : 0;
      const x0 = n > 1 ? left + i * step : w / 2;
      pts.push({ x: transverse ? x0 : x0 + d * amp, y: transverse ? cy - d * amp : cy, x0, k });
    }
    // Rest positions.
    c.strokeStyle = '#eaeef2'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(left - 10, cy); c.lineTo(right + 10, cy); c.stroke();
    // Springs between neighbors, drawn as zigzags.
    c.strokeStyle = '#8c959f'; c.lineWidth = 1.5;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const coils = 8, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      c.beginPath(); c.moveTo(a.x, a.y);
      for (let j = 1; j < coils * 2; j++) {
        const f = j / (coils * 2), off = (j % 2 ? 5 : -5);
        c.lineTo(a.x + dx * f + nx * off, a.y + dy * f + ny * off);
      }
      c.lineTo(b.x, b.y); c.stroke();
    }
    for (const p of pts) {
      const cl = classes[p.k] ?? classes[0];
      const rad = cl.size ?? 9;
      c.fillStyle = cl.color;
      c.beginPath();
      if (p.k === 1) c.rect(p.x - rad * 0.85, p.y - rad * 0.85, rad * 1.7, rad * 1.7); else c.arc(p.x, p.y, rad, 0, 2 * Math.PI);
      c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.stroke();
    }
    if (r.caption) { c.fillStyle = '#59636e'; c.font = '12px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(r.caption, w / 2, h - 10); }
  }
}

// ---------------------------------------------------------------------------
// The Bloch sphere: a qubit's state as an arrow, with a fading trail.
// ---------------------------------------------------------------------------

export class BlochView {
  constructor(canvas, card) {
    this.canvas = canvas;
    this.r = card.mechanism.render;
    this.trail = [];
  }

  reset() { this.trail = []; }

  draw(scope) {
    const { ctx: c, w, h } = sizeCanvas(this.canvas);
    c.clearRect(0, 0, w, h);
    const r = this.r;
    const u = evaluate(r.u, scope), v = evaluate(r.v, scope), z = evaluate(r.w, scope);
    this.trail.push([u, v, z]);
    if (this.trail.length > (r.trail ?? 240)) this.trail.shift();
    const R = Math.min(w, h) * 0.38, cx = w / 2, cy = h / 2;
    const az = (-35 * Math.PI) / 180, el = (20 * Math.PI) / 180;
    const proj = ([x, y, zz]) => {
      const X = x * Math.cos(az) - y * Math.sin(az);
      const Y = x * Math.sin(az) + y * Math.cos(az);
      return { x: cx + R * X, y: cy - R * (zz * Math.cos(el) - Y * Math.sin(el)), depth: Y * Math.cos(el) + zz * Math.sin(el) };
    };
    // Sphere outline and equator. The back half of the equator is dashed.
    c.strokeStyle = '#8c959f'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(cx, cy, R, 0, 2 * Math.PI); c.stroke();
    for (let i = 0; i < 72; i++) {
      const a0 = (2 * Math.PI * i) / 72, a1 = (2 * Math.PI * (i + 1)) / 72;
      const p0 = proj([Math.cos(a0), Math.sin(a0), 0]), p1 = proj([Math.cos(a1), Math.sin(a1), 0]);
      c.setLineDash(p0.depth > 0 ? [3, 3] : []);
      c.strokeStyle = p0.depth > 0 ? '#c4cad1' : '#8c959f';
      c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke();
    }
    c.setLineDash([]);
    // Axes and pole labels.
    c.font = '12px system-ui, sans-serif'; c.fillStyle = '#59636e'; c.textAlign = 'center';
    const axis = (p, label) => {
      const a = proj(p), b = proj(p.map((q) => -q));
      c.strokeStyle = '#d0d7de'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(a.x, a.y); c.stroke();
      if (label) c.fillText(label, a.x + (a.x - cx) * 0.12, a.y + (a.y - cy) * 0.12 + 4);
    };
    axis([1, 0, 0], 'x'); axis([0, 1, 0], 'y');
    axis([0, 0, 1], '');
    c.fillStyle = '#1f2328';
    c.fillText(r.top ?? '|e⟩', cx, cy - R - 10);
    c.fillText(r.bottom ?? '|g⟩', cx, cy + R + 20);
    // Trail.
    for (let i = 1; i < this.trail.length; i++) {
      const a = proj(this.trail[i - 1]), b = proj(this.trail[i]);
      c.strokeStyle = `rgba(213,94,0,${(0.6 * i) / this.trail.length})`; c.lineWidth = 2;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    }
    // State arrow.
    const tip = proj([u, v, z]);
    c.strokeStyle = '#D55E00'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(tip.x, tip.y); c.stroke();
    c.fillStyle = '#D55E00'; c.beginPath(); c.arc(tip.x, tip.y, 6, 0, 2 * Math.PI); c.fill();
    c.fillStyle = '#59636e'; c.textAlign = 'left';
    c.fillText(`length ${(Math.hypot(u, v, z)).toFixed(2)}`, 10, h - 10);
  }
}
