import * as THREE from 'three';
import { PALETTE } from '../../config.js';
import { paintGeometry } from '../../lib/geometry.js';
import { addTrimBox, createVolume, overlaps, rectSize, sideRect } from './common.js';

// Casarios históricos no espírito do Recife Antigo (Rua do Bom Jesus):
// fachadas vibrantes, arcadas no térreo, varandas de ferro, cimalha branca e
// telhado de telha cerâmica. Reaproveitado também no bairro da margem do canal.
const FACADE_TONES = PALETTE.historic;

const SIDES = ['south', 'north', 'east', 'west'];
const AWNING_TONES = ['#f4efe6', '#2f8fb5', '#e8b63c', '#d9694f', '#9fd9c8'];

function addArcade(rect, side, base, height, buckets) {
  const { w, d, cx, cz } = rectSize(rect);
  const horizontal = side === 'south' || side === 'north';
  const dir = side === 'south' || side === 'east' ? 1 : -1;
  const edge = horizontal
    ? (side === 'south' ? rect.maxZ : rect.minZ)
    : (side === 'east' ? rect.maxX : rect.minX);
  const span = horizontal ? w : d;
  const columns = Math.max(2, Math.round(span / 3.4));
  const lintelY = base + 3.6;

  for (let i = 0; i <= columns; i += 1) {
    const t = -span / 2 + (i / columns) * span;
    const px = horizontal ? cx + t : edge;
    const pz = horizontal ? edge : cz + t;
    addTrimBox(buckets.trim, 0.45, 3.4, 0.45, px, base + 1.7, pz + (horizontal ? 0 : 0), '#f7f1e2');
  }

  // Arco/lintel contínuo da galeria
  if (horizontal) {
    addTrimBox(buckets.trim, w, 0.5, 0.9, cx, lintelY, edge + dir * 0.2, '#f7f1e2');
  } else {
    addTrimBox(buckets.trim, 0.9, 0.5, d, edge + dir * 0.2, lintelY, cz, '#f7f1e2');
  }

  // Piso sombreado sob a arcada
  if (horizontal) {
    addTrimBox(buckets.roof, w - 0.4, 0.06, 2.6, cx, base + 0.09, edge + dir * 1.3, '#cbbfa8');
  } else {
    addTrimBox(buckets.roof, 2.6, 0.06, d - 0.4, edge + dir * 1.3, base + 0.09, cz, '#cbbfa8');
  }

  // Letreiro comercial luminoso na arcada
  if (horizontal) {
    addTrimBox(buckets.emissive, Math.max(2.6, w * 0.6), 0.3, 0.14, cx, lintelY + 0.55, edge + dir * 0.24, '#ffe4b3');
  } else {
    addTrimBox(buckets.emissive, 0.14, 0.3, Math.max(2.6, d * 0.6), edge + dir * 0.24, lintelY + 0.55, cz, '#ffe4b3');
  }
}

function addBalcony(rect, side, base, y, buckets, tone) {
  const { w, d, cx, cz } = rectSize(rect);
  const horizontal = side === 'south' || side === 'north';
  const dir = side === 'south' || side === 'east' ? 1 : -1;
  const edge = horizontal
    ? (side === 'south' ? rect.maxZ : rect.minZ)
    : (side === 'east' ? rect.maxX : rect.minX);
  const span = (horizontal ? w : d) - 2.2;
  if (span < 2.5) return;

  if (horizontal) {
    addTrimBox(buckets.trim, span, 0.2, 1.15, cx, y, edge + dir * 0.58, tone);
    addTrimBox(buckets.trim, span, 0.9, 0.1, cx, y + 0.55, edge + dir * 1.12, '#3c4448');
    addTrimBox(buckets.trim, span, 0.08, 0.1, cx, y + 1.0, edge + dir * 1.12, '#3c4448');
  } else {
    addTrimBox(buckets.trim, 1.15, 0.2, span, edge + dir * 0.58, y, cz, tone);
    addTrimBox(buckets.trim, 0.1, 0.9, span, edge + dir * 1.12, y + 0.55, cz, '#3c4448');
    addTrimBox(buckets.trim, 0.1, 0.08, span, edge + dir * 1.12, y + 1.0, cz, '#3c4448');
  }
}

// Fileira de casarios ao longo do perímetro do lote.
export function buildHistoricRow(
  lot,
  base,
  random,
  buckets,
  buildingRects,
  { depth = 13.5, minWidth = 9, maxWidth = 15, gap = 0.8, register = true } = {},
) {
  const { w: lw, d: ld } = rectSize(lot);
  if (lw < 8 || ld < 8) return;

  const rowDepth = Math.min(depth, Math.min(lw, ld) * 0.42);
  const placed = [];

  for (const side of SIDES) {
    const horizontal = side === 'south' || side === 'north';
    const start = (horizontal ? lot.minX : lot.minZ) + 0.7;
    const end = (horizontal ? lot.maxX : lot.maxZ) - 0.7;

    let cursor = start;
    while (end - cursor > 5.5) {
      let width = minWidth + random() * (maxWidth - minWidth);
      if (end - cursor - width < minWidth * 0.7) width = end - cursor;

      const rect = sideRect(side, lot, cursor, cursor + width, rowDepth);
      cursor += width + gap;
      if (overlaps(placed, rect, 0.6)) continue;

      const tone = FACADE_TONES[Math.floor(random() * FACADE_TONES.length)];
      const floors = 2 + Math.floor(random() * 3);
      const height = 4.4 + floors * 2.9 + random() * 0.9;

      const vol = createVolume(rect, base - 0.04, height + 0.04, tone, 3.2, 3.2);
      if (!vol) continue;

      buckets.historicWalls.push(vol);
      placed.push(rect);
      if (register) buildingRects.push(rect);

      const { w, d, cx, cz } = rectSize(rect);

      // Cimalha branca, beiral e telhado cerâmico
      addTrimBox(buckets.trim, w + 0.5, 0.42, d + 0.5, cx, base + height + 0.06, cz, '#f7f1e2');
      addTrimBox(buckets.tileRoof, w + 0.8, 1.15, d + 0.8, cx, base + height + 0.75, cz, '#b9532f');
      addTrimBox(buckets.tileRoof, w * 0.62, 0.7, d * 0.62, cx, base + height + 1.55, cz, '#c9613c');

      addArcade(rect, side, base, height, buckets);
      addBalcony(rect, side, base, base + 4.5, buckets, '#f7f1e2');

      if (height > 12) {
        addBalcony(rect, side, base, base + 7.6, buckets, '#f7f1e2');
      }

      // Toldo colorido na fachada de rua
      if (random() < 0.55) {
        const awning = AWNING_TONES[Math.floor(random() * AWNING_TONES.length)];
        const horizontal = side === 'south' || side === 'north';
        const dir = side === 'south' || side === 'east' ? 1 : -1;
        if (horizontal) {
          const edge = side === 'south' ? rect.maxZ : rect.minZ;
          addTrimBox(buckets.roof, w * 0.8, 0.18, 1.5, cx, base + 4.2, edge + dir * 0.75, awning);
        } else {
          const edge = side === 'east' ? rect.maxX : rect.minX;
          addTrimBox(buckets.roof, 1.5, 0.18, d * 0.8, edge + dir * 0.75, base + 4.2, cz, awning);
        }
      }
    }
  }
}

// Largo central do quarteirão histórico: piso de pedra, chafariz, canteiros e
// árvores. Sem isso o miolo do quarteirão ficava um buraco vazio atrás dos
// casarios de perímetro.
function addHistoricLargo(lot, base, random, buckets, buildingRects) {
  const { w, d, cx, cz } = rectSize(lot);
  const rowDepth = Math.min(13.5, Math.min(w, d) * 0.42);
  const innerW = w - rowDepth * 2 - 1.6;
  const innerD = d - rowDepth * 2 - 1.6;
  if (innerW < 10 || innerD < 10) return;

  // Piso do largo e caminhos em cruz ligando as quatro ruas.
  addTrimBox(buckets.trim, innerW, 0.1, innerD, cx, base + 0.05, cz, '#ddcfb4');
  addTrimBox(buckets.trim, 3.2, 0.12, innerD, cx, base + 0.11, cz, '#e9dfc8');
  addTrimBox(buckets.trim, innerW, 0.12, 3.2, cx, base + 0.11, cz, '#e9dfc8');

  // Canteiros gramados nos cantos, deixando a clareira central livre.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addTrimBox(
        buckets.roof,
        innerW * 0.3,
        0.14,
        innerD * 0.3,
        cx + sx * (innerW / 2 - innerW * 0.17),
        base + 0.12,
        cz + sz * (innerD / 2 - innerD * 0.17),
        '#3d8a5f',
      );
    }
  }

  // Chafariz central com anel luminoso.
  const radius = Math.max(2.4, Math.min(innerW, innerD) * 0.2);
  const basin = new THREE.CylinderGeometry(radius + 1.2, radius + 1.4, 0.24, 20);
  basin.translate(cx, base + 0.16, cz);
  buckets.trim.push(paintGeometry(basin, '#c9d3de'));
  const water = new THREE.CylinderGeometry(radius, radius, 0.12, 20);
  water.translate(cx, base + 0.28, cz);
  buckets.roof.push(paintGeometry(water, '#156b86'));
  const ring = new THREE.TorusGeometry(radius * 0.7, 0.12, 6, 20);
  ring.rotateX(Math.PI / 2);
  ring.translate(cx, base + 0.36, cz);
  buckets.emissive.push(paintGeometry(ring, PALETTE.amber));

  // Bancos voltados para o chafariz.
  for (const sx of [-1, 1]) {
    addTrimBox(buckets.trim, 2.0, 0.12, 0.55, cx + sx * (radius + 2.4), base + 0.5, cz, '#a97f54');
    addTrimBox(buckets.trim, 2.0, 0.45, 0.12, cx + sx * (radius + 2.4), base + 0.26, cz - 0.24, '#8a6743');
  }

  // Arborização do largo: 1 árvore a cada ~50 m² de área permeável.
  const greenArea = innerW * innerD * 0.4;
  const target = Math.max(2, Math.min(7, Math.round(greenArea / 50)));
  let placed = 0;
  for (let attempt = 0; attempt < target * 8 && placed < target; attempt += 1) {
    const tx = cx - innerW / 2 + 1.6 + random() * (innerW - 3.2);
    const tz = cz - innerD / 2 + 1.6 + random() * (innerD - 3.2);
    if (Math.hypot(tx - cx, tz - cz) < radius + 2.6) continue;
    if (Math.abs(tx - cx) < 2.4 || Math.abs(tz - cz) < 2.4) continue;

    const trunk = new THREE.CylinderGeometry(0.14, 0.2, 2.2, 5);
    trunk.translate(tx, base + 1.1, tz);
    buckets.trim.push(paintGeometry(trunk, '#6b5544'));
    const crown = new THREE.SphereGeometry(1.7, 7, 5);
    crown.scale(1, 0.9, 1);
    crown.translate(tx, base + 3.2, tz);
    buckets.foliage.push(paintGeometry(crown, PALETTE.foliage[placed % PALETTE.foliage.length]));
    placed += 1;
  }

  buildingRects.push({
    minX: cx - radius - 1.4,
    maxX: cx + radius + 1.4,
    minZ: cz - radius - 1.4,
    maxZ: cz + radius + 1.4,
  });
}

// Quarteirão histórico completo: casarios no perímetro e largo central
// arborizado com chafariz, criando o túnel verde da rua histórica.
export function buildHistoricBlock(block, base, random, buckets, buildingRects) {
  buildHistoricRow(block.lot, base, random, buckets, buildingRects);
  addHistoricLargo(block.lot, base, random, buckets, buildingRects);
}
