// OnlineWardleyMaps text format. OWM coordinates are [visibility, maturity] with
// visibility 1 at the top; Mapwright stores y with 0 at the top.
import {
  GROUP_COLORS, newMap, notesAt, pointsAt, positionAt, stepIdAt, uid, visibleAt, type Point, type Pos, type WMap,
} from './model';

const EPS = 0.005;
const GROUP_TAG = '// mapwright-group';
const num = (n: number): string => n.toFixed(2);
const coords = (p: Pos): string => `[${num(1 - p.y)}, ${num(p.x)}]`;
const clean = (s: string): string =>
  s.replace(/\[/g, '(').replace(/\]/g, ')').replace(/->|\+>|\+</g, '-').replace(/[|;\n]/g, ' ').trim();

export interface OwmExport {
  text: string;
  warnings: string[];
}

/** Components sit where they are at `fromIdx`; points that moved by `toIdx` get an `evolve` line. */
export function toOwm(map: WMap, fromIdx: number, toIdx: number): OwmExport {
  const warnings: string[] = [];
  const names = new Map<string, string>();
  const used = new Set<string>();
  let renamed = 0;
  map.points.forEach((p, i) => {
    // OWM cannot evolve a component whose name contains a decimal number ("Web 2.0").
    const base = clean(p.label).replace(/(\d)\.(?=\d)/g, '$1_') || `Component ${i + 1}`;
    let name = base;
    for (let n = 2; used.has(name); n++) name = `${base} (${n})`;
    if (name !== p.label) renamed++;
    used.add(name);
    names.set(p.id, name);
  });

  const lines = [`title ${clean(map.name) || 'Untitled map'}`, 'style wardley', ''];
  const evolves: string[] = [];
  let vertical = 0;
  let appearing = 0;
  const shown = new Set<string>();
  const variants = new Map<string, string[]>();
  for (const p of map.points) {
    const atFrom = visibleAt(map, p, fromIdx);
    const atTo = visibleAt(map, p, toIdx);
    if (!atFrom && !atTo) continue;
    shown.add(p.id);
    // A point that only exists at one end is written where it sits at that end.
    const from = positionAt(map, p, atFrom ? fromIdx : toIdx);
    const to = positionAt(map, p, atTo ? toIdx : fromIdx);
    const label = p.labelAt ? ` label [${Math.round(p.labelAt.x)}, ${Math.round(p.labelAt.y)}]` : '';
    if (p.pipelineOf && names.has(p.pipelineOf)) {
      // Pipeline variants are written inside their parent's block, with evolution only.
      variants.set(p.pipelineOf, [...(variants.get(p.pipelineOf) ?? []), `  component ${names.get(p.id)} [${num(from.x)}]${label}`]);
    } else {
      const keyword = p.kind === 'anchor' ? 'anchor' : p.kind === 'submap' ? 'submap' : 'component';
      const extras = `${label}${p.inertia ? ' inertia' : ''}${p.method ? ` (${p.method})` : ''}`;
      lines.push(`${keyword} ${names.get(p.id)} ${coords(from)}${extras}`);
    }
    if (Math.abs(to.x - from.x) > EPS) evolves.push(`evolve ${names.get(p.id)} ${num(to.x)}`);
    if (Math.abs(to.y - from.y) > EPS) vertical++;
    if (atFrom !== atTo) appearing++;
  }
  for (const [parentId, rows] of variants) {
    if (shown.has(parentId)) lines.push('', `pipeline ${names.get(parentId)}`, '{', ...rows, '}');
  }
  lines.push('');
  for (const l of map.links) {
    const a = names.get(l.from);
    const b = names.get(l.to);
    if (a && b && shown.has(l.from) && shown.has(l.to)) lines.push(`${a}->${b}`);
  }
  if (evolves.length) lines.push('', ...evolves);
  const notes = notesAt(map, toIdx);
  if (notes.length) lines.push('', ...notes.map((n) => `note ${clean(n.text.replace(/\n/g, ' / '))} ${coords(n)}`));
  if (map.groups.length) {
    lines.push('');
    for (const g of map.groups) {
      const members = g.pointIds.filter((id) => shown.has(id)).map((id) => names.get(id));
      if (members.length === 0) continue;
      lines.push([`${GROUP_TAG} ${g.color}`, clean(g.label), ...members].join(' | '));
    }
    warnings.push('Groups are not drawn by OWM. They are kept as comments so Mapwright can read them back.');
  }
  if (appearing) warnings.push(`${appearing} point(s) appear or disappear between these steps. OWM shows them as ordinary components.`);
  if (vertical) warnings.push(`${vertical} point(s) also move up or down. OWM only shows sideways evolution.`);
  if (renamed) warnings.push(`${renamed} label(s) were adjusted to be unique and valid in OWM.`);
  return { text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n', warnings };
}

export interface OwmParsed {
  title: string;
  components: Array<
    {
      name: string;
      anchor: boolean;
      submap: boolean;
      inertia: boolean;
      method?: Point['method'];
      /** Name of the pipeline parent, for a variant. Its height comes from the parent. */
      pipelineOf?: string;
      labelAt?: Pos;
    } & Pos
  >;
  links: Array<[string, string]>;
  evolves: Array<{ name: string; x: number }>;
  notes: Array<{ text: string } & Pos>;
  groups: Array<{ color: string; label: string; names: string[] }>;
  skipped: string[];
}

const N = String.raw`(\d*\.?\d+)`;
const PAIR = String.raw`\[\s*${N}\s*,\s*${N}\s*\]`;
const COMPONENT = new RegExp(String.raw`^(component|anchor|market|ecosystem|submap)\s+(.+?)\s*${PAIR}(.*)$`);
const VARIANT = new RegExp(String.raw`^component\s+(.+?)\s*\[\s*${N}\s*\](.*)$`);
const METHOD = /\((build|buy|outsource)\)/;
const LABEL = /label\s*\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]/;
const NOTE = new RegExp(String.raw`^note\s+\+?(.+?)\s*${PAIR}`);
const EVOLVE = new RegExp(String.raw`^evolve\s+(.+?)\s+${N}\s*(?:$|label\b|inertia\b|\()`);
const LINK = /^(.+?)\s*(?:\+'[^']*'<?>|\+<>|\+<|\+>|->)\s*(.+?)\s*(?:;.*)?$/;
const SILENT = /^(style|size|title)\b/;
const at = (vis: string, mat: string): Pos => ({ x: Number(mat), y: 1 - Number(vis) });
const inRange = (p: Pos): boolean => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;

export function parseOwm(text: string): OwmParsed {
  const out: OwmParsed = { title: '', components: [], links: [], evolves: [], notes: [], groups: [], skipped: [] };
  const rawLinks: Array<[string, string, string]> = [];
  let pipeline: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let m: RegExpMatchArray | null;
    if (line.startsWith(GROUP_TAG)) {
      const [color, label, ...names] = line.slice(GROUP_TAG.length).split('|').map((s) => s.trim());
      if (names.length) out.groups.push({ color: /^#[0-9a-f]{6}$/i.test(color) ? color : GROUP_COLORS[0], label, names });
    } else if (line.startsWith('//')) {
      continue;
    } else if ((m = line.match(/^title\s+(.+)$/))) {
      out.title = m[1].trim();
    } else if (line === '{') {
      continue;
    } else if (line === '}') {
      pipeline = null;
    } else if ((m = line.match(/^pipeline\s+([^[{]+?)\s*\{?$/))) {
      pipeline = m[1].trim();
    } else if (pipeline && (m = line.match(VARIANT)) && Number(m[2]) <= 1) {
      const label = m[3].match(LABEL);
      out.components.push({
        name: m[1].trim(), anchor: false, submap: false, inertia: false, pipelineOf: pipeline,
        ...(label ? { labelAt: { x: Number(label[1]), y: Number(label[2]) } } : {}),
        x: Number(m[2]), y: 0.5,
      });
    } else if ((m = line.match(COMPONENT)) && inRange(at(m[3], m[4]))) {
      const label = m[5].match(LABEL);
      const method = m[5].match(METHOD);
      out.components.push({
        name: m[2].trim(),
        anchor: m[1] === 'anchor',
        submap: m[1] === 'submap',
        ...(method ? { method: method[1] as Point['method'] } : {}),
        inertia: /\binertia\b/.test(m[5]),
        ...(label ? { labelAt: { x: Number(label[1]), y: Number(label[2]) } } : {}),
        ...at(m[3], m[4]),
      });
    } else if ((m = line.match(NOTE)) && inRange(at(m[2], m[3]))) {
      out.notes.push({ text: m[1].trim(), ...at(m[2], m[3]) });
    } else if ((m = line.match(EVOLVE)) && Number(m[2]) <= 1) {
      out.evolves.push({ name: m[1].split('->')[0].trim(), x: Number(m[2]) });
    } else if (!/^[a-z-]+\s.*\[/.test(line) && (m = line.match(LINK))) {
      rawLinks.push([m[1].trim(), m[2].trim(), line]);
    } else if (!SILENT.test(line)) {
      out.skipped.push(line);
    }
  }
  const known = new Set(out.components.map((c) => c.name));
  for (const [a, b, line] of rawLinks) {
    if (known.has(a) && known.has(b)) out.links.push([a, b]);
    else out.skipped.push(line);
  }
  const lost = out.evolves.filter((e) => !known.has(e.name));
  out.evolves = out.evolves.filter((e) => known.has(e.name));
  out.skipped.push(...lost.map((e) => `evolve ${e.name} ${e.x}`));
  return out;
}

export interface OwmResult {
  summary: string[];
  skipped: string[];
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Adds parsed OWM content to a map. Component positions are one state of the map and
 * `evolve` lines are the state after it, so each can become an evolution step.
 * On an empty map the component positions become the original.
 */
export function applyOwm(map: WMap, parsed: OwmParsed): OwmResult {
  const fresh = map.points.length === 0;
  const last = map.steps.length;
  const ids = new Map<string, string>();
  const present = pointsAt(map, last);
  for (const p of present) if (!ids.has(p.label.trim())) ids.set(p.label.trim(), p.id);
  const current = new Map<string, Pos>();
  for (const p of present) current.set(p.id, positionAt(map, p, last));
  // Components the map does not have yet first appear in the step this import adds.
  const arrival = { id: uid(), moves: {} as Record<string, Pos> };

  const moves = arrival.moves;
  let added = 0;
  for (const c of parsed.components) {
    const id = ids.get(c.name);
    const now = id ? current.get(id) : undefined;
    // A pipeline variant takes its height from the parent, which is listed before it.
    const parentId = c.pipelineOf ? ids.get(c.pipelineOf) : undefined;
    const parentNow = parentId ? current.get(parentId) : undefined;
    const pos = { x: c.x, y: parentNow ? parentNow.y : c.pipelineOf && now ? now.y : c.y };
    if (!id || !now) {
      const point: Point = { id: uid(), label: c.name, ...pos };
      if (c.anchor) point.kind = 'anchor';
      if (c.submap) point.kind = 'submap';
      if (c.method) point.method = c.method;
      if (parentId) point.pipelineOf = parentId;
      if (c.inertia) point.inertia = true;
      if (c.labelAt) point.labelAt = c.labelAt;
      if (!fresh) point.bornStepId = arrival.id;
      map.points.push(point);
      ids.set(c.name, point.id);
      current.set(point.id, pos);
      added++;
    } else if (Math.abs(now.x - pos.x) > EPS || Math.abs(now.y - pos.y) > EPS) {
      moves[id] = pos;
      current.set(id, pos);
    }
  }
  let steps = 0;
  const addStep = (step: { id: string; moves: Record<string, Pos> }, force = false) => {
    if (!force && Object.keys(step.moves).length === 0) return;
    map.steps.push(step);
    steps++;
  };
  addStep(arrival, !fresh && added > 0);
  const evolved: Record<string, Pos> = {};
  for (const e of parsed.evolves) {
    const id = ids.get(e.name);
    const now = id ? current.get(id) : undefined;
    if (id && now && Math.abs(now.x - e.x) > EPS) evolved[id] = { x: e.x, y: now.y };
  }
  addStep({ id: uid(), moves: evolved });

  let links = 0;
  for (const [a, b] of parsed.links) {
    const from = ids.get(a);
    const to = ids.get(b);
    if (!from || !to || from === to) continue;
    if (map.links.some((l) => (l.from === from && l.to === to) || (l.from === to && l.to === from))) continue;
    map.links.push({ id: uid(), from, to });
    links++;
  }
  const stepId = stepIdAt(map, map.steps.length);
  for (const n of parsed.notes) map.notes.push({ id: uid(), text: n.text, x: n.x, y: n.y, stepId });
  let groups = 0;
  for (const g of parsed.groups) {
    const pointIds = g.names.map((name) => ids.get(name)).filter((id): id is string => !!id);
    if (pointIds.length === 0 || map.groups.some((existing) => existing.label === g.label)) continue;
    map.groups.push({ id: uid(), label: g.label, color: g.color, pointIds });
    groups++;
  }

  const summary = [
    plural(added, fresh ? 'component' : 'new component'),
    plural(links, 'link'),
    plural(parsed.notes.length, 'note'),
    plural(groups, 'group'),
    plural(steps, 'evolution step'),
  ].filter((item) => !item.startsWith('0 '));
  if (!fresh && steps === 0 && added === 0) summary.push('No positions differ from the last step.');
  return { summary, skipped: parsed.skipped };
}

export function owmToNewMap(parsed: OwmParsed): { map: WMap; result: OwmResult } {
  const map = newMap(parsed.title || 'Imported map');
  return { map, result: applyOwm(map, parsed) };
}
