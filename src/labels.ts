// Chooses where each point's label goes so it avoids links, arrows, points and other labels.
import type { Pos } from './model';

export type Anchor = 'start' | 'middle' | 'end';
/** Label position as an offset from its point, plus the text's width. */
export interface LabelPlace extends Pos {
  anchor: Anchor;
  w: number;
}
export interface LabelItem {
  id: string;
  at: Pos;
  text: string;
  isAnchor: boolean;
  /** Extra room to leave on the right of the point, for an inertia bar or a method ring. */
  pad: number;
  /** A position the user chose by dragging; never moved automatically. */
  fixed?: Pos;
}
export interface Rect {
  l: number;
  t: number;
  r: number;
  b: number;
}

const FONT = 'px Helvetica, Arial, sans-serif';
let ctx: CanvasRenderingContext2D | null | undefined;

export function textWidth(text: string, size: number, bold: boolean): number {
  if (ctx === undefined) ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return text.length * size * 0.56;
  ctx.font = `${bold ? 'bold ' : ''}${size}${FONT}`;
  return ctx.measureText(text).width;
}

// In order of preference: right of the point first, as Wardley draws them.
const AROUND: Array<[Anchor, number, number]> = [
  ['start', 11, -9], ['start', 11, 19], ['end', -11, -9], ['end', -11, 19],
  ['start', 14, 4], ['end', -14, 4], ['middle', 0, -14], ['middle', 0, 25],
  // Further out, for busy hubs where every near spot has a line through it.
  ['start', 22, -24], ['end', -22, -24], ['start', 22, 34], ['end', -22, 34],
  ['middle', 0, -30], ['middle', 0, 42], ['start', 34, -40], ['end', -34, -40],
  ['start', 34, 50], ['end', -34, 50], ['middle', 0, -50], ['middle', 0, 62],
];
const ANCHOR_AROUND: Array<[Anchor, number, number]> = [
  ['middle', 0, -12], ['middle', 0, 24], ['start', 13, 4], ['end', -13, 4],
];

function rectOf(at: Pos, place: LabelPlace, size: number): Rect {
  const left = at.x + place.x - (place.anchor === 'end' ? place.w : place.anchor === 'middle' ? place.w / 2 : 0);
  const base = at.y + place.y;
  return { l: left - 2, t: base - size, r: left + place.w + 2, b: base + 4 };
}

const overlap = (a: Rect, b: Rect): boolean => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/** Liang-Barsky: does the segment pass through the rectangle? */
function crosses(a: Pos, b: Pos, r: Rect): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const edges: Array<[number, number]> = [
    [-dx, a.x - r.l], [dx, r.r - a.x], [-dy, a.y - r.t], [dy, r.b - a.y],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

export function placeLabels(
  items: LabelItem[],
  segments: Array<[Pos, Pos]>,
  dots: Pos[],
  bounds: Rect,
  size: number,
  blocked: Rect[] = [],
): Map<string, LabelPlace> {
  const out = new Map<string, LabelPlace>();
  const taken: Rect[] = [...blocked];
  const widths = new Map(items.map((i) => [i.id, textWidth(i.text, size, i.isAnchor)]));
  for (const item of items.filter((i) => i.fixed)) {
    const place: LabelPlace = { x: item.fixed!.x, y: item.fixed!.y, anchor: 'start', w: widths.get(item.id)! };
    out.set(item.id, place);
    taken.push(rectOf(item.at, place, size));
  }
  for (const item of items.filter((i) => !i.fixed)) {
    const w = widths.get(item.id)!;
    let best: LabelPlace | undefined;
    let bestCost = Infinity;
    (item.isAnchor ? ANCHOR_AROUND : AROUND).forEach(([anchor, dx, dy], rank) => {
      const place: LabelPlace = { anchor, x: dx + (anchor === 'start' ? item.pad : anchor === 'end' ? -item.pad / 2 : 0), y: dy, w };
      const rect = rectOf(item.at, place, size);
      let cost = rank * 0.4;
      for (const [a, b] of segments) if (crosses(a, b, rect)) cost += 10;
      for (const d of dots) {
        if (d !== item.at && d.x > rect.l - 8 && d.x < rect.r + 8 && d.y > rect.t - 8 && d.y < rect.b + 8) cost += 8;
      }
      for (const other of taken) if (overlap(rect, other)) cost += 8;
      if (rect.l < bounds.l || rect.r > bounds.r || rect.t < bounds.t || rect.b > bounds.b) cost += 25;
      if (cost < bestCost) {
        bestCost = cost;
        best = place;
      }
    });
    if (best) {
      out.set(item.id, best);
      taken.push(rectOf(item.at, best, size));
    }
  }
  return out;
}
