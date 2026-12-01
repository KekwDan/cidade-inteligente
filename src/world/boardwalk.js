import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ISLAND, BOARDWALK, PALETTE } from '../config.js';
import { ringRibbon, scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';
import { islandFrameAt, islandOffsetAt } from './islandShape.js';

const TAU = Math.PI * 2;

function box(width, height, depth, x = 0, y = 0, z = 0) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.translate(x, y, z);
  return geometry;
}

function merge(geometries) {
  const merged = mergeGeometries(geometries);
  geometries.forEach((geometry) => geometry.dispose());
  return merged;
}

// Banco de madeira com pés metálicos. Frente para +Z, base em y = 0.
function benchParts() {
  const back = box(1.9, 0.46, 0.09);
  back.rotateX(-0.22);
  back.translate(0, 0.74, -0.26);

  return {
    wood: merge([box(1.9, 0.09, 0.54, 0, 0.45, 0), back]),
    metal: merge([
      box(0.08, 0.45, 0.52, 0.74, 0.225, 0),
      box(0.08, 0.45, 0.52, -0.74, 0.225, 0),
      box(0.08, 0.62, 0.07, 0.74, 0.62, -0.25),
      box(0.08, 0.62, 0.07, -0.74, 0.62, -0.25),
    ]),
  };
}

// Barraca: balcão, fundo fechado, duas laterais, pilares e toldo colorido.
// Frente para +Z, base em y = 0.
function stallParts() {
  return {
    wood: merge([
      box(3.2, 1.0, 0.95, 0, 0.5, 0.62),
      box(3.2, 2.0, 0.14, 0, 1.0, -1.12),
      box(0.14, 2.0, 2.2, 1.56, 1.0, -0.05),
      box(0.14, 2.0, 2.2, -1.56, 1.0, -0.05),
    ]),
    metal: merge([
      box(0.1, 2.5, 0.1, 1.52, 1.25, 1.06),
      box(0.1, 2.5, 0.1, -1.52, 1.25, 1.06),
    ]),
    fabric: merge([
      box(3.9, 0.12, 2.9, 0, 2.55, -0.02),
      box(3.9, 0.4, 0.1, 0, 2.24, 1.42),
    ]),
  };
}

// Posição na borda irregular, a `inset` metros para dentro dela, virada para
// o mar.
function edgePosition(angle, inset, y) {
  const frame = islandFrameAt(angle);
  const radius = frame.radius + inset;
  return {
    x: Math.cos(angle) * radius,
    z: Math.sin(angle) * radius,
    y,
    angle: frame.normalAngle,
  };
}

function matrixAt(point) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(point.x, point.y, point.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), point.angle),
    new THREE.Vector3(1, 1, 1),
  );
}

// A boca das avenidas precisa ficar livre: barraca em cima da chegada da via
// fecha justamente a ligação com o calçadão.
function avenueClear(layout, x, z) {
  const clearance = 9.5;
  for (const segment of layout.roadSegments) {
    const along = segment.axis === 'z' ? z : x;
    const across = segment.axis === 'z' ? x : z;
    const from = Math.min(segment.from, segment.to) - 2;
    const to = Math.max(segment.from, segment.to) + 2;
    if (along >= from && along <= to && Math.abs(across - segment.offset) < clearance) {
      return false;
    }
  }
  return true;
}

// Matrizes distribuídas ao longo da borda, a `inset` metros para dentro dela.
function ringMatrices(count, inset, y, offset = 0, keep = () => true) {
  const matrices = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * TAU + offset;
    if (!keep(angle)) continue;
    matrices.push(matrixAt(edgePosition(angle, inset, y)));
  }
  return matrices;
}

// A doca desembarca no calçadão, no lado sul: nada de mobília na boca dela.
const PIER_ANGLE = Math.PI / 2;
const clearOfPier = (angle, limit) =>
  Math.abs(Math.atan2(Math.sin(angle - PIER_ANGLE), Math.cos(angle - PIER_ANGLE))) > limit;

function instanced(geometry, material, matrices) {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createBoardwalk(layout, textures) {
  const group = new THREE.Group();
  group.name = 'boardwalk';

  const width = ISLAND.boardwalkWidth;
  const deckY = ISLAND.deckHeight;
  const shape = { baseRadius: ISLAND.landRadius, radiusAt: islandOffsetAt };

  // --- Deck de madeira ------------------------------------------------------
  const deck = ringRibbon(
    [
      { r: 0, y: deckY },
      { r: width, y: deckY },
    ],
    ISLAND.segments,
    shape,
  );
  scaleUV(deck.geometry, 1 / TILE.boardwalk, 1 / TILE.boardwalk);

  const deckMesh = new THREE.Mesh(
    deck.geometry,
    new THREE.MeshStandardMaterial({ map: textures.boardwalk, roughness: 0.86, metalness: 0 }),
  );
  deckMesh.name = 'boardwalk-deck';
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Guia de pedra no encontro com o terreno, para o deck não flutuar.
  const curb = ringRibbon(
    [
      { r: 0, y: deckY },
      { r: 0, y: 0 },
    ],
    ISLAND.segments,
    shape,
  );
  const curbMesh = new THREE.Mesh(
    curb.geometry,
    new THREE.MeshStandardMaterial({
      color: PALETTE.curb,
      roughness: 0.92,
      side: THREE.DoubleSide,
    }),
  );
  curbMesh.name = 'boardwalk-curb';
  curbMesh.castShadow = true;
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  // --- Bancos (rentes à areia, olhando o mar) -------------------------------
  const bench = benchParts();
  const benchMatrices = ringMatrices(
    BOARDWALK.benches,
    width - BOARDWALK.benchInset,
    deckY,
    Math.PI / BOARDWALK.benches,
    (angle) => clearOfPier(angle, 0.09),
  );

  group.add(
    instanced(
      bench.wood,
      new THREE.MeshStandardMaterial({ color: PALETTE.wood, roughness: 0.82 }),
      benchMatrices,
    ),
    instanced(
      bench.metal,
      new THREE.MeshStandardMaterial({ color: PALETTE.benchMetal, roughness: 0.55, metalness: 0.6 }),
      benchMatrices,
    ),
  );

  // --- Barracas (do lado da cidade, de frente para o mar) -------------------
  const stall = stallParts();
  const stallMatrices = [];
  for (let i = 0; i < BOARDWALK.stalls; i += 1) {
    const angle = (i / BOARDWALK.stalls) * TAU;
    if (!clearOfPier(angle, 0.16)) continue;
    const point = edgePosition(angle, BOARDWALK.stallInset, deckY);
    if (avenueClear(layout, point.x, point.z)) stallMatrices.push(matrixAt(point));
  }

  const canopyMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  const canopy = instanced(stall.fabric, canopyMaterial, stallMatrices);
  const color = new THREE.Color();
  stallMatrices.forEach((_, index) => {
    color.set(PALETTE.canopy[index % PALETTE.canopy.length]);
    canopy.setColorAt(index, color);
  });
  if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;

  group.add(
    instanced(
      stall.wood,
      new THREE.MeshStandardMaterial({ color: PALETTE.stallPaint, roughness: 0.85 }),
      stallMatrices,
    ),
    instanced(
      stall.metal,
      new THREE.MeshStandardMaterial({ color: PALETTE.stallMetal, roughness: 0.6, metalness: 0.4 }),
      stallMatrices,
    ),
    canopy,
  );

  return group;
}
