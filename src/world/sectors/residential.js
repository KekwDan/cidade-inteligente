import * as THREE from 'three';
import { PALETTE } from '../../config.js';
import { paintGeometry } from '../../lib/geometry.js';
import {
  addTrimBox,
  createVolume,
  insetRect,
  overlaps,
  rectSize,
  sideRect,
} from './common.js';

const HOUSE_TONES = ['#f2e9d8', '#e8ddc6', '#efe6d2', '#e3d7c0', '#f6efe0'];
const LOWRISE_TONES = ['#e8ddc6', '#dfd2b8', '#efe6d2', '#e9dbc2'];
const SIDES = ['south', 'north', 'east', 'west'];

function addModernHouse(rect, base, random, buckets) {
  const { w, d, cx, cz } = rectSize(rect);
  const tone = HOUSE_TONES[Math.floor(random() * HOUSE_TONES.length)];
  const groundH = 3.2 + random() * 0.6;

  // Pavimento térreo sólido
  const groundVol = createVolume(rect, base - 0.04, groundH + 0.04, tone, 3.0, 3.1);
  if (groundVol) buckets.residentialWalls.push(groundVol);

  // Volume superior em balanço sutil (arquitetura contemporânea/futurística)
  const upperW = w * 0.78;
  const upperD = d * 0.78;
  const offsetX = (random() - 0.5) * (w - upperW) * 0.6;
  const offsetZ = (random() - 0.5) * (d - upperD) * 0.6;
  const upperRect = {
    minX: cx - upperW / 2 + offsetX,
    maxX: cx + upperW / 2 + offsetX,
    minZ: cz - upperD / 2 + offsetZ,
    maxZ: cz + upperD / 2 + offsetZ,
  };
  const upperH = 2.7 + random() * 0.7;

  const upperVol = createVolume(upperRect, base + groundH, upperH, '#f3f6f8', 3.0, 3.0);
  if (upperVol) {
    buckets.residentialWalls.push(upperVol);
    const uSize = rectSize(upperRect);
    // Cobertura leve inclinada / angular
    const roof = new THREE.BoxGeometry(uSize.w + 0.7, 0.24, uSize.d + 0.7);
    roof.rotateZ((random() - 0.5) * 0.08);
    roof.translate(uSize.cx, base + groundH + upperH + 0.14, uSize.cz);
    paintGeometry(roof, '#4e5d6d');
    buckets.roof.push(roof);

    // Friso quente sutil sob a laje superior
    addTrimBox(
      buckets.emissive,
      uSize.w + 0.12,
      0.09,
      uSize.d + 0.12,
      uSize.cx,
      base + groundH + 0.05,
      uSize.cz,
      PALETTE.amber,
    );

    // Varanda de brises na face sul (sombra nas fachadas de areia)
    addTrimBox(buckets.trim, uSize.w - 1.2, 0.16, 1.2, uSize.cx, base + groundH + 2.4, uSize.cz + 0.5, '#f6efe0');
    addTrimBox(buckets.trim, uSize.w - 1.0, 0.8, 0.09, uSize.cx, base + groundH + 2.85, uSize.cz + 1.06, '#b9a98d');
  }
}

function addLowRiseBuilding(rect, base, random, buckets) {
  const tone = LOWRISE_TONES[Math.floor(random() * LOWRISE_TONES.length)];
  const floors = 3 + Math.floor(random() * 2);
  const h1 = floors * 3.1;

  const vol1 = createVolume(rect, base - 0.04, h1 + 0.04, tone, 3.1, 3.1);
  if (vol1) buckets.residentialWalls.push(vol1);

  const { w, d, cx, cz } = rectSize(rect);
  // Telhado de telha cerâmica laranja, como nos prédios de beira-mar do Recife.
  addTrimBox(buckets.tileRoof, w + 0.7, 0.9, d + 0.7, cx, base + h1 + 0.45, cz, '#bd5834');
  addTrimBox(buckets.tileRoof, w * 0.6, 0.55, d * 0.6, cx, base + h1 + 1.15, cz, '#c9613c');

  // Varandas contínuas com brises horizontais
  for (let floor = 1; floor < floors; floor += 1) {
    const fy = base + floor * 3.1;
    addTrimBox(buckets.trim, w - 0.8, 0.18, 0.9, cx, fy, cz + d / 2 + 0.2, '#f6efe0');
    addTrimBox(buckets.trim, w - 0.6, 0.08, 0.08, cx, fy + 0.85, cz + d / 2 + 0.62, '#b9a98d');
  }
  addTrimBox(buckets.trim, w + 0.4, 0.28, d + 0.4, cx, base + h1 + 0.14, cz, '#e6dcc6');

  // Cobertura jardim/pérgola futurística no topo
  const deckRect = insetRect(rect, Math.min(w, d) * 0.18);
  const deckSize = rectSize(deckRect);
  if (deckSize.w >= 3.2 && deckSize.d >= 3.2) {
    const pentH = 2.6;
    const pentVol = createVolume(deckRect, base + h1 + 0.26, pentH, '#eef2f6', 3.0, 2.8);
    if (pentVol) buckets.residentialWalls.push(pentVol);
    addTrimBox(buckets.roof, deckSize.w + 0.6, 0.22, deckSize.d + 0.6, deckSize.cx, base + h1 + pentH + 0.37, deckSize.cz, '#465464');
    addTrimBox(buckets.emissive, deckSize.w + 0.68, 0.1, deckSize.d + 0.68, deckSize.cx, base + h1 + pentH + 0.22, deckSize.cz, PALETTE.teal);
  }
}

export function buildResidentialBlock(block, base, random, buckets, buildingRects) {
  const lot = block.lot;
  const { w: lw, d: ld } = rectSize(lot);
  if (lw < 7 || ld < 7) return;

  const isLowRiseBlock = Math.min(lw, ld) >= 24 && random() < 0.42;
  const maxDepth = Math.min(lw, ld) * 0.4;
  const depth = isLowRiseBlock ? Math.min(12, maxDepth) : Math.min(9.8, maxDepth);
  const gap = isLowRiseBlock ? 2.4 : 1.8;
  const minWidth = isLowRiseBlock ? 10 : 7.2;
  const maxWidth = isLowRiseBlock ? 15.5 : 11.5;

  const placed = [];

  for (const side of SIDES) {
    const horizontalSide = side === 'south' || side === 'north';
    const start = horizontalSide ? lot.minX + 0.6 : lot.minZ + 0.6;
    const end = horizontalSide ? lot.maxX - 0.6 : lot.maxZ - 0.6;

    let cursor = start;
    while (end - cursor > 5.5) {
      let width = minWidth + random() * (maxWidth - minWidth);
      if (end - cursor - width < minWidth * 0.8) width = end - cursor;

      const rect = sideRect(side, lot, cursor, cursor + width, depth);
      cursor += width + gap;

      if (overlaps(placed, rect, 0.9)) continue;

      if (isLowRiseBlock) {
        addLowRiseBuilding(rect, base, random, buckets);
      } else {
        addModernHouse(rect, base, random, buckets);
      }
      placed.push(rect);
      buildingRects.push(rect);
    }
  }
}
