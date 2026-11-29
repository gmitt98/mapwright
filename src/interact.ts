import { focusLabel } from './dom';
import { positionAt, uid, type Pos, type WMap } from './model';
import { fromPx, svgEl, toPx } from './render';
import { activeMap, mutate, save, setUi, touch, ui } from './store';

type Drag =
  | { kind: 'points'; start: Pos; origin: Map<string, Pos>; moved: boolean }
  | { kind: 'marquee'; start: Pos; rect: SVGRectElement; keep: string[] };

function svgPoint(svg: SVGSVGElement, e: MouseEvent): Pos {
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  return { x: p.x, y: p.y };
}

const dataId = (target: Element, name: string): string | null =>
  target.closest(`[data-${name}]`)?.getAttribute(`data-${name}`) ?? null;

/** In the original map this edits the point itself; in a step it records an evolution move. */
function setPosition(map: WMap, id: string, pos: Pos): void {
  const step = map.steps[ui.step - 1];
  if (step) {
    step.moves[id] = pos;
    return;
  }
  const point = map.points.find((p) => p.id === id);
  if (point) Object.assign(point, pos);
}

function addPoint(map: WMap, px: Pos): void {
  const id = uid();
  mutate(() => {
    map.points.push({ id, label: 'New component', ...fromPx(px) });
    ui.sel = { points: [id], link: null, group: null };
    ui.mode = 'select';
  });
  focusLabel();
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
    const pointId = dataId(target, 'point');
    // Detected by hand: the canvas is redrawn on every press, which defeats native dblclick.
    const isDouble =
      e.timeStamp - lastDown.time < 400 && Math.hypot(e.clientX - lastDown.x, e.clientY - lastDown.y) < 6;
    lastDown = { time: isDouble ? 0 : e.timeStamp, x: e.clientX, y: e.clientY };

    if (ui.mode === 'connect') {
      if (pointId) connect(map, pointId);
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
      setUi({ sel: { points, link: null, group: null } });
      if (isDouble) {
        focusLabel();
        return;
      }
      const origin = new Map<string, Pos>();
      for (const p of map.points) {
        if (points.includes(p.id)) origin.set(p.id, positionAt(map, p, ui.step));
      }
      drag = { kind: 'points', start: px, origin, moved: false };
      svg.setPointerCapture(e.pointerId);
      return;
    }
    const linkId = dataId(target, 'link');
    if (ui.mode === 'add' || (isDouble && !linkId)) {
      addPoint(map, px);
      return;
    }
    if (linkId) {
      setUi({ sel: { points: [], link: linkId, group: null } });
      return;
    }
    const groupId = dataId(target, 'group');
    if (groupId && !e.shiftKey) {
      setUi({ sel: { points: [], link: null, group: groupId } });
      return;
    }
    const keep = e.shiftKey ? ui.sel.points : [];
    setUi({ sel: { points: keep, link: null, group: null } });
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
    if (drag.kind === 'marquee') {
      drag.rect.setAttribute('x', String(Math.min(px.x, drag.start.x)));
      drag.rect.setAttribute('y', String(Math.min(px.y, drag.start.y)));
      drag.rect.setAttribute('width', String(Math.abs(dx)));
      drag.rect.setAttribute('height', String(Math.abs(dy)));
      return;
    }
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    const origin = drag.origin;
    touch(() => {
      for (const [id, from] of origin) {
        const o = toPx(from);
        setPosition(map, id, fromPx({ x: o.x + dx, y: o.y + dy }));
      }
    });
  });

  const finish = (e: PointerEvent) => {
    const map = activeMap();
    const done = drag;
    drag = null;
    if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    if (!done || !map) return;
    if (done.kind === 'points') {
      if (done.moved) save();
      return;
    }
    const px = svgPoint(svg, e);
    const [x0, x1] = [Math.min(px.x, done.start.x), Math.max(px.x, done.start.x)];
    const [y0, y1] = [Math.min(px.y, done.start.y), Math.max(px.y, done.start.y)];
    const hit = map.points
      .filter((p) => {
        const at = toPx(positionAt(map, p, ui.step));
        return at.x >= x0 && at.x <= x1 && at.y >= y0 && at.y <= y1;
      })
      .map((p) => p.id);
    setUi({ sel: { points: [...new Set([...done.keep, ...hit])], link: null, group: null } });
  };
  svg.addEventListener('pointerup', finish);
  svg.addEventListener('pointercancel', finish);
}
