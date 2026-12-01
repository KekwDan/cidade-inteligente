import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { flatRect, mergeToMesh, scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';

export const ROAD_Y = 0.02;
const MARK_Y = 0.036;

const LINE_WIDTH = 0.12;
const CENTER_OFFSET = 0.16;
const EDGE_INSET = 0.4;
const DASH = { on: 3, off: 3 };

// Faixa de pedestres: profundidade ao longo do tráfego e passo entre listras.
const ZEBRA_DEPTH = 3;
const ZEBRA_WIDTH = 0.45;
const ZEBRA_STEP = 1;

function lineRect(axis, perpendicular, stroke, middle, length) {
  return axis === 'z'
    ? flatRect(stroke, length, perpendicular, middle, MARK_Y)
    : flatRect(length, stroke, middle, perpendicular, MARK_Y);
}

function pushLine(bucket, axis, perpendicular, stroke, from, to, dash) {
  if (!dash) {
    bucket.push(lineRect(axis, perpendicular, stroke, (from + to) / 2, to - from));
    return;
  }
  for (let start = from; start < to; start += dash.on + dash.off) {
    const end = Math.min(start + dash.on, to);
    if (end - start < 0.6) break;
    bucket.push(lineRect(axis, perpendicular, stroke, (start + end) / 2, end - start));
  }
}

export function createRoadNetwork(layout, textures) {
  const group = new THREE.Group();
  group.name = 'road-network';

  // --- Piso asfáltico -------------------------------------------------------
  const asphaltGeometries = layout.roadRects.map((rect) => {
    const geometry = flatRect(rect.w, rect.d, rect.x, rect.z, ROAD_Y);
    scaleUV(geometry, rect.w / TILE.asphalt, rect.d / TILE.asphalt);
    return geometry;
  });

  const asphalt = mergeToMesh(
    asphaltGeometries,
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      roughness: 0.97,
      metalness: 0,
    }),
    'asphalt',
  );
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // --- Pintura viária -------------------------------------------------------
  const white = [];
  const yellow = [];

  for (const segment of layout.roadSegments) {
    const { axis, offset, width, kind } = segment;

    // Vielas e becos não têm sinalização: são ruas de serviço.
    if (kind === 'lane' || kind === 'alley') continue;

    // Os trechos das pontas vêm no sentido para fora da cidade.
    const from = Math.min(segment.from, segment.to);
    const to = Math.max(segment.from, segment.to);
    if (to - from < 0.5) continue;

    const half = width / 2;

    // Eixo central: duas linhas amarelas contínuas
    pushLine(yellow, axis, offset - CENTER_OFFSET, LINE_WIDTH, from, to);
    pushLine(yellow, axis, offset + CENTER_OFFSET, LINE_WIDTH, from, to);

    // Avenidas têm duas faixas por sentido, separadas por tracejado.
    if (width >= 12) {
      pushLine(white, axis, offset - layout.trafficLane, LINE_WIDTH, from, to, DASH);
      pushLine(white, axis, offset + layout.trafficLane, LINE_WIDTH, from, to, DASH);
    }

    // Bordo da pista
    pushLine(white, axis, offset - (half - EDGE_INSET), LINE_WIDTH, from, to);
    pushLine(white, axis, offset + (half - EDGE_INSET), LINE_WIDTH, from, to);
  }

  // --- Faixas de pedestres --------------------------------------------------
  const zebraAlongZ = (centerX, centerZ, span) => {
    const count = Math.max(2, Math.floor(span / ZEBRA_STEP));
    const first = centerX - ((count - 1) * ZEBRA_STEP) / 2;
    for (let k = 0; k < count; k += 1) {
      white.push(flatRect(ZEBRA_WIDTH, ZEBRA_DEPTH, first + k * ZEBRA_STEP, centerZ, MARK_Y));
    }
  };

  const zebraAlongX = (centerX, centerZ, span) => {
    const count = Math.max(2, Math.floor(span / ZEBRA_STEP));
    const first = centerZ - ((count - 1) * ZEBRA_STEP) / 2;
    for (let k = 0; k < count; k += 1) {
      white.push(flatRect(ZEBRA_DEPTH, ZEBRA_WIDTH, centerX, first + k * ZEBRA_STEP, MARK_Y));
    }
  };

  for (const crossing of layout.crossings) {
    // Becos e vielas estreitas não recebem faixa: não há largura para isso.
    if (crossing.width < 7) continue;
    const span = crossing.width - 1.4;
    if (crossing.axis === 'z') {
      zebraAlongZ(crossing.offset, crossing.at, span);
    } else {
      zebraAlongX(crossing.at, crossing.offset, span);
    }
  }

  const markingMaterial = (color) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.72,
      metalness: 0,
    });

  const whiteMarkings = mergeToMesh(white, markingMaterial(PALETTE.marking), 'markings-white');
  const yellowMarkings = mergeToMesh(yellow, markingMaterial(PALETTE.centerLine), 'markings-yellow');
  whiteMarkings.receiveShadow = true;
  yellowMarkings.receiveShadow = true;
  group.add(whiteMarkings, yellowMarkings);

  return group;
}
