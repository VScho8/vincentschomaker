// All shading for the block. Page pixels everywhere: x to the right, y down, z up towards the reader,
// with the painted surface at z = 0 and every cut below it.

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

// The workshop: one large soft box up on the left, a long strip on the right, and a dim room.
const LIGHT = `
uniform vec3 uKey;      // positions of the two fixed lights
uniform vec3 uStrip;
uniform vec4 uLamp;     // the light at the pointer, and its power

// What a mirror looking in direction r would see.
float room(vec3 r) {
  float v = mix(.05, .32, smoothstep(-.35, 1., r.z)) + .13 * smoothstep(-.25, -1., r.z);
  v += 1.15 * smoothstep(.58, .93, dot(r, vec3(-.52, -.62, .587)));
  v += .75 * smoothstep(.72, .96, dot(r, vec3(.80, -.18, .572)));
  v += .85 * smoothstep(.55, 1., dot(r, vec3(-.62, -.76, .19)));
  v += .42 * smoothstep(.45, 1., dot(r, vec3(.5, .8, .33)));
  return v;
}
`;

// ---------------------------------------------------------------- cutting: stamps the cutter along straight moves
// Colour target: r height, g and b direction across the tool marks, a slope of the tool marks.
// Depth target: the cut depth, so the deepest cut wins and, at the same depth, the latest pass does.
export const cutVertex = `${HEAD}
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 ends;
layout(location = 2) in vec4 cut;     // radius, floor, distance already travelled, style
uniform vec4 uTile;
out vec2 vAt;
flat out vec4 vEnds;
flat out vec4 vCut;
void main() {
  vec2 a = ends.xy, d = ends.zw - a;
  float len = length(d);
  vec2 along = len > 1e-4 ? d / len : vec2(1, 0), side = vec2(-along.y, along.x);
  float room = cut.x + 4.;
  vAt = a + d * .5 + along * corner.x * (len * .5 + room) + side * corner.y * room;
  vEnds = ends;
  vCut = cut;
  gl_Position = vec4((vAt - uTile.xy) / uTile.zw * 2. - 1., 0, 1);
}`;

export const cutFragment = `${HEAD}
in vec2 vAt;
flat in vec4 vEnds;
flat in vec4 vCut;
uniform float uTexel;       // page pixels per texel
uniform vec4 uStyle[11];    // spacing of the marks, strength, chamfer, shape (0 flat, 1 ball, 2 drill)
out vec4 outCut;

float hash(float x) { return fract(sin(x * 127.1) * 43758.5453); }

void main() {
  vec2 a = vEnds.xy, d = vEnds.zw - a;
  float len = length(d), R = vCut.x, floorZ = vCut.y;
  vec2 along = len > 1e-4 ? d / len : vec2(1, 0), side = vec2(-along.y, along.x);
  vec2 q = vAt - a;
  float s = dot(q, along), n = dot(q, side);
  vec2 toAxis = vec2(s - clamp(s, 0., len), n);
  float off = length(toAxis);
  vec4 style = uStyle[int(vCut.w)];
  float rim = min(style.z, -floorZ * .7), soft = .62 * uTexel;
  if (off > R + max(rim, soft)) discard;

  // The mark left at a point is made by the trailing edge of the cutter, at the moment it last touches it.
  float reach = sqrt(max(R * R - n * n, 0.));
  float last = clamp(s + reach, 0., len);
  vec2 arm = vec2(s - last, n);
  float arc = length(arm);
  vec2 g = arc > .01 ? (along * arm.x + side * arm.y) / arc : along;
  float travelled = vCut.z + last + (s + reach > len ? R - arc : 0.);

  // Sawtooth of the feed marks from two sine waves, each faded before it gets too fine for the texture.
  float turn = travelled / style.x;
  float fine = (s + reach > len ? 1. : R / max(reach, R * .06)) / style.x * uTexel;
  float tooth = .45 + 1.1 * hash(floor(turn));
  float marks = sin(6.2832 * turn) * (1. - smoothstep(.22, .46, fine)) + .42 * sin(12.566 * turn) * (1. - smoothstep(.11, .23, fine));

  float bed = floorZ;
  if (style.w == 1.) bed *= sqrt(max(1. - off * off / (R * R), 0.));
  if (style.w == 2.) bed += (off / R) * R * .35 - R * .35;
  float wall = smoothstep(R - soft, R + soft, off);
  float h = mix(bed, -rim, wall);
  if (off > R) h = max(h, min(off - R - rim, 0.));
  float inside = 1. - smoothstep(R - 2.2 * uTexel - .6, R - .6 * uTexel, off);
  outCut = vec4(h, g * (.35 + .65 * inside), marks * tooth * style.y * inside);
  gl_FragDepth = clamp(1. + h / 128., 0., 1.);
}`;

// ---------------------------------------------------------------- noise, drawn once into a tiling texture
export const quadVertex = `${HEAD}
layout(location = 0) in vec2 corner;
void main() { gl_Position = vec4(corner, 0, 1); }`;

export const noiseFragment = `${HEAD}
out vec4 outNoise;
uvec2 mixer(uvec2 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  return v ^ (v >> 16u);
}
float dice(ivec2 p, int salt) { return float(mixer(uvec2(p + 8192 + salt * 97)).x) / 4294967295.; }
// Value noise that repeats after \`wrap\` cells.
float field(vec2 p, ivec2 wrap, int salt) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  #define AT(right, down) dice(ivec2((i.x + right) % wrap.x, (i.y + down) % wrap.y), salt)
  return mix(mix(AT(0, 0), AT(1, 0), f.x), mix(AT(0, 1), AT(1, 1), f.x), f.y);
}
float layers(vec2 uv, ivec2 cells, int salt) {
  float v = 0., k = .5;
  for (int i = 0; i < 4; i++) { v += k * field(uv * vec2(cells), cells, salt + i); cells *= 2; k *= .5; }
  return v / .9375;
}
void main() {
  vec2 uv = gl_FragCoord.xy / 512.;
  float streak = .55 * layers(uv, ivec2(3, 40), 1) + .45 * layers(uv, ivec2(2, 90), 11);
  float cloud = layers(uv, ivec2(4, 5), 21);
  float grind = .6 * field(uv * vec2(5, 256), ivec2(5, 256), 31) + .4 * field(uv * vec2(9, 170), ivec2(9, 170), 41);
  outNoise = vec4(streak, cloud, grind, dice(ivec2(gl_FragCoord.xy), 51));
}`;

// ---------------------------------------------------------------- the block itself
export const metalFragment = `${HEAD}
uniform sampler2D uCut;
uniform sampler2D uNoise;
uniform vec4 uTile;                         // page area covered by the height texture
uniform vec2 uBand;                         // rows of the page this tile is responsible for
uniform float uTexel;
uniform vec3 uEye, uMid, uAcross, uDown;    // camera: the ray through a pixel is mid + across * x + down * y
uniform vec3 uScreen;                       // buffer pixels to CSS pixels from the middle of the window: offset, scale
uniform vec4 uTool[4];                      // x, y, height and radius of each cutter
uniform int uTools;
uniform float uClear;                       // 1 where uncut stock is see-through (the case study sheet)
uniform vec2 uCalm;                         // rows kept light and even, because text sits on them
uniform vec4 uWipe;                         // brush wiping the sheet away: progress, seed, height, on
out vec4 outColor;
${LIGHT}
const vec3 ALU = vec3(.905, .915, .93);
const vec3 DYE = vec3(4.4, 2.42, .47);     // how strongly the layout blue swallows red, green and blue

// How thick the dye lies: broad overlapping strokes, bristle streaks and a darker line where each stroke ended.
float brushed(vec2 p) {
  float sway = texture(uNoise, p / vec2(5200., 2600.)).g - .5;
  float y = p.y + sway * 120. + p.x * .012, row = floor(y / 104.), across = fract(y / 104.);
  float slip = row * .37;
  float bristle = texture(uNoise, vec2(p.x / 4200. + slip, y / 420.)).r - .5;
  float hair = texture(uNoise, vec2(p.x / 2600. + slip * 1.7, y / 130. + .2)).r - .5;
  float lap = .17 + .16 * bristle + .10 * hair;
  float twice = 1. - smoothstep(lap - .09, lap, across);
  float ridge = exp(-pow((across - lap) / .03, 2.));
  float cloud = texture(uNoise, p / vec2(2300., 1500.) + .43).g - .5;
  return max(1.04 + .62 * bristle + .62 * hair + .20 * twice + .10 * ridge + .55 * cloud, .5);
}

vec4 cutAt(vec2 p, float lod) { return textureLod(uCut, (p - uTile.xy) / uTile.zw, lod); }

// Highlight of a brushed surface. Grooves spread light across themselves and keep it tight along themselves,
// worked out in the space of surface slopes.
vec2 groove(vec3 light, vec3 view, vec2 slope, vec2 g, vec2 spread) {
  vec3 h = normalize(light) + view;
  vec2 d = h.xy / h.z - slope;
  float across = dot(d, g), along = dot(d, vec2(-g.y, g.x));
  return vec2(exp(-(along * along * spread.x + across * across * spread.y)), exp(-dot(d, d) * 2.2));
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, -gl_FragCoord.y) * uScreen.z + uScreen.xy;
  vec3 ray = uMid + uAcross * px.x + uDown * px.y;
  if (ray.z > -1e-4) { outColor = vec4(.003, .008, .03, 1); return; }
  float reach = -uEye.z / ray.z;
  vec2 top = uEye.xy + ray.xy * reach, lean = ray.xy / ray.z;
  if (top.y < uBand.x || top.y >= uBand.y) discard;
  float foot = reach * length(uAcross) * uScreen.z / clamp(normalize(ray).z * -1., .3, 1.);
  float lod = max(log2(foot / uTexel) - .35, 0.);

  // Walk down the line of sight until it meets the metal.
  vec4 c = cutAt(top, lod);
  float z = 0.;
  vec2 p = top;
  if (c.x < -.5) {
    float hi = 0., lo = 0.;
    for (int i = 1; i <= 12; i++) {
      float k = float(i) / 12.;
      lo = -98. * k * k;
      if (cutAt(top + lean * lo, lod).x >= lo) break;
      hi = lo;
    }
    for (int i = 0; i < 5; i++) {
      z = .5 * (hi + lo);
      if (cutAt(top + lean * z, lod).x >= z) lo = z; else hi = z;
    }
    z = lo;
    p = top + lean * z;
    c = cutAt(p, lod);
  }

  float e = uTexel * exp2(lod);
  vec2 slope = vec2(cutAt(p - vec2(e, 0), lod).x - cutAt(p + vec2(e, 0), lod).x, cutAt(p - vec2(0, e), lod).x - cutAt(p + vec2(0, e), lod).x) / (2. * e);
  float steep = dot(slope, slope);
  vec3 at = vec3(p, z), view = normalize(uEye - at);
  float bare = 1. - smoothstep(-.34, -.06, c.x);

  // Shadow of the walls from the key light, and dimmer corners.
  vec2 away = normalize(uKey.xy - p);
  float shade = 1.;
  if (c.x < -1.) {
    float dark = 0.;
    for (int i = 1; i <= 6; i++) {
      float t = float(i * i) * 1.15 + 1.;
      dark = max(dark, smoothstep(0., 2.2 + t * .22, cutAt(p + away * t, lod).x - (z + t * .95)));
    }
    shade = 1. - .78 * dark;
  }
  float near = cutAt(p, lod + 3.).x, wide = cutAt(p, lod + 5.).x;
  float open = 1. / (1. + max(near - z, 0.) * .05 + max(wide - z, 0.) * .035);
  open *= mix(1., .12, smoothstep(26., 74., -z));

  // Shadow of the tools: a soft bar leading away from the key light.
  float cover = 1.;
  for (int i = 0; i < 4; i++) {
    if (i >= uTools) break;
    vec4 t = uTool[i];
    vec2 q = p - t.xy + away * max(t.z, 0.) * .8;
    float s = clamp(dot(q, -away), 0., 330.);
    float body = t.w + 2. + smoothstep(t.w * 3., t.w * 3. + 26., s) * 20.;
    float blur = 5. + s * .16 + max(t.z, 0.) * .3;
    float d = length(q + away * s);
    cover = min(cover, 1. - .74 * (1. - smoothstep(-blur, blur, d - body)) * (1. - smoothstep(120., 330., s)) / (1. + max(t.z, 0.) * .02));
  }

  // Bare aluminium. Cut faces are grooved, so each light draws a fan where the grooves run square to it.
  vec2 g = c.yz;
  float marked = length(g);
  g = marked > .02 ? g / marked : vec2(0, 1);
  marked = smoothstep(.3, .9, marked) * (1. - smoothstep(.2, 1.5, steep));
  vec2 bump = slope + g * c.w * .17;
  vec2 tight = mix(vec2(9.), vec2(30., 3.2), marked);
  vec4 cloud = texture(uNoise, top / 512. * vec2(.7, .9));
  vec3 toLamp = uLamp.xyz - at;
  float lampFall = uLamp.w / (1. + dot(toLamp, toLamp) / 90000.);
  vec2 k = groove(uKey - at, view, bump, g, tight), r = groove(uStrip - at, view, bump, g, tight), l = groove(toLamp, view, bump, g, tight);
  vec3 N = normalize(vec3(bump, 1));
  vec3 seen = reflect(-view, N);
  float calm = smoothstep(uCalm.x - 60., uCalm.x + 60., p.y) * (1. - smoothstep(uCalm.y - 60., uCalm.y + 60., p.y));
  vec3 metal = mix(vec3(room(seen)), vec3(.10 + .13 * smoothstep(-.35, 1., seen.z)), marked) * open;
  metal += vec3(1.03, 1., .955) * (k.x * 1.75 + k.y * .16) * shade * cover;
  metal += vec3(.94, .985, 1.05) * (r.x * 1.15 + r.y * .07) * open * mix(1., cover, .5);
  metal += (l.x * 1.05 + l.y * .10) * lampFall * open;
  metal = mix(metal, .30 + metal * .42, calm * marked);
  metal *= ALU * mix(.55, 1., cover) * (.86 + .28 * cloud.g);

  // Layout blue over ground stock: light passes through the dye, off the metal and back out.
  float coat = brushed(top);
  vec4 fine = texture(uNoise, top / vec2(700., 512.));
  vec2 grain = slope + vec2(0, (fine.b - .5) * .20 + (coat - 1.) * .05);
  vec2 dk = groove(uKey - at, view, grain, vec2(0, 1), vec2(9., 2.4)), dr = groove(uStrip - at, view, grain, vec2(0, 1), vec2(12., 2.4)), dl = groove(toLamp, view, grain, vec2(0, 1), vec2(11., 3.));
  float under = .13 + (dk.x * .72 + dk.y * .06) * cover + dr.x * .20 + (dl.x * .46 + dl.y * .12) * lampFall;
  vec3 dye = ALU * under * exp(-DYE * coat);
  // Satin top of the lacquer.
  dye += vec3(.62, .76, 1.) * (.004 + .022 * dk.y * cover + .010 * dr.y + .040 * dl.y * lampFall) * (.55 + .9 * fine.r);
  dye *= mix(.42, 1., cover);

  vec3 color = mix(dye, metal, bare);
  color = color / (1. + max(color - .42, 0.) * .85);
  color = pow(max(color, 0.), vec3(1. / 2.2)) + (cloud.a - .5) / 200.;

  float alpha = 1.;
  if (uClear > .5) {
    // Off the cut area only the shadow of the tool shows, on top of the page underneath.
    float dim = (1. - cover) * .8;
    alpha = mix(dim, 1., bare);
    color = mix(vec3(0), color * alpha, bare);
  }
  if (uWipe.w > .5) {
    // A broad brush of dye runs over the sheet and leaves the page behind it.
    float row = (px.y / uWipe.z + .5);
    float edge = row + .16 * (texture(uNoise, vec2(px.x / 160., .3 + uWipe.y)).r - .5) + .05 * (texture(uNoise, vec2(px.x / 36., .7)).g - .5);
    float past = uWipe.x * 1.5 - .1 - edge;
    float wet = smoothstep(0., .012, past), gone = smoothstep(.16, .30, past);
    color = mix(color, pow(ALU * .4 * exp(-DYE * coat), vec3(1. / 2.2)), wet) * (1. - gone);
    alpha *= 1. - gone;
  }
  outColor = vec4(color, alpha);
}`;

// ---------------------------------------------------------------- tools and chips
const PROJECT = `
uniform vec3 uEye;
uniform mat3 uToScreen;   // world offset from the eye to (x * w, y * w, w) in CSS pixels
uniform vec2 uHalf;       // half the canvas in CSS pixels
vec4 project(vec3 world) {
  vec3 q = uToScreen * (world - uEye);
  return vec4(q.x / uHalf.x, -q.y / uHalf.y, q.z - .04, q.z);
}
`;

export const toolVertex = `${HEAD}
layout(location = 0) in vec3 shape;
layout(location = 1) in vec3 normal;
layout(location = 2) in float finish;
${PROJECT}
uniform vec4 uAt;         // tip position, spin
uniform vec3 uSize;       // radius scale, length scale, start height
uniform vec2 uLean;       // how far the body leans per pixel of height
out vec3 vWorld;
out vec3 vNormal;
out float vFinish;
void main() {
  float c = cos(uAt.w), s = sin(uAt.w);
  mat2 spin = mat2(c, s, -s, c);
  float up = uSize.z + shape.z * uSize.y;
  vWorld = vec3(uAt.xy + spin * shape.xy * uSize.x + uLean * up, uAt.z + up);
  vNormal = vec3(spin * normal.xy, normal.z);
  vNormal.z -= dot(vNormal.xy, uLean);
  vFinish = finish;
  gl_Position = project(vWorld);
}`;

export const toolFragment = `${HEAD}
in vec3 vWorld;
in vec3 vNormal;
in float vFinish;
uniform vec3 uEye;
uniform sampler2D uCut;
uniform vec4 uTile;
uniform float uFade;
out vec4 outColor;
${LIGHT}
void main() {
  // Hide what is inside the metal, or behind the wall of a pocket.
  if (vWorld.z < 0.) {
    vec3 up = (uEye - vWorld) / (uEye.z - vWorld.z);
    for (int i = 0; i < 5; i++) {
      vec3 q = vWorld + up * (-vWorld.z) * float(i) / 5.;
      if (textureLod(uCut, (q.xy - uTile.xy) / uTile.zw, 0.).x > q.z + .8) discard;
    }
  }
  vec3 N = normalize(vNormal), view = normalize(uEye - vWorld);
  if (dot(N, view) < 0.) N = -N;
  vec3 r = reflect(-view, N);
  float dark = step(.5, vFinish) * (1. - step(1.5, vFinish)), hone = step(1.5, vFinish);
  float shine = room(r) * 1.25 + .10;
  vec3 half_ = normalize(normalize(uKey - vWorld) + view), halfLamp = normalize(normalize(uLamp.xyz - vWorld) + view);
  shine += .9 * pow(max(dot(N, half_), 0.), 46.) + .7 * uLamp.w * pow(max(dot(N, halfLamp), 0.), 30.);
  float rimLight = pow(1. - max(dot(N, view), 0.), 4.);
  vec3 steel = vec3(.86, .885, .92) * shine * mix(1., 1.15, hone);
  vec3 oxide = vec3(.030, .036, .050) + vec3(.34, .37, .43) * (shine * .26 + rimLight * .25);
  vec3 color = mix(steel, oxide, dark);
  color *= mix(.45, 1., smoothstep(-4., 20., vWorld.z));
  color = color / (1. + max(color - .6, 0.) * .5);
  outColor = vec4(pow(max(color, 0.), vec3(1. / 2.2)), 1.) * uFade;
}`;

export const chipVertex = `${HEAD}
layout(location = 0) in vec3 shape;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 place;   // position, size
layout(location = 3) in vec4 turn;    // axis and angle packed as a quaternion
${PROJECT}
out vec3 vWorld;
out vec3 vNormal;
vec3 rotate(vec3 v, vec4 q) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vWorld = place.xyz + rotate(shape, turn) * place.w;
  vNormal = rotate(normal, turn);
  gl_Position = project(vWorld);
}`;

export const chipFragment = `${HEAD}
in vec3 vWorld;
in vec3 vNormal;
uniform vec3 uEye;
out vec4 outColor;
${LIGHT}
void main() {
  vec3 N = normalize(vNormal), view = normalize(uEye - vWorld);
  float face = dot(N, view);
  if (face < 0.) N = -N;
  float shine = room(reflect(-view, N)) * 1.3 + .12 + .8 * pow(max(dot(N, normalize(normalize(uKey - vWorld) + view)), 0.), 20.);
  // The outside of every chip still carries the blue it was cut from.
  vec3 color = face < 0. ? vec3(.905, .915, .93) * shine : vec3(.02, .075, .56) * (.35 + shine * .9) + .03 * shine;
  color = color / (1. + max(color - .6, 0.) * .5);
  outColor = vec4(pow(max(color, 0.), vec3(1. / 2.2)), 1.);
}`;
