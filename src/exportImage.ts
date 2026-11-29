import { download, fileSafe } from './dom';
import { stepLabel, type WMap } from './model';
import { atExportSize, buildMap, EXPORT_SIZE, svgEl } from './render';

const { w: W, h: H } = EXPORT_SIZE;

const MAX_COLUMNS = 3;
const MAX_PIXELS = 16_000_000; // Safari's canvas area limit

/** One SVG holding the original map and every evolution step, laid out in reading order. */
export function buildSheet(map: WMap): SVGSVGElement {
  const count = map.steps.length + 1;
  const cols = Math.min(count, MAX_COLUMNS);
  const rows = Math.ceil(count / cols);
  const svg = svgEl('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    width: cols * W,
    height: rows * H,
    viewBox: `0 0 ${cols * W} ${rows * H}`,
  });
  svg.append(svgEl('rect', { width: cols * W, height: rows * H, fill: '#fff' }));
  for (let i = 0; i < count; i++) {
    const title = count > 1 ? `${map.name} · ${stepLabel(map, i)}` : map.name;
    const panel = atExportSize(() => buildMap(map, i, { title }));
    panel.setAttribute('transform', `translate(${(i % cols) * W} ${Math.floor(i / cols) * H})`);
    svg.append(panel);
  }
  return svg;
}

export async function saveImage(map: WMap): Promise<void> {
  const svg = buildSheet(map);
  const width = Number(svg.getAttribute('width'));
  const height = Number(svg.getAttribute('height'));
  const scale = Math.min(2, Math.sqrt(MAX_PIXELS / (width * height)));
  const source = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not render the map image'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not encode the PNG');
    download(blob, `${fileSafe(map.name)}.png`);
  } catch (err) {
    alert(err instanceof Error ? err.message : 'Could not save the image');
  } finally {
    URL.revokeObjectURL(url);
  }
}
