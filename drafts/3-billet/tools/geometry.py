"""Shared pocketing maths: turns a shape into contour-parallel paths for a round cutter."""
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import unary_union


def polygons(shape):
    if shape.is_empty:
        return []
    if isinstance(shape, Polygon):
        return [shape]
    return [p for p in getattr(shape, "geoms", []) if isinstance(p, Polygon) and not p.is_empty]


def turn_to(ring, near):
    """Closed ring as a point list that starts at the vertex closest to `near`."""
    pts = list(ring.coords)[:-1]
    if near is not None:
        k = min(range(len(pts)), key=lambda i: (pts[i][0] - near[0]) ** 2 + (pts[i][1] - near[1]) ** 2)
        pts = pts[k:] + pts[:k]
    return pts + [pts[0]]


def pocket(shape, r, step=1.05, tol=None):
    """
    Chains of points for the centre of a cutter of radius r clearing `shape`.
    Passes run from the middle outwards, so the last one finishes the wall.
    Where the straight move between two passes stays inside the pocket the cutter
    just keeps cutting; otherwise it lifts, which starts a new chain.
    """
    tol = r * 0.035 if tol is None else tol
    chains = []
    for region in sorted(polygons(shape.buffer(0)), key=lambda p: (round(p.centroid.x, 3), p.centroid.y)):
        safe = region.buffer(-r * 0.985, quad_segs=16)
        rings, inset = [], r
        while True:
            level = region.buffer(-inset, quad_segs=16)
            parts = polygons(level)
            if not parts:
                break
            for part in parts:
                rings.append((inset, part.exterior.simplify(tol)))
                rings.extend((inset, hole.simplify(tol)) for hole in part.interiors)
            inset += r * step
        if not rings:
            continue
        rings.sort(key=lambda x: -x[0])
        # visit nearest rings first, but never a wall pass before the ring inside it
        todo, at, chain = rings[:], None, []
        while todo:
            depth = todo[0][0]
            same = [x for x in todo if abs(x[0] - depth) < 1e-9]
            best = min(same, key=lambda x: 0 if at is None else x[1].distance(Point(at)))
            todo.remove(best)
            pts = turn_to(best[1], at)
            if chain and safe.contains(LineString([at, pts[0]])):
                chain += pts
            else:
                if chain:
                    chains.append(chain)
                chain = pts
            at = chain[-1]
        chains.append(chain)
    return chains


def cleared(chains, r):
    return unary_union([LineString(c).buffer(r, quad_segs=16) for c in chains if len(c) > 1])


def pack(points, scale=1000):
    """Flat list of whole numbers, first point then steps, to keep the files small."""
    out, px, py = [], 0, 0
    for x, y in points:
        x, y = round(x * scale), round(y * scale)
        if out and x == px and y == py:
            continue
        out += [x - px, y - py]
        px, py = x, y
    return out
