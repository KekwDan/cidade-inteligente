import { CITY } from '../config.js';
import { mulberry32 } from '../lib/random.js';
import { islandRadiusAt } from './islandShape.js';

// Hierarquia viária: cada nível de subdivisão abre uma via mais estreita.
const LEVELS = [
  { kind: 'avenue', width: CITY.avenueWidth },
  { kind: 'street', width: CITY.streetWidth },
  { kind: 'street', width: CITY.streetWidth },
  { kind: 'lane', width: CITY.laneWidth },
  { kind: 'alley', width: CITY.alleyWidth },
];

// Quantas gerações de rua a cidade abre antes de fechar o quarteirão.
const MAX_DEPTH = 5;

// Raio da borda da ilha (início do calçadão) na direção de um ponto.
function boundaryRadiusAt(x, z) {
  return islandRadiusAt(Math.atan2(z, x));
}

// Extensão que a via precisa para atravessar o cinturão verde e encostar no
// calçadão. Mede os dois cantos e o eixo da pista; a folga final deixa a
// ponta do asfalto escondida sob o deck, sem fresta e sem aparecer na areia.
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
    blocks.push({
      id: blocks.length,
      minX: rect.minX,
      maxX: rect.maxX,
      minZ: rect.minZ,
      maxZ: rect.maxZ,
      centerX: (rect.minX + rect.maxX) / 2,
      centerZ: (rect.minZ + rect.maxZ) / 2,
      sidewalk,
      radius: Math.min(cornerRadius, Math.min(w, d) * 0.22),
      // Área interna do quarteirão: onde entram casas, prédios e comércio.
      lot: {
        minX: rect.minX + sidewalk,
        maxX: rect.maxX - sidewalk,
        minZ: rect.minZ + sidewalk,
        maxZ: rect.maxZ - sidewalk,
      },
    });
  };

  // Subdivisão recursiva: o retângulo é cortado por uma via, e cada lado é
  // recortado de novo por uma via mais estreita. O resultado são quarteirões
  // de tamanhos variados, ligados por avenidas, ruas, vielas e becos.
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
  // Cada via corre entre as travessias perpendiculares; os cruzamentos são
  // pavimentados uma única vez, então nada se sobrepõe no mesmo plano.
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
  // As vias se encontram em T (cada uma termina na outra), então a faixa vai
  // na entrada de cada via que encosta em outra, a poucos metros do encontro.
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

  // --- Vias que continuam até o calçadão ------------------------------------
  for (const street of streets) {
    const ends = [];
    if (street.axis === 'z') {
      if (Math.abs(street.from - minZ) < 0.01) {
        ends.push({ x: street.offset, z: minZ, dx: 0, dz: -1 });
      }
      if (Math.abs(street.to - maxZ) < 0.01) {
        ends.push({ x: street.offset, z: maxZ, dx: 0, dz: 1 });
      }
    } else {
      if (Math.abs(street.from - minX) < 0.01) {
        ends.push({ x: minX, z: street.offset, dx: -1, dz: 0 });
      }
      if (Math.abs(street.to - maxX) < 0.01) {
        ends.push({ x: maxX, z: street.offset, dx: 1, dz: 0 });
      }
    }

    for (const end of ends) {
      const length = Math.max(
        stubLength,
        boardwalkReach(end.x, end.z, end.dx, end.dz, street.width / 2, 3),
      );
      roadRects.push({
        x: end.x + end.dx * (length / 2),
        z: end.z + end.dz * (length / 2),
        w: street.axis === 'z' ? street.width : length,
        d: street.axis === 'z' ? length : street.width,
      });
      roadSegments.push({
        axis: street.axis,
        offset: street.axis === 'z' ? end.x : end.z,
        from: street.axis === 'z'
          ? end.z + end.dz * length
          : end.x + end.dx * length,
        to: street.axis === 'z' ? end.z : end.x,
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
  };
}
