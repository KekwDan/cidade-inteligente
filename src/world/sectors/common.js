import * as THREE from 'three';
import { boxAt, paintGeometry } from '../../lib/geometry.js';

export const BAY = 3.4;
export const FLOOR = 3.3;

// Escala as UVs de um volume prismático conforme largura, altura e profundidade
// para manter o ritmo modular das janelas uniforme em todos os edifícios.
export function scaleBoxUV(geometry, w, h, d, bay = BAY, floor = FLOOR) {
  const uv = geometry.attributes.uv;
  const faces = [
    { su: d / bay, sv: h / floor },
    { su: d / bay, sv: h / floor },
    { su: w / bay, sv: d / bay },
    { su: w / bay, sv: d / bay },
    { su: w / bay, sv: h / floor },
    { su: w / bay, sv: h / floor },
  ];

  for (let face = 0; face < 6; face += 1) {
    const { su, sv } = faces[face];
    for (let i = 0; i < 4; i += 1) {
      const index = face * 4 + i;
      uv.setXY(index, uv.getX(index) * su, uv.getY(index) * sv);
    }
  }
  uv.needsUpdate = true;
  return geometry;
}

export function createVolume(rect, yBottom, height, colorHex, bay = BAY, floor = FLOOR) {
  const w = rect.maxX - rect.minX;
  const d = rect.maxZ - rect.minZ;
  if (w < 2.2 || d < 2.2 || height < 1) return null;

  const geometry = new THREE.BoxGeometry(w, height, d);
  scaleBoxUV(geometry, w, height, d, bay, floor);
  geometry.translate(
    (rect.minX + rect.maxX) / 2,
    yBottom + height / 2,
    (rect.minZ + rect.maxZ) / 2,
  );
  paintGeometry(geometry, colorHex);
  return geometry;
}

export function insetRect(rect, ix, iz = ix) {
  return {
    minX: rect.minX + ix,
    maxX: rect.maxX - ix,
    minZ: rect.minZ + iz,
    maxZ: rect.maxZ - iz,
  };
}

export function rectSize(rect) {
  return {
    w: rect.maxX - rect.minX,
    d: rect.maxZ - rect.minZ,
    cx: (rect.minX + rect.maxX) / 2,
    cz: (rect.minZ + rect.maxZ) / 2,
  };
}

export function overlaps(placed, rect, margin = 0.6) {
  return placed.some(
    (other) =>
      rect.minX < other.maxX + margin &&
      rect.maxX > other.minX - margin &&
      rect.minZ < other.maxZ + margin &&
      rect.maxZ > other.minZ - margin,
  );
}

export function addTrimBox(bucket, w, h, d, x, y, z, colorHex) {
  const g = boxAt(w, h, d, x, y, z);
  paintGeometry(g, colorHex);
  bucket.push(g);
}

export function sideRect(side, lot, from, to, depth) {
  switch (side) {
    case 'south':
      return { minX: from, maxX: to, minZ: lot.maxZ - depth, maxZ: lot.maxZ };
    case 'north':
      return { minX: from, maxX: to, minZ: lot.minZ, maxZ: lot.minZ + depth };
    case 'east':
      return { minX: lot.maxX - depth, maxX: lot.maxX, minZ: from, maxZ: to };
    default:
      return { minX: lot.minX, maxX: lot.minX + depth, minZ: from, maxZ: to };
  }
}
