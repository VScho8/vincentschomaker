// The colour script: what the sky, the light and the land look like at each moment of the drive.
// Every key is a small poster of its own; between keys the colours are blended in OKLab so nothing turns to mud.
import { Color, Vector3 } from 'three';
import { clamp, lerp } from './shared/kit.js';

const COLOURS = ['top', 'up', 'mid', 'hor', 'glow', 'haze', 'sun', 'key', 'amb', 'rim', 'grassLit', 'grassDark', 'treeLit', 'treeDark', 'snowLit', 'snowDark', 'rockLit', 'rockDark', 'road', 'cloudLit', 'cloudDark'];
// glowAmt: strength of the light band round the sun. band: height of the middle colour. dens/fall: haze density and how fast it thins with height.
// veil: distance at which haze swallows everything, so the mountains only appear as the day goes on.
// az/el pairs are degrees, azimuth clockwise from the direction the drive starts in. alp: height above which peaks catch the sun.
const NUMBERS = ['glowAmt', 'glowAz', 'band', 'dens', 'fall', 'sunAz', 'sunEl', 'sunR', 'keyAz', 'keyEl', 'stars', 'moon', 'clouds', 'city', 'head', 'wet', 'alp', 'back', 'veil'];

const script = [
  { s: 0, // golden hour
    top: '#1f7fae', up: '#a6d6c4', mid: '#ffdc8e', hor: '#ff7f36', glow: '#ffc765', haze: '#ec7d5e', sun: '#fff6d8', key: '#ffd592', amb: '#7d5a68', rim: '#ffcf78',
    grassLit: '#f2a93a', grassDark: '#6e3530', treeLit: '#b8682c', treeDark: '#331630', snowLit: '#fff1e2', snowDark: '#a98a9c', rockLit: '#d08a58', rockDark: '#5a3646',
    road: '#5b434b', cloudLit: '#ffe0ac', cloudDark: '#e58e63',
    glowAmt: 0.95, glowAz: 0, band: 0.125, dens: 0.00042, fall: 0.009, sunAz: 0, sunEl: 8.4, sunR: 5.4, keyAz: 0, keyEl: 13, stars: 0, moon: 0, clouds: 0.75, city: 0, head: 0, wet: 0.22, alp: 4000, back: 1, veil: 1500 },
  { s: 860, sunEl: 7.6, band: 0.14 },
  { s: 1040, top: '#3f5fa6', up: '#c58fb0', mid: '#ffb27a', hor: '#ff8042', glow: '#ffc871', haze: '#e27a5c', sunEl: 5.4, grassLit: '#e08a44', grassDark: '#582a3c', treeDark: '#2c1436' },
  { s: 1240, // sunset
    top: '#20246a', up: '#7a2f82', mid: '#d2476f', hor: '#ff7644', glow: '#ffbd62', haze: '#cf5f74', sun: '#ffe0a0', key: '#ff9d68', amb: '#553868', rim: '#ff9a5e',
    grassLit: '#c25a56', grassDark: '#3d2145', treeLit: '#8a3a55', treeDark: '#241238', snowLit: '#ffc7b0', snowDark: '#6a4f8c', rockLit: '#a8566a', rockDark: '#3a2148',
    road: '#43304a', cloudLit: '#ff9a62', cloudDark: '#8a3074',
    glowAmt: 0.95, band: 0.26, dens: 0.0009, fall: 0.011, veil: 1700, sunEl: 3.6, sunR: 5.2, keyEl: 9, clouds: 0.95, head: 0.25, wet: 0.35, back: 0.9 },
  { s: 1560, top: '#141d58', up: '#3a2a78', mid: '#97407f', hor: '#f36a5a', glow: '#ff9d5e', haze: '#8b4d86', sun: '#ffc080', key: '#e8806e', amb: '#3f3468', rim: '#ff8560',
    grassLit: '#6b4170', grassDark: '#241b40', treeLit: '#5a3460', treeDark: '#170f30', road: '#33294a', cloudLit: '#ff7f62', cloudDark: '#56307c',
    glowAmt: 0.9, veil: 2300, sunEl: -5, keyEl: 14, stars: 0.1, head: 0.75, wet: 0.55, back: 0.6 },
  { s: 1960, // blue dusk
    top: '#0a1a47', up: '#1c3f7c', mid: '#7d6fa4', hor: '#e58f80', glow: '#ffb98a', haze: '#4a6da3', sun: '#ffc080', key: '#a8b4e0', amb: '#2b4474', rim: '#ffb08a',
    grassLit: '#35557e', grassDark: '#101d38', treeLit: '#2c4668', treeDark: '#0a1328', snowLit: '#9fb6e0', snowDark: '#39558e', rockLit: '#4a6590', rockDark: '#15223f',
    road: '#26324d', cloudLit: '#ef9a8c', cloudDark: '#33508c',
    glowAmt: 0.85, veil: 3400, band: 0.22, dens: 0.0010, fall: 0.012, sunEl: -9, keyEl: 34, stars: 0.35, clouds: 0.8, head: 1, wet: 0.9, back: 0.35 },
  { s: 2380, // star night
    top: '#03071a', up: '#0a1a40', mid: '#16366a', hor: '#2a5590', glow: '#4d82b4', haze: '#183665', sun: '#ffc080', key: '#6f8fc8', amb: '#14264c', rim: '#6d9bd6',
    grassLit: '#17305a', grassDark: '#070f22', treeLit: '#152a4c', treeDark: '#050a1a', snowLit: '#7d9ad0', snowDark: '#24407a', rockLit: '#2a4270', rockDark: '#0c152c',
    road: '#151f36', cloudLit: '#2f4f86', cloudDark: '#101f46',
    glowAmt: 0.6, veil: 5200, glowAz: 0, band: 0.3, keyEl: 50, stars: 1, clouds: 0.35, wet: 0.75, back: 0.15 },
  { s: 2900, // the bridge, city light on low cloud
    top: '#060a22', up: '#151a4a', mid: '#3d2f66', hor: '#74486c', glow: '#ff9d52', haze: '#312f63', key: '#8d8fd0', amb: '#1c2148', rim: '#ffb070',
    grassLit: '#22284f', grassDark: '#0a0d22', treeLit: '#1c2346', treeDark: '#070a1c', road: '#1b2038', cloudLit: '#b0605e', cloudDark: '#1f2050',
    glowAmt: 0.75, veil: 6500, glowAz: -58, band: 0.26, keyAz: -30, keyEl: 32, moon: 0.55, stars: 0.55, clouds: 0.8, city: 1, wet: 0.95 },
  { s: 3300, // moonlit forest
    top: '#030f1a', up: '#08253a', mid: '#174a5b', hor: '#2f6f7c', glow: '#5fa9ad', haze: '#1d4c5a', key: '#a9d8dc', amb: '#0f2c38', rim: '#a5e0df',
    grassLit: '#1c4650', grassDark: '#04131a', treeLit: '#1e4c55', treeDark: '#03101a', snowLit: '#9fcbd8', snowDark: '#2a5a74', rockLit: '#2c5a66', rockDark: '#08202a',
    road: '#14262f', cloudLit: '#3f7f8a', cloudDark: '#0f3040',
    glowAmt: 0.5, glowAz: -26, band: 0.34, dens: 0.0021, fall: 0.016, keyAz: -26, keyEl: 30, moon: 1, stars: 0.8, clouds: 0.45, city: 0, wet: 0.85 },
  { s: 3625, glowAz: -26, keyAz: -26 },
  { s: 3650, // half way through the tunnel: first light waits outside
    top: '#112a5c', up: '#40669f', mid: '#a795c2', hor: '#f0b0ac', glow: '#ffc49a', haze: '#86a0d0', sun: '#ffd9a0', key: '#bcd0f2', amb: '#4a67a4', rim: '#ffc9b4',
    grassLit: '#8aa3cf', grassDark: '#3c5488', treeLit: '#4d6a98', treeDark: '#12233f', snowLit: '#c3d4f1', snowDark: '#5774b0', rockLit: '#6f83ad', rockDark: '#2b3d66',
    road: '#33425f', cloudLit: '#ffbfae', cloudDark: '#6c87bd',
    glowAmt: 0.9, glowAz: 78, band: 0.3, dens: 0.0006, fall: 0.0045, sunAz: 78, sunEl: -6, sunR: 2.6, keyAz: 78, keyEl: 26, moon: 0, stars: 0.5, clouds: 0.7, wet: 0.5, alp: 640, head: 1, back: 0.25 },
  { s: 4060, // alpenglow
    top: '#2352a0', up: '#6c97d4', mid: '#dcb8c8', hor: '#ffbea0', glow: '#ffdca0', haze: '#a3b3dc', key: '#ffd0b4', amb: '#6d8cc6', rim: '#ffd8b8',
    snowLit: '#e6e8f8', snowDark: '#6d8cca', rockLit: '#a08a98', rockDark: '#3b4f7e', treeLit: '#6a7ba0', treeDark: '#182b4c', road: '#46536f', cloudLit: '#ffd0b0', cloudDark: '#8ea6d6',
    sunEl: -2.4, keyEl: 18, stars: 0.08, alp: 330, head: 0.6, back: 0.6 },
  { s: 4400, // sunrise over the pass
    top: '#2a6ab6', up: '#8dbfe6', mid: '#f3dcc4', hor: '#ffd69c', glow: '#fff0be', haze: '#c4cfe6', sun: '#fffbe6', key: '#ffe4b8', amb: '#8aa8da', rim: '#ffeccb',
    snowLit: '#fff2e0', snowDark: '#7f9edb', rockLit: '#c0907c', rockDark: '#485a86', treeLit: '#8a8078', treeDark: '#1f3250', road: '#5b6072', cloudLit: '#fff0d6', cloudDark: '#c5a9b8',
    glowAmt: 1, sunEl: 5.2, sunR: 2.9, keyEl: 13, stars: 0, alp: 40, head: 0.12, back: 1, clouds: 0.8 },
];

// OKLab, so that orange can travel to blue without passing through grey
const toLab = (hex) => {
  const c = new Color(hex), l = Math.cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), m = Math.cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), s = Math.cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
function fromLab(L, A, B, out) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  out.setRGB(Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s));
}

let last = {};
const keys = script.map((k) => {
  last = { ...last, ...k };
  return { s: k.s, lab: COLOURS.map((c) => toLab(last[c])), num: NUMBERS.map((n) => last[n]) };
});

const cap = (n) => 'u' + n[0].toUpperCase() + n.slice(1);
// One set of uniforms, shared by every material in the scene.
export const U = { uTime: { value: 0 }, uSunDir: { value: new Vector3() }, uGlowDir: { value: new Vector3() }, uKeyDir: { value: new Vector3() } };
for (const c of COLOURS) U[cap(c)] = { value: new Color() };
for (const n of NUMBERS) U[cap(n)] = { value: 0 };

const RAD = Math.PI / 180;
export const aim = (az, el, out) => out.set(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD));

export function paint(s) {
  let i = 0;
  while (i < keys.length - 2 && s > keys[i + 1].s) i++;
  const a = keys[i], b = keys[i + 1], t = clamp((s - a.s) / (b.s - a.s));
  for (let c = 0; c < COLOURS.length; c++) {
    const p = a.lab[c], q = b.lab[c];
    fromLab(lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t), U[cap(COLOURS[c])].value);
  }
  for (let n = 0; n < NUMBERS.length; n++) U[cap(NUMBERS[n])].value = lerp(a.num[n], b.num[n], t);
  aim(U.uSunAz.value, U.uSunEl.value, U.uSunDir.value);
  aim(U.uGlowAz.value, 0, U.uGlowDir.value);
  aim(U.uKeyAz.value, U.uKeyEl.value, U.uKeyDir.value);
}
