// Tiny WebAudio synth: every sound is an oscillator blip shaped by an envelope,
// so the game ships no audio files and stays silent until the first key or tap.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type, gain, slideTo, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain || 0.16, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  step() { this.tone(190, 0.05, 'triangle', 0.035, 150); }
  bump() { this.tone(95, 0.09, 'square', 0.06, 70); }
  shard(n) { this.tone(660 + (n % 8) * 70, 0.16, 'sine', 0.14, 990 + (n % 8) * 70); }
  key() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.15, null, i * 0.07)); }
  oil() { this.tone(330, 0.25, 'sine', 0.13, 520); }
  unlock() { [392, 523, 659, 1046].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.16, null, i * 0.09)); }
  hurt() { this.tone(220, 0.3, 'sawtooth', 0.14, 82); }
  portal() { this.tone(880, 0.35, 'sine', 0.13, 220); this.tone(440, 0.35, 'sine', 0.1, 1320, 0.05); }
  alarm() { this.tone(1175, 0.1, 'square', 0.05); this.tone(1175, 0.1, 'square', 0.05, null, 0.14); }
  clear() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.16, null, i * 0.11)); }
  over() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.15, null, i * 0.18)); }
}
