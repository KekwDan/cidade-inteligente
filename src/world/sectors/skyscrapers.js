import * as THREE from 'three';
import { PALETTE } from '../../config.js';
import { paintGeometry } from '../../lib/geometry.js';
import {
  addTrimBox,
  createVolume,
  insetRect,
  overlaps,
  rectSize,
} from './common.js';

// Torres de vidro espelhado azul/esverdeado e torres de concreto areia.
const SKYSCRAPER_TONES = ['#a8e6d6', '#8fd8ea', '#cfe8f2', '#e8ddc6', '#bfe0e8', '#dfd2b8'];
const ACCENT_LIGHTS = [PALETTE.cyan, PALETTE.teal, '#7ce8ff', '#ffe0a3'];

// Gera um arranha-céu futurístico com pódio, recuos geométricos, aletas verticais,
// coroa luminosa e torre/antena sobre o lote, garantindo contato sólido com o solo.
function buildSkyscraperTower(rect, base, random, buckets) {
  const { w, d, cx, cz } = rectSize(rect);
  const tint = SKYSCRAPER_TONES[Math.floor(random() * SKYSCRAPER_TONES.length)];
  const glowColor = ACCENT_LIGHTS[Math.floor(random() * ACCENT_LIGHTS.length)];
  const trimColor = '#3f4d5e';
  const roofColor = '#667588';

  const totalHeight = 28 + random() * 36;
  const podiumHeight = 4.2 + random() * 2.4;

  // 1. Pódio embasado (ancorado no terreno com leve folga inferior contra frestas)
  const podiumVol = createVolume(rect, base - 0.04, podiumHeight + 0.04, '#e6e2d6', 3.4, 3.6);
  if (podiumVol) buckets.techWalls.push(podiumVol);
  addTrimBox(buckets.trim, w + 0.4, 0.35, d + 0.4, cx, base + podiumHeight + 0.15, cz, trimColor);
  addTrimBox(buckets.emissive, w + 0.2, 0.14, d + 0.2, cx, base + podiumHeight - 0.15, cz, glowColor);

  // 2. Corpo principal com recuo geométrico (setback)
  const inset1 = Math.min(w, d) * (0.1 + random() * 0.06);
  const shaft1Rect = insetRect(rect, inset1);
  const shaft1Size = rectSize(shaft1Rect);
  const shaft1Height = totalHeight * (0.46 + random() * 0.14);
  const shaft1Bottom = base + podiumHeight;

  const shaft1Vol = createVolume(shaft1Rect, shaft1Bottom, shaft1Height, tint, 3.2, 3.3);
  if (shaft1Vol) buckets.techWalls.push(shaft1Vol);

  // Aletas arquitetônicas verticais nas fachadas norte/sul para profundidade sob luz rasante
  const finCount = Math.max(2, Math.floor(shaft1Size.w / 4.2));
  for (let i = 0; i < finCount; i += 1) {
    const fx = shaft1Rect.minX + ((i + 0.5) / finCount) * shaft1Size.w;
    addTrimBox(buckets.trim, 0.28, shaft1Height, 0.45, fx, shaft1Bottom + shaft1Height / 2, shaft1Rect.minZ - 0.18, '#f2ece0');
    addTrimBox(buckets.trim, 0.28, shaft1Height, 0.45, fx, shaft1Bottom + shaft1Height / 2, shaft1Rect.maxZ + 0.18, '#f2ece0');
  }

  // Brises horizontais contínuos (sombreamento tropical das fachadas de vidro)
  const briseCount = Math.max(2, Math.floor(shaft1Height / 5.4));
  for (let i = 1; i < briseCount; i += 1) {
    const by = shaft1Bottom + (i / briseCount) * shaft1Height;
    addTrimBox(buckets.trim, shaft1Size.w + 0.5, 0.18, 0.55, shaft1Size.cx, by, shaft1Rect.maxZ + 0.22, '#f6efe0');
    addTrimBox(buckets.trim, shaft1Size.w + 0.5, 0.18, 0.55, shaft1Size.cx, by, shaft1Rect.minZ - 0.22, '#f6efe0');
  }

  // Faixa luminosa horizontal na transição do primeiro recuo
  const midY = shaft1Bottom + shaft1Height;
  addTrimBox(buckets.roof, shaft1Size.w + 0.2, 0.35, shaft1Size.d + 0.2, shaft1Size.cx, midY + 0.16, shaft1Size.cz, roofColor);
  addTrimBox(buckets.emissive, shaft1Size.w + 0.32, 0.18, shaft1Size.d + 0.32, shaft1Size.cx, midY - 0.18, shaft1Size.cz, glowColor);

  // 3. Torre superior escalonada ou recortada assimetricamente
  const inset2 = Math.min(shaft1Size.w, shaft1Size.d) * (0.14 + random() * 0.08);
  const asymmetric = random() > 0.45;
  const shaft2Rect = asymmetric
    ? {
        minX: shaft1Rect.minX + inset2 * 1.35,
        maxX: shaft1Rect.maxX - inset2 * 0.55,
        minZ: shaft1Rect.minZ + inset2 * 0.8,
        maxZ: shaft1Rect.maxZ - inset2 * 1.1,
      }
    : insetRect(shaft1Rect, inset2);

  const shaft2Size = rectSize(shaft2Rect);
  if (shaft2Size.w >= 4.5 && shaft2Size.d >= 4.5) {
    const shaft2Height = totalHeight * (0.34 + random() * 0.16);
    const shaft2Vol = createVolume(shaft2Rect, midY, shaft2Height, tint, 3.2, 3.3);
    if (shaft2Vol) buckets.techWalls.push(shaft2Vol);

    // Frisos luminosos verticais nos cantos da torre superior
    const topY = midY + shaft2Height;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addTrimBox(
          buckets.emissive,
          0.2,
          shaft2Height * 0.86,
          0.2,
          shaft2Size.cx + sx * (shaft2Size.w / 2 - 0.05),
          midY + shaft2Height * 0.48,
          shaft2Size.cz + sz * (shaft2Size.d / 2 - 0.05),
          glowColor,
        );
      }
    }

    // Coroa tecnológica com recorte chanfrado / estrutura aberta
    const crownH = 2.2 + random() * 1.8;
    const crownRect = insetRect(shaft2Rect, Math.min(shaft2Size.w, shaft2Size.d) * 0.14);
    const crownSize = rectSize(crownRect);
    if (crownSize.w >= 3 && crownSize.d >= 3) {
      addTrimBox(buckets.roof, crownSize.w, crownH, crownSize.d, crownSize.cx, topY + crownH / 2, crownSize.cz, trimColor);
      addTrimBox(buckets.emissive, crownSize.w + 0.28, 0.24, crownSize.d + 0.28, crownSize.cx, topY + crownH - 0.2, crownSize.cz, glowColor);

      // Antena / torre de telecomunicações futurística
      if (totalHeight > 38) {
        const spireH = 6 + random() * 7;
        const mast = new THREE.CylinderGeometry(0.08, 0.26, spireH, 6);
        mast.translate(crownSize.cx, topY + crownH + spireH / 2, crownSize.cz);
        paintGeometry(mast, '#b8c6d6');
        buckets.trim.push(mast);

        const beacon = new THREE.CylinderGeometry(0.14, 0.14, 0.55, 6);
        beacon.translate(crownSize.cx, topY + crownH + spireH + 0.25, crownSize.cz);
        paintGeometry(beacon, glowColor);
        buckets.emissive.push(beacon);
      }
    }
  }
}

export function buildSkyscrapersBlock(block, base, random, buckets, buildingRects) {
  const lot = block.lot;
  const lw = lot.maxX - lot.minX;
  const ld = lot.maxZ - lot.minZ;
  if (lw < 10 || ld < 10) return;

  // Divide o quarteirão em 1 a 3 torres bem espaçadas, sem invadir a calçada.
  const margin = 1.6;
  const usable = insetRect(lot, margin);
  const uw = usable.maxX - usable.minX;
  const ud = usable.maxZ - usable.minZ;

  const placed = [];
  if (uw >= 32 && ud >= 22) {
    const splitX = usable.minX + uw * (0.46 + random() * 0.08);
    const rects = [
      { minX: usable.minX, maxX: splitX - 2.2, minZ: usable.minZ, maxZ: usable.maxZ },
      { minX: splitX + 2.2, maxX: usable.maxX, minZ: usable.minZ, maxZ: usable.maxZ },
    ];
    for (const rect of rects) {
      if (overlaps(placed, rect, 1.5)) continue;
      buildSkyscraperTower(rect, base, random, buckets);
      placed.push(rect);
      buildingRects.push(rect);
    }
  } else if (ud >= 34 && uw >= 16) {
    const splitZ = usable.minZ + ud * (0.46 + random() * 0.08);
    const rects = [
      { minX: usable.minX, maxX: usable.maxX, minZ: usable.minZ, maxZ: splitZ - 2.2 },
      { minX: usable.minX, maxX: usable.maxX, minZ: splitZ + 2.2, maxZ: usable.maxZ },
    ];
    for (const rect of rects) {
      if (overlaps(placed, rect, 1.5)) continue;
      buildSkyscraperTower(rect, base, random, buckets);
      placed.push(rect);
      buildingRects.push(rect);
    }
  } else {
    const towerRect = insetRect(usable, Math.min(uw, ud) * 0.06);
    buildSkyscraperTower(towerRect, base, random, buckets);
    buildingRects.push(towerRect);
  }

  // Mobiliário/jardineiras perimetrais discretas dentro do lote
  const { cx, cz } = rectSize(lot);
  addTrimBox(buckets.roof, lw * 0.2, 0.25, 0.6, cx, base + 0.12, lot.minZ + 0.8, '#556272');
}
