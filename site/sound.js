// The sound of the flat six, made in the browser: six exhaust pulses to every two turns of the
// crank, pushed through the resonances of a pipe. It only plays while the button is held.
export class EngineSound {
  start() {
    if (!this.ctx) this.build();
    this.ctx.resume();
  }

  build() {
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)()), rate = ctx.sampleRate;
    // One full cycle (720 degrees) as a loop that lasts a second at 120 rpm. No two cylinders
    // fire with quite the same strength, which is what makes an engine sound alive.
    const cycle = ctx.createBuffer(1, rate, rate), d = cycle.getChannelData(0);
    const force = [1, 0.82, 0.93, 0.76, 0.97, 0.86];
    force.forEach((f, k) => {
      const at = Math.round(((k + [0, 0.02, -0.015, 0.01, -0.02, 0.015][k]) / 6) * rate + rate) % rate;
      for (let i = 0; i < rate / 6; i++) {
        const t = i / (rate / 6), n = (at + i) % rate;
        d[n] += f * (Math.exp(-t * 9) * Math.sin(t * 26) + 0.35 * Math.exp(-t * 5) * Math.sin(t * 61 + k) + 0.12 * (Math.random() * 2 - 1) * Math.exp(-t * 7));
      }
    });
    const noise = ctx.createBuffer(1, rate, rate), nd = noise.getChannelData(0);
    for (let i = 0; i < rate; i++) nd[i] = Math.random() * 2 - 1;

    const node = (type, props = {}) => { const n = ctx[`create${type}`](); for (const [k, v] of Object.entries(props)) if (n[k] instanceof AudioParam) n[k].value = v; else n[k] = v; return n; };
    const loop = (buffer) => { const s = node('BufferSource', { buffer, loop: true }); s.start(); return s; };
    const chain = (...n) => n.reduce((a, b) => (a.connect(b), b));

    this.pulses = loop(cycle);
    const curve = new Float32Array(1024).map((_, i) => Math.tanh((i / 511.5 - 1) * 3.2));
    const drive = node('WaveShaper', { curve, oversample: '2x' });
    this.gain = node('Gain', { gain: 0 });
    this.tone = node('BiquadFilter', { type: 'lowpass', frequency: 700, Q: 0.8 });
    const out = node('DynamicsCompressor', { threshold: -16, ratio: 6 });
    this.pulses.connect(drive);
    for (const [frequency, Q, g] of [[92, 1.6, 1.1], [210, 3.2, 0.8], [480, 4, 0.5], [1150, 3, 0.26], [2500, 2, 0.1]]) chain(drive, node('BiquadFilter', { type: 'bandpass', frequency, Q }), node('Gain', { gain: g }), this.tone);
    // Induction roar and fan whine on top.
    this.air = node('Gain', { gain: 0 });
    chain(loop(noise), (this.throat = node('BiquadFilter', { type: 'bandpass', frequency: 500, Q: 1.4 })), this.air, this.tone);
    this.whine = node('Oscillator', { type: 'triangle', frequency: 300 });
    this.whine.start();
    this.fan = node('Gain', { gain: 0 });
    chain(this.whine, this.fan, this.gain);
    chain(this.tone, this.gain, out, ctx.destination);
  }

  // `revs` runs from 0 (idle) to 1 (red line); `on` is false once the button is released.
  update(revs, on, level) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, set = (p, v, s = 0.04) => p.setTargetAtTime(v, t, s), rpm = 900 + revs * 6900;
    set(this.pulses.playbackRate, rpm / 120);
    set(this.tone.frequency, 500 + revs ** 1.5 * 5200);
    set(this.throat.frequency, 320 + revs * 900);
    set(this.air.gain, on ? 0.05 + revs * 0.34 : 0.03);
    set(this.whine.frequency, 220 + revs * 1500);
    set(this.fan.gain, revs * revs * 0.012);
    set(this.gain.gain, level * (0.34 + revs * 0.4), on ? 0.05 : 0.16);
  }

  stop() { this.ctx?.suspend(); }
}
