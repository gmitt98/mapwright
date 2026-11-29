import { editInline } from './inlineEdit';
import { pointsAt, positionAt, stepIdAt, uid, visibleAt, type Group, type Note, type Point, type Pos, type WMap } from './model';
import { FONT_SIZE, fromPx, labelStart, svgEl, toPx } from './render';
import { activeMap, checkpoint, emptySel, mutate, save, setUi, touch, ui } from './store';

type Drag =
  | { kind: 'points'; start: Pos; origin: Map<string, Pos>; moved: boolean }
  | { kind: 'note'; start: Pos; note: Note; origin: Pos; moved: boolean }
  | { kind: 'label'; start: Pos; point: Point; origin: Pos; moved: boolean }
  | { kind: 'grouplabel'; start: Pos; group: Group; origin: Pos; moved: boolean }
  | { kind: 'link'; start: Pos; from: string; line: SVGLineElement }
  | { kind: 'marquee'; start: Pos; rect: SVGRectElement; keep: string[] };

function svgPoint(svg: SVGSVGElement, e: MouseEvent): Pos {
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  return { x: p.x, y: p.y };
}

const dataId = (target: Element, name: string): string | null =>
  target.closest(`[data-${name}]`)?.getAttribute(`data-${name}`) ?? null;

/** Opens a text box whose first text baseline starts at the given map coordinate. */
function editAt(
  svg: SVGSVGElement,
  baseline: Pos,
  value: string,
  multiline: boolean,
  onCommit: (value: string) => void,
): void {
  const ctm = svg.getScreenCTM();
  if (!ctm) return;
  const at = new DOMPoint(baseline.x, baseline.y).matrixTransform(ctm);
  const fontPx = Math.max(12, FONT_SIZE * ctm.a);
  editInline({ left: at.x - 4, top: at.y - fontPx - 3, fontPx, value, multiline, onCommit });
}

export function editPointLabel(svg: SVGSVGElement, map: WMap, point: Point): void {
  const px = toPx(positionAt(map, point, ui.step));
  const off = labelStart(point);
  editAt(svg, { x: px.x + off.x, y: px.y + off.y }, point.label, false, (value) =>
    mutate(() => (point.label = value)),
  );
}

export function editNote(svg: SVGSVGElement, map: WMap, note: Note): void {
  editAt(svg, toPx(note), note.text, true, (value) =>
    mutate(() => {
      if (value) note.text = value;
      else map.notes = map.notes.filter((n) => n.id !== note.id);
    }),
  );
}

function addNote(svg: SVGSVGElement, map: WMap, px: Pos): void {
  const stepId = stepIdAt(map, ui.step);
  setUi({ mode: 'select', sel: emptySel() });
  editAt(svg, px, '', true, (text) => {
    if (!text) return;
    const id = uid();
    mutate(() => {
      map.notes.push({ id, text, stepId, ...fromPx(px) });
      ui.sel = { ...emptySel(), note: id };
    });
  });
}

/** In the original map this edits the point itself; in a step it records an evolution move. */
function setPosition(map: WMap, id: string, pos: Pos): void {
  const step = map.steps[ui.step - 1];
  const point = map.points.find((p) => p.id === id);
  if (!point) return;
  // A component that first appears in this step has nowhere to evolve from yet:
  // dragging it just places it.
  if (step && point.bornStepId !== step.id) step.moves[id] = pos;
  else Object.assign(point, pos);
}

function addPoint(svg: SVGSVGElement, map: WMap, px: Pos, linkFrom?: string): void {
  const point: Point = { id: uid(), label: 'New component', ...fromPx(px) };
  // Added inside a step: the component first appears in that step.
  const bornStepId = stepIdAt(map, ui.step);
  if (bornStepId) point.bornStepId = bornStepId;
  mutate(() => {
    map.points.push(point);
    if (linkFrom) map.links.push({ id: uid(), from: linkFrom, to: point.id });
    ui.sel = { ...emptySel(), points: [point.id] };
    ui.mode = 'select';
  });
  editPointLabel(svg, map, point);
}

function connect(map: WMap, id: string): void {
  const from = ui.connectFrom;
  if (!from) {
    setUi({ connectFrom: id });
    return;
  }
  const exists = map.links.some(
    (l) => (l.from === from && l.to === id) || (l.from === id && l.to === from),
  );
  mutate(() => {
    if (from !== id && !exists) map.links.push({ id: uid(), from, to: id });
    ui.connectFrom = null;
  });
}

export function attachInteractions(svg: SVGSVGElement): void {
  let drag: Drag | null = null;
  let lastDown = { time: 0, x: 0, y: 0 };

  svg.addEventListener('pointerdown', (e) => {
    const map = activeMap();
    if (e.button !== 0 || !map) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const target = e.target as Element;
    const px = svgPoint(svg, e);
    const labelId = dataId(target, 'label');
    const pointId = dataId(target, 'point') ?? labelId;
    const present = (id: string | null): Point | undefined =>
      map.points.find((p) => p.id === id && visibleAt(map, p, ui.step));
    // Detected by hand: the canvas is redrawn on every press, which defeats native dblclick.
    const isDouble =
      e.timeStamp - lastDown.time < 400 && Math.hypot(e.clientX - lastDown.x, e.clientY - lastDown.y) < 6;
    lastDown = { time: isDouble ? 0 : e.timeStamp, x: e.clientX, y: e.clientY };

    const handleId = dataId(target, 'handle');
    if (handleId) {
      const from = present(handleId);
      if (!from) return;
      const at = toPx(positionAt(map, from, ui.step));
      const line = svgEl('line', {
        x1: at.x, y1: at.y, x2: px.x, y2: px.y,
        stroke: '#1a73e8', 'stroke-width': 2, 'stroke-dasharray': '5 4', 'pointer-events': 'none',
      });
      svg.append(line);
      drag = { kind: 'link', start: px, from: handleId, line };
      svg.setPointerCapture(e.pointerId);
      return;
    }
    if (ui.mode === 'connect') {
      if (present(pointId)) connect(map, pointId as string);
      else setUi({ connectFrom: null });
      return;
    }
    if (pointId) {
      let points = ui.sel.points;
      if (e.shiftKey) {
        points = points.includes(pointId) ? points.filter((id) => id !== pointId) : [...points, pointId];
      } else if (!points.includes(pointId)) {
        points = [pointId];
      }
      setUi({ sel: { ...emptySel(), points } });
      const point = present(pointId);
      if (!point) return; // a removed ghost can be selected but not moved
      if (isDouble) {
        editPointLabel(svg, map, point);
        return;
      }
      if (labelId && !e.shiftKey) {
        drag = { kind: 'label', start: px, point, origin: labelStart(point), moved: false };
        svg.setPointerCapture(e.pointerId);
        return;
      }
      const origin = new Map<string, Pos>();
      for (const p of pointsAt(map, ui.step)) {
        if (points.includes(p.id)) origin.set(p.id, positionAt(map, p, ui.step));
      }
      drag = { kind: 'points', start: px, origin, moved: false };
      svg.setPointerCapture(e.pointerId);
      return;
    }
    const note = map.notes.find((n) => n.id === dataId(target, 'note'));
    if (note) {
      setUi({ mode: 'select', sel: { ...emptySel(), note: note.id } });
      if (isDouble) {
        editNote(svg, map, note);
        return;
      }
      drag = { kind: 'note', start: px, note, origin: { x: note.x, y: note.y }, moved: false };
      svg.setPointerCapture(e.pointerId);
      return;
    }
    const labelled = map.groups.find((g) => g.id === dataId(target, 'grouplabel'));
    if (labelled) {
      setUi({ mode: 'select', sel: { ...emptySel(), group: labelled.id } });
      drag = { kind: 'grouplabel', start: px, group: labelled, origin: labelled.labelAt ?? { x: 0, y: 0 }, moved: false };
      svg.setPointerCapture(e.pointerId);
      return;
    }
    if (ui.mode === 'note') {
      addNote(svg, map, px);
      return;
    }
    const linkId = dataId(target, 'link');
    if (ui.mode === 'add' || (isDouble && !linkId)) {
      addPoint(svg, map, px);
      return;
    }
    if (linkId) {
      setUi({ sel: { ...emptySel(), link: linkId } });
      return;
    }
    const groupId = dataId(target, 'group');
    if (groupId && !e.shiftKey) {
      setUi({ sel: { ...emptySel(), group: groupId } });
      return;
    }
    const keep = e.shiftKey ? ui.sel.points : [];
    setUi({ sel: { ...emptySel(), points: keep } });
    const rect = svgEl('rect', {
      x: px.x, y: px.y, width: 0, height: 0,
      fill: '#1a73e8', 'fill-opacity': 0.08, stroke: '#1a73e8', 'stroke-dasharray': '4 3',
    });
    svg.append(rect);
    drag = { kind: 'marquee', start: px, rect, keep };
    svg.setPointerCapture(e.pointerId);
  });

  svg.addEventListener('pointermove', (e) => {
    const map = activeMap();
    if (!drag || !map) return;
    const px = svgPoint(svg, e);
    const dx = px.x - drag.start.x;
    const dy = px.y - drag.start.y;
    if (drag.kind === 'link') {
      drag.line.setAttribute('x2', String(px.x));
      drag.line.setAttribute('y2', String(px.y));
      return;
    }
    if (drag.kind === 'marquee') {
      drag.rect.setAttribute('x', String(Math.min(px.x, drag.start.x)));
      drag.rect.setAttribute('y', String(Math.min(px.y, drag.start.y)));
      drag.rect.setAttribute('width', String(Math.abs(dx)));
      drag.rect.setAttribute('height', String(Math.abs(dy)));
      return;
    }
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved) checkpoint();
    drag.moved = true;
    if (drag.kind === 'grouplabel') {
      const { group, origin } = drag;
      touch(() => (group.labelAt = { x: Math.round(origin.x + dx), y: Math.round(origin.y + dy) }));
      return;
    }
    if (drag.kind === 'label') {
      const { point, origin } = drag;
      touch(() => (point.labelAt = { x: Math.round(origin.x + dx), y: Math.round(origin.y + dy) }));
      return;
    }
    const shifted = (from: Pos): Pos => {
      const o = toPx(from);
      return fromPx({ x: o.x + dx, y: o.y + dy });
    };
    if (drag.kind === 'note') {
      const { note, origin } = drag;
      touch(() => Object.assign(note, shifted(origin)));
      return;
    }
    const origin = drag.origin;
    touch(() => {
      for (const [id, from] of origin) setPosition(map, id, shifted(from));
    });
  });

  const finish = (e: PointerEvent) => {
    const map = activeMap();
    const done = drag;
    drag = null;
    if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    if (!done || !map) return;
    const px = svgPoint(svg, e);
    if (done.kind === 'link') {
      // Dropped on a point: link to it. Dropped on empty space: create a linked component.
      done.line.remove();
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const targetId = under ? dataId(under, 'point') ?? dataId(under, 'label') : null;
      const target = map.points.find((p) => p.id === targetId && visibleAt(map, p, ui.step));
      if (target && target.id !== done.from) {
        ui.connectFrom = done.from;
        connect(map, target.id);
      } else if (!target && Math.hypot(px.x - done.start.x, px.y - done.start.y) > 24) {
        addPoint(svg, map, px, done.from);
      }
      return;
    }
    if (done.kind !== 'marquee') {
      if (done.moved) save();
      return;
    }
    const [x0, x1] = [Math.min(px.x, done.start.x), Math.max(px.x, done.start.x)];
    const [y0, y1] = [Math.min(px.y, done.start.y), Math.max(px.y, done.start.y)];
    const hit = pointsAt(map, ui.step)
      .filter((p) => {
        const at = toPx(positionAt(map, p, ui.step));
        return at.x >= x0 && at.x <= x1 && at.y >= y0 && at.y <= y1;
      })
      .map((p) => p.id);
    setUi({ sel: { ...emptySel(), points: [...new Set([...done.keep, ...hit])] } });
  };
  svg.addEventListener('pointerup', finish);
  svg.addEventListener('pointercancel', finish);
}
