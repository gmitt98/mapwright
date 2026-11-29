import type { WMap } from './model';
import { applyOwm, parseOwm } from './owm';

const TEA_SHOP = `title Tea shop
anchor Business [0.95, 0.56]
anchor Public [0.95, 0.72]
component Cup of tea [0.80, 0.62]
component Cup [0.70, 0.80]
component Tea [0.62, 0.76]
component Hot water [0.52, 0.72]
component Water [0.38, 0.84]
component Kettle [0.40, 0.36] inertia
component Power [0.12, 0.74]
Business->Cup of tea
Public->Cup of tea
Cup of tea->Cup
Cup of tea->Tea
Cup of tea->Hot water
Hot water->Water
Hot water->Kettle
Kettle->Power
evolve Kettle 0.60
evolve Power 0.90
note Kettles are becoming a product [0.30, 0.30]`;

/** Fills an empty map with a small worked example: an original map plus one evolution step. */
export function loadExample(map: WMap): void {
  const parsed = parseOwm(TEA_SHOP);
  applyOwm(map, parsed);
  if (!map.name.trim() || map.name === 'Untitled map') map.name = parsed.title;
}
