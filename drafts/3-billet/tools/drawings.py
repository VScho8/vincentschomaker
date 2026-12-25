"""
Toolpaths for the four drawings that are milled beside the projects.

    pip install numpy scipy scikit-image shapely pillow
    python drawings.py <repo>/images/fsae3.jpg ../paths

Every drawing is 1000 units wide, y down. Heights: 0 is the painted surface, minus is into the metal.
An operation is {r: cutter radius, z: floor, cut: [paths]}; `ball` marks a round-nosed cutter.
"""
import json
import math
import sys

import numpy as np
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union

from geometry import pack, pocket, polygons

SCALE = 4  # quarter units


def op(r, z, chains, **more):
    return {"r": r, "z": z, "cut": [pack(c, SCALE) for c in chains if len(c) > 1], **more}


def holes(r, z, points):
    """Drilled holes: the path is a point, so the cutter only plunges."""
    return {"r": r, "z": z, "cut": [pack([p, (p[0] + 0.25, p[1])], SCALE) for p in points], "drill": True}


def rounded(x, y, w, h, r):
    return box(x + r, y + r, x + w - r, y + h - r).buffer(r, quad_segs=12)


def circle(x, y, r, n=72, start=0.0):
    return [(x + r * math.cos(start + i / n * math.tau), y + r * math.sin(start + i / n * math.tau)) for i in range(n + 1)]


def spiral(x, y, r0, r1, step, n=64):
    """One unbroken cut from the centre outwards, closing on a full circle at r1."""
    pts, turns = [], (r1 - r0) / step
    total = int(turns * n)
    for i in range(total + 1):
        a = i / n * math.tau
        r = min(r0 + step * i / n, r1)
        pts.append((x + r * math.cos(a), y + r * math.sin(a)))
    a0 = total / n * math.tau
    return pts + [(x + r1 * math.cos(a0 + i / n * math.tau), y + r1 * math.sin(a0 + i / n * math.tau)) for i in range(n + 1)]


def smooth_curve(pts, n=9):
    """Catmull-Rom curve through the points."""
    p = [np.array(q, float) for q in [pts[0], *pts, pts[-1]]]
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for i in range(n):
            t = i / n
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)))
    return out + [tuple(p[-1])]


def write(folder, name, h, ops, scribe):
    data = {"w": 1000, "h": h, "scale": SCALE, "ops": ops, "scribe": [pack(s, SCALE) for s in scribe]}
    path = f"{folder}/{name}.json"
    json.dump(data, open(path, "w"), separators=(",", ":"))
    cut = sum(LineString(np.cumsum(np.array(c).reshape(-1, 2), axis=0) / SCALE).length for o in ops for c in o["cut"] if len(c) > 2)
    print(f"{name}: {len(ops)} operations, {cut:,.0f} units of cut")


# ---------------------------------------------------------------- three cylinder bores, seen down the axis
def bores(folder):
    cy, xs, R = 205, (180, 500, 820), 96
    fins, seats, ops, scribe = [], [], [], []
    for x in xs:
        fin = Point(x, cy).buffer(184, quad_segs=40).intersection(box(x - 157, cy - 172, x + 157, cy + 172))
        for sx in (-1, 1):
            for sy in (-1, 1):
                fin = fin.difference(Point(x + sx * 128, cy + sy * 140).buffer(15))
        fins.append(fin.buffer(-9).buffer(9).buffer(6).buffer(-6))
    ops.append(op(21, -4, [c for f in fins for c in pocket(f, 21, 1.15)]))
    ops.append(op(7, -4, [turn(f.buffer(-7).exterior) for f in fins]))
    for k, inset in enumerate((11, 22, 33, 44)):
        rings = [r for f in fins for p in polygons(f.buffer(-inset, quad_segs=24)) for r in [p.exterior]]
        ops.append(op(2.6, -13, [turn(r) for r in rings]))
    ops.append(op(12, -14, [circle(x, cy, 118 - 12) for x in xs]))
    ops.append(op(17, -46, [spiral(x, cy, 0.5, R - 17, 17) for x in xs]))
    ops.append(holes(8.5, -60, [(x + sx * 118, cy + sy * 112) for x in xs for sx in (-1, 1) for sy in (-1, 1)]))
    scribe += [[(0, cy), (1000, cy)]] + [[(x, 0), (x, 410)] for x in xs] + [circle(x, cy, 136, 90) for x in xs]
    write(folder, "bores", 410, ops, scribe)


def turn(ring):
    return list(ring.simplify(0.15).coords)


# ---------------------------------------------------------------- wing section in a real potential flow
def foils(photo):
    """The four wing sections, traced from the CFD plot on the site."""
    from PIL import Image
    from scipy import ndimage as ndi
    from skimage import measure

    grey = np.asarray(Image.open(photo).convert("RGB")).astype(float).min(axis=2)
    grey[:4], grey[-7:], grey[:, :4], grey[:, -7:] = 0, 0, 0, 0
    soft = ndi.gaussian_filter(grey, 0.8)
    out = []
    for c in measure.find_contours(soft, 176):
        p = Polygon(c[:, ::-1]) if len(c) > 20 else Polygon()
        if p.area > 150 and p.bounds[0] > 20:
            out.append(p.buffer(0.7).simplify(0.35))
    return sorted(out, key=lambda p: p.bounds[0])


def resample(poly, n):
    """Panels from the trailing edge all the way round and back, finer near both ends."""
    pts = np.array(poly.exterior.coords)[:-1]
    k = int(np.argmax(pts[:, 0] - 0.35 * pts[:, 1]))
    pts = np.vstack([pts[k:], pts[:k], pts[k]])
    line = LineString(pts)
    nose = line.project(Point(pts[np.argmin(pts[:, 0])])) / line.length
    half = 0.5 * (1 - np.cos(np.linspace(0, np.pi, n // 2 + 1)))
    u = np.concatenate([half * nose, nose + half[1:] * (1 - nose)])
    return np.array([line.interpolate(t, normalized=True).coords[0] for t in u])


class Flow:
    """Hess-Smith panel method: a source on every panel, one circulation per wing, smooth flow off each trailing edge."""

    def __init__(self, bodies, stream=(1.0, 0.0)):
        self.u = np.array(stream)
        self.a = np.vstack([b[:-1] for b in bodies])
        self.b = np.vstack([b[1:] for b in bodies])
        self.body = np.concatenate([[i] * (len(b) - 1) for i, b in enumerate(bodies)])
        mid = (self.a + self.b) / 2
        d = self.b - self.a
        self.len = np.linalg.norm(d, axis=1)
        self.t = d / self.len[:, None]
        self.n = np.stack([-self.t[:, 1], self.t[:, 0]], axis=1)
        m, k = len(mid), len(bodies)
        S, V = self.influence(mid)
        A, rhs = np.zeros((m + k, m + k)), np.zeros(m + k)
        A[:m, :m] = np.einsum("ijk,ik->ij", S, self.n)
        np.fill_diagonal(A[:m, :m], 0.5 * self.side(bodies))
        for j in range(k):
            A[:m, m + j] = np.einsum("ijk,ik->ij", V[:, self.body == j], self.n).sum(axis=1)
        rhs[:m] = -self.n @ self.u
        for j in range(k):
            ends = np.where(self.body == j)[0][[0, -1]]
            for e in ends:
                A[m + j, :m] += np.einsum("jk,k->j", S[e], self.t[e])
                for q in range(k):
                    A[m + j, m + q] += np.einsum("jk,k->j", V[e][self.body == q], self.t[e]).sum()
                rhs[m + j] -= self.t[e] @ self.u
        x = np.linalg.solve(A, rhs)
        self.src, self.vor = x[:m], x[m:][self.body]

    def side(self, bodies):
        s = [np.sign(Polygon(b).exterior.is_ccw - 0.5) for b in bodies]
        return -np.array(s)[self.body]

    def influence(self, p):
        """Velocity at points p from unit source and unit vortex on every panel."""
        r = p[:, None] - self.a[None]
        x = np.einsum("ijk,jk->ij", r, self.t)
        y = np.einsum("ijk,jk->ij", r, self.n)
        r1, r2 = x**2 + y**2, (x - self.len) ** 2 + y**2
        lg = 0.5 * np.log(np.maximum(r1, 1e-9) / np.maximum(r2, 1e-9)) / (2 * np.pi)
        th = (np.arctan2(y, x - self.len) - np.arctan2(y, x)) / (2 * np.pi)
        th = np.where(np.abs(y) < 1e-9, np.where((x > 0) & (x < self.len), 0.5, 0.0), th)
        S = lg[..., None] * self.t + th[..., None] * self.n
        V = -th[..., None] * self.t + lg[..., None] * self.n
        return S, V

    def __call__(self, p):
        S, V = self.influence(np.atleast_2d(p))
        return self.u + np.einsum("ijk,j->ik", S, self.src) + np.einsum("ijk,j->ik", V, self.vor)


def wing(folder, photo):
    from scipy import ndimage as ndi
    from skimage import measure

    H = 470
    shapes = foils(photo)
    x0 = min(s.bounds[0] for s in shapes)
    k = 0.98
    place = lambda s: affinity.translate(affinity.scale(s, k, k, origin=(0, 0)), 176 - x0 * k, -124)
    shapes = [place(s) for s in shapes]
    flow = Flow([resample(s, 90) for s in shapes])
    solid = unary_union([s.buffer(3.5) for s in shapes])

    # speed on a grid, for the stepped pockets under the wing
    gx, gy = np.meshgrid(np.arange(-20, 1021, 4.0), np.arange(-20, H + 21, 4.0))
    speed = np.linalg.norm(flow(np.stack([gx.ravel(), gy.ravel()], 1)), axis=1).reshape(gx.shape)
    speed = np.where(np.isfinite(speed), speed, 1.0)
    print("speed range", speed.min().round(2), np.percentile(speed, 99).round(2))
    calm = ndi.gaussian_filter(np.clip(speed, 0, 3.2), 1.6)

    ops = []
    for level, z, r in ((1.3, -3, 13), (1.42, -7, 11), (1.58, -11, 9), (1.8, -15, 7)):
        area = []
        for c in measure.find_contours(np.pad(calm, 1, constant_values=0), level):
            ring = Polygon([(x * 4 - 24, y * 4 - 24) for y, x in c]) if len(c) > 8 else Polygon()
            if ring.area > 900:
                area.append(ring.buffer(0))
        shape = unary_union(area).buffer(-3).buffer(6).buffer(-3) if area else Polygon()
        shape = shape.intersection(box(-60, 60, 1060, H + 40))
        shape = unary_union([p for p in polygons(shape) if p.area > 1500 and p.centroid.y > 150])
        ops.append(op(r, z, pocket(shape, r, 1.1)))
        print("  level", level, "area", round(shape.area))
    terraces = shape

    # streamlines, spaced evenly far upstream
    first = None
    lines = []
    for y in np.arange(-150, H + 170, 15.5):
        p, path = np.array([-60.0, y]), []
        for _ in range(900):
            path.append(tuple(p))
            v1 = flow(p)[0]; s1 = v1 / np.linalg.norm(v1)
            v2 = flow(p + s1 * 1.5)[0]; s2 = v2 / np.linalg.norm(v2)
            p = p + s2 * 3.0
            if p[0] > 1070 or not np.isfinite(p).all():
                break
        track = LineString(path).simplify(0.18)
        rest = track.difference(solid.buffer(3))
        for part in getattr(rest, "geoms", [rest]):
            part = part.intersection(box(-60, -20, 1070, H + 20))
            for q in getattr(part, "geoms", [part]):
                if q.length > 40:
                    lines.append(list(q.coords))
    ops.append(op(1.5, -3.2, lines, ball=True, over=True))
    wall = [s.buffer(2.2, quad_segs=12) for s in shapes]
    ops.append(op(5.2, -30, [c for s in wall for c in pocket(s, 5.2, 1.1)]))
    ops.append(op(2.0, -29.6, [turn(s.buffer(-2.0, quad_segs=12).exterior) for s in wall if not s.buffer(-2.0).is_empty and isinstance(s.buffer(-2.0), Polygon)]))
    write(folder, "wing", H, ops, [])


# ---------------------------------------------------------------- factory floor plan with one clean flow
def floor(folder):
    H = 640
    ops, scribe = [], []
    walls = [
        [(20, 150), (20, 20), (980, 20), (980, 470)],
        [(980, 560), (980, 620), (20, 620), (20, 240)],
        [(20, 330), (118, 330)], [(196, 330), (300, 330)], [(300, 330), (300, 250)], [(300, 130), (300, 20)],
    ]
    ops.append(op(5, -8, walls))
    machines = [
        (70, 62, 82, 84), (176, 62, 82, 84), (70, 244, 176, 52),
        (352, 66, 96, 74), (476, 66, 96, 74), (600, 66, 96, 74), (724, 66, 96, 74), (858, 66, 78, 118),
        (352, 262, 124, 92), (504, 262, 124, 92), (656, 262, 124, 92),
        (858, 262, 78, 118), (724, 498, 96, 74), (600, 498, 96, 74), (476, 498, 96, 74), (352, 498, 96, 74),
        (70, 392, 84, 172), (190, 392, 64, 72), (190, 492, 64, 72),
    ]
    shapes = [rounded(*m, 8) for m in machines]
    ops.append(op(12, -13, [c for s in shapes for c in pocket(s, 12, 1.1)]))
    inner = [rounded(x + w * 0.24, y + h * 0.24, w * 0.52, h * 0.52, 6) for x, y, w, h in machines[3:16]]
    ops.append(op(6, -22, [c for s in inner for c in pocket(s, 6, 1.1)]))
    path = [(-40, 195), (262, 195), (820, 195)]
    bend = [(820 + 26 * math.sin(a), 221 - 26 * math.cos(a)) for a in np.linspace(0, math.pi / 2, 10)]
    down = [(846, 400)]
    bend2 = [(820 + 26 * math.cos(a), 400 + 26 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 10)]
    back = [(320, 426), (1, 426)]
    route = path[:1] + [(820, 195)] + bend + down + bend2 + [(306, 426)]
    turn3 = [(306 - 26 * math.sin(a), 452 - 26 * math.cos(a)) for a in np.linspace(0, math.pi / 2, 10)]
    route += turn3 + [(280, 577)] + [(306 - 26 * math.cos(a), 577 + 26 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 10)][0:0]
    route += [(306 - 26 * math.cos(a), 570 + 26 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 10)] + [(1040, 596)]
    ops.append(op(8.5, -5, [route]))
    arrows = []
    for x, y, a in ((330, 195, 0), (640, 195, 0), (846, 330, 90), (700, 426, 180), (420, 426, 180), (430, 596, 0), (770, 596, 0)):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        arrows.append([(x + dx * c - dy * s, y + dx * s + dy * c) for dx, dy in ((-7, -6), (3, 0), (-7, 6))])
    ops.append(op(1.7, -11, arrows))
    ops.append(holes(5.5, -40, [(x, y) for x in (20, 300, 460, 620, 780, 980) for y in (20, 620)] + [(20, 330), (300, 330)]))
    ops.append(op(1.4, -3, [[(330 + i * 9, 384), (330 + i * 9, 402)] for i in range(52)]))
    scribe += [[(300, 0), (300, 640)], [(0, 195), (1000, 195)], [(0, 426), (1000, 426)], [(640, 0), (640, 640)]]
    write(folder, "floor", H, ops, scribe)


# ---------------------------------------------------------------- mould cavity for the toy car
def mould(folder):
    """Plan of the toy car measured from the photo of the finished parts, front at the bottom."""
    ops, scribe = [], []
    # car plan: 1 unit = 1 px of the photo crop, then scaled to the block
    s, ox, oy = 1.46, 420, 500
    T = lambda x, y: ((x - 153) * s + ox, (y - 265) * s + oy)
    body = Polygon([
        (36, 62), (246, 62), (246, 116), (182, 118), (178, 176), (240, 186), (211, 326), (186, 334), (186, 404), (246, 408),
        (246, 470), (60, 470), (60, 408), (122, 404), (122, 334), (95, 326), (62, 186), (124, 176), (120, 118), (36, 116),
    ])
    car = Polygon([T(*p) for p in body.exterior.coords]).buffer(-7).buffer(7).buffer(9).buffer(-9)

    # facing passes left over from squaring the block, as in the photo
    ops.append(op(66, -1.6, [[(66, 118), (1090, 118)], [(118, 232), (1090, 232)]]))
    ops.append(op(52, -2.4, [[(150, 930), (150, 60)], [(690, 950), (690, 40)]]))
    ops.append(op(58, -2.0, [[(92, 640), (520, 640)], [(62, 742), (560, 742)], [(120, 846), (470, 846)]]))
    ops.append(op(74, -1.2, [[(1090, 520), (820, 520)], [(1090, 660), (770, 660)]]))

    ops.append(op(17, -24, pocket(car, 17, 1.1)))
    ops.append(op(6.5, -23.6, [turn(car.buffer(-6.5, quad_segs=16).exterior)]))
    ends = [rounded(*T(36, 60), 24 * s, 62 * s, 10), rounded(*T(222, 60), 24 * s, 62 * s, 10)]
    ops.append(op(9, -40, [c for e in ends for c in pocket(e, 9, 1.0)]))
    cover = rounded(*T(131, 128), 44 * s, 116 * s, 12)
    ops.append(op(10, -42, pocket(cover, 10, 1.0)))
    cx, cy = T(152, 282)
    for r, z in ((32, -28), (26, -34), (20, -39), (13, -43)):
        ops.append(op(6, z, [spiral(cx, cy, 0.5, r - 6, 5) if r < 14 else circle(cx, cy, r - 6, 60)]))
    # square spiral on the nose
    nx, ny = T(154, 436)
    key, a = [], 27
    while a > 3:
        key += [(nx - a, ny - a), (nx + a, ny - a), (nx + a, ny + a), (nx - a + 8, ny + a), (nx - a + 8, ny - a + 8)]
        a -= 8
    ops.append(op(1.9, -31, [key]))
    # sprue, curved runner and gates to the wheel pins
    px, py = 806, 486
    top, low = T(180, 158), T(187, 366)
    bend = smooth_curve([top, (top[0] + 46, top[1] + 4), (600, 296), (700, 262), (782, 330), (812, 440), (px, py), (806, 560), (768, 660), (690, 712), (600, 680), (low[0] + 44, low[1] + 10), low])
    ops.append(op(12.5, -13, [bend], ball=True))
    ops.append(op(11, -13, [[(px - 62, py - 6), (px + 60, py + 10)]], ball=True))
    ops.append(op(5, -9, [[top, (top[0] + 40, top[1] + 3)], [low, (low[0] + 40, low[1] + 9)]]))
    ops.append(holes(19, -70, [(px, py)]))
    # vents
    vents = [[T(36, 80), (-40, T(36, 80)[1])], [T(66, 200), (-40, T(66, 200)[1])], [T(95, 320), (-40, T(95, 320)[1])], [T(60, 440), (-40, T(60, 440)[1])], [T(246, 440), (1040, T(246, 440)[1])], [T(246, 84), (1040, T(246, 84)[1])]]
    ops.append(op(2.4, -5, vents))
    ops.append(holes(46, -90, [(92, 92), (908, 908)]))
    scribe += [[(ox, -30), (ox, 1030)], [(-30, oy), (1030, oy)], circle(92, 92, 70, 60), circle(908, 908, 70, 60)]
    write(folder, "mould", 1000, ops, scribe)


if __name__ == "__main__":
    photo, folder = sys.argv[1:]
    bores(folder)
    wing(folder, photo)
    floor(folder)
    mould(folder)
