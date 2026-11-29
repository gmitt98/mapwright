// Drawing for the component types beyond a plain circle: build/buy/outsource rings,
// submap marks and pipeline boxes. Styled with attributes only, like render.ts.
import type { Point, Pos } from './model';
import { svgEl } from './render';

const INK = '#111';
/** How far below its parent's line a pipeline variant is drawn, in map pixels. */
export const PIPE_DROP = 13;
const HALO: Record<NonNullable<Point['method']>, string> = {
  build: '#dcdcdc',
  buy: '#9c9c9c',
  outsource: '#333333',
};

/** Shaded ring behind a point: light = build, mid = buy, dark = outsource (as OWM draws them). */
export function methodRing(px: Pos, method: NonNullable<Point['method']>): SVGCircleElement {
  return svgEl('circle', { cx: px.x, cy: px.y, r: 14, fill: HALO[method], 'pointer-events': 'none' });
}

/** A dot inside the circle marks a component that stands for another map. */
export function submapDot(px: Pos, ink: string): SVGCircleElement {
  return svgEl('circle', { cx: px.x, cy: px.y, r: 3, fill: ink, 'pointer-events': 'none' });
}

/** The box that holds a pipeline's variants. Its top edge runs through the parent. */
export function pipelineBox(
  parent: Pos,
  variants: Pos[],
): { box: SVGRectElement; edges: Array<[Pos, Pos]>; area: { l: number; t: number; r: number; b: number } } {
  const xs = [parent.x, ...variants.map((v) => v.x)];
  const l = Math.min(...xs) - 16;
  const r = Math.max(...xs) + 16;
  const t = parent.y;
  const b = parent.y + PIPE_DROP * 2;
  const box = svgEl('rect', {
    x: l, y: t, width: r - l, height: b - t, fill: '#fff', stroke: INK, 'stroke-width': 1.2, 'pointer-events': 'none',
  });
  const corners: Pos[] = [{ x: l, y: t }, { x: r, y: t }, { x: r, y: b }, { x: l, y: b }];
  return { box, edges: corners.map((c, i) => [c, corners[(i + 1) % 4]]), area: { l, t, r, b } };
}

/** A pipeline's parent is drawn as a small square instead of a circle. */
export function pipelineSquare(px: Pos, attrs: Record<string, string | number>): SVGRectElement {
  return svgEl('rect', { x: px.x - 6, y: px.y - 6, width: 12, height: 12, fill: '#fff', ...attrs });
}
