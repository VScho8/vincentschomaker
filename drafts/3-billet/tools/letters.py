"""
Toolpaths for every letter that is milled on the page.

    pip install fonttools shapely
    python letters.py Archivo[wdth,wght].ttf ../paths/letters.json

Coordinates are in thousandths of an em, y down, with the baseline at 0.
"""
import json
import sys

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from shapely.geometry import Point, Polygon
from shapely.ops import nearest_points, unary_union

from geometry import cleared, pack, pocket, polygons, turn_to

TEXT = [
    "Vincent Schomaker", "Selected Projects.", "Adjustable Cylinder Scrubbing Tool",
    "Formula SAE", "Ingenics Consulting", "Injection Moulding", "Let's connect.",
]
WIDTH, WEIGHT = 125, 800
ROUGH, FINE = 0.08, 0.034  # cutter radii in em: one clears the strokes, one finishes the walls


def curve(p0, p1, p2, p3, n):
    for i in range(1, n + 1):
        t = i / n
        u = 1 - t
        yield tuple(u**3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t**3 * d for a, b, c, d in zip(p0, p1, p2, p3))


def outline(glyphs, name, n=14):
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    rings, at, ring = [], None, []
    for op, args in pen.value:
        if op == "moveTo":
            ring, at = [args[0]], args[0]
        elif op == "lineTo":
            ring.append(args[0]); at = args[0]
        elif op == "curveTo":
            ring += curve(at, *args, n); at = args[-1]
        elif op == "qCurveTo":
            pts = list(args)
            for i, c in enumerate(pts[:-1]):
                end = pts[-1] if i == len(pts) - 2 else tuple((a + b) / 2 for a, b in zip(c, pts[i + 1]))
                c1 = tuple(a + 2 / 3 * (b - a) for a, b in zip(at, c))
                c2 = tuple(e + 2 / 3 * (b - e) for e, b in zip(end, c))
                ring += curve(at, c1, c2, end, n); at = end
        elif op in ("closePath", "endPath"):
            rings.append(ring)
    return rings


def rest_passes(shape, rough, r):
    """The wall pass, plus whatever the big cutter could not reach."""
    done, chains, at = cleared(rough, ROUGH) if rough else Polygon(), [], None
    for part in polygons(shape):
        inset = r
        while True:
            level = polygons(part.buffer(-inset, quad_segs=16))
            if not level:
                break
            for p in level:
                for ring in [p.exterior, *p.interiors]:
                    ring = ring.simplify(r * 0.03)
                    if inset > r and ring.difference(done).length < r:
                        continue
                    chains.append(turn_to(ring, at)); at = chains[-1][-1]
            inset += r * 1.05
    # last crumbs between passes: run the small cutter along each one
    safe = shape.buffer(-r, quad_segs=16)
    for crumb in polygons(shape.buffer(-r).buffer(r * 0.999).difference(unary_union([done, cleared(chains, r)]))):
        if crumb.area < 1e-7 or safe.is_empty:
            continue
        box = crumb.minimum_rotated_rectangle
        (x0, y0), (x1, y1), (x2, y2) = list(box.exterior.coords)[:3] if box.geom_type == "Polygon" else [crumb.centroid.coords[0]] * 3
        long_side = (x1 - x0) ** 2 + (y1 - y0) ** 2 > (x2 - x1) ** 2 + (y2 - y1) ** 2
        end = ((x1 + x2) / 2, (y1 + y2) / 2) if long_side else ((x0 + x1) / 2, (y0 + y1) / 2)
        c = crumb.centroid
        run = [nearest_points(safe, Point(p))[0].coords[0] for p in (end, (c.x, c.y), (2 * c.x - end[0], 2 * c.y - end[1]))]
        chains.insert(0, [run[0], run[1], (run[2][0] + 1e-3, run[2][1])])
    return chains[::-1]


def main(font_path, out_path):
    font = instantiateVariableFont(TTFont(font_path), {"wdth": WIDTH, "wght": WEIGHT})
    glyphs, cmap, em = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm
    out = {"rough": round(ROUGH * 1000), "fine": round(FINE * 1000), "ascent": round(font["hhea"].ascent / em * 1000), "glyphs": {}}
    worst = 0
    for ch in sorted(set("".join(TEXT)) - {" "}):
        name = cmap[ord(ch)]
        rings = [[(x / em, -y / em) for x, y in r] for r in outline(glyphs, name)]
        shape = Polygon()  # even-odd: counters punch holes in the body
        for r in sorted((Polygon(r).buffer(0) for r in rings), key=lambda p: -p.area):
            shape = shape.symmetric_difference(r)
        rough = pocket(shape, ROUGH, 1.0)
        fine = rest_passes(shape, rough, FINE)
        reach = shape.buffer(-FINE, quad_segs=16).buffer(FINE, quad_segs=16)
        got = unary_union([cleared(rough, ROUGH) if rough else Polygon(), cleared(fine, FINE)])
        worst = max(worst, reach.difference(got.buffer(0.001)).area / reach.area)
        lines = [r for p in polygons(shape.simplify(0.0012)) for r in [p.exterior, *p.interiors]]
        out["glyphs"][ch] = {
            "adv": round(glyphs[name].width / em * 1000),
            "rough": [pack(c) for c in rough],
            "fine": [pack(c) for c in fine],
            "scribe": [pack(r.coords) for r in lines],
        }
    json.dump(out, open(out_path, "w"), separators=(",", ":"), ensure_ascii=False)
    print(len(out["glyphs"]), "letters, worst uncut share", f"{worst:.4f}")


if __name__ == "__main__":
    main(*sys.argv[1:])
