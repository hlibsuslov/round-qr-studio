import type { ShapeType } from './qr-shape.ts';

// The outlines that are more than one formula. One list of curves gives both the SVG path and the
// answer to "is this point inside?", so the paper and what is drawn on it can never disagree.

type Point = readonly [number, number];
/** Where a line starts, then where it goes: two numbers for a straight piece, six for a curve. */
type Outline = readonly [Point, ...(readonly number[])[]];

/** Eight round petals: `far` from the middle at their tips, `near` where they meet. */
function flower(near: number, far: number): Outline {
  const half = Math.PI / 8;
  const valley = (k: number): Point => [
    380 + near * Math.sin((2 * k + 1) * half),
    380 - near * Math.cos((2 * k + 1) * half),
  ];
  // The circle through two valleys and the tip between them.
  const rise = far - near * Math.cos(half);
  const chord = near * Math.sin(half);
  const radius = (chord ** 2 + rise ** 2) / (2 * rise);
  const pieces: number[][] = [];
  for (let k = 0; k < 8; k++) {
    const middle = 2 * (k + 1) * half;
    const [cx, cy] = [
      380 + (far - radius) * Math.sin(middle),
      380 - (far - radius) * Math.cos(middle),
    ];
    const [ax, ay] = valley(k);
    const from = Math.atan2(ay - cy, ax - cx);
    const [bx, by] = valley(k + 1);
    let sweep = Math.atan2(by - cy, bx - cx) - from;
    while (sweep < 0) sweep += 2 * Math.PI;
    const reach = (4 / 3) * Math.tan(sweep / 8) * radius; // two curves per petal
    for (let i = 0; i < 2; i++) {
      const a = from + (sweep / 2) * i;
      const b = a + sweep / 2;
      const [px, py] = [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
      const [qx, qy] = [cx + radius * Math.cos(b), cy + radius * Math.sin(b)];
      pieces.push([
        px - reach * Math.sin(a),
        py + reach * Math.cos(a),
        qx + reach * Math.sin(b),
        qy - reach * Math.cos(b),
        qx,
        qy,
      ]);
    }
  }
  return [valley(0), ...pieces];
}

const OUTLINES = {
  heart: [
    [380, 742],
    [330, 706, 18, 500, 18, 246],
    [18, 112, 112, 22, 226, 22],
    [292, 22, 350, 48, 380, 98],
    [410, 48, 468, 22, 534, 22],
    [648, 22, 742, 112, 742, 246],
    [742, 500, 430, 706, 380, 742],
  ],
  flower: flower(318, 360),
  shield: [
    [380, 20],
    [470, 74, 590, 96, 704, 96],
    [704, 370],
    [704, 560, 560, 690, 380, 740],
    [200, 690, 56, 560, 56, 370],
    [56, 96],
    [170, 96, 290, 74, 380, 20],
  ],
  bubble: [
    [130, 26],
    [630, 26],
    [691, 26, 740, 75, 740, 136],
    [740, 526],
    [740, 587, 691, 636, 630, 636],
    [330, 636],
    [286, 690, 232, 724, 160, 738],
    [184, 706, 190, 672, 184, 636],
    [130, 636],
    [69, 636, 20, 587, 20, 526],
    [20, 136],
    [20, 75, 69, 26, 130, 26],
  ],
} satisfies Partial<Record<ShapeType, Outline>>;

export type OutlineShape = keyof typeof OUTLINES;
export const isOutline = (shape: ShapeType): shape is OutlineShape =>
  shape in OUTLINES;

const round = (value: number) => +value.toFixed(1);
export function outlinePath(shape: OutlineShape) {
  const [start, ...pieces]: Outline = OUTLINES[shape];
  return `M${start.map(round).join(' ')}${pieces
    .map(
      (piece) => (piece.length === 2 ? 'L' : 'C') + piece.map(round).join(' '),
    )
    .join('')}Z`;
}

const PIECES = 10; // straight pieces per curve: never more than a pixel off
const polygons = new Map<OutlineShape, Point[]>();
function polygonOf(shape: OutlineShape) {
  let polygon = polygons.get(shape);
  if (!polygon) {
    const [start, ...pieces]: Outline = OUTLINES[shape];
    polygon = [start];
    for (const piece of pieces) {
      const [x0, y0] = polygon[polygon.length - 1];
      if (piece.length === 2) polygon.push([piece[0], piece[1]]);
      else
        for (let i = 1; i <= PIECES; i++) {
          const t = i / PIECES;
          const u = 1 - t;
          const at = (p: number, a: number, b: number, q: number) =>
            u ** 3 * p + 3 * u * u * t * a + 3 * u * t * t * b + t ** 3 * q;
          polygon.push([
            at(x0, piece[0], piece[2], piece[4]),
            at(y0, piece[1], piece[3], piece[5]),
          ]);
        }
    }
    polygons.set(shape, polygon);
  }
  return polygon;
}

/** Whether a point lies inside an outline, at least `inset` away from its edge. */
export function insideOutline(
  shape: OutlineShape,
  x: number,
  y: number,
  inset: number,
) {
  const polygon = polygonOf(shape);
  let inside = false;
  for (let i = 0, k = polygon.length - 1; i < polygon.length; k = i++) {
    const [ax, ay] = polygon[k];
    const [bx, by] = polygon[i];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
      inside = !inside;
  }
  if (!inside) return false;
  for (let i = 0, k = polygon.length - 1; i < polygon.length; k = i++) {
    const [ax, ay] = polygon[k];
    const [bx, by] = polygon[i];
    const length = (bx - ax) ** 2 + (by - ay) ** 2;
    const share = length
      ? Math.max(
          0,
          Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length),
        )
      : 0;
    const dx = ax + share * (bx - ax) - x;
    const dy = ay + share * (by - ay) - y;
    if (dx * dx + dy * dy < inset * inset) return false;
  }
  return true;
}
