import * as THREE from 'three';
import { ESPLANADE, ISLAND, PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, mergeToMesh, ringRibbon, scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';
import { islandFrameAt, islandOffsetAt } from './islandShape.js';

const TAU = Math.PI * 2;

function benchGeometries() {
  return {
    seat: mergeToMesh(
      [
        boxAt(2.2, 0.1, 0.56, 0, 0.48, 0),
        boxAt(2.2, 0.42, 0.09, 0, 0.72, -0.24),
      ],
      null,
    ).geometry,
    frame: mergeToMesh(
      [
        boxAt(0.1, 0.48, 0.52, 0.85, 0.24, 0),
        boxAt(0.1, 0.48, 0.52, -0.85, 0.24, 0),
      ],
      null,
    ).geometry,
  };
}

// Quiosque futurístico de observação costeira.
function kioskGeometries() {
  return {
    body: mergeToMesh(
      [
        boxAt(3.4, 0.95, 1.0, 0, 0.48, 0.65),
        boxAt(3.4, 2.3, 0.18, 0, 1.15, -1.1),
        boxAt(0.16, 2.3, 2.1, 1.62, 1.15, -0.05),
        boxAt(0.16, 2.3, 2.1, -1.62, 1.15, -0.05),
      ],
      null,
    ).geometry,
    roof: mergeToMesh(
      [
        boxAt(4.0, 0.16, 3.1, 0, 2.52, -0.05),
      ],
      null,
    ).geometry,
    accent: mergeToMesh(
      [
        boxAt(3.8, 0.1, 0.12, 0, 2.38, 1.48),
      ],
      null,
    ).geometry,
  };
}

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

function avenueClear(layout, x, z) {
  const clearance = 10;
  for (const segment of layout.roadSegments) {
    const along = segment.axis === 'z' ? z : x;
    const across = segment.axis === 'z' ? x : z;
    const from = Math.min(segment.from, segment.to) - 3;
    const to = Math.max(segment.from, segment.to) + 3;
    if (along >= from && along <= to && Math.abs(across - segment.offset) < clearance) {
      return false;
    }
  }
  return true;
}

// Mantém livre a entrada sul do Parque de Diversões Futurístico.
const PARK_ANGLE = Math.PI / 2;
const clearOfPark = (angle, limit) =>
  Math.abs(Math.atan2(Math.sin(angle - PARK_ANGLE), Math.cos(angle - PARK_ANGLE))) > limit;

export function createBoardwalk(layout, textures, lighting) {
  const group = new THREE.Group();
  group.name = 'esplanade';

  const width = ISLAND.boardwalkWidth;
  const deckY = ISLAND.deckHeight;
  const shape = { baseRadius: ISLAND.landRadius, radiusAt: islandOffsetAt };

  // --- Esplanada costeira composta -----------------------------------------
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
    new THREE.MeshStandardMaterial({
      map: textures.boardwalk,
      roughness: 0.72,
      metalness: 0.14,
    }),
  );
  deckMesh.name = 'esplanade-deck';
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Guia interna de transição com o terreno
  const innerCurb = ringRibbon(
    [
      { r: 0, y: deckY },
      { r: 0, y: 0 },
    ],
    ISLAND.segments,
    shape,
  );
  const innerCurbMesh = new THREE.Mesh(
    innerCurb.geometry,
    new THREE.MeshStandardMaterial({
      color: PALETTE.curb,
      roughness: 0.85,
      metalness: 0.15,
      side: THREE.DoubleSide,
    }),
  );
  innerCurbMesh.name = 'esplanade-inner-curb';
  innerCurbMesh.receiveShadow = true;
  group.add(innerCurbMesh);

  // Friso luminoso sutil na borda externa da esplanada
  const rimStrip = ringRibbon(
    [
      { r: width - 0.35, y: deckY + 0.04 },
      { r: width, y: deckY + 0.04 },
    ],
    ISLAND.segments,
    shape,
  );
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#7ef2ff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  if (lighting) lighting.registerEmissive(rimMat, 'neon');
  const rimMesh = new THREE.Mesh(rimStrip.geometry, rimMat);
  rimMesh.name = 'esplanade-rim-glow';
  group.add(rimMesh);

  // --- Bancos futurísticos (InstancedMesh) ---------------------------------
  const bench = benchGeometries();
  const benchMatrices = [];
  for (let i = 0; i < ESPLANADE.benches; i += 1) {
    const angle = ((i + 0.5) / ESPLANADE.benches) * TAU;
    if (!clearOfPark(angle, 0.2)) continue;
    benchMatrices.push(matrixAt(edgePosition(angle, width - ESPLANADE.benchInset, deckY)));
  }

  const benchSeatMat = new THREE.MeshStandardMaterial({
    color: '#d4dce6',
    roughness: 0.55,
    metalness: 0.15,
  });
  const benchFrameMat = new THREE.MeshStandardMaterial({
    color: '#343c47',
    roughness: 0.42,
    metalness: 0.72,
  });

  const seatInst = createInstancedMesh(bench.seat, benchSeatMat, benchMatrices, null, 'esplanade-bench-seats');
  const frameInst = createInstancedMesh(bench.frame, benchFrameMat, benchMatrices, null, 'esplanade-bench-frames');
  seatInst.castShadow = true;
  seatInst.receiveShadow = true;
  frameInst.castShadow = true;
  group.add(seatInst, frameInst);

  // --- Quiosques de observação (InstancedMesh) -----------------------------
  const kiosk = kioskGeometries();
  const kioskMatrices = [];
  for (let i = 0; i < ESPLANADE.kiosks; i += 1) {
    const angle = (i / ESPLANADE.kiosks) * TAU;
    if (!clearOfPark(angle, 0.25)) continue;
    const point = edgePosition(angle, ESPLANADE.kioskInset, deckY);
    if (avenueClear(layout, point.x, point.z)) {
      kioskMatrices.push(matrixAt(point));
    }
  }

  if (kioskMatrices.length > 0) {
    const kioskBodyMat = new THREE.MeshStandardMaterial({
      color: '#cfd7e2',
      roughness: 0.65,
      metalness: 0.2,
    });
    const kioskRoofMat = new THREE.MeshStandardMaterial({
      color: '#3a4654',
      roughness: 0.45,
      metalness: 0.65,
    });
    const kioskAccentMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: PALETTE.teal,
      emissiveIntensity: 1.0,
      roughness: 0.3,
    });
    if (lighting) lighting.registerEmissive(kioskAccentMat, 'neon');

    const kBody = createInstancedMesh(kiosk.body, kioskBodyMat, kioskMatrices, null, 'esplanade-kiosk-body');
    const kRoof = createInstancedMesh(kiosk.roof, kioskRoofMat, kioskMatrices, null, 'esplanade-kiosk-roof');
    const kAccent = createInstancedMesh(kiosk.accent, kioskAccentMat, kioskMatrices, null, 'esplanade-kiosk-accent');
    kBody.castShadow = true;
    kBody.receiveShadow = true;
    kRoof.castShadow = true;
    group.add(kBody, kRoof, kAccent);
  }

  // --- Balizadores luminosos ao longo da borda (InstancedMesh) -------------
  const bollardGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.9, 8);
  bollardGeo.translate(0, 0.45, 0);
  const bollardHeadGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.16, 8);
  bollardHeadGeo.translate(0, 0.94, 0);

  const bollardMatrices = [];
  for (let i = 0; i < ESPLANADE.rimLights; i += 1) {
    const angle = (i / ESPLANADE.rimLights) * TAU;
    if (!clearOfPark(angle, 0.17)) continue;
    bollardMatrices.push(matrixAt(edgePosition(angle, width - 0.9, deckY)));
  }

  const bollardMat = new THREE.MeshStandardMaterial({
    color: '#3d4856',
    roughness: 0.45,
    metalness: 0.7,
  });
  const bollardGlowMat = new THREE.MeshStandardMaterial({
    color: '#a8f8ff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });
  if (lighting) lighting.registerEmissive(bollardGlowMat, 'lamp');

  group.add(
    createInstancedMesh(bollardGeo, bollardMat, bollardMatrices, null, 'esplanade-bollards'),
    createInstancedMesh(bollardHeadGeo, bollardGlowMat, bollardMatrices, null, 'esplanade-bollard-lights'),
  );

  return group;
}
