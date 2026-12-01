import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { flatRect, mergeToMesh, scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';
import { islandRadiusAt } from './islandShape.js';

const PARK_Y = 0.03;
const LOT_LINE_Y = 0.042;
const CITY_Y = 0.175;
const CITY_LINE_Y = 0.187;

const STALL = { width: 2.6, depth: 5 };
const DRIVEWAY = 7;
const CORNER = { width: 24, depth: 18 };
const CITY_SPOT = { width: 26, depth: 20 };

// --- Geometria de apoio ------------------------------------------------------

const cityRect = (layout) => ({
  minX: layout.minX,
  maxX: layout.maxX,
  minZ: layout.minZ,
  maxZ: layout.maxZ,
});

function overlap(a, b, margin = 0) {
  return (
    a.minX < b.maxX + margin &&
    a.maxX > b.minX - margin &&
    a.minZ < b.maxZ + margin &&
    a.maxZ > b.minZ - margin
  );
}

const roadRect = (r) => ({
  minX: r.x - r.w / 2,
  maxX: r.x + r.w / 2,
  minZ: r.z - r.d / 2,
  maxZ: r.z + r.d / 2,
});

function islandFits(rect, margin) {
  const cx = (rect.minX + rect.maxX) / 2;
  const cz = (rect.minZ + rect.maxZ) / 2;
  return [
    [rect.minX, rect.minZ],
    [rect.maxX, rect.minZ],
    [rect.minX, rect.maxZ],
    [rect.maxX, rect.maxZ],
    [cx, rect.minZ],
    [cx, rect.maxZ],
    [rect.minX, cz],
    [rect.maxX, cz],
  ].every(([x, z]) => Math.hypot(x, z) + margin <= islandRadiusAt(Math.atan2(z, x)));
}

function roadsClear(layout, rect, margin) {
  return !layout.roadRects.some((road) => overlap(rect, roadRect(road), margin));
}

// Pista mais próxima do lote: informa a distância e de que lado ela está.
function nearestRoad(layout, rect) {
  const cx = (rect.minX + rect.maxX) / 2;
  const cz = (rect.minZ + rect.maxZ) / 2;
  let best = null;

  for (const road of layout.roadRects) {
    const box = roadRect(road);
    const dx = Math.max(box.minX - cx, 0, cx - box.maxX);
    const dz = Math.max(box.minZ - cz, 0, cz - box.maxZ);
    const gap = Math.hypot(dx, dz);
    if (!best || gap < best.gap) best = { box, gap };
  }
  return best;
}

// Acesso: faixa que liga a vaga à pista, no eixo de menor vão.
function drivewayTo(rect, road) {
  const cx = (rect.minX + rect.maxX) / 2;
  const cz = (rect.minZ + rect.maxZ) / 2;
  const box = road.box;

  const gapWest = Math.abs(rect.minX - box.maxX);
  const gapEast = Math.abs(box.minX - rect.maxX);
  const gapNorth = Math.abs(rect.minZ - box.maxZ);
  const gapSouth = Math.abs(box.minZ - rect.maxZ);

  const options = [
    { axis: 'x', gap: gapWest, from: box.maxX, to: rect.minX },
    { axis: 'x', gap: gapEast, from: rect.maxX, to: box.minX },
    { axis: 'z', gap: gapNorth, from: box.maxZ, to: rect.minZ },
    { axis: 'z', gap: gapSouth, from: rect.maxZ, to: box.minZ },
  ].sort((a, b) => a.gap - b.gap);

  const pick = options[0];
  if (!Number.isFinite(pick.gap) || pick.gap > 40) return null;

  const start = Math.min(pick.from, pick.to);
  const end = Math.max(pick.from, pick.to);
  if (end - start < 0.2) return null;

  return pick.axis === 'x'
    ? { minX: start, maxX: end, minZ: cz - DRIVEWAY / 2, maxZ: cz + DRIVEWAY / 2 }
    : { minX: cx - DRIVEWAY / 2, maxX: cx + DRIVEWAY / 2, minZ: start, maxZ: end };
}

// --- Vagas -------------------------------------------------------------------

// Fileiras de vaga nas duas bordas longas do lote, com corredor central.
function parkingLines(rect, y, bucket) {
  const alongX = rect.maxX - rect.minX >= rect.maxZ - rect.minZ;
  const length = alongX ? rect.maxX - rect.minX : rect.maxZ - rect.minZ;
  const breadth = alongX ? rect.maxZ - rect.minZ : rect.maxX - rect.minX;
  if (breadth < STALL.depth * 2 + 5 || length < 8) return;

  const cx = (rect.minX + rect.maxX) / 2;
  const cz = (rect.minZ + rect.maxZ) / 2;
  const count = Math.max(2, Math.floor((length - 2) / STALL.width));

  for (const side of [-1, 1]) {
    const edge = side * (breadth / 2 - 0.6);
    const inner = side * (breadth / 2 - 0.6 - STALL.depth);

    bucket.push(
      alongX
        ? flatRect(length - 2, 0.12, cx, cz + inner, y)
        : flatRect(0.12, length - 2, cx + inner, cz, y),
    );

    for (let i = 0; i <= count; i += 1) {
      const offset = -length / 2 + 1 + (i * (length - 2)) / count;
      bucket.push(
        alongX
          ? flatRect(0.12, STALL.depth, cx + offset, cz + (edge + inner) / 2, y)
          : flatRect(STALL.depth, 0.12, cx + (edge + inner) / 2, cz + offset, y),
      );
    }
  }
}

// Rampa curta que desce da calçada (nível do quarteirão) até o asfalto.
function rampGeometry(rect, yNear, yFar, side) {
  const w = rect.maxX - rect.minX;
  const d = rect.maxZ - rect.minZ;
  const geometry = new THREE.PlaneGeometry(w, d, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((rect.minX + rect.maxX) / 2, 0, (rect.minZ + rect.maxZ) / 2);

  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const t =
      side === 'south' || side === 'north'
        ? (position.getZ(i) - rect.minZ) / d
        : (position.getX(i) - rect.minX) / w;
    const along = side === 'south' || side === 'east' ? t : 1 - t;
    position.setY(i, yNear + (yFar - yNear) * along);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

// --- Montagem ----------------------------------------------------------------

export function createParking(layout, textures, circusSpot) {
  const group = new THREE.Group();
  group.name = 'parking';

  const areas = [];
  const lots = [];
  const surfaces = [];
  const lines = [];
  const blocked = [];

  if (circusSpot) {
    blocked.push({
      minX: circusSpot.x - 19,
      maxX: circusSpot.x + 19,
      minZ: circusSpot.z - 19,
      maxZ: circusSpot.z + 19,
    });
  }

  const addSurface = (rect, y, scale = true) => {
    const w = rect.maxX - rect.minX;
    const d = rect.maxZ - rect.minZ;
    const geometry = flatRect(w, d, (rect.minX + rect.maxX) / 2, (rect.minZ + rect.maxZ) / 2, y);
    if (scale) scaleUV(geometry, w / TILE.asphalt, d / TILE.asphalt);
    surfaces.push(geometry);
  };

  // --- 1. Um estacionamento em cada canto, junto à praia --------------------
  const corners = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];

  for (const target of corners) {
    let best = null;

    for (let x = -186; x <= 186; x += 7) {
      for (let z = -186; z <= 186; z += 7) {
        const rect = {
          minX: x - CORNER.width / 2,
          maxX: x + CORNER.width / 2,
          minZ: z - CORNER.depth / 2,
          maxZ: z + CORNER.depth / 2,
        };
        if (overlap(rect, cityRect(layout), 4)) continue;
        if (!roadsClear(layout, rect, 2.5)) continue;
        if (!islandFits(rect, 6)) continue;
        if (blocked.some((area) => overlap(rect, area, 3))) continue;

        const road = nearestRoad(layout, rect);
        if (!road || road.gap > 26) continue;

        const angle = Math.atan2(z, x);
        const delta = Math.abs(Math.atan2(Math.sin(angle - target), Math.cos(angle - target)));
        const score = delta + Math.abs(Math.hypot(x, z) - 188) * 0.004;

        if (!best || score < best.score) best = { rect, road, score };
      }
    }

    if (!best) continue;

    areas.push(best.rect);
    lots.push(best.rect);
    blocked.push(best.rect);
    addSurface(best.rect, PARK_Y);
    parkingLines(best.rect, LOT_LINE_Y, lines);

    const driveway = drivewayTo(best.rect, best.road);
    if (driveway) {
      addSurface(driveway, PARK_Y + 0.005);
      areas.push(driveway);
    }
  }

  // --- 2. Três estacionamentos dentro da cidade -----------------------------
  const usable = layout.blocks
    .filter((block) => block.lot.maxX - block.lot.minX >= 28 && block.lot.maxZ - block.lot.minZ >= 24)
    .map((block) => ({
      block,
      area: (block.lot.maxX - block.lot.minX) * (block.lot.maxZ - block.lot.minZ),
    }))
    .sort((a, b) => b.area - a.area);

  const chosen = [];
  for (const entry of usable) {
    if (chosen.length >= 3) break;
    if (chosen.some((other) => Math.hypot(other.centerX - entry.block.centerX, other.centerZ - entry.block.centerZ) < 50)) {
      continue;
    }
    chosen.push(entry.block);
  }

  const sideBands = (block) => {
    const cx = (block.minX + block.maxX) / 2;
    const cz = (block.minZ + block.maxZ) / 2;
    return [
      { side: 'south', band: { minX: cx - DRIVEWAY / 2, maxX: cx + DRIVEWAY / 2, minZ: block.maxZ, maxZ: block.maxZ + 2.5 } },
      { side: 'north', band: { minX: cx - DRIVEWAY / 2, maxX: cx + DRIVEWAY / 2, minZ: block.minZ - 2.5, maxZ: block.minZ } },
      { side: 'east', band: { minX: block.maxX, maxX: block.maxX + 2.5, minZ: cz - DRIVEWAY / 2, maxZ: cz + DRIVEWAY / 2 } },
      { side: 'west', band: { minX: block.minX - 2.5, maxX: block.minX, minZ: cz - DRIVEWAY / 2, maxZ: cz + DRIVEWAY / 2 } },
    ];
  };

  for (const block of chosen) {
    const front = sideBands(block).find((entry) =>
      layout.roadRects.some((road) => overlap(entry.band, roadRect(road), 0.5)),
    );
    if (!front) continue;

    const lot = block.lot;
    const lw = lot.maxX - lot.minX;
    const ld = lot.maxZ - lot.minZ;
    const w = Math.min(lw - 4, CITY_SPOT.width);
    const d = Math.min(ld - 4, CITY_SPOT.depth);

    let rect;
    let driveway;

    if (front.side === 'south') {
      rect = { minX: lot.minX + 2, maxX: lot.minX + 2 + w, minZ: lot.maxZ - 2 - d, maxZ: lot.maxZ - 2 };
      const cx = (rect.minX + rect.maxX) / 2;
      driveway = { minX: cx - DRIVEWAY / 2, maxX: cx + DRIVEWAY / 2, minZ: rect.maxZ, maxZ: block.maxZ };
    } else if (front.side === 'north') {
      rect = { minX: lot.minX + 2, maxX: lot.minX + 2 + w, minZ: lot.minZ + 2, maxZ: lot.minZ + 2 + d };
      const cx = (rect.minX + rect.maxX) / 2;
      driveway = { minX: cx - DRIVEWAY / 2, maxX: cx + DRIVEWAY / 2, minZ: block.minZ, maxZ: rect.minZ };
    } else if (front.side === 'east') {
      rect = { minX: lot.maxX - 2 - w, maxX: lot.maxX - 2, minZ: lot.minZ + 2, maxZ: lot.minZ + 2 + d };
      const cz = (rect.minZ + rect.maxZ) / 2;
      driveway = { minX: rect.maxX, maxX: block.maxX, minZ: cz - DRIVEWAY / 2, maxZ: cz + DRIVEWAY / 2 };
    } else {
      rect = { minX: lot.minX + 2, maxX: lot.minX + 2 + w, minZ: lot.minZ + 2, maxZ: lot.minZ + 2 + d };
      const cz = (rect.minZ + rect.maxZ) / 2;
      driveway = { minX: block.minX, maxX: rect.minX, minZ: cz - DRIVEWAY / 2, maxZ: cz + DRIVEWAY / 2 };
    }

    areas.push(rect);
    lots.push(rect);
    if (driveway) areas.push(driveway);

    addSurface(rect, CITY_Y);
    parkingLines(rect, CITY_LINE_Y, lines);

    if (driveway) {
      addSurface(driveway, CITY_Y);
      // Rampa da calçada até a pista, 1,8 m para dentro da rua.
      const ramp =
        front.side === 'south'
          ? { minX: driveway.minX, maxX: driveway.maxX, minZ: block.maxZ, maxZ: block.maxZ + 1.8 }
          : front.side === 'north'
            ? { minX: driveway.minX, maxX: driveway.maxX, minZ: block.minZ - 1.8, maxZ: block.minZ }
            : front.side === 'east'
              ? { minX: block.maxX, maxX: block.maxX + 1.8, minZ: driveway.minZ, maxZ: driveway.maxZ }
              : { minX: block.minX - 1.8, maxX: block.minX, minZ: driveway.minZ, maxZ: driveway.maxZ };

      const rampSurface = rampGeometry(ramp, CITY_Y, PARK_Y + 0.01, front.side);
      scaleUV(rampSurface, 7 / TILE.asphalt, 1 / TILE.asphalt);
      surfaces.push(rampSurface);
    }
  }

  // --- Malhas ---------------------------------------------------------------
  if (surfaces.length > 0) {
    const surface = mergeToMesh(
      surfaces,
      new THREE.MeshStandardMaterial({
        map: textures.asphalt,
        color: '#9aa0a6',
        roughness: 0.94,
        metalness: 0,
      }),
      'parking-surface',
    );
    surface.receiveShadow = true;
    group.add(surface);
  }

  if (lines.length > 0) {
    const markings = mergeToMesh(
      lines,
      new THREE.MeshStandardMaterial({ color: PALETTE.marking, roughness: 0.75 }),
      'parking-lines',
    );
    markings.receiveShadow = true;
    group.add(markings);
  }

  group.userData.areas = areas;
  group.userData.lots = lots;
  layout.parkingAreas = areas;

  return group;
}
