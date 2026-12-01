import { PALETTE } from '../../config.js';
import {
  addTrimBox,
  createVolume,
  insetRect,
  overlaps,
  rectSize,
  sideRect,
} from './common.js';

const COMMERCE_THEMES = [
  { wall: '#e4eaf0', neon: PALETTE.cyan, trim: '#384656' },
  { wall: '#dde6ed', neon: PALETTE.magenta, trim: '#3a4252' },
  { wall: '#e8e6e1', neon: PALETTE.amber, trim: '#464d56' },
  { wall: '#d9eae7', neon: PALETTE.teal, trim: '#35484c' },
];

const SIDES = ['south', 'north', 'east', 'west'];

function addCanopyAndSign(rect, side, base, height, theme, buckets) {
  const { w, d, cx, cz } = rectSize(rect);
  const canopyY = base + 3.4;
  const reach = 1.75;
  const signY = base + Math.min(height - 0.55, 4.15);

  if (side === 'south' || side === 'north') {
    const dir = side === 'south' ? 1 : -1;
    const edgeZ = side === 'south' ? rect.maxZ : rect.minZ;
    addTrimBox(buckets.trim, w - 0.4, 0.2, reach, cx, canopyY, edgeZ + dir * (reach / 2), theme.trim);
    // Letreiro luminoso estilizado na fachada/marquise
    addTrimBox(buckets.emissive, Math.max(2.2, w * 0.68), 0.26, 0.18, cx, signY, edgeZ + dir * 0.16, theme.neon);
    addTrimBox(buckets.emissive, w - 0.6, 0.08, 0.12, cx, canopyY - 0.08, edgeZ + dir * (reach - 0.12), theme.neon);
  } else {
    const dir = side === 'east' ? 1 : -1;
    const edgeX = side === 'east' ? rect.maxX : rect.minX;
    addTrimBox(buckets.trim, reach, 0.2, d - 0.4, edgeX + dir * (reach / 2), canopyY, cz, theme.trim);
    addTrimBox(buckets.emissive, 0.18, 0.26, Math.max(2.2, d * 0.68), edgeX + dir * 0.16, signY, cz, theme.neon);
    addTrimBox(buckets.emissive, 0.12, 0.08, d - 0.6, edgeX + dir * (reach - 0.12), canopyY - 0.08, cz, theme.neon);
  }
}

// Galeria comercial futurística central em quadra ampla.
function buildCommercialGallery(block, base, buckets, buildingRects) {
  const lot = block.lot;
  const { w: lw, d: ld } = rectSize(lot);
  const inset = Math.min(6.5, Math.min(lw, ld) * 0.16);
  const mainRect = insetRect(lot, inset);
  const { w, d, cx, cz } = rectSize(mainRect);

  const height = 10.5;
  const vol = createVolume(mainRect, base - 0.04, height + 0.04, '#dce6ef', 3.6, 3.6);
  if (vol) buckets.commercialWalls.push(vol);
  buildingRects.push(mainRect);

  // Segundo pavimento recuado (átrio / cobertura tecnológica)
  const upperRect = insetRect(mainRect, w * 0.18, d * 0.18);
  const upperSize = rectSize(upperRect);
  if (upperSize.w >= 5 && upperSize.d >= 5) {
    const upperVol = createVolume(upperRect, base + height, 4.4, '#c4d4e3', 3.2, 3.2);
    if (upperVol) buckets.commercialWalls.push(upperVol);
    addTrimBox(buckets.roof, upperSize.w + 1.2, 0.35, upperSize.d + 1.2, upperSize.cx, base + height + 4.55, upperSize.cz, '#465466');
    addTrimBox(buckets.emissive, upperSize.w + 1.3, 0.16, upperSize.d + 1.3, upperSize.cx, base + height + 4.35, upperSize.cz, PALETTE.cyan);
  }

  // Marquise periférica e letreiros luminosos nos quatro acessos
  addTrimBox(buckets.roof, w + 1.8, 0.28, d + 1.8, cx, base + height + 0.12, cz, '#4f5d6e');
  addTrimBox(buckets.emissive, w + 1.9, 0.14, d + 1.9, cx, base + height - 0.15, cz, PALETTE.teal);

  const galleryTheme = { wall: '#dce6ef', neon: PALETTE.cyan, trim: '#384656' };
  addCanopyAndSign(mainRect, 'south', base, height, galleryTheme, buckets);
  addCanopyAndSign(mainRect, 'north', base, height, { ...galleryTheme, neon: PALETTE.magenta }, buckets);
  addCanopyAndSign(mainRect, 'east', base, height, { ...galleryTheme, neon: PALETTE.teal }, buckets);
  addCanopyAndSign(mainRect, 'west', base, height, { ...galleryTheme, neon: PALETTE.amber }, buckets);
}

export function buildCommerceBlock(block, base, random, buckets, buildingRects) {
  const lot = block.lot;
  const { w: lw, d: ld } = rectSize(lot);
  if (lw < 8 || ld < 8) return;

  // A maior quadra comercial do setor (bloco 29) recebe a Galeria Comercial Futurística.
  if (block.id === 29) {
    buildCommercialGallery(block, base, buckets, buildingRects);
    return;
  }

  // Lojas e galerias organizadas no perímetro deixando pátio/circulação aberta no miolo.
  const maxDepth = Math.min(lw, ld) * 0.36;
  const depth = Math.min(11.5, maxDepth);
  const gap = 2.0;
  const minWidth = 8.5;
  const maxWidth = 14.5;
  const placed = [];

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

      const theme = COMMERCE_THEMES[Math.floor(random() * COMMERCE_THEMES.length)];
      const floors = random() < 0.35 ? 2 : 1;
      const height = floors === 2 ? 7.6 + random() * 2.4 : 4.5 + random() * 1.4;

      const vol = createVolume(rect, base - 0.04, height + 0.04, theme.wall, 3.4, 3.4);
      if (!vol) continue;

      buckets.commercialWalls.push(vol);
      placed.push(rect);
      buildingRects.push(rect);

      const { w, d, cx, cz } = rectSize(rect);
      addTrimBox(buckets.roof, w + 0.3, 0.32, d + 0.3, cx, base + height + 0.16, cz, '#556272');
      addCanopyAndSign(rect, side, base, height, theme, buckets);
    }
  }
}
