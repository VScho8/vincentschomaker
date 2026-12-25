// The air: a small 2D incompressible flow solver that runs on the graphics card.
//
// The grid covers the window. Positions and speeds are in CSS pixels, with y pointing
// down like the page, so grid row 0 is the top of the window. Each step carries the
// flow along itself, adds wind, hand and gusts, stops it at solid bodies, then removes
// the divergence so that air pushed away from one place has to go around another.
//
// Texture channels: xy speed in px/s, z how much the visitor has just stirred the air.

import { Program, Swap, floatTarget, FULLSCREEN } from './gl.js';

const HEAD = `#version 300 es
precision highp float;
uniform vec2 u_cells, u_size;
out vec4 o;
#define UV (gl_FragCoord.xy / u_cells)
`;

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}`;

export const MAX_BODIES = 14;

// Solid bodies (blocks of text) in x; bodies made of yarn, which only slow the air, in y.
const BODIES = `${HEAD}
uniform vec4 u_body[${MAX_BODIES}];
uniform float u_porous[${MAX_BODIES}];
uniform int u_count;
uniform sampler2D u_letters;
uniform vec4 u_lettersAt;
void main() {
  vec2 p = UV * u_size;
  float soft = u_size.x / u_cells.x, m = 0., yarn = 0.;
  for (int i = 0; i < ${MAX_BODIES}; i++) {
    if (i >= u_count) break;
    vec2 d = abs(p - u_body[i].xy) - u_body[i].zw;
    float s = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
    s = 1. - smoothstep(-soft, soft, s);
    if (u_porous[i] > 0.) yarn = max(yarn, s * u_porous[i]); else m = max(m, s);
  }
  vec2 q = (p - u_lettersAt.xy) / max(u_lettersAt.zw, 1.);
  float letters = u_lettersAt.z > 0. && all(greaterThan(q, vec2(0))) && all(lessThan(q, vec2(1))) ? textureLod(u_letters, q, 2.).r : 0.;
  o = vec4(m, max(letters, yarn), 0, 1);
}`;

const MOVE = `${HEAD}${NOISE}
uniform sampler2D u_flow, u_bodies;
uniform float u_dt, u_shift, u_drift, u_gusty;
uniform vec2 u_wind;
uniform vec4 u_path;   // where the hand went this frame, from xy to zw
uniform vec4 u_hand;   // its speed xy, reach, grip
uniform vec4 u_ring;   // a pressed gust: centre xy, radius, strength
uniform vec4 u_whirl;  // a whirl around a hovered link: centre xy, radius, strength
void main() {
  vec2 p = UV * u_size, page = vec2(0, u_shift);
  vec2 v = texture(u_flow, UV + page / u_size).xy;
  vec4 s = texture(u_flow, (p + page - v * u_dt) / u_size);

  // Wind: gusts are a slow noise pattern that travels downwind.
  vec2 g = vec2((p.x - u_drift) / 520., p.y / 330.);
  float gust = noise(g) * .65 + noise(g * 2.7 + 9.) * .35;
  float veer = (noise(g * .8 + 40.) - .5) * 1.1 * u_gusty;
  vec2 w = u_wind * (1. + (gust * 2. - 1.) * 1.25 * u_gusty);
  w = vec2(w.x * cos(veer) - w.y * sin(veer), w.x * sin(veer) + w.y * cos(veer));
  float upwind = u_wind.x >= 0. ? p.x : u_size.x - p.x;
  s.xy = mix(w, s.xy, exp(-mix(16., .75, smoothstep(0., 80., upwind)) * u_dt));

  // The hand drags the air it passes through.
  vec2 a = p - u_path.xy, b = u_path.zw - u_path.xy;
  float d = length(a - b * clamp(dot(a, b) / max(dot(b, b), 1e-3), 0., 1.));
  float near = exp(-d * d / (u_hand.z * u_hand.z));
  s.xy = mix(s.xy, u_hand.xy, near * u_hand.w);
  s.z = max(s.z * exp(-1.5 * u_dt), near * smoothstep(60., 700., length(u_hand.xy)) * step(.001, u_hand.w));

  // A press sends out a ring of air.
  vec2 r = p - u_ring.xy; float l = max(length(r), 1.);
  float ring = exp(-pow((l - u_ring.z) / 52., 2.)) * u_ring.w;
  s.xy += r / l * ring * 2600. * u_dt * 6.;
  s.z = max(s.z, min(ring * 1.4, 1.));

  // A whirl.
  r = p - u_whirl.xy; r.x *= .42; l = max(length(r), 1.);
  s.xy += vec2(-r.y * 2.2, r.x) / l * exp(-pow(l / u_whirl.z, 2.)) * u_whirl.w * u_dt;

  vec4 body = texture(u_bodies, UV);
  s.xy *= (1. - body.x) * exp(-body.y * 2.2 * u_dt);
  o = vec4(clamp(s.xy, -4000., 4000.), clamp(s.z, 0., 1.), 1);
}`;

const CURL = `${HEAD}
uniform sampler2D u_flow;
void main() {
  vec2 e = 1. / u_cells;
  float c = texture(u_flow, UV + vec2(e.x, 0)).y - texture(u_flow, UV - vec2(e.x, 0)).y - texture(u_flow, UV + vec2(0, e.y)).x + texture(u_flow, UV - vec2(0, e.y)).x;
  o = vec4(c * .5, 0, 0, 1);
}`;

// Puts back the small eddies that the coarse grid smears out.
const CONFINE = `${HEAD}
uniform sampler2D u_flow, u_curl;
uniform float u_dt, u_strength;
void main() {
  vec2 e = 1. / u_cells;
  float c = texture(u_curl, UV).x;
  vec2 n = vec2(abs(texture(u_curl, UV + vec2(e.x, 0)).x) - abs(texture(u_curl, UV - vec2(e.x, 0)).x),
                abs(texture(u_curl, UV + vec2(0, e.y)).x) - abs(texture(u_curl, UV - vec2(0, e.y)).x));
  n /= length(n) + 1e-3;
  vec4 s = texture(u_flow, UV);
  s.xy += vec2(n.y, -n.x) * c * u_strength * u_dt;
  o = s;
}`;

const DIVERGENCE = `${HEAD}
uniform sampler2D u_flow, u_bodies;
vec2 at(vec2 uv) { return texture(u_flow, uv).xy * (1. - texture(u_bodies, uv).x); }
void main() {
  vec2 e = 1. / u_cells;
  o = vec4(.5 * (at(UV + vec2(e.x, 0)).x - at(UV - vec2(e.x, 0)).x + at(UV + vec2(0, e.y)).y - at(UV - vec2(0, e.y)).y), 0, 0, 1);
}`;

const PRESSURE = `${HEAD}
uniform sampler2D u_pressure, u_divergence, u_bodies;
void main() {
  vec2 e = 1. / u_cells;
  float c = texture(u_pressure, UV).x;
  // A solid neighbour has the pressure of this cell: nothing pushes through a wall.
  #define SIDE(d) mix(texture(u_pressure, UV + d).x, c, texture(u_bodies, UV + d).x)
  float sum = SIDE(vec2(e.x, 0)) + SIDE(vec2(-e.x, 0)) + SIDE(vec2(0, e.y)) + SIDE(vec2(0, -e.y));
  o = vec4((sum - texture(u_divergence, UV).x) * .25, 0, 0, 1);
}`;

const PROJECT = `${HEAD}
uniform sampler2D u_flow, u_pressure, u_bodies;
void main() {
  vec2 e = 1. / u_cells;
  float c = texture(u_pressure, UV).x;
  #define SIDE(d) mix(texture(u_pressure, UV + d).x, c, texture(u_bodies, UV + d).x)
  vec4 s = texture(u_flow, UV);
  s.xy -= .5 * vec2(SIDE(vec2(e.x, 0)) - SIDE(vec2(-e.x, 0)), SIDE(vec2(0, e.y)) - SIDE(vec2(0, -e.y)));
  s.xy *= 1. - texture(u_bodies, UV).x;
  o = s;
}`;

// Yarn has weight: it follows this slower copy of the flow.
const FOLLOW = `${HEAD}
uniform sampler2D u_flow, u_yarn;
uniform float u_dt, u_shift;
void main() {
  vec4 now = texture(u_flow, UV), was = texture(u_yarn, UV + vec2(0, u_shift) / u_size);
  o = vec4(mix(was.xy, now.xy, 1. - exp(-9. * u_dt)), mix(was.z, now.z, 1. - exp(-(now.z > was.z ? 16. : 5.) * u_dt)), 1);
}`;

export class Air {
  constructor(gl, cells = 24000) {
    Object.assign(this, { gl, target: cells, bodies: new Float32Array(MAX_BODIES * 4), porous: new Float32Array(MAX_BODIES), count: 0 });
    for (const [k, src] of Object.entries({ BODIES, MOVE, CURL, CONFINE, DIVERGENCE, PRESSURE, PROJECT, FOLLOW })) this[k] = new Program(gl, FULLSCREEN, src);
    this.blank = floatTarget(gl, 1, 1);
  }

  resize(w, h) {
    const { gl } = this, cell = Math.sqrt((w * h) / this.target);
    const nx = Math.ceil(w / cell), ny = Math.ceil(h / cell);
    if (this.nx === nx && this.ny === ny) return;
    for (const t of [this.flow, this.pressure, this.yarn, this.mask, this.curl, this.div]) t?.free();
    Object.assign(this, { nx, ny, w: nx * cell, h: ny * cell });
    this.flow = new Swap(gl, nx, ny);
    this.pressure = new Swap(gl, nx, ny);
    this.yarn = new Swap(gl, nx, ny);
    this.mask = floatTarget(gl, nx, ny);
    this.curl = floatTarget(gl, nx, ny);
    this.div = floatTarget(gl, nx, ny);
  }

  // Adds a body for this frame, in window pixels. Porous ones only slow the air down.
  body(x, y, w, h, porous = 0) {
    if (this.count === MAX_BODIES) return;
    this.bodies.set([x + w / 2, y + h / 2, w / 2, h / 2], this.count * 4);
    this.porous[this.count++] = porous;
  }

  // Sets the whole field to one even wind, with no simulation. Used when motion is reduced.
  still(x, y) {
    const { gl } = this;
    for (const t of [this.flow, this.yarn]) for (const s of [t.a, t.b]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.frame);
      gl.clearColor(x, y, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }

  pass(program, frame) {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, frame);
    return program.use().v2('u_cells', this.nx, this.ny).v2('u_size', this.w, this.h);
  }

  step(dt, s) {
    const { gl } = this, go = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, this.nx, this.ny);
    gl.bindVertexArray(null);

    const at = s.lettersAt;
    this.pass(this.BODIES, this.mask.frame).v4s('u_body', this.bodies).fs('u_porous', this.porous).i('u_count', this.count)
      .tex('u_letters', s.letters ?? this.blank.texture, 0).v4('u_lettersAt', at.x, at.y, s.letters ? at.w : 0, at.h);
    go();

    const { hand, ring, whirl } = s;
    this.pass(this.MOVE, this.flow.write).tex('u_flow', this.flow.read, 0).tex('u_bodies', this.mask.texture, 1)
      .f('u_dt', dt).f('u_shift', s.shift).f('u_drift', s.drift).f('u_gusty', s.gusty).v2('u_wind', s.windX, s.windY)
      .v4('u_path', hand.x0, hand.y0, hand.x, hand.y).v4('u_hand', hand.vx, hand.vy, hand.reach, hand.grip)
      .v4('u_ring', ring.x, ring.y, ring.r, ring.k).v4('u_whirl', whirl.x, whirl.y, whirl.r, whirl.k);
    go(); this.flow.flip();

    this.pass(this.CURL, this.curl.frame).tex('u_flow', this.flow.read, 0); go();
    this.pass(this.CONFINE, this.flow.write).tex('u_flow', this.flow.read, 0).tex('u_curl', this.curl.texture, 1).f('u_dt', dt).f('u_strength', 9);
    go(); this.flow.flip();

    this.pass(this.DIVERGENCE, this.div.frame).tex('u_flow', this.flow.read, 0).tex('u_bodies', this.mask.texture, 1); go();
    for (let i = 0; i < 18; i++) {
      this.pass(this.PRESSURE, this.pressure.write).tex('u_pressure', this.pressure.read, 0).tex('u_divergence', this.div.texture, 1).tex('u_bodies', this.mask.texture, 2);
      go(); this.pressure.flip();
    }
    this.pass(this.PROJECT, this.flow.write).tex('u_flow', this.flow.read, 0).tex('u_pressure', this.pressure.read, 1).tex('u_bodies', this.mask.texture, 2);
    go(); this.flow.flip();

    this.pass(this.FOLLOW, this.yarn.write).tex('u_flow', this.flow.read, 0).tex('u_yarn', this.yarn.read, 1).f('u_dt', dt).f('u_shift', s.shift);
    go(); this.yarn.flip();
  }
}
