import * as THREE from 'three';
import { ISLAND, PALETTE, THEMES } from '../config.js';
import { ringRibbon, scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';
import { islandOffsetAt, islandRadiusAt } from './islandShape.js';

export const WATER_Y = ISLAND.waterLevel;

// Raio externo da esplanada onde começa a borda da ilha.
const COAST_BASE = ISLAND.landRadius + ISLAND.boardwalkWidth;

// Acostamento / muralha de contenção ao redor de toda a ilha:
// onde não há praia (leste, norte e oeste), desce direto até o mar sem areia.
const SEAWALL_PROFILE = [
  { r: 0, y: ISLAND.deckHeight },
  { r: 0.9, y: ISLAND.deckHeight },
  { r: 1.6, y: -0.75 },
  { r: 4.5, y: -0.95 },
  { r: 5.4, y: -2.0 },
  { r: 7.2, y: WATER_Y - 1.2 },
];

// Faixa de praia de areia amarela restrita apenas ao lado sul (onde fica o parque).
const BEACH_ARC_START = Math.PI * 0.24;
const BEACH_ARC_END = Math.PI * 0.78;

function createSouthBeachGeometry(segments = 96) {
  const profile = [
    { r: 4.6, y: -1.72 },
    { r: 10.5, y: -1.42 },
    { r: 20.0, y: -1.94 },
    { r: 27.5, y: WATER_Y },
    { r: 34.0, y: -3.05 },
    { r: 44.0, y: -3.9 },
  ];

  const cols = segments + 1;
  const rows = profile.length;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);

  for (let c = 0; c < cols; c += 1) {
    const u = c / segments;
    const theta = THREE.MathUtils.lerp(BEACH_ARC_START, BEACH_ARC_END, u);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const edgeR = islandRadiusAt(theta) + ISLAND.boardwalkWidth;

    // Afunila suavemente nas duas pontas para fundir no acostamento sem degrau
    const taper = Math.sin(u * Math.PI);
    const widthScale = 0.22 + 0.78 * Math.pow(taper, 0.55);

    for (let r = 0; r < rows; r += 1) {
      const idx = c * rows + r;
      const radialOffset = profile[r].r * widthScale + (1 - widthScale) * 2.5;
      const radius = edgeR + radialOffset;
      const y = THREE.MathUtils.lerp(WATER_Y - 0.85, profile[r].y, taper);
      positions[idx * 3] = cos * radius;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = sin * radius;
      uvs[idx * 2] = (cos * radius) / TILE.sand;
      uvs[idx * 2 + 1] = (sin * radius) / TILE.sand;
    }
  }

  const indices = [];
  for (let c = 0; c < cols - 1; c += 1) {
    for (let r = 0; r < rows - 1; r += 1) {
      const a = c * rows + r;
      const b = (c + 1) * rows + r;
      const d = c * rows + r + 1;
      const e = (c + 1) * rows + r + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createSouthFoamGeometry(segments = 80) {
  const cols = segments + 1;
  const rows = 2;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);

  for (let c = 0; c < cols; c += 1) {
    const u = c / segments;
    const theta = THREE.MathUtils.lerp(BEACH_ARC_START + 0.04, BEACH_ARC_END - 0.04, u);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const edgeR = islandRadiusAt(theta) + ISLAND.boardwalkWidth;
    const taper = Math.sin(u * Math.PI);
    const widthScale = 0.22 + 0.78 * Math.pow(taper, 0.55);

    const innerR = edgeR + 25.0 * widthScale + (1 - widthScale) * 2.5;
    const outerR = edgeR + 33.0 * widthScale + (1 - widthScale) * 2.5;

    for (let r = 0; r < rows; r += 1) {
      const idx = c * rows + r;
      const radius = r === 0 ? innerR : outerR;
      positions[idx * 3] = cos * radius;
      positions[idx * 3 + 1] = WATER_Y + 0.025;
      positions[idx * 3 + 2] = sin * radius;
      uvs[idx * 2] = u * 16;
      uvs[idx * 2 + 1] = r;
    }
  }

  const indices = [];
  for (let c = 0; c < cols - 1; c += 1) {
    const a = c * rows;
    const b = (c + 1) * rows;
    const d = c * rows + 1;
    const e = (c + 1) * rows + 1;
    indices.push(a, b, d, b, e, d);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const coastOptions = { baseRadius: COAST_BASE, radiusAt: islandOffsetAt };

export function createCoast(textures, lighting) {
  const group = new THREE.Group();
  group.name = 'coast';

  // --- Acostamento / muralha de contenção ao redor da ilha ----------------
  const wall = ringRibbon(SEAWALL_PROFILE, ISLAND.segments, coastOptions);
  scaleUV(wall.geometry, 1 / 8, 1 / 4);
  const wallMesh = new THREE.Mesh(
    wall.geometry,
    new THREE.MeshStandardMaterial({
      color: PALETTE.seawall,
      roughness: 0.72,
      metalness: 0.18,
    }),
  );
  wallMesh.name = 'island-seawall';
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  // --- Praia de areia amarela apenas no lado do parque (sul) ---------------
  const beachMesh = new THREE.Mesh(
    createSouthBeachGeometry(96),
    new THREE.MeshStandardMaterial({
      map: textures.sand,
      roughness: 0.98,
      metalness: 0,
    }),
  );
  beachMesh.name = 'island-south-beach';
  beachMesh.receiveShadow = true;
  group.add(beachMesh);

  // --- Mar estilizado ------------------------------------------------------
  const radius = ISLAND.waterSize / 2;
  const waterGeometry = new THREE.CircleGeometry(radius, 96);
  waterGeometry.rotateX(-Math.PI / 2);

  const waterNormal = textures.waterNormal;
  waterNormal.repeat.set(ISLAND.waterSize / 22, ISLAND.waterSize / 22);

  const seaMaterial = new THREE.MeshStandardMaterial({
    color: THEMES.day.seaColor,
    roughness: 0.16,
    metalness: 0.12,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
  });

  const water = new THREE.Mesh(waterGeometry, seaMaterial);
  water.position.y = WATER_Y;
  water.name = 'sea';
  water.receiveShadow = true;
  group.add(water);

  // --- Espuma da praia apenas no trecho sul com areia ----------------------
  const foamMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.foam,
    map: textures.foam,
    transparent: true,
    opacity: THEMES.day.foamOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const foamMesh = new THREE.Mesh(createSouthFoamGeometry(80), foamMaterial);
  foamMesh.name = 'foam';
  foamMesh.renderOrder = 1;
  group.add(foamMesh);

  if (lighting) {
    lighting.registerWater(seaMaterial, foamMaterial);
  }

  let elapsed = 0;
  const update = (delta) => {
    elapsed += delta;
    waterNormal.offset.x = (waterNormal.offset.x + delta * 0.0045) % 1;
    waterNormal.offset.y = (waterNormal.offset.y + delta * 0.0022) % 1;
    foamMesh.position.y = Math.sin(elapsed * 1.4) * 0.015;
  };

  return { group, update };
}
