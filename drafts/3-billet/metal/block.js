// A block of aluminium that can be cut: keeps the surface as a height map, runs the cutters over it and draws it.
import * as glsl from './shaders.js';
import { cutter, holder, faceMill, chip } from './meshes.js';
import { clamp, damp, seeded } from '../shared/kit.js';

// Spacing of the tool marks in pixels, their strength, the width of the chamfer, the shape of the cut.
export const STYLES = {
  scribe: [1, 0, 0, 0], mill: [5.2, 1, 1.9, 0], fine: [3.4, 0.8, 1.6, 0], ball: [4.2, 0.8, 1.2, 1], drill: [4, 0.8, 2.6, 2],
  face: [10, 0.9, 0.7, 0], calm: [13, 0.34, 0.5, 0], hand: [4.6, 1, 1.6, 0], frame: [4.6, 0.9, 2.4, 0], line: [2.6, 0.5, 0.6, 1], text: [3.6, 0.45, 1.1, 0],
};
const STYLE_INDEX = Object.fromEntries(Object.keys(STYLES).map((k, i) => [k, i]));
const MARGIN = 96;      // extra rows around each tile, so shadows and walls carry on across the seam
const FLOATS = 8;       // per cut: x0 y0 x1 y1, radius, floor, distance travelled, style
const CHIPS = 170;
const OVERSCAN = 110;   // rows drawn above and below the window, so fast scrolling never shows an edge
const LEAN = [0.36, -0.54];

export class Block {
  constructor(canvas, { clear = false } = {}) {
    const gl = canvas.getContext('webgl2', { alpha: clear, antialias: false, depth: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('This browser cannot draw the metal');
    Object.assign(this, { canvas, gl, clear, tiles: [], tracks: [], jobs: [], strokes: [], tools: [], ratio: 1, width: 1, height: 1, length: 1, time: 0 });
    this.scale = 1;       // size of the tool holder
    this.calm = [0, 0];   // rows with text on the metal
    this.random = seeded(7);
    this.setup();
  }

  // ---------------------------------------------------------------- set-up
  setup() {
    const { gl } = this;
    const program = (vertex, fragment) => {
      const p = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        gl.attachShader(p, s);
        p.log = () => gl.getShaderInfoLog(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const name = gl.getActiveUniform(p, i).name;
        u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    };
    this.cutting = program(glsl.cutVertex, glsl.cutFragment);
    this.metal = program(glsl.quadVertex, glsl.metalFragment);
    this.tooling = program(glsl.toolVertex, glsl.toolFragment);
    this.swarf = program(glsl.chipVertex, glsl.chipFragment);

    this.corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const cuts = () => {
      const vao = gl.createVertexArray(), buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
      return { vao, buffer };
    };
    this.programCuts = cuts();                       // everything the program will ever cut
    this.liveCuts = cuts();                          // moves in progress and cuts by hand
    this.live = new Float32Array(FLOATS * 512);

    const mesh = ({ data, index, stride }, layout) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      layout.forEach(([size, offset], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, offset * 4); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      return { vao, count: index.length };
    };
    const solid = [[3, 0], [3, 3], [1, 6]];
    this.meshes = { cutter: mesh(cutter(), solid), holder: mesh(holder(), solid), face: mesh(faceMill(), solid), chip: mesh(chip(), [[3, 0], [3, 3]]) };
    this.chipBuffer = gl.createBuffer();
    this.chipData = new Float32Array(CHIPS * 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.chipBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.chipData.byteLength, gl.DYNAMIC_DRAW);
    for (const i of [2, 3]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 2) * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    this.chips = Array.from({ length: CHIPS }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, ax: 0, ay: 0, az: 1, angle: 0, spin: 0 }));
    this.nextChip = 0;
    gl.bindVertexArray(null);

    // Tiling noise for brush marks and grain.
    const drawNoise = program(glsl.quadVertex, glsl.noiseFragment);
    this.noise = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGBA8, 512, 512);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.noise, 0);
    gl.viewport(0, 0, 512, 512);
    gl.useProgram(drawNoise.p);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.deleteFramebuffer(f);

    gl.useProgram(this.cutting.p);
    gl.uniform4fv(this.cutting.u.uStyle, new Float32Array(Object.values(STYLES).flat()));
    for (const { p, u } of [this.metal, this.tooling]) {
      gl.useProgram(p);
      gl.uniform1i(u.uCut, 0);
      if (u.uNoise) gl.uniform1i(u.uNoise, 1);
    }
    this.eye = new Float32Array(3); this.mid = new Float32Array(3); this.across = new Float32Array(3); this.down = new Float32Array(3);
    this.toScreen = new Float32Array(9);
    this.key = new Float32Array(3); this.strip = new Float32Array(3);
    this.lamp = new Float32Array([0, 0, 260, 0]);
    this.toolData = new Float32Array(16);
  }

  // Window size, and how many rows of page there are to draw.
  resize(width, height, length, ratio = this.ratio) {
    const { gl } = this;
    this.ratio = ratio;
    const over = Math.min(OVERSCAN, Math.max(0, (length - height) / 2 + 1));
    if (width !== this.width || height !== this.height || Math.abs(length - this.length) > 1) {
      this.drop();
      Object.assign(this, { width, height, length });
      // Rows are cut into tiles about one window tall, so only the part near the window needs memory.
      const rows = Math.max(1, Math.round(length / clamp(height, 560, 1000)));
      const density = (want) => 1 / Math.min(want, 4096 / width);
      this.tiles = Array.from({ length: rows }, (_, i) => {
        const top = Math.round((i * length) / rows), bottom = Math.round(((i + 1) * length) / rows);
        const texel = density(i === 0 && this.closeUp ? 1.6 : devicePixelRatio > 1 ? 1.35 : 1);
        const w = Math.ceil(width / texel), h = Math.ceil((bottom - top + 2 * MARGIN) / texel);
        return { top, bottom, w, h, texel, area: new Float32Array([0, top - MARGIN, w * texel, h * texel]), band: [i ? top : -1e6, i === rows - 1 ? 1e6 : bottom] };
      });
    }
    this.over = over;
    const w = Math.round(width * ratio), h = Math.round((height + over * 2) * ratio);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height + over * 2}px`;
    }
    this.stale = true;
  }

  drop() {
    for (const t of this.tiles) this.lower(t);
    this.tiles = [];
  }

  lower(t) {
    if (!t.texture) return;
    const { gl } = this;
    gl.deleteTexture(t.texture); gl.deleteFramebuffer(t.frame); gl.deleteRenderbuffer(t.depth);
    t.texture = null;
  }

  // Gives a tile its height map and cuts everything that has been cut there so far.
  raise(t) {
    const { gl } = this;
    t.texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.texture);
    gl.texStorage2D(gl.TEXTURE_2D, 7, gl.RGBA16F, t.w, t.h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    t.depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, t.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, t.w, t.h);
    t.frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.texture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.depth);
    this.recut(t);
  }

  recut(t) {
    const { gl } = this;
    this.startCutting(t);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const job of this.jobs) {
      if (job.done && job.bottom > t.area[1] && job.top < t.area[1] + t.area[3]) this.stamp(this.programCuts, job.first, job.done);
    }
    let n = 0;
    for (const s of this.strokes) {
      if (n === 512) { this.stampLive(n); n = 0; }
      this.live.set(s, n++ * FLOATS);
    }
    if (n) this.stampLive(n);
    t.changed = true;
  }

  startCutting(t) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
    gl.viewport(0, 0, t.w, t.h);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.useProgram(this.cutting.p);
    gl.uniform4fv(this.cutting.u.uTile, t.area);
    gl.uniform1f(this.cutting.u.uTexel, t.texel);
  }

  stamp({ vao, buffer }, first, count) {
    const { gl } = this;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, FLOATS * 4, first * FLOATS * 4);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, FLOATS * 4, first * FLOATS * 4 + 16);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }

  stampLive(count) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.liveCuts.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.live, gl.STREAM_DRAW);
    this.stamp(this.liveCuts, 0, count);
  }

  // ---------------------------------------------------------------- the program
  // jobs: [{ chains: [Float32Array of x, y], r, z, style, ready }] in cutting order.
  load(jobs) {
    const { gl } = this;
    let total = 0;
    for (const job of jobs) {
      job.first = total;
      job.count = job.chains.reduce((n, c) => n + c.length / 2 - 1, 0);
      total += job.count;
    }
    const all = (this.cuts = new Float32Array(total * FLOATS));
    let o = 0;
    for (const job of jobs) {
      let travelled = 0;
      job.top = Infinity; job.bottom = -Infinity; job.length = 0;
      job.starts = new Set();
      const style = STYLE_INDEX[job.style];
      job.chains.forEach((c, n) => {
        job.starts.add(o / FLOATS - job.first);
        // Passes never land at exactly the same height: leave a faint step between them.
        const z = job.z + (job.even ? 0 : (((n * 37) % 11) / 11 - 0.5) * Math.min(0.5, -job.z * 0.05));
        travelled += 41.3;
        for (let i = 0; i + 3 < c.length; i += 2, o += FLOATS) {
          const len = Math.hypot(c[i + 2] - c[i], c[i + 3] - c[i + 1]);
          all[o] = c[i]; all[o + 1] = c[i + 1]; all[o + 2] = c[i + 2]; all[o + 3] = c[i + 3];
          all[o + 4] = job.r; all[o + 5] = z; all[o + 6] = travelled; all[o + 7] = style;
          travelled += len;
          job.length += len;
          job.top = Math.min(job.top, c[i + 1] - job.r - 4, c[i + 3] - job.r - 4);
          job.bottom = Math.max(job.bottom, c[i + 1] + job.r + 4, c[i + 3] + job.r + 4);
        }
      });
      job.done = job.ready ? job.count : Math.round((job.part ?? 0) * job.count);
    }
    this.jobs = jobs;
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.programCuts.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
    for (const t of this.tiles) if (t.texture) this.recut(t);
    this.tracks = [];
    this.stale = true;
  }

  // Cuts the rest of these jobs at once.
  finish(jobs) {
    for (const job of jobs) {
      if (job.done < job.count) this.queue.push(job.first + job.done, job.count - job.done);
      job.done = job.count;
    }
    this.stale = true;
  }

  queue = [];

  // Sends a cutter along a list of jobs. `feed` is in pixels per second.
  start(jobs, feed, { kind = 'end', wait = 0, light = false } = {}) {
    const left = jobs.filter((j) => j.done < j.count);
    if (!left.length) return null;
    const track = { jobs: left, j: 0, feed, kind, wait, light, along: 0, hop: 0, hopLength: 0, fromX: 0, fromY: 0, enter: 0, leave: 0, x: 0, y: 0, z: 200, r: left[0].r, spin: this.random() * 6, over: false, dx: 1, dy: 0 };
    const o = (left[0].first + left[0].done) * FLOATS;
    track.x = this.cuts[o]; track.y = this.cuts[o + 1];
    this.tracks.push(track);
    return track;
  }

  // Moves every running cutter on, and collects the cuts it made.
  run(dt, boost) {
    let n = 0;
    const { cuts, live } = this;
    for (const t of this.tracks) {
      if ((t.wait -= dt) > 0) continue;
      t.spin += dt * (t.kind === 'face' ? 9 : 15);
      if (t.over) { t.leave = Math.min(1, t.leave + dt * 2.6); t.z += dt * (160 + t.leave * 900); continue; }
      if (t.enter < 1) {
        t.enter = Math.min(1, t.enter + dt * 3.4 * Math.max(1, boost * 0.6));
        const k = 1 - t.enter;
        t.z = t.jobs[t.j].z + k * k * 240;
        if (t.enter < 1) continue;
      }
      let left = t.feed * boost * dt;
      while (left > 0 && t.j < t.jobs.length) {
        const job = t.jobs[t.j];
        if (job.done >= job.count) { t.j++; t.along = 0; this.hopTo(t); continue; }
        if (t.hop > 0) {
          const step = Math.min(t.hop, left);
          t.hop -= step; left -= step;
          const o = (job.first + job.done) * FLOATS, k = 1 - t.hop / t.hopLength;
          t.x = t.fromX + (cuts[o] - t.fromX) * k; t.y = t.fromY + (cuts[o + 1] - t.fromY) * k;
          t.z = job.z + Math.sin(Math.PI * Math.min(k, 1)) * Math.min(26, 6 + t.hopLength * 0.35);
          t.r += (job.r - t.r) * k;
          continue;
        }
        const o = (job.first + job.done) * FLOATS;
        const dx = cuts[o + 2] - cuts[o], dy = cuts[o + 3] - cuts[o + 1], len = Math.hypot(dx, dy);
        const step = Math.min(len - t.along, left);
        t.along += step; left -= step;
        t.r = job.r; t.z = cuts[o + 5];
        if (len > 0.5) { t.dx = dx / len; t.dy = dy / len; }
        const k = len ? t.along / len : 1;
        t.x = cuts[o] + dx * k; t.y = cuts[o + 1] + dy * k;
        if (t.along >= len - 1e-4) {
          if (this.queue.length && this.queue.at(-2) + this.queue.at(-1) === job.first + job.done) this.queue[this.queue.length - 1]++;
          else this.queue.push(job.first + job.done, 1);
          job.done++;
          t.along = 0;
          if (job.done < job.count && job.starts.has(job.done)) this.hopTo(t);
        } else if (n < 24) {
          // The move in progress, up to where the cutter is now.
          live.set(cuts.subarray(o, o + FLOATS), n * FLOATS);
          live[n * FLOATS + 2] = t.x; live[n * FLOATS + 3] = t.y;
          n++;
        }
      }
      if (t.j >= t.jobs.length) t.over = true;
      else if (t.hop <= 0) this.throwChips(t, dt);
    }
    this.tracks = this.tracks.filter((t) => t.leave < 1);
    return n;
  }

  hopTo(t) {
    const job = t.jobs[t.j];
    if (!job || job.done >= job.count) return;
    const o = (job.first + job.done) * FLOATS;
    t.fromX = t.x; t.fromY = t.y;
    const d = Math.hypot(this.cuts[o] - t.x, this.cuts[o + 1] - t.y);
    t.hop = t.hopLength = d * 0.3 + t.feed * 0.035;
  }

  // A cut made by hand, stored so it survives when its tile is rebuilt.
  carve(x0, y0, x1, y1, r, z, travelled) {
    const s = new Float32Array([x0, y0, x1, y1, r, z, travelled, STYLE_INDEX.hand]);
    this.strokes.push(s);
    (this.fresh ??= []).push(s);
    this.stale = true;
  }

  // Paints the block again and leaves only what the program has cut.
  dye() {
    this.strokes = [];
    for (const t of this.tiles) if (t.texture) this.recut(t);
    this.stale = true;
  }

  // ---------------------------------------------------------------- chips
  throwChips(t, dt) {
    if (t.light) return;
    const big = t.kind === 'face';
    t.owed = (t.owed ?? 0) + dt * (big ? 110 : 64);
    while (t.owed > 1) {
      t.owed--;
      const c = this.chips[(this.nextChip = (this.nextChip + 1) % CHIPS)], rnd = this.random;
      const a = Math.atan2(t.dy, t.dx) + (rnd() - 0.2) * 2.4, r = t.r * (0.7 + rnd() * 0.4), v = (big ? 460 : 260) * (0.4 + rnd());
      c.x = t.x + Math.cos(a) * r; c.y = t.y + Math.sin(a) * r; c.z = 2 + rnd() * 6;
      c.vx = Math.cos(a - 1.1) * v; c.vy = Math.sin(a - 1.1) * v; c.vz = (big ? 330 : 240) * (0.5 + rnd());
      c.size = (big ? 11 : clamp(t.r * 0.9, 5, 15)) * (0.55 + rnd() * 0.75);
      const tilt = rnd() * 6.28, up = rnd() * 2 - 1, flat = Math.sqrt(1 - up * up);
      c.ax = Math.cos(tilt) * flat; c.ay = Math.sin(tilt) * flat; c.az = up;
      c.angle = rnd() * 6; c.spin = (rnd() - 0.5) * 34; c.life = 1.4 + rnd() * 2.2;
    }
  }

  moveChips(dt) {
    let n = 0;
    const d = this.chipData;
    for (const c of this.chips) {
      if (c.life <= 0) continue;
      c.life -= dt;
      c.vz -= 900 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.angle += c.spin * dt;
      const rest = c.size * 0.4;
      if (c.z < rest) { c.z = rest; c.vz = Math.abs(c.vz) > 60 ? -c.vz * 0.34 : 0; c.vx *= 0.55; c.vy *= 0.55; c.spin *= 0.5; }
      const k = Math.sin(c.angle / 2), o = n * 8;
      d[o] = c.x; d[o + 1] = c.y; d[o + 2] = c.z; d[o + 3] = c.size * Math.min(1, c.life * 3);
      d[o + 4] = c.ax * k; d[o + 5] = c.ay * k; d[o + 6] = c.az * k; d[o + 7] = Math.cos(c.angle / 2);
      n++;
    }
    return n;
  }

  // ---------------------------------------------------------------- camera
  // rise 1 looks straight down so page pixels are screen pixels; less than 1 comes down towards `close`.
  aim(scroll, sway, close) {
    const { eye, mid, across, down, width, height } = this;
    const cx = width / 2, cy = scroll + height / 2, far = Math.max(height * 1.25, 760);
    if (!close || close.rise >= 1) {
      eye.set([cx + sway[0], cy + sway[1], far]); mid.set([-sway[0], -sway[1], -far]); across.set([1, 0, 0]); down.set([0, 1, 0]);
      this.flat = true;
    } else {
      const k = close.rise, mix = (a, b) => a + (b - a) * k;
      const elevation = mix(close.elevation, Math.PI / 2), azimuth = mix(close.azimuth, 0), roll = mix(close.roll, 0);
      const distance = Math.exp(mix(Math.log(close.distance), Math.log(far)));
      const tx = mix(close.x, cx), ty = mix(close.y, cy);
      const ce = Math.cos(elevation), se = Math.sin(elevation), ca = Math.cos(azimuth), sa = Math.sin(azimuth);
      const back = [sa * ce, ca * ce, se], right = [ca, -sa, 0], fwd = back.map((v) => -v);
      const below = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
      const cr = Math.cos(roll), sr = Math.sin(roll);
      eye.set([tx + back[0] * distance, ty + back[1] * distance, back[2] * distance]);
      mid.set(fwd.map((v) => v * far));
      across.set(right.map((v, i) => v * cr + below[i] * sr));
      down.set(below.map((v, i) => v * cr - right[i] * sr));
      this.flat = false;
    }
    // Inverse of the matrix whose columns are across, down and mid.
    const [a, b, c] = across, [d, e, f] = down, [g, h, i] = mid;
    const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = 1 / (a * A + b * B + c * C);
    this.toScreen.set([A * det, (h * c - b * i) * det, (b * f - e * c) * det, B * det, (a * i - g * c) * det, (d * c - a * f) * det, C * det, (g * b - a * h) * det, (a * e - d * b) * det]);
    this.key.set([cx - width * 0.92, cy - height * 1.12, far * 0.84]);
    this.strip.set([cx + width * 0.72, cy + height * 0.1, far * 0.62]);
  }

  // ---------------------------------------------------------------- one frame
  // Returns false once there is nothing left moving.
  draw(dt, { scroll, sway = [0, 0], close = null, boost = 1, wipe = null, hand = null, force = false }) {
    const { gl } = this;
    this.time += dt;
    const cutsLive = this.run(dt, boost);
    const chips = this.moveChips(dt);
    const busy = this.tracks.length > 0 || chips > 0 || this.queue.length > 0 || !!this.fresh?.length;
    if (!busy && !force && !this.stale) return false;
    this.stale = false;

    // Height maps for the rows near the window.
    const from = scroll - this.over, to = scroll + this.height + this.over;
    let raised = false;
    for (const t of this.tiles) {
      const seen = t.bottom > from && t.top < to, near = t.bottom > from - this.height * 0.6 && t.top < to + this.height * 0.6;
      if (t.texture ? !near && (t.bottom < from - this.height || t.top > to + this.height) : false) this.lower(t);
      else if (!t.texture && (seen || (near && !raised))) { this.raise(t); raised = true; }
      if (near && !t.texture) this.stale = true;
    }

    // Cut.
    const fresh = this.fresh ?? [];
    if (this.queue.length || cutsLive || fresh.length) {
      let n = cutsLive;
      for (const s of fresh) if (n < 512) this.live.set(s, n++ * FLOATS);
      if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.liveCuts.buffer); gl.bufferData(gl.ARRAY_BUFFER, this.live, gl.STREAM_DRAW); }
      for (const t of this.tiles) {
        if (!t.texture) continue;
        this.startCutting(t);
        gl.depthMask(true);
        for (let i = 0; i < this.queue.length; i += 2) this.stamp(this.programCuts, this.queue[i], this.queue[i + 1]);
        if (n) this.stamp(this.liveCuts, 0, n);
        t.changed = true;
      }
      this.queue.length = 0;
      this.fresh = null;
    }
    gl.activeTexture(gl.TEXTURE0);
    for (const t of this.tiles) if (t.texture && t.changed) { gl.bindTexture(gl.TEXTURE_2D, t.texture); gl.generateMipmap(gl.TEXTURE_2D); t.changed = false; }

    // Look.
    this.aim(scroll, sway, close);
    const { width, height, over, ratio, canvas } = this, half = [width / 2, height / 2 + over];
    const shown = this.tracks.filter((t) => t.wait <= 0).map((t) => ({ kind: t.kind, x: t.x, y: t.y, z: t.z, r: t.r, spin: t.spin, fade: Math.min(1, t.enter * 2.2) * (1 - t.leave) }));
    if (hand) shown.push(hand);
    this.toolData.fill(0);
    shown.slice(0, 4).forEach((t, i) => this.toolData.set([t.x, t.y, t.z + (1 - t.fade) * 260, t.r], i * 4));

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const { p, u } = this.metal;
    gl.useProgram(p);
    this.lights(u);
    gl.uniform3fv(u.uMid, this.mid); gl.uniform3fv(u.uAcross, this.across); gl.uniform3fv(u.uDown, this.down);
    gl.uniform3f(u.uScreen, -half[0], half[1], 1 / ratio);
    gl.uniform4fv(u.uTool, this.toolData);
    gl.uniform1i(u.uTools, Math.min(shown.length, 4));
    gl.uniform1f(u.uClear, this.clear ? 1 : 0);
    gl.uniform2fv(u.uCalm, this.calm);
    gl.uniform4f(u.uWipe, wipe ?? 0, 0.31, height, wipe === null ? 0 : 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(this.quad);
    gl.enable(gl.SCISSOR_TEST);
    for (const t of this.tiles) {
      if (!t.texture) continue;
      if (this.flat) {
        const a = Math.max(t.band[0] - from, 0), b = Math.min(t.band[1] - from, height + over * 2);
        if (b <= a) continue;
        const y0 = Math.round(canvas.height - b * ratio) - 1, y1 = Math.round(canvas.height - a * ratio) + 1;
        gl.scissor(0, y0, canvas.width, y1 - y0);
      } else gl.scissor(0, 0, canvas.width, canvas.height);
      gl.bindTexture(gl.TEXTURE_2D, t.texture);
      gl.uniform4fv(u.uTile, t.area);
      gl.uniform1f(u.uTexel, t.texel);
      gl.uniform2fv(u.uBand, t.band);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.SCISSOR_TEST);

    // Tools and chips stand on top.
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (chips) {
      const { p, u } = this.swarf;
      gl.useProgram(p);
      this.lights(u);
      gl.uniformMatrix3fv(u.uToScreen, false, this.toScreen);
      gl.uniform2f(u.uHalf, half[0], half[1]);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.chipBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.chipData, 0, chips * 8);
      gl.bindVertexArray(this.meshes.chip.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.meshes.chip.count, gl.UNSIGNED_SHORT, 0, chips);
    }
    for (const t of shown) this.drawTool(t, half);
    gl.bindVertexArray(null);
    return true;
  }

  lights(u) {
    const { gl } = this;
    gl.uniform3fv(u.uEye, this.eye);
    gl.uniform3fv(u.uKey, this.key);
    gl.uniform3fv(u.uStrip, this.strip);
    gl.uniform4fv(u.uLamp, this.lamp);
  }

  drawTool(t, half) {
    const { gl, scale } = this, { p, u } = this.tooling;
    const tile = this.tiles.find((x) => x.texture && t.y < x.band[1]) ?? this.tiles[0];
    gl.useProgram(p);
    this.lights(u);
    gl.bindTexture(gl.TEXTURE_2D, tile.texture);
    gl.uniform4fv(u.uTile, tile.area);
    gl.uniformMatrix3fv(u.uToScreen, false, this.toScreen);
    gl.uniform2f(u.uHalf, half[0], half[1]);
    gl.uniform2f(u.uLean, LEAN[0] * (this.leanScale ?? 1), LEAN[1] * (this.leanScale ?? 1));
    gl.uniform1f(u.uFade, t.fade);
    gl.uniform4f(u.uAt, t.x, t.y, t.z, t.spin);
    const part = ({ vao, count }, size, length, start) => {
      gl.uniform3f(u.uSize, size, length, start);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    };
    if (t.kind === 'face') return part(this.meshes.face, t.r, t.r, 0);
    const reach = clamp(t.r * 5, 44 * scale, 96 * scale);
    part(this.meshes.cutter, t.r, (reach + 10) / 7, 0);
    part(this.meshes.holder, scale, scale, reach);
  }
}
