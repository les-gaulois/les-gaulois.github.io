/* Les sons des cinématiques, faits à la volée sur le contexte audio du jeu (`preparerLeSon`) : tambours, souffle, choc, cor
   de guerre, grondement, accord, cloche. Tout passe par un bus qu'on coupe d'un coup quand on passe la cinématique. */
import { preparerLeSon } from "../../../../lib/jeu/sons";

export class Sono {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private bruit: AudioBuffer | null = null;
  /** Ouvre le bus ; rend l'instant de départ, ou `null` sans son. */
  ouvrir(): number | null {
    const c = preparerLeSon();
    if (!c) return null;
    this.ctx = c;
    if (!this.bruit) {
      const n = c.sampleRate, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.bruit = b;
    }
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
    this.bus = c.createGain(); this.bus.gain.value = 0.6;
    this.bus.connect(comp).connect(c.destination);
    return c.currentTime + 0.04;
  }
  couper(): void {
    const b = this.bus; this.bus = null;
    if (!b || !this.ctx) return;
    try { b.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); window.setTimeout(() => b.disconnect(), 200); } catch { /* déjà coupé */ }
  }
  private env(t: number, a: number, d: number, v: number): GainNode {
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(this.bus!); return g;
  }
  private osc(type: OscillatorType, f0: number, f1: number, t: number, dur: number, vers: AudioNode): void {
    const o = this.ctx!.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); o.connect(vers); o.start(t); o.stop(t + dur + 0.05);
  }
  private souffle(t: number, dur: number, f0: number, f1: number, q: number, vers: AudioNode): void {
    const s = this.ctx!.createBufferSource(); s.buffer = this.bruit; s.loop = true; const f = this.ctx!.createBiquadFilter(); f.type = "bandpass"; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); s.connect(f).connect(vers); s.start(t); s.stop(t + dur + 0.05);
  }
  tambour(t: number, f = 72, v = 0.9): void { if (!this.bus) return; this.osc("sine", f * 1.9, f * 0.7, t, 0.45, this.env(t, 0.004, 0.42, v)); this.souffle(t, 0.08, 900, 300, 1, this.env(t, 0.002, 0.07, v * 0.25)); }
  fouet(t: number, dur = 0.32, v = 0.5): void { if (!this.bus) return; this.souffle(t, dur, 300, 3200, 1.4, this.env(t, dur * 0.7, dur * 0.4, v)); }
  choc(t: number, gros = false): void {
    if (!this.bus) return;
    this.osc("sine", gros ? 120 : 180, 32, t, gros ? 0.9 : 0.4, this.env(t, 0.003, gros ? 0.9 : 0.38, gros ? 1 : 0.7));
    this.souffle(t, gros ? 0.5 : 0.22, 2400, 200, 0.8, this.env(t, 0.002, gros ? 0.45 : 0.2, gros ? 0.7 : 0.45));
    this.osc("square", gros ? 880 : 1200, 300, t, 0.08, this.env(t, 0.001, 0.08, 0.12));
  }
  carte(t: number, f = 520): void { if (!this.bus) return; this.osc("triangle", f * 2, f, t, 0.12, this.env(t, 0.002, 0.12, 0.3)); this.souffle(t, 0.06, 4000, 1500, 2, this.env(t, 0.001, 0.05, 0.25)); }
  /** Le cor de guerre : une dent de scie grave, voilée, qui vibre et monte d'un ton. */
  cor(t: number, dur = 1.4, f = 98, v = 0.22): void {
    if (!this.bus) return;
    const c = this.ctx!, g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.25); g.gain.setValueAtTime(v, t + dur - 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const filtre = c.createBiquadFilter(); filtre.type = "lowpass"; filtre.frequency.setValueAtTime(400, t); filtre.frequency.linearRampToValueAtTime(1500, t + 0.5); filtre.Q.value = 6;
    filtre.connect(g).connect(this.bus);
    for (const k of [1, 1.005, 2.01]) {
      const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(f * k * 0.94, t); o.frequency.linearRampToValueAtTime(f * k, t + 0.3);
      const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.4; vg.gain.value = f * k * 0.012; vib.connect(vg).connect(o.frequency); vib.start(t); vib.stop(t + dur);
      o.connect(filtre); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  grondement(t: number, dur = 1.1, v = 0.5): void {
    if (!this.bus) return;
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.bruit; s.loop = true; const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 140;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.4, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.bus); s.start(t); s.stop(t + dur + 0.1);
    this.osc("sine", 55, 38, t, dur, this.env(t, 0.2, dur - 0.2, v * 0.5));
  }
  accord(t: number, notes: readonly number[], dur = 1.6, v = 0.1): void {
    if (!this.bus) return;
    const c = this.ctx!, f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(2600, t + 0.4); f.connect(this.env(t, 0.06, dur, v));
    for (const n of notes) for (const d of [-4, 4]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = n; o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur + 0.1); }
  }
  cloche(t: number, f = 784, v = 0.22): void { if (!this.bus) return; for (const k of [1, 2.76, 5.4]) this.osc("sine", f * k, f * k * 0.995, t, 1.6 / k, this.env(t, 0.002, 1.6 / k, v / k)); }
}
