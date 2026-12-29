// An air-cooled flat six of the early seventies, worked out sample by sample on the sound thread; no
// recording is used. Every cylinder lets go a puff of gas in its turn. The three puffs of a bank run
// through their pipes and the heat exchanger, both banks meet in one silencer, and its tailpipe is what
// one hears. One bank has the longer way, which gives this engine its hoarse, warbling note. On top
// come the intake trumpets, the cooling fan with its eleven blades and the ticking of the valves.
/* global sampleRate, AudioWorkletProcessor, registerProcessor */
const FIRE = [0, 240, 480, 360, 600, 120];                // the angle at which cylinders 1 to 6 fire, in the order 1-6-2-4-3-5
const OPEN = 132, SHUT = 382, BREATHE = 318, FULL = 585;  // when the exhaust and the intake valve of a cylinder open and close
const RAD = Math.PI / 180, MASK = 1023, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// Filters: `Low` lets the deep part through, `Ring` sounds at one pitch when it is struck, and a `Pipe`
// sends part of what goes in back and forth between its ends.
class Low { constructor(hz) { this.k = 1 - Math.exp((-2 * Math.PI * hz) / sampleRate); this.y = 0; } run(x) { return (this.y += this.k * (x - this.y)); } }
class Ring {
  constructor(hz, seconds) { const r = Math.exp(-1 / (seconds * sampleRate)); this.a = 2 * r * Math.cos((2 * Math.PI * hz) / sampleRate); this.b = -r * r; this.g = 1 - r; this.y = this.z = 0; }
  run(x) { const y = this.g * x + this.a * this.y + this.b * this.z; this.z = this.y; return (this.y = y); }
}
class Pipe {
  // `metres` there and back at the speed of sound in the gas, and how much of the wave returns: below
  // zero from an open end, above it from a closed one.
  constructor(metres, speed, returns, dull) { this.n = (metres / speed) * sampleRate; this.r = returns; this.d = new Float32Array(MASK + 1); this.i = 0; this.wall = new Low(dull); }
  put(x) { this.i = (this.i + 1) & MASK; this.d[this.i] = x; }
  get(back) { const p = this.i - back + MASK + 1, k = Math.floor(p), f = p - k; return this.d[k & MASK] * (1 - f) + this.d[(k + 1) & MASK] * f; }
  run(x) { const y = x + this.r * this.wall.run(this.get(this.n - 1)); this.put(y); return y; }
}
let seed = 22222; const noise = () => { seed = (Math.imul(seed, 1103515245) + 12345) | 0; return seed / 0x80000000; };

class FlatSix extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [['rpm', 900], ['throttle', 0.13], ['spark', 1]].map(([name, defaultValue]) => ({ name, defaultValue, automationRate: 'k-rate' })); }

  constructor() {
    super();
    Object.assign(this, { dt: 1 / sampleRate, angle: 0, rpm: 900, load: 0.13, wander: 0, still: 0, knock: 0, blade: 0 });
    this.cylinders = FIRE.map((fire, k) => ({ fire, bank: k < 3 ? 0 : 1, angle: 0, even: [1.01, 0.96, 1.03, 0.98, 1.04, 0.97][k], late: [0, 0.8, 0.32, 0.56, 0.08, 0.72][k], rich: 0, trumpet: new Pipe(k < 3 ? 0.62 : 0.628, 345, -0.6, 2600) }));
    this.banks = [0, 1].map((i) => ({ a: 0, b: 0, c: 0, next: 0, push: 0, first: new Pipe(2 * (0.47 + 0.02 * i), 590, -0.48, 3000), second: new Pipe(2 * (0.62 + 0.1 * i), 560, -0.3, 1800), way: i ? new Pipe(0.36, 560, 0, 9000) : null, hiss: new Low(3600) }));
    this.chamber = new Pipe(1.34, 510, 0.35, 1300); this.tail = new Pipe(0.72, 510, 0.25, 2200); this.near = new Low(1100); this.deep = new Low(140); this.top = new Low(3200); this.floor = new Low(38);
    this.mouth = new Low(2200); this.airbox = new Ring(215, 0.0032); this.horn = new Ring(640, 0.0022); this.rush = new Low(1800); this.air = new Low(1500); this.hum = new Low(420);
    this.tick = [new Ring(2150, 0.0016), new Ring(3350, 0.0011), new Ring(5100, 0.0008), new Ring(980, 0.003)];
  }

  sample(rpm, throttle, spark) {
    const dt = this.dt;
    this.rpm += (rpm - this.rpm) * dt * 60; this.load += (throttle - this.load) * dt * 45;
    if (Math.random() < 12 * dt) this.wander = Math.random() - 0.5;
    const pace = this.rpm / 7000, slow = clamp(1.25 - this.rpm / 2400, 0, 1), speed = this.rpm * 6 * (1 + slow * (0.03 * this.wander + 0.02 * Math.sin(this.angle * 3 * RAD))), step = speed * dt, load = this.load;
    this.angle = (this.angle + step) % 720;
    let trumpets = 0, ticks = 0; for (const b of this.banks) b.push = 0;

    for (const c of this.cylinders) {
      const at = (this.angle - c.fire + 720) % 720, begin = OPEN + c.late * step;
      if (c.angle < begin && at >= begin) {
        // Its exhaust valve opens. No two strokes are quite alike, least of all when the engine idles.
        // Without a spark the mixture goes into the exhaust, and now and then burns there.
        const lucky = 1 + (0.03 + 0.17 * slow) * (noise() + noise()), burn = spark > 0.5 && (load > 0.06 || this.rpm < 1500), b = this.banks[c.bank];
        let force = burn ? (0.1 + 0.9 * load ** 0.8) * c.even * lucky : -0.12 * c.even * lucky * (1 - load);
        if (!burn) { c.rich += spark > 0.5 ? 0.16 : 0.5; if (this.rpm > 1700 && Math.random() < 0.13 * c.rich) { force = 0.2 + 0.4 * Math.random(); c.rich = 0; } } else if (c.rich) { if (Math.random() < c.rich) force *= 1.35; c.rich = 0; }
        // The puff begins between two samples.
        const part = clamp((at - begin) / step, 0, 1); b.a += force * part; b.next += force * (1 - part); ticks += 0.45 + 0.2 * noise();
      }
      if (at > OPEN && at < SHUT) this.banks[c.bank].push += Math.sin((Math.PI * (at - OPEN)) / (SHUT - OPEN)) ** 2; else if (c.angle < SHUT && at >= SHUT) ticks += 0.8 + 0.4 * noise();
      // The intake: while its valve is open the piston draws air through the trumpet.
      const open = at > BREATHE && at < FULL;
      trumpets += c.trumpet.run(open ? -Math.sin(at * RAD) * Math.sin((Math.PI * (at - BREATHE)) / (FULL - BREATHE)) * c.even * pace : 0);
      if (open && c.angle <= BREATHE) ticks += 0.35 + 0.2 * noise(); if (!open && c.angle < FULL && at >= FULL) ticks += 0.7 + 0.4 * noise();
      c.angle = at;
    }

    // Three pipes become one, twice; then both banks meet in the silencer.
    let x = 0;
    for (const b of this.banks) {
      b.b += this.up * (b.a - b.b); b.c += this.up * (b.b - b.c); b.a = b.a * this.down + b.next; b.next = 0;
      const w = b.second.run(b.first.run((b.c + 0.22 * b.push * pace * load) * (1 + 0.3 * b.hiss.run(noise())))); if (b.way) { b.way.put(w); x += b.way.get(b.way.n); } else x += w;
    }
    x = this.tail.run(this.chamber.run(x)); this.pipe = this.top.run(x - this.near.run(x) + 0.35 * this.deep.run(x)) * (1 + (1 - load) * (1 + 2.6 * slow));

    // What the engine itself sounds like: intake, fan, valves.
    const mouth = this.mouth.run(trumpets - this.still); this.still += (trumpets - this.still) * 0.35;
    this.honk = (0.4 * mouth + this.airbox.run(mouth) + 4 * this.horn.run(mouth) + 0.012 * pace * this.rush.run(noise() * trumpets)) * load ** 1.3;
    this.blade = (this.blade + (step / 360) * 1.3) % 1;
    const b = this.blade * 2 * Math.PI, wind = this.air.run(noise());
    this.fan = (Math.sin(11 * b + 0.5 * Math.sin(b)) + 0.45 * Math.sin(22 * b + 1) + 0.2 * Math.sin(33 * b)) * (1 + 0.25 * Math.sin(b)) * pace ** 2 * 0.05 + (wind - this.hum.run(wind)) * pace ** 2.2 * 0.5;
    if (ticks) this.knock = ticks; const hit = this.knock * noise(); this.knock *= 0.93;
    this.clatter = this.tick[0].run(hit) + 0.8 * this.tick[1].run(hit) + 0.6 * this.tick[2].run(hit) + 0.7 * this.tick[3].run(hit);
    x = 1.15 * this.pipe + 0.7 * this.honk + 0.3 * this.fan + 0.35 * this.clatter;
    return Math.tanh(1.3 * (x - this.floor.run(x)));
  }

  process(_, [[out]], { rpm: [rpm], throttle: [throttle], spark: [spark] }) {
    this.set(); for (let i = 0; i < out.length; i++) out[i] = this.sample(rpm, throttle, spark);
    return true;
  }
  // How quickly a puff rises and falls at the present speed.
  set() { const speed = this.rpm * 6; this.up = 1 - Math.exp(-this.dt / (0.00005 + 1.5 / speed)); this.down = Math.exp(-this.dt / (0.0008 + 11 / speed)); }
}
registerProcessor('flat-six', FlatSix);
