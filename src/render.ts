import {
  clamp01, convexHull, goneAt, isNewAt, notesAt, pointsAt, positionAt, variantsOf, type Point, type Pos, type WMap,
} from './model';
import { methodRing, PIPE_DROP, pipelineBox, pipelineSquare, submapDot } from './marks';
import { placeLabels, textWidth, type LabelItem, type LabelPlace, type Rect } from './labels';
import type { Selection } from './store';

// All styling is done with SVG attributes (no CSS classes) so a map serialises
// to a standalone image unchanged.
// On screen the map is drawn at the size of its container, one unit per pixel, so text
// keeps a fixed readable size. Exports always use EXPORT_SIZE.
export const EXPORT_SIZE = { w: 1000, h: 700 };
const size = { ...EXPORT_SIZE };
export function setSize(w: number, h: number): void {
  size.w = Math.max(520, Math.round(w));
  size.h = Math.max(360, Math.round(h));
}
export const getSize = (): { w: number; h: number } => ({ ...size });
/** Runs a drawing function at the fixed export size, then restores the screen size. */
export function atExportSize<T>(fn: () => T): T {
  const screen = { ...size };
  Object.assign(size, EXPORT_SIZE);
  try {
    return fn();
  } finally {
    Object.assign(size, screen);
  }
}
const M = { l: 70, t: 44, r: 30, b: 70 };
const FONT = 'Helvetica, Arial, sans-serif';
const INK = '#111';
const ACCENT = '#1a73e8';
const EVOLVE = '#d62828';
const R = 7;
export const LABEL_DX = 11;
export const LABEL_DY = -9;
export const FONT_SIZE = 13;
const GROUP_FONT = 12;
const STAGES: Array<[number, string]> = [
  [0, 'Genesis'],
  [0.175, 'Custom Built'],
  [0.4, 'Product (+rental)'],
  [0.7, 'Commodity (+utility)'],
];

export interface RenderOpts {
  title?: string;
  sel?: Selection;
  connectFrom?: string | null;
  /** Point that gets the blue drag-to-link handle. */
  handleFor?: string;
}

type Attrs = Record<string, string | number>;

export function svgEl<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Attrs = {},
  text?: string,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text !== undefined) node.textContent = text;
  return node;
}

export function toPx(pos: Pos): Pos {
  return { x: M.l + pos.x * (size.w - M.l - M.r), y: M.t + pos.y * (size.h - M.t - M.b) };
}
export function fromPx(px: Pos): Pos {
  return {
    x: clamp01((px.x - M.l) / (size.w - M.l - M.r)),
    y: clamp01((px.y - M.t) / (size.h - M.t - M.b)),
  };
}

const label = (x: number, y: number, text: string, extra: Attrs = {}) =>
  svgEl('text', { x, y, 'font-family': FONT, 'font-size': FONT_SIZE, fill: INK, ...extra }, text);

function axes(title?: string): SVGGElement {
  const g = svgEl('g');
  const left = M.l;
  const right = size.w - M.r;
  const top = M.t;
  const bottom = size.h - M.b;
  g.append(svgEl('rect', { x: 0, y: 0, width: size.w, height: size.h, fill: '#fff', 'data-bg': '1' }));
  if (title) g.append(label(left, 26, title, { 'font-size': 16, 'font-weight': 'bold' }));
  for (const [x, name] of STAGES) {
    const px = toPx({ x, y: 0 }).x;
    if (x > 0) {
      g.append(
        svgEl('line', { x1: px, y1: top, x2: px, y2: bottom, stroke: '#999', 'stroke-dasharray': '4 5' }),
      );
    }
    g.append(label(px + 4, bottom + 20, name, { 'font-size': 12 }));
  }
  const line = { stroke: INK, 'stroke-width': 1.5 };
  g.append(svgEl('line', { x1: left, y1: top, x2: left, y2: bottom, ...line }));
  g.append(svgEl('line', { x1: left, y1: bottom, x2: right, y2: bottom, ...line }));
  g.append(svgEl('path', { d: `M${right + 10} ${bottom} l-10 -5 v10 z`, fill: INK }));
  g.append(label(right, bottom + 46, 'Evolution', { 'text-anchor': 'end', 'font-weight': 'bold' }));
  const vertical = (y: number, text: string, extra: Attrs = {}) =>
    label(0, 0, text, { transform: `translate(${left - 14} ${y}) rotate(-90)`, ...extra });
  g.append(vertical((top + bottom) / 2, 'Value Chain', { 'text-anchor': 'middle', 'font-weight': 'bold' }));
  g.append(vertical(top, 'Visible', { 'text-anchor': 'end', 'font-size': 12 }));
  g.append(vertical(bottom, 'Invisible', { 'text-anchor': 'start', 'font-size': 12 }));
  return g;
}

function groupShape(pts: Pos[], color: string, id: string, selected: boolean): SVGGElement {
  const g = svgEl('g', { opacity: 0.38, 'data-group': id });
  const pad = 58;
  const hull = convexHull(pts);
  const d = hull.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
  if (hull.length === 1) {
    g.append(svgEl('circle', { cx: hull[0].x, cy: hull[0].y, r: pad / 2, fill: color }));
  } else {
    g.append(
      svgEl('path', {
        d: hull.length > 2 ? `${d} Z` : d,
        fill: hull.length > 2 ? color : 'none',
        stroke: color,
        'stroke-width': pad,
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round',
      }),
    );
  }
  if (selected) g.setAttribute('opacity', '0.6');
  return g;
}

/** Red dashed arrow from a point's previous position to where this step moved it. */
function evolveArrow(from: Pos, to: Pos): SVGGElement {
  const g = svgEl('g');
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  g.append(
    svgEl('circle', {
      cx: from.x, cy: from.y, r: R, fill: '#fff', stroke: '#888', 'stroke-width': 1.5, 'stroke-dasharray': '3 2',
    }),
  );
  if (len < R * 2 + 12) return g;
  const ux = dx / len;
  const uy = dy / len;
  const tip = { x: to.x - ux * (R + 2), y: to.y - uy * (R + 2) };
  const base = { x: tip.x - ux * 10, y: tip.y - uy * 10 };
  g.append(
    svgEl('line', {
      x1: from.x + ux * R, y1: from.y + uy * R, x2: base.x, y2: base.y,
      stroke: EVOLVE, 'stroke-width': 1.5, 'stroke-dasharray': '6 4',
    }),
  );
  g.append(
    svgEl('path', {
      d: `M${tip.x} ${tip.y} L${base.x - uy * 5} ${base.y + ux * 5} L${base.x + uy * 5} ${base.y - ux * 5} Z`,
      fill: EVOLVE,
    }),
  );
  return g;
}

// Label positions from the most recent on-screen drawing, for editing and dragging labels.
let lastPlaces = new Map<string, LabelPlace>();

/** Offset from a point to the left end of its label's baseline, as last drawn on screen. */
export function labelStart(p: Point): Pos {
  const place = lastPlaces.get(p.id);
  if (!place) return labelOffset(p);
  const shift = place.anchor === 'end' ? place.w : place.anchor === 'middle' ? place.w / 2 : 0;
  return { x: place.x - shift, y: place.y };
}

/** A point's position in map pixels. Pipeline variants sit just below their parent's line. */
export function pxAt(map: WMap, p: Point, stepIdx: number): Pos {
  const px = toPx(positionAt(map, p, stepIdx));
  return p.pipelineOf ? { x: px.x, y: px.y + PIPE_DROP } : px;
}

/** Default label offset, used where no automatic placement applies. */
function labelOffset(p: Point): Pos {
  if (p.labelAt) return p.labelAt;
  if (p.kind === 'anchor') return { x: -textWidth(p.label, FONT_SIZE, true) / 2, y: -12 };
  // Clear of the inertia bar when there is one.
  return { x: LABEL_DX + (p.inertia ? 12 : 0), y: LABEL_DY };
}

function removedGhost(p: Point, px: Pos): SVGGElement {
  const g = svgEl('g', { opacity: 0.55 });
  g.append(
    svgEl('circle', {
      cx: px.x, cy: px.y, r: R, fill: '#fff', stroke: EVOLVE, 'stroke-width': 1.5, 'stroke-dasharray': '3 2',
      'data-point': p.id,
    }),
  );
  g.append(svgEl('path', { d: `M${px.x - 4} ${px.y - 4} l8 8 m0 -8 l-8 8`, stroke: EVOLVE, 'stroke-width': 1.5 }));
  const off = labelOffset(p);
  g.append(
    label(px.x + off.x, px.y + off.y, p.label, {
      fill: EVOLVE, 'text-decoration': 'line-through', 'pointer-events': 'none',
    }),
  );
  return g;
}

/** Draws one map at one step into a group of the current size. */
export function buildMap(map: WMap, stepIdx: number, opts: RenderOpts = {}): SVGGElement {
  const root = axes(opts.title);
  const sel = opts.sel;
  const at = new Map<string, Pos>();
  for (const p of pointsAt(map, stepIdx)) at.set(p.id, pxAt(map, p, stepIdx));

  // Group names are drawn after the links (so they sit on top) and point labels avoid them.
  const groupLabels: SVGTextElement[] = [];
  const blocked: Rect[] = [];
  for (const group of map.groups) {
    const pts = group.pointIds.map((id) => at.get(id)).filter((p): p is Pos => !!p);
    if (pts.length === 0) continue;
    root.append(groupShape(pts, group.color, group.id, sel?.group === group.id));
    if (group.label) {
      const top = pts.reduce((a, b) => (b.y < a.y ? b : a));
      const x = top.x + (group.labelAt?.x ?? 0);
      const y = top.y - 36 + (group.labelAt?.y ?? 0);
      const half = textWidth(group.label, GROUP_FONT, true) / 2 + 3;
      blocked.push({ l: x - half, t: y - GROUP_FONT, r: x + half, b: y + 4 });
      groupLabels.push(
        label(x, y, group.label, {
          'text-anchor': 'middle', 'font-weight': 'bold', 'font-size': GROUP_FONT,
          fill: group.labelColor ?? INK, 'data-grouplabel': group.id,
        }),
      );
    }
  }

  for (const link of map.links) {
    const a = at.get(link.from);
    const b = at.get(link.to);
    if (!a || !b) continue;
    const selected = sel?.link === link.id;
    const coords = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    root.append(
      svgEl('line', { ...coords, stroke: selected ? ACCENT : INK, 'stroke-width': selected ? 2.5 : 1.2 }),
    );
    // Wide invisible line so thin links are easy to click.
    root.append(
      svgEl('line', { ...coords, stroke: '#000', 'stroke-opacity': 0, 'stroke-width': 12, 'data-link': link.id }),
    );
  }

  const moves = stepIdx > 0 ? map.steps[stepIdx - 1]?.moves ?? {} : {};
  // Everything a label should keep clear of: links, evolution arrows, points and ghosts.
  const segments: Array<[Pos, Pos]> = [];
  const arrows: SVGGElement[] = [];
  const dots: Pos[] = [...at.values()];
  for (const link of map.links) {
    const a = at.get(link.from);
    const b = at.get(link.to);
    if (a && b) segments.push([a, b]);
  }
  for (const p of map.points) {
    const to = at.get(p.id);
    if (!moves[p.id] || !to) continue;
    const from = pxAt(map, p, stepIdx - 1);
    arrows.push(evolveArrow(from, to));
    segments.push([from, to]);
    dots.push(from);
  }
  // Pipeline boxes sit over the links, under the points.
  const pipelines = new Set<string>();
  for (const p of map.points) {
    const parentPx = at.get(p.id);
    const variants = variantsOf(map, p.id).map((v) => at.get(v.id)).filter((v): v is Pos => !!v);
    if (!parentPx || variants.length === 0) continue;
    pipelines.add(p.id);
    const { box, edges, area } = pipelineBox(parentPx, variants);
    root.append(box);
    segments.push(...edges);
    blocked.push(area); // labels go outside the box
  }
  root.append(...arrows);
  const items: LabelItem[] = [];
  for (const p of map.points) {
    const px = at.get(p.id);
    if (!px) continue;
    const pad = (p.inertia ? 12 : 0) + (p.method ? 7 : 0);
    items.push({ id: p.id, at: px, text: p.label, isAnchor: p.kind === 'anchor', pad, fixed: p.labelAt });
  }
  const places = placeLabels(
    items, segments, dots, { l: M.l + 2, t: 6, r: size.w - 4, b: size.h - M.b - 2 }, FONT_SIZE, blocked,
  );
  root.append(...groupLabels);
  if (opts.sel) lastPlaces = places;

  for (const p of map.points) {
    const px = at.get(p.id);
    if (!px) {
      // Removed in this step: left as a struck-through ghost so the change is visible.
      if (stepIdx > 0 && goneAt(map, p) === stepIdx) root.append(removedGhost(p, pxAt(map, p, stepIdx)));
      continue;
    }
    const selected = sel?.points.includes(p.id) || opts.connectFrom === p.id;
    const ink = isNewAt(map, p, stepIdx) ? EVOLVE : INK;
    const anchor = p.kind === 'anchor';
    const outline = { stroke: selected ? ACCENT : ink, 'stroke-width': selected ? 3 : 1.5, 'data-point': p.id };
    if (p.method) root.append(methodRing(px, p.method));
    if (pipelines.has(p.id)) {
      root.append(pipelineSquare(px, outline));
    } else {
      root.append(
        svgEl('circle', {
          cx: px.x, cy: px.y, r: R, fill: '#fff', 'fill-opacity': anchor ? 0 : 1,
          'stroke-opacity': anchor && !selected ? 0 : 1, ...outline,
        }),
      );
    }
    if (p.kind === 'submap') root.append(submapDot(px, ink));
    if (opts.handleFor === p.id) {
      const hx = px.x + 22;
      const hy = px.y + 25;
      root.append(svgEl('circle', { cx: hx, cy: hy, r: 9, fill: ACCENT, 'data-handle': p.id }));
      root.append(
        svgEl('path', {
          d: `M${hx - 5} ${hy} h10 M${hx} ${hy - 5} v10`, stroke: '#fff', 'stroke-width': 2, 'pointer-events': 'none',
        }),
      );
    }
    if (p.inertia) root.append(svgEl('rect', { x: px.x + R + (p.method ? 14 : 9), y: px.y - 11, width: 5, height: 22, fill: ink }));
    const place = places.get(p.id) ?? { ...labelOffset(p), anchor: 'start' as const };
    root.append(
      label(px.x + place.x, px.y + place.y, p.label, {
        'data-label': p.id, fill: ink, 'text-anchor': place.anchor,
        ...(anchor ? { 'font-weight': 'bold' } : {}),
      }),
    );
  }

  for (const note of notesAt(map, stepIdx)) {
    const px = toPx(note);
    const lines = note.text.split('\n');
    const selected = sel?.note === note.id;
    if (note.bg || selected) {
      const width = Math.max(...lines.map((line) => textWidth(line, FONT_SIZE, false)));
      root.append(
        svgEl('rect', {
          x: px.x - 7, y: px.y - FONT_SIZE - 5, width: width + 14, height: lines.length * FONT_SIZE * 1.25 + 11,
          rx: 3, fill: note.bg ?? '#fff', 'fill-opacity': note.bg ? 1 : 0,
          stroke: selected ? ACCENT : 'none', 'stroke-dasharray': '4 3', 'data-note': note.id,
        }),
      );
    }
    const text = label(px.x, px.y, '', {
      'data-note': note.id,
      'pointer-events': 'bounding-box',
      fill: note.color ?? '#333',
    });
    lines.forEach((line, i) => {
      text.append(svgEl('tspan', { x: px.x, dy: i ? '1.25em' : 0 }, line || '\u00a0'));
    });
    root.append(text);
  }
  return root;
}
