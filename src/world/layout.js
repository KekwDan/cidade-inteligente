import { CITY, ISLAND } from '../config.js';
import { mulberry32 } from '../lib/random.js';
import { islandRadiusAt } from './islandShape.js';

const LEVELS = [
  { kind: 'avenue', width: CITY.avenueWidth },
  { kind: 'street', width: CITY.streetWidth },
  { kind: 'street', width: CITY.streetWidth },
  { kind: 'lane', width: CITY.laneWidth },
  { kind: 'alley', width: CITY.alleyWidth },
];

const MAX_DEPTH = 5;

// Pontos icônicos de Recife reservados dentro da malha urbana.
export const LANDMARK_BLOCKS = {
  29: 'historic', // Rua do Bom Jesus / Recife Antigo
  30: 'portodigital', // Núcleo tecnológico portuário
  31: 'marcozero', // Praça do Marco Zero e armazéns do porto
};

// Canal de maré a leste da malha, com a ponte estaiada sobre ele.
export const CANAL = {
  minX: 288,
  maxX: 314,
  minZ: -132,
  maxZ: 250,
  waterY: 0.07,
};

export const BRIDGE = {
  z: 212,
  fromX: 258,
  toX: 349,
  towerX: 301,
  deckY: 6.2,
};

// Bairro histórico da margem leste do canal.
export const EAST_BANK = { minX: 322, maxX: 398, minZ: 118, maxZ: 262 };

function boundaryRadiusAt(x, z) {
  return islandRadiusAt(Math.atan2(z, x));
}

function boardwalkReach(originX, originZ, stepX, stepZ, halfWidth, margin) {
  const gapAt = (t, offset) => {
    const x = originX + stepX * t - stepZ * offset;
    const z = originZ + stepZ * t + stepX * offset;
    return Math.hypot(x, z) - boundaryRadiusAt(x, z);
  };
  const reachFor = (offset) => {
    let low = 0;
    let high = 4;
    while (gapAt(high, offset) < margin && high < 600) {
      low = high;
      high *= 2;
    }
    for (let step = 0; step < 28; step += 1) {
      const middle = (low + high) / 2;
      if (gapAt(middle, offset) < margin) low = middle;
      else high = middle;
    }
    return high;
  };
  return Math.max(reachFor(-halfWidth), reachFor(0), reachFor(halfWidth));
}

// Classificação espacial clara e coerente dos setores urbanos da ilha:
// - Centro Tecnológico (skyscrapers): núcleo central compacto
// - Shopping Central (mall): grande centro comercial no coração da cidade
// - Área Comercial (commerce): setor leste e sudeste
// - Área Residencial (residential): bairros oeste, noroeste e nordeste
// - Praças (plaza): respiros cívicos estratégicos no núcleo e no comércio
function assignBlockZone(block) {
  const landmark = LANDMARK_BLOCKS[block.id];
  if (landmark) return landmark;

  const cx = block.centerX;
  const cz = block.centerZ;
  const dist = Math.hypot(cx, cz);

  // Shopping Central - no coração da cidade (bloco mais central grande)
  // Identificamos o bloco mais próximo do centro (0,0) que seja grande o suficiente
  if (dist < 60 && (block.maxX - block.minX) > 40 && (block.maxZ - block.minZ) > 40) {
    return 'mall';
  }

  // Praças abertas integradas aos setores de alta densidade
  if (block.id === 13 || block.id === 30) {
    return 'plaza';
  }

  // Núcleo Tecnológico (arranha-céus futurísticos) - expandido para cidade maior
  if (dist < 120 && cx > -80 && cx < 120 && cz > -100 && cz < 80) {
    return 'skyscrapers';
  }

  // Área Comercial (leste / sul-central) - expandida
  if ((cx > 50 && cz > -40) || (cx > -50 && cz > 100)) {
    return 'commerce';
  }

  // Área Residencial (restante da malha urbana)
  return 'residential';
}

export function createLayout(config = CITY) {
  const {
    seed,
    cityWidth,
    cityDepth,
    minBlock,
    sidewalkWidth,
    curbHeight,
    cornerRadius,
    stubLength,
  } = config;

  const random = mulberry32(seed + 7);

  const width = cityWidth;
  const depth = cityDepth;
  const minX = -width / 2;
  const minZ = -depth / 2;
  const maxX = minX + width;
  const maxZ = minZ + depth;

  const streets = [];
  const blocks = [];

  const addBlock = (rect) => {
    const w = rect.maxX - rect.minX;
    const d = rect.maxZ - rect.minZ;
    const sidewalk = Math.min(sidewalkWidth, Math.min(w, d) * 0.2);
    const block = {
      id: blocks.length,
      minX: rect.minX,
      maxX: rect.maxX,
      minZ: rect.minZ,
      maxZ: rect.maxZ,
      centerX: (rect.minX + rect.maxX) / 2,
      centerZ: (rect.minZ + rect.maxZ) / 2,
      sidewalk,
      radius: Math.min(cornerRadius, Math.min(w, d) * 0.22),
      lot: {
        minX: rect.minX + sidewalk,
        maxX: rect.maxX - sidewalk,
        minZ: rect.minZ + sidewalk,
        maxZ: rect.maxZ - sidewalk,
      },
      zone: 'residential',
    };
    block.zone = assignBlockZone(block);
    blocks.push(block);
  };

  const split = (rect, level) => {
    const w = rect.maxX - rect.minX;
    const d = rect.maxZ - rect.minZ;
    const spec = LEVELS[Math.min(level, LEVELS.length - 1)];
    const long = Math.max(w, d);
    const short = Math.min(w, d);

    if (level >= MAX_DEPTH || long < minBlock * 2 + spec.width || short < minBlock) {
      addBlock(rect);
      return;
    }

    const alongX = w >= d;
    const half = spec.width / 2;

    if (alongX) {
      const low = rect.minX + half + minBlock;
      const high = rect.maxX - half - minBlock;
      const cut = low + (high - low) * (0.3 + random() * 0.4);
      streets.push({
        axis: 'z',
        offset: cut,
        width: spec.width,
        kind: spec.kind,
        from: rect.minZ,
        to: rect.maxZ,
      });
      split({ ...rect, maxX: cut - half }, level + 1);
      split({ ...rect, minX: cut + half }, level + 1);
    } else {
      const low = rect.minZ + half + minBlock;
      const high = rect.maxZ - half - minBlock;
      const cut = low + (high - low) * (0.3 + random() * 0.4);
      streets.push({
        axis: 'x',
        offset: cut,
        width: spec.width,
        kind: spec.kind,
        from: rect.minX,
        to: rect.maxX,
      });
      split({ ...rect, maxZ: cut - half }, level + 1);
      split({ ...rect, minZ: cut + half }, level + 1);
    }
  };

  split({ minX, maxX, minZ, maxZ }, 0);

  // --- Asfalto sem sobreposição --------------------------------------------
  const roadRects = [];
  const roadSegments = [];
  const intersections = [];

  const vertical = streets.filter((street) => street.axis === 'z');
  const horizontal = streets.filter((street) => street.axis === 'x');

  for (const v of vertical) {
    const crossings = horizontal
      .filter(
        (h) =>
          h.from <= v.offset &&
          h.to >= v.offset &&
          v.from <= h.offset &&
          v.to >= h.offset,
      )
      .sort((a, b) => a.offset - b.offset);

    let z = v.from;
    for (const h of crossings) {
      const start = Math.max(h.offset - h.width / 2, z);
      const end = Math.min(h.offset + h.width / 2, v.to);
      if (end <= start) continue;

      if (start > z + 0.01) {
        roadRects.push({ x: v.offset, z: (z + start) / 2, w: v.width, d: start - z });
        roadSegments.push({
          axis: 'z',
          offset: v.offset,
          from: z,
          to: start,
          width: v.width,
          kind: v.kind,
        });
      }

      roadRects.push({ x: v.offset, z: (start + end) / 2, w: v.width, d: end - start });
      intersections.push({ x: v.offset, z: h.offset, w: v.width, d: end - start });
      z = Math.max(z, end);
    }

    if (v.to - z > 0.01) {
      roadRects.push({ x: v.offset, z: (z + v.to) / 2, w: v.width, d: v.to - z });
      roadSegments.push({
        axis: 'z',
        offset: v.offset,
        from: z,
        to: v.to,
        width: v.width,
        kind: v.kind,
      });
    }
  }

  for (const h of horizontal) {
    const crossings = vertical
      .filter(
        (v) =>
          v.from <= h.offset &&
          v.to >= h.offset &&
          h.from <= v.offset &&
          h.to >= v.offset,
      )
      .sort((a, b) => a.offset - b.offset);

    let x = h.from;
    for (const v of crossings) {
      const start = Math.max(v.offset - v.width / 2, x);
      const end = Math.min(v.offset + v.width / 2, h.to);
      if (end <= start) continue;

      if (start > x + 0.01) {
        roadRects.push({ x: (x + start) / 2, z: h.offset, w: start - x, d: h.width });
        roadSegments.push({
          axis: 'x',
          offset: h.offset,
          from: x,
          to: start,
          width: h.width,
          kind: h.kind,
        });
      }

      x = Math.max(x, end);
    }

    if (h.to - x > 0.01) {
      roadRects.push({ x: (x + h.to) / 2, z: h.offset, w: h.to - x, d: h.width });
      roadSegments.push({
        axis: 'x',
        offset: h.offset,
        from: x,
        to: h.to,
        width: h.width,
        kind: h.kind,
      });
    }
  }

  // --- Travessias de pedestres ----------------------------------------------
  const crossings = [];
  for (const street of streets) {
    if (street.to - street.from < 15) continue;
    const perpendicular = street.axis === 'z' ? horizontal : vertical;

    for (const end of [
      { at: street.from, dir: 1 },
      { at: street.to, dir: -1 },
    ]) {
      const meets = perpendicular.some(
        (other) =>
          Math.abs(end.at - other.offset) <= other.width / 2 + 0.05 &&
          street.offset >= other.from - 0.05 &&
          street.offset <= other.to + 0.05,
      );
      if (!meets) continue;
      crossings.push({
        axis: street.axis,
        offset: street.offset,
        at: end.at + end.dir * 5.5,
        width: street.width,
      });
    }
  }

  // --- Apenas duas saídas externas limpas: avenida sul (parque) e acesso leste (aeroporto) ---
  const southTheta = Math.PI / 2;
  let amusementAnchor = {
    x: 3.35,
    z: islandRadiusAt(southTheta) + ISLAND.boardwalkWidth,
  };
  let airportAnchor = { x: 148, z: -33.1 };

  for (const street of streets) {
    // 1. Avenida principal sul até a esplanada e o píer do parque
    if (street.axis === 'z' && street.kind === 'avenue' && Math.abs(street.to - maxZ) < 0.01) {
      const length = Math.max(
        stubLength,
        boardwalkReach(street.offset, maxZ, 0, 1, street.width / 2, 3),
      );
      const theta = Math.atan2(islandRadiusAt(southTheta), street.offset);
      amusementAnchor = {
        x: street.offset,
        z: islandRadiusAt(theta) + ISLAND.boardwalkWidth,
      };
      roadRects.push({
        x: street.offset,
        z: maxZ + length / 2,
        w: street.width,
        d: length,
      });
      roadSegments.push({
        axis: 'z',
        offset: street.offset,
        from: maxZ,
        to: maxZ + length,
        width: street.width,
        kind: street.kind,
      });
    }

    // 2. Via única de acesso leste conectando a malha ao aeroporto
    if (
      street.axis === 'x' &&
      street.kind === 'street' &&
      Math.abs(street.to - maxX) < 0.01 &&
      street.offset < 0
    ) {
      const length = 26;
      airportAnchor = { x: maxX + length, z: street.offset };
      roadRects.push({
        x: maxX + length / 2,
        z: street.offset,
        w: length,
        d: street.width,
      });
      roadSegments.push({
        axis: 'x',
        offset: street.offset,
        from: maxX,
        to: maxX + length,
        width: street.width,
        kind: street.kind,
      });
    }
  }

  return {
    config,
    width,
    depth,
    minX,
    minZ,
    maxX,
    maxZ,
    radius: Math.hypot(width, depth) / 2,
    sidewalkWidth,
    curbHeight,
    cornerRadius,
    trafficLane: config.trafficLane,
    streets,
    blocks,
    roadRects,
    roadSegments,
    intersections,
    crossings,
    amusementAnchor,
    airportAnchor,
    landmarks: {
      blocks: LANDMARK_BLOCKS,
      canal: CANAL,
      bridge: BRIDGE,
      eastBank: EAST_BANK,
    },
    // Áreas onde vegetação e mobiliário urbano não devem entrar.
    landmarkExclusions: [
      {
        minX: CANAL.minX - 8,
        maxX: CANAL.maxX + 8,
        minZ: CANAL.minZ - 8,
        maxZ: CANAL.maxZ + 8,
      },
      {
        minX: BRIDGE.fromX - 2,
        maxX: BRIDGE.toX + 2,
        minZ: BRIDGE.z - 14,
        maxZ: BRIDGE.z + 14,
      },
      {
        minX: EAST_BANK.minX - 4,
        maxX: EAST_BANK.maxX + 4,
        minZ: EAST_BANK.minZ - 4,
        maxZ: EAST_BANK.maxZ + 4,
      },
    ],
  };
}
