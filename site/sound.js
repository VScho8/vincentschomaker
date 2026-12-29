// What the engine sounds like. flat-six.js works the sound out on its own thread; here it is placed in a
// yard with a wall or two around it, and follows the throttle.
export class EngineSound {
  // The first call has to come from a click, or the browser keeps the sound off.
  start() { this.on = true; this.ready ??= this.build(); this.ctx.resume(); return this.ready; }

  async build() {
    const Context = window.AudioContext ?? window.webkitAudioContext, ctx = (this.ctx = new Context()), rate = ctx.sampleRate;
    document.addEventListener('visibilitychange', () => (document.hidden || !this.on ? ctx.suspend() : ctx.resume()));
    await ctx.audioWorklet.addModule(new URL('./flat-six.js', import.meta.url));
    const engine = new AudioWorkletNode(ctx, 'flat-six', { numberOfInputs: 0, outputChannelCount: [1] });
    // The yard: the ground and two walls send the sound back at once, the rest of it a little later,
    // different for each ear and duller the longer it takes.
    const yard = ctx.createBuffer(2, Math.round(rate * 0.5), rate), echo = ctx.createConvolver();
    for (const ear of [0, 1]) {
      const d = yard.getChannelData(ear); let dull = 0;
      for (let i = 0; i < d.length; i++) { const t = i / rate; dull += (0.55 * Math.exp(-t * 7) + 0.03) * (Math.random() * 2 - 1 - dull); d[i] = t < 0.008 ? 0 : dull * Math.exp(-t * 12) * 0.018; }
      for (const [ms, force] of [[0, 0.8], [ear ? 0.88 : 0.77, 0.4], [ear ? 9.7 : 13.9, 0.17], [ear ? 21.7 : 17.3, 0.12]]) d[Math.round((ms / 1000) * rate)] += force;
    }
    echo.normalize = false; echo.buffer = yard;
    this.volume = ctx.createGain(); this.volume.gain.value = 0;
    engine.connect(echo).connect(this.volume).connect(ctx.destination);
    const p = engine.parameters; this.knobs = [p.get('rpm'), p.get('throttle'), p.get('spark')];
  }

  // Engine speed, how far the throttle is open, whether the plugs spark, and how loud it is from here.
  update(rpm, throttle, spark, level) {
    if (!this.knobs) return;
    // Out of earshot the engine is not worked out either.
    const { ctx } = this, t = ctx.currentTime; if (level) this.heard = t; if (ctx.state === 'suspended' ? level && this.on && !document.hidden : false) ctx.resume();
    if (ctx.state !== 'running') return; if (t - this.heard > 1) ctx.suspend();
    [rpm, throttle, spark].forEach((v, i) => this.knobs[i].setValueAtTime(v, t)); this.volume.gain.setTargetAtTime(level * 0.8, t, 0.08);
  }

  stop() { this.on = false; this.volume?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); setTimeout(() => { if (!this.on) this.ctx.suspend(); }, 200); }
}
