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
