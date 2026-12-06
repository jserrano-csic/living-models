// Living Models: a small canvas plotter with axes, error bars, and a hover readout.
// SPDX-License-Identifier: AGPL-3.0-or-later

const INK = '#1f2328';
const MUTED = '#59636e';
const GRID = '#e6e8eb';
const FONT = '12px system-ui, -apple-system, "Segoe UI", sans-serif';

export function niceTicks(lo, hi, n = 5) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo === hi) return [lo];
  const span = hi - lo;
  const step0 = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const f = step0 / mag;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) ticks.push(+v.toPrecision(12));
  return ticks;
}

export function fmt(v, digits = 3) {
  if (!Number.isFinite(v)) return '–';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e4 || a < 1e-3) return v.toExponential(digits - 1).replace('e', '×10^').replace('^+', '^');
  return (+v.toPrecision(digits)).toString();
}

export class Plot {
  constructor(canvas, { xlabel = '', ylabel = '' } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.xlabel = xlabel;
    this.ylabel = ylabel;
    this.pad = { l: 56, r: 14, t: 12, b: 40 };
    this.hover = null;
    this.series = [];
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.hover = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (this.onHover) this.onHover();
    });
    canvas.addEventListener('pointerleave', () => { this.hover = null; if (this.onHover) this.onHover(); });
  }

  begin(xr, yr) {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    const c = this.ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    this.w = w; this.h = h;
    this.xr = xr; this.yr = yr;
    this.series = [];
    const { l, r, t, b } = this.pad;
    this.X = (x) => l + ((x - xr[0]) / (xr[1] - xr[0] || 1)) * (w - l - r);
    this.Y = (y) => h - b - ((y - yr[0]) / (yr[1] - yr[0] || 1)) * (h - t - b);
    this.Xinv = (px) => xr[0] + ((px - l) / (w - l - r)) * (xr[1] - xr[0]);

    c.font = FONT;
    c.lineWidth = 1;
    // Recessive grid and tick labels.
    c.fillStyle = MUTED;
    c.textAlign = 'right'; c.textBaseline = 'middle';
    for (const v of niceTicks(yr[0], yr[1], 4)) {
      const y = this.Y(v);
      c.strokeStyle = GRID; c.beginPath(); c.moveTo(l, y); c.lineTo(w - r, y); c.stroke();
      c.fillText(fmt(v), l - 6, y);
    }
    c.textAlign = 'center'; c.textBaseline = 'top';
    for (const v of niceTicks(xr[0], xr[1], 5)) {
      const x = this.X(v);
      c.fillText(fmt(v), x, h - b + 6);
    }
    c.strokeStyle = MUTED;
    c.beginPath(); c.moveTo(l, t); c.lineTo(l, h - b); c.lineTo(w - r, h - b); c.stroke();
    // Axis titles.
    c.fillStyle = INK;
    c.fillText(this.xlabel, l + (w - l - r) / 2, h - 18);
    c.save();
    c.translate(12, t + (h - t - b) / 2); c.rotate(-Math.PI / 2);
    c.textBaseline = 'middle';
    c.fillText(this.ylabel, 0, 0);
    c.restore();
    // Clip marks to the plot area.
    c.save();
    c.beginPath(); c.rect(l, t - 2, w - l - r, h - t - b + 4); c.clip();
  }

  line(xs, ys, color, { dash = null, width = 2, label = '' } = {}) {
    const c = this.ctx;
    c.strokeStyle = color; c.lineWidth = width; c.lineJoin = 'round'; c.lineCap = 'round';
    c.setLineDash(dash ?? []);
    c.beginPath();
    let pen = false;
    for (let i = 0; i < xs.length; i++) {
      if (!Number.isFinite(ys[i])) { pen = false; continue; }
      const x = this.X(xs[i]), y = this.Y(ys[i]);
      if (pen) c.lineTo(x, y); else { c.moveTo(x, y); pen = true; }
    }
    c.stroke();
    c.setLineDash([]);
    if (label) this.series.push({ xs, ys, color, label });
  }

  points(xs, ys, color, { yerr = null, label = '', r = 4 } = {}) {
    const c = this.ctx;
    c.strokeStyle = color; c.lineWidth = 1.5;
    for (let i = 0; i < xs.length; i++) {
      const x = this.X(xs[i]), y = this.Y(ys[i]);
      if (yerr) {
        const e = yerr[i];
        c.beginPath();
        c.moveTo(x, this.Y(ys[i] - e)); c.lineTo(x, this.Y(ys[i] + e));
        c.moveTo(x - 3, this.Y(ys[i] - e)); c.lineTo(x + 3, this.Y(ys[i] - e));
        c.moveTo(x - 3, this.Y(ys[i] + e)); c.lineTo(x + 3, this.Y(ys[i] + e));
        c.stroke();
      }
      c.fillStyle = '#ffffff';
      c.beginPath(); c.arc(x, y, r + 2, 0, 2 * Math.PI); c.fill();
      c.fillStyle = color;
      c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill();
    }
    if (label) this.series.push({ xs, ys, color, label });
  }

  /** Bars centered on xs, each of the given width. Outline only when `outline` is true. */
  bars(xs, hs, width, color, { outline = false, label = '' } = {}) {
    const c = this.ctx;
    for (let i = 0; i < xs.length; i++) {
      if (!(hs[i] > 0)) continue;
      const x0 = this.X(xs[i] - width / 2) + 1, x1 = this.X(xs[i] + width / 2) - 1;
      const y0 = this.Y(0), y1 = this.Y(hs[i]);
      if (outline) {
        c.strokeStyle = color; c.lineWidth = 2;
        c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0, y1); c.lineTo(x1, y1); c.lineTo(x1, y0); c.stroke();
      } else {
        c.fillStyle = color; c.globalAlpha = 0.85;
        c.beginPath(); c.roundRect(x0, y1, Math.max(1, x1 - x0), y0 - y1, [3, 3, 0, 0]); c.fill();
        c.globalAlpha = 1;
      }
    }
    if (label) this.series.push({ xs, ys: hs, color, label });
  }

  vline(x, color, label = '') {
    const c = this.ctx;
    c.strokeStyle = color; c.lineWidth = 1; c.setLineDash([4, 4]);
    c.beginPath(); c.moveTo(this.X(x), this.pad.t); c.lineTo(this.X(x), this.h - this.pad.b); c.stroke();
    c.setLineDash([]);
    if (label) {
      c.fillStyle = MUTED; c.textAlign = 'left'; c.textBaseline = 'bottom';
      c.fillText(label, this.X(x) + 4, this.h - this.pad.b - 3);
    }
  }

  end() {
    this.ctx.restore();
    this.drawHover();
  }

  drawHover() {
    if (!this.hover || this.series.length === 0) return;
    const c = this.ctx;
    const { l, r, t, b } = this.pad;
    const px = Math.min(Math.max(this.hover.x, l), this.w - r);
    const x = this.Xinv(px);
    const rows = [];
    for (const s of this.series) {
      let best = -1, bd = Infinity;
      s.xs.forEach((xv, i) => { const d = Math.abs(xv - x); if (d < bd && Number.isFinite(s.ys[i])) { bd = d; best = i; } });
      if (best >= 0) rows.push({ ...s, xv: s.xs[best], yv: s.ys[best] });
    }
    if (!rows.length) return;
    c.strokeStyle = MUTED; c.lineWidth = 1;
    c.beginPath(); c.moveTo(px, t); c.lineTo(px, this.h - b); c.stroke();
    c.font = FONT;
    const lines = [`${this.xlabel.split(' (')[0]} = ${fmt(rows[0].xv)}`, ...rows.map((q) => `${q.label}: ${fmt(q.yv)}`)];
    const tw = Math.max(...lines.map((s) => c.measureText(s).width)) + 22;
    const th = lines.length * 17 + 8;
    let bx = px + 10; if (bx + tw > this.w - 4) bx = px - tw - 10;
    const by = t + 4;
    c.fillStyle = 'rgba(255,255,255,0.95)'; c.strokeStyle = GRID;
    c.beginPath(); c.roundRect(bx, by, tw, th, 6); c.fill(); c.stroke();
    c.textAlign = 'left'; c.textBaseline = 'middle';
    lines.forEach((s, i) => {
      const y = by + 12 + i * 17;
      if (i > 0) { c.fillStyle = rows[i - 1].color; c.fillRect(bx + 8, y - 4, 8, 8); }
      c.fillStyle = INK; c.fillText(s, bx + (i > 0 ? 20 : 8), y);
    });
    for (const q of rows) {
      c.fillStyle = q.color;
      c.beginPath(); c.arc(this.X(q.xv), this.Y(q.yv), 4, 0, 2 * Math.PI); c.fill();
    }
  }
}

/** Grow-only range that avoids jitter while data stream in. */
export class StickyRange {
  /** Start from [lo, hi]. With lo = Infinity and hi = -Infinity the range follows the data alone, padded on both sides. */
  constructor(lo = 0, hi = 1) { this.init = [lo, hi]; this.free = !Number.isFinite(lo); this.reset(); }
  reset() { this.lo = this.init[0]; this.hi = this.init[1]; }
  include(values) {
    for (const v of values) {
      if (!Number.isFinite(v)) continue;
      if (v < this.lo) this.lo = v;
      if (v > this.hi) this.hi = v;
    }
    if (!Number.isFinite(this.lo) || !Number.isFinite(this.hi)) return [0, 1];
    const pad = 0.06 * (this.hi - this.lo || Math.abs(this.hi) * 0.01 || 1);
    return [this.lo < 0 || this.free ? this.lo - pad : this.lo, this.hi + pad];
  }
}
