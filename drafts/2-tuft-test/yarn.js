// The yarn: every tuft is a bent ribbon, drawn as one instance of the same strip.
//
// A tuft only knows its root and four random numbers. The vertex shader walks from the
// root through the airflow in SEGMENTS short steps. In strong air each step follows the
// stream; in calm air it falls back to the tuft's own droop and curl. The fragment
// shader then paints a round, two-ply strand with loose fibres along the edge.

import { Program, FULLSCREEN } from './gl.js';

const SEGMENTS = 7;
export const STRIP = (SEGMENTS + 1) * 2;
export const MAX_CLEAR = 3;
const NOWHERE = new Float32Array(MAX_CLEAR * 4).fill(-9999);

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}`;

// How settled a photo is at one spot: 0 is loose yarn, 1 is the sharp picture. The change
// runs across the picture with the wind, and stirred air loosens it again.
const SETTLE = `
float settle(vec2 q, float n, float amount, float stir) {
  float turn = q.x * .6 + noise(q * vec2(6., 4.5) + 3.) * .32 + n * .08;
  float r = clamp((amount * 1.55 - turn) / .55, 0., 1.);
  return r * r * (3. - 2. * r) * (1. - smoothstep(.06, .5, stir));
}`;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_root;
layout(location = 1) in vec4 a_rnd;
uniform vec2 u_view, u_airSize, u_page, u_back;
uniform sampler2D u_air;
uniform float u_time, u_len, u_half, u_shag, u_blow, u_front, u_still;
uniform vec4 u_clear[${MAX_CLEAR}];
out float v_s, v_x;
flat out float v_len, v_half;
flat out vec4 v_rnd;
out vec2 v_dir;
out vec3 v_state; // how hard the air holds the strand, its height, how much it was just stirred
#ifdef PHOTO
uniform sampler2D u_photo;
uniform vec4 u_box, u_crop;
uniform float u_settled, u_lod;
flat out vec3 v_col;
out vec2 v_q;
flat out float v_r;
${NOISE}${SETTLE}
#endif
#ifdef SHADOW
const float PAD = 3.;
#else
const float PAD = 1.;
#endif

vec2 turn(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }

void main() {
  int k = gl_VertexID >> 1;
  float side = (gl_VertexID & 1) == 0 ? -1. : 1., t = float(k) / float(${SEGMENTS});
  vec2 root = a_root + u_page, p = root;

  // The sparse field keeps off the fixed controls.
  float grow = 1.;
#ifndef PHOTO
  for (int i = 0; i < ${MAX_CLEAR}; i++) {
    vec2 d = abs(root + vec2(6, 0) - u_clear[i].xy) - u_clear[i].zw;
    grow *= smoothstep(4., 26., length(max(d, 0.)) + min(max(d.x, d.y), 0.));
  }
#endif

  // When a sheet is blown away, every tuft tears off in its own time.
  float fly = 0.;
  if (u_blow != 0.) {
    float ahead = u_blow > 0. ? root.x / u_view.x : 1. - root.x / u_view.x;
    fly = clamp(abs(u_blow) * 1.75 - (a_rnd.z * .45 + clamp(ahead, 0., 1.) * .3), 0., 1.);
    p.x += sign(u_blow) * fly * fly * u_view.x * 1.35;
    p.y += ((a_rnd.y - .5) * 360. + sin(fly * 6. + a_rnd.x * 6.3) * 60.) * fly * fly;
  }

  // Before the first gust arrives everything is combed flat.
  float awake = smoothstep(0., 190., u_front - root.x);
  float len = u_len * (.42 + .84 * a_rnd.x) * grow * mix(.6, 1., awake);
  float half_ = u_half * (.86 + .28 * a_rnd.w) * mix(.4, 1., grow);
  p -= u_back * awake;
  float stir = texture(u_air, root / u_airSize).z;
  len *= 1. + .3 * stir;

#ifdef PHOTO
  vec2 q = (a_root - u_box.xy) / u_box.zw;
  float r = settle(q, a_rnd.x, u_settled, stir) * (1. - fly);
  v_r = r;
  v_col = textureLod(u_photo, u_crop.xy + q * u_crop.zw, u_lod).rgb;
  len *= 1. + .3 * r; half_ *= 1. + .8 * r;
#endif

  vec2 dir = vec2(1, 0);
  float hold = 1., stretch = len / float(${SEGMENTS});
  int last = min(k, ${SEGMENTS - 1});
  for (int i = 0; i <= last; i++) {
    float a = (float(i) + .5) / float(${SEGMENTS});
    vec2 v = texture(u_air, p / u_airSize).xy;
    float s = length(v);
    hold = mix(1., s / (s + 85.), awake);
    vec2 stream = mix(vec2(1, 0), s > 1. ? v / s : vec2(1, 0), awake);
    // A wave runs down the strand; hard wind pulls it straight.
    float wave = sin(u_time * (4.5 + s * .02) + a_rnd.z * 6.283 - a * 4.4) * hold * (1. - .66 * hold) * 1.5 * a * u_still;
    stream = turn(stream, (wave + (a_rnd.y - .5) * .55) * awake);
    // At rest: droop, a curl, and a kink where the strand was once folded.
    float kink = (a_rnd.w > .55 ? 1.5 : -.9) * smoothstep(.45, .6, a) * (a_rnd.w - .2);
    float rest = 1.15 + (a_rnd.y - .5) * mix(2.4, 5.6, u_shag) + (a_rnd.z - .5) * 3.2 * a + kink;
    dir = normalize(vec2(cos(rest), sin(rest)) * (1. - hold) * .9 + stream * hold * 1.7 + vec2(1e-4, 0));
#ifdef PHOTO
    dir = normalize(mix(dir, vec2(1, 0), r * r));
#endif
    if (i < k) p += dir * stretch;
  }

  float height = len * ((1. - hold) * .62 + .1 + stir * .35 + fly * .8) * sin(min(t * 2.3, 2.6));
#ifdef PHOTO
  height *= 1. - r;
#endif
#ifdef SHADOW
  p += vec2(.5, .8) * height + vec2(1.2, 1.9) * min(half_, 3.) * .5;
#endif
  float wide = half_ * mix(.72, 1., smoothstep(0., .22, t)) * (1. + .16 * smoothstep(.82, 1., t));
  p += vec2(-dir.y, dir.x) * side * (wide + PAD);
  float end = k == 0 ? -PAD : k == ${SEGMENTS} ? PAD : 0.;
  p += dir * end;

  v_s = t * len + end; v_x = side * (wide + PAD);
  v_len = len; v_half = half_; v_rnd = a_rnd; v_dir = dir; v_state = vec3(hold, height / max(len, 1.), stir);
#ifdef PHOTO
  v_q = (p - u_page - u_box.xy) / u_box.zw;
#endif
  bool away = grow < .02 || root.y < -70. || root.y > u_view.y + 70.;
  gl_Position = away ? vec4(2, 2, 2, 1) : vec4(p / u_view * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`;

const STRAND = `#version 300 es
precision highp float;
in float v_s, v_x;
flat in float v_len, v_half;
flat in vec4 v_rnd;
in vec2 v_dir;
in vec3 v_state;
uniform float u_dpr;
uniform vec3 u_deep, u_base, u_light;
#ifdef PHOTO
uniform sampler2D u_photo;
uniform vec4 u_crop;
flat in vec3 v_col;
in vec2 v_q;
flat in float v_r;
#endif
out vec4 o;

float speck(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  // Distance to the edge of a strand with blunt, cut ends.
  float past = max(v_half * .7 - v_s, v_s - (v_len - v_half * .5));
  float d = past > 0. ? length(vec2(past, v_x)) - v_half : abs(v_x) - v_half;
  d += (speck(vec2(v_s * 1.1, v_x * 1.7 + v_rnd.x * 91.)) - .5) * min(v_half * .42, 1.3);
  float alpha = clamp(.5 - d * u_dpr, 0., 1.);
  if (alpha <= 0.) discard;

  // A round strand lit from the upper left.
  float x = clamp(v_x / v_half, -1., 1.), up = sqrt(1. - x * x * .96);
  vec3 n = normalize(vec3(vec2(-v_dir.y, v_dir.x) * x, up));
  float lit = max(dot(n, normalize(vec3(-.42, -.66, .62))), 0.);

  // Two plies wound around each other: a dark groove runs diagonally along the strand.
  float ply = abs(fract(v_s / (v_half * 2.1) + x * .42 + v_rnd.y) - .5) * 2.;
  float groove = mix(1., mix(.62, 1.08, smoothstep(.05, .6, ply)), smoothstep(1., 2.1, v_half * u_dpr));
  float tone = (.5 + .62 * lit) * groove;
  // Yarn shines across its fibres, so a change of wind runs over it as a band of light.
  float along = dot(v_dir, vec2(-.55, -.83));
  tone *= .78 + .52 * (1. - along * along);
  tone *= mix(.58, 1.06, smoothstep(0., .62, v_s / v_len)) * (.92 + .16 * v_rnd.w) * (.94 + .3 * v_state.y + .3 * v_state.z);

#ifdef PHOTO
  vec3 pic = texture(u_photo, u_crop.xy + clamp(v_q, 0., 1.) * u_crop.zw).rgb;
  vec3 yarn = v_col * (.42 + .72 * tone) + .05 * tone;
  vec3 c = mix(yarn, pic, smoothstep(.25, .92, v_r));
  alpha *= 1. - smoothstep(.9, 1., v_r);
#else
  vec3 c = tone < .82 ? mix(u_deep, u_base, smoothstep(.34, .82, tone)) : mix(u_base, u_light, smoothstep(.82, 1.32, tone));
#endif
  o = vec4(c * alpha, alpha);
}`;

const SHADE = `#version 300 es
precision mediump float;
in float v_s, v_x;
flat in float v_len, v_half;
in vec3 v_state;
uniform float u_dark;
#ifdef PHOTO
flat in float v_r;
#endif
out vec4 o;
void main() {
  float wide = v_half + 2.2 * v_state.y;
  float a = exp(-v_x * v_x / (wide * wide) * 1.5) * smoothstep(-3., 2., v_s) * smoothstep(v_len + 3., v_len - 2., v_s);
  a *= u_dark * (1. - .55 * v_state.y);
#ifdef PHOTO
  a *= 1. - v_r;
#endif
#ifdef PHOTO
  o = vec4(vec3(.02) * a, a);
#else
  o = vec4(vec3(.2, .07, .15) * a, a);
#endif
}`;

// White lacquer: a gently curved panel that reflects two long soft lights.
const SURFACE = `#version 300 es
precision highp float;
uniform vec2 u_view;
uniform float u_dpr, u_scroll;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 q = vec2(gl_FragCoord.x, u_view.y * u_dpr - gl_FragCoord.y) / u_dpr / u_view;
  float bend = q.y + .06 * sin(q.x * 2.2 + .4) + .02 * sin(q.x * 5. + u_scroll * .0011) + .06 * sin(u_scroll * .0007);
  float light = exp(-pow((bend - .24) / .2, 2.)) + .85 * exp(-pow((bend - .86) / .1, 2.));
  vec3 c = mix(vec3(.898, .906, .921), vec3(1.), clamp(light, 0., 1.));
  c -= vec3(.05, .046, .04) * smoothstep(.42, 1.1, length((q - .5) * vec2(1.15, 1.)));
  o = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1);
}`;

const QUAD = `#version 300 es
precision highp float;
uniform vec2 u_view;
uniform vec4 u_at; // left, top, width, height in window px
out vec2 v_q;
void main() {
  v_q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4((u_at.xy + v_q * u_at.zw) / u_view * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`;

// What lies under the yarn: the cloth it is tufted into, and the photo once it has settled.
const PHOTO = `#version 300 es
precision highp float;
in vec2 v_q;
uniform sampler2D u_photo, u_air;
uniform vec4 u_at, u_crop;
uniform vec2 u_airSize;
uniform float u_settled, u_lod, u_gone;
${NOISE}${SETTLE}
out vec4 o;
void main() {
  vec2 uv = u_crop.xy + v_q * u_crop.zw;
  float stir = texture(u_air, (u_at.xy + v_q * u_at.zw) / u_airSize).z;
  float a = smoothstep(.4, .92, settle(v_q, .5, u_settled, stir));
  vec2 edge = min(v_q, 1. - v_q) * u_at.zw;
  float cloth = .9 * smoothstep(0., 7., min(edge.x, edge.y)) * (1. - a);
  vec3 under = textureLod(u_photo, uv, u_lod + 1.5).rgb * .8;
  float alpha = max(a, cloth) * (1. - u_gone);
  o = vec4(mix(under, texture(u_photo, uv).rgb, a) * alpha, alpha);
}`;

// Under the name: a soft shadow on the lacquer, then the dark cloth the letters are tufted into.
const BACKING = `#version 300 es
precision highp float;
in vec2 v_q;
uniform sampler2D u_shape;
uniform vec4 u_at;
uniform vec3 u_deep;
uniform float u_gone;
out vec4 o;
float shape(vec2 off, float lod) { return textureLod(u_shape, v_q - off / u_at.zw, lod).r; }
void main() {
  float cloth = smoothstep(.5, 1., shape(vec2(0), 1.6));
  float shade = shape(vec2(5, 9), 2.6) * .26 + shape(vec2(13, 24), 4.6) * .3;
  float under = shade * (1. - cloth);
  o = vec4(u_deep * cloth + vec3(.2, .06, .15) * under, cloth + under) * (1. - u_gone);
}`;

export class Yarn {
  constructor(gl) {
    this.gl = gl;
    const kind = (src, ...defs) => src.replace('#version 300 es', `#version 300 es\n${defs.map((d) => `#define ${d}`).join('\n')}`);
    this.strand = new Program(gl, VERTEX, STRAND);
    this.strandShade = new Program(gl, kind(VERTEX, 'SHADOW'), SHADE);
    this.photo = new Program(gl, kind(VERTEX, 'PHOTO'), kind(STRAND, 'PHOTO'));
    this.photoShade = new Program(gl, kind(VERTEX, 'PHOTO', 'SHADOW'), kind(SHADE, 'PHOTO'));
    this.surface = new Program(gl, FULLSCREEN, SURFACE);
    this.picture = new Program(gl, QUAD, PHOTO);
    this.backing = new Program(gl, QUAD, BACKING);
    this.none = gl.createVertexArray();
  }

  // scene: what every draw shares this frame (window, scroll, air, time, blow, clear zones).
  drawSurface(scene) {
    const { gl } = this;
    gl.bindVertexArray(this.none);
    gl.disable(gl.BLEND);
    this.surface.use().v2('u_view', scene.w, scene.h).f('u_dpr', scene.dpr).f('u_scroll', scene.scroll);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  common(program, scene, look) {
    return program.use()
      .v2('u_view', scene.w, scene.h).v2('u_airSize', scene.air.w, scene.air.h).v2('u_page', 0, -scene.scroll)
      .v2('u_back', scene.backX * look.back, scene.backY * look.back).tex('u_air', scene.air.yarn.read, 0)
      .f('u_time', scene.time).f('u_len', look.len).f('u_half', look.half).f('u_shag', look.shag).f('u_blow', scene.blow)
      .f('u_front', scene.front).f('u_still', scene.still).f('u_dpr', scene.dpr).v4s('u_clear', look.dense ? NOWHERE : scene.clear);
  }

  colours(program, look) {
    const { gl } = this;
    gl.uniform3fv(program.at.u_deep, look.deep);
    gl.uniform3fv(program.at.u_base, look.base);
    gl.uniform3fv(program.at.u_light, look.light);
  }

  drawTufts(tufts, scene, look, first, count) {
    this.common(this.strandShade, scene, look).f('u_dark', look.dark);
    tufts.draw(STRIP, first, count);
    this.common(this.strand, scene, look);
    this.colours(this.strand, look);
    tufts.draw(STRIP, first, count);
  }

  drawBacking(shape, at, scene, look) {
    const { gl } = this;
    gl.bindVertexArray(this.none);
    this.backing.use().v2('u_view', scene.w, scene.h).v4('u_at', at.x, at.y - scene.scroll, at.w, at.h).tex('u_shape', shape, 0).f('u_gone', Math.min(1, Math.abs(scene.blow) * 6));
    gl.uniform3fv(this.backing.at.u_deep, look.deep);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  drawPhoto(photo, scene, look) {
    const { gl } = this, { box, crop } = photo;
    gl.bindVertexArray(this.none);
    this.picture.use().v2('u_view', scene.w, scene.h).v4('u_at', box.x, box.y - scene.scroll, box.w, box.h).v4('u_crop', ...crop)
      .v2('u_airSize', scene.air.w, scene.air.h).f('u_settled', photo.settled).f('u_lod', photo.lod).f('u_gone', Math.min(1, Math.abs(scene.blow) * 5) )
      .tex('u_photo', photo.texture, 0).tex('u_air', scene.air.yarn.read, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (photo.settled > .999 && !photo.stirred && !scene.blow) return;
    const own = { ...look, len: photo.len, half: photo.half };
    for (const program of [this.photoShade, this.photo]) {
      this.common(program, scene, own).v4('u_box', box.x, box.y, box.w, box.h).v4('u_crop', ...crop).f('u_settled', photo.settled).f('u_lod', photo.lod).tex('u_photo', photo.texture, 1);
      if (program === this.photoShade) program.f('u_dark', look.dark);
      photo.tufts.draw(STRIP);
    }
  }
}
