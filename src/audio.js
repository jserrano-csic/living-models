// Living Models: sonification. A tone whose pitch follows one quantity.
// SPDX-License-Identifier: AGPL-3.0-or-later

export class Sonifier {
  constructor(spec) {
    this.spec = spec;
    this.on = false;
  }

  start() {
    if (!this.spec) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx ??= new AC();
    this.osc = this.ctx.createOscillator();
    this.gain = this.ctx.createGain();
    this.osc.type = 'sine';
    this.gain.gain.value = 0;
    this.osc.connect(this.gain).connect(this.ctx.destination);
    this.osc.start();
    this.gain.gain.setTargetAtTime(0.08, this.ctx.currentTime, 0.05);
    this.on = true;
  }

  stop() {
    if (!this.on) return;
    this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    const osc = this.osc;
    setTimeout(() => osc.stop(), 200);
    this.on = false;
  }

  /** Map a value inside spec.range onto spec.hz. */
  set(value) {
    if (!this.on || !Number.isFinite(value)) return;
    const [lo, hi] = this.spec.range;
    const [f0, f1] = this.spec.hz ?? [220, 880];
    const u = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
    this.osc.frequency.setTargetAtTime(f0 * Math.pow(f1 / f0, u), this.ctx.currentTime, 0.02);
  }
}
