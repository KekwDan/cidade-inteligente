import * as THREE from 'three';
import { paintGeometry } from '../../lib/geometry.js';
import { addTrimBox, createVolume, overlaps, rectSize, sideRect } from './common.js';

// Comércio de rua tropical: casarios coloridos de 1 a 3 pavimentos, toldos
// listrados, letreiros luminosos e telhado de telha cerâmica.
const SHOP_THEMES = [
  { wall: '#2fb3b0', awning: '#f6efe0', neon: '#ffe9c6', trim: '#eae1cf' },
  { wall: '#e8b63c', awning: '#d9694f', neon: '#fff3cf', trim: '#f7f1e2' },
  { wall: '#d9694f', awning: '#f4efe6', neon: '#ffe3b8', trim: '#efe4d2' },
  { wall: '#9fd9c8', awning: '#2fb3b0', neon: '#e6fffa', trim: '#f7f2e6' },
  { wall: '#f4efe6', awning: '#2f8fb5', neon: '#ffd9a0', trim: '#e6dcc8' },
  { wall: '#e79a8f', awning: '#f7f1e0', neon: '#ffe9c6', trim: '#f2e9d9' },
  { wall: '#5fb6dd', awning: '#f4efe6', neon: '#fff0cc', trim: '#efe7d8' },
];

const SIDES = ['south', 'north', 'east', 'west'];

function addShopDetails(rect, side, base, height, theme, buckets) {
  const { w, d, cx, cz } = rectSize(rect);
  const awningY = base + 3.3;
  const reach = 1.7;
  const horizontal = side === 'south' || side === 'north';
  const dir = side === 'south' || side === 'east' ? 1 : -1;
  const edge = horizontal
    ? (side === 'south' ? rect.maxZ : rect.minZ)
    : (side === 'east' ? rect.maxX : rect.minX);
  const signY = base + Math.min(height - 0.7, 4.5);

  // Toldo inclinado sobre a calçada
  if (horizontal) {
    const awning = addTrimBox(
      buckets.roof,
      w * 0.86,
      0.22,
      reach,
      cx,
      awningY,
      edge + dir * (reach / 2),
      theme.awning,
    );
    addTrimBox(buckets.roof, w * 0.86, 0.5, 0.14, cx, awningY - 0.3, edge + dir * reach, theme.awning);
    // Letreiro luminoso acima do toldo
    addTrimBox(buckets.emissive, Math.max(2.4, w * 0.7), 0.34, 0.16, cx, signY, edge + dir * 0.14, theme.neon);
    // Rodapé de loja (vitrine)
    addTrimBox(buckets.trim, w * 0.9, 2.1, 0.12, cx, base + 1.15, edge + dir * 0.11, '#26343c');
    return awning;
  }

  addTrimBox(buckets.roof, reach, 0.22, d * 0.86, edge + dir * (reach / 2), awningY, cz, theme.awning);
  addTrimBox(buckets.roof, 0.14, 0.5, d * 0.86, edge + dir * reach, awningY - 0.3, cz, theme.awning);
  addTrimBox(buckets.emissive, 0.16, 0.34, Math.max(2.4, d * 0.7), edge + dir * 0.14, signY, cz, theme.neon);
  addTrimBox(buckets.trim, 0.12, 2.1, d * 0.9, edge + dir * 0.11, base + 1.15, cz, '#26343c');
  return null;
}

function addCupola(cx, cz, y, radius, buckets, color = '#c9613c') {
  const drum = new THREE.CylinderGeometry(radius, radius * 0.94, 2.4, 10);
  drum.translate(cx, y + 1.2, cz);
  buckets.trim.push(paintGeometry(drum, '#f4efe6'));

  const dome = new THREE.SphereGeometry(radius * 1.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.translate(cx, y + 2.4, cz);
  buckets.tileRoof.push(paintGeometry(dome, color));

  const finial = new THREE.CylinderGeometry(0.07, 0.07, 1.2, 6);
  finial.translate(cx, y + 2.4 + radius * 1.06 + 0.6, cz);
  buckets.trim.push(paintGeometry(finial, '#e8d9b8'));
}

export function buildCommerceBlock(block, base, random, buckets, buildingRects) {
  const lot = block.lot;
  const { w: lw, d: ld } = rectSize(lot);
  if (lw < 8 || ld < 8) return;

  // Loja de 9,5 m de profundidade: sobra miolo livre para o pátio interno e
  // o corredor de serviço, sem transformar a quadra rasa num vazio cego.
  const maxDepth = Math.min(lw, ld) * 0.33;
  const depth = Math.min(9.5, maxDepth);
  const gap = 1.6;
  const minWidth = 8.5;
  const maxWidth = 15;
  const placed = [];
  let tallest = null;

  for (const side of SIDES) {
    const horizontalSide = side === 'south' || side === 'north';
    const start = horizontalSide ? lot.minX + 0.8 : lot.minZ + 0.8;
    const end = horizontalSide ? lot.maxX - 0.8 : lot.maxZ - 0.8;

    let cursor = start;
    while (end - cursor > 6) {
      let width = minWidth + random() * (maxWidth - minWidth);
      if (end - cursor - width < minWidth * 0.75) width = end - cursor;

      const rect = sideRect(side, lot, cursor, cursor + width, depth);
      cursor += width + gap;

      if (overlaps(placed, rect, 0.8)) continue;

      const theme = SHOP_THEMES[Math.floor(random() * SHOP_THEMES.length)];
      const floors = 1 + Math.floor(random() * 3);
      const height = 4.2 + floors * 2.6 + random() * 1.2;

      const vol = createVolume(rect, base - 0.04, height + 0.04, theme.wall, 3.4, 3.4);
      if (!vol) continue;

      buckets.commercialWalls.push(vol);
      placed.push(rect);
      buildingRects.push(rect);
      if (!tallest || height > tallest.height) tallest = { rect, height };

      const { w, d, cx, cz } = rectSize(rect);

      // Cimalha branca + telhado cerâmico de quatro águas
      addTrimBox(buckets.trim, w + 0.5, 0.4, d + 0.5, cx, base + height + 0.1, cz, theme.trim);
      addTrimBox(buckets.tileRoof, w + 0.9, 1.35, d + 0.9, cx, base + height + 0.85, cz, '#b9532f');
      addTrimBox(buckets.tileRoof, w * 0.55, 0.5, d * 0.55, cx, base + height + 1.6, cz, '#c9613c');

      addShopDetails(rect, side, base, height, theme, buckets);

      // Varanda de esquina em alguns casarios
      if (random() < 0.3 && height > 9) {
        addTrimBox(buckets.trim, w - 1.4, 0.22, 1.1, cx, base + height * 0.52, cz, theme.trim);
        addTrimBox(buckets.trim, w - 1.2, 0.85, 0.1, cx, base + height * 0.52 + 0.55, cz, '#f7f1e2');
      }
    }
  }

  // Cúpula em quadras comerciais largas (marca urbana de Recife). Nasce
  // assentada no telhado do casario mais alto da quadra — nunca solta no ar.
  if (lw > 40 && ld > 40 && random() < 0.7 && tallest) {
    const { w, d, cx, cz } = rectSize(tallest.rect);
    const radius = Math.min(2.5, Math.min(w, d) * 0.26);
    addCupola(cx, cz, base + tallest.height + 1.85, radius, buckets, '#c9613c');
  }
}

export { SHOP_THEMES };
