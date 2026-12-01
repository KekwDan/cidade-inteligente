import * as THREE from 'three';
import { COAST, PALETTE } from '../config.js';
import { TILE } from '../textures.js';
import { scaleUV } from '../lib/geometry.js';

export const WATER_Y = 0;

// Linha d'água: duas ondas somadas dão uma costa orgânica, não uma reta.
export function shoreZAt(x) {
  return (
    COAST.shoreZ +
    COAST.amplitude * Math.sin((x / COAST.wavelength) * Math.PI * 2) +
    COAST.amplitude2 * Math.sin((x / COAST.wavelength2) * Math.PI * 2 + 1.7)
  );
}

// Perfil da praia: duna alta, declive e fundo raso sob a água.
const BEACH_PROFILE = [
  { dz: -COAST.beachWidth - 0.8, y: 0.03 },
  { dz: -COAST.beachWidth * 0.72, y: COAST.beachCrest },
  { dz: -COAST.beachWidth * 0.34, y: COAST.beachCrest * 0.72 },
  { dz: -3, y: 0.05 },
  { dz: 0, y: -0.1 },
  { dz: 9, y: -0.6 },
  { dz: 22, y: -1.6 },
];

const FOAM_PROFILE = [
  { dz: -2.6, y: 0.035 },
  { dz: 0.4, y: 0.03 },
  { dz: 3.4, y: 0.025 },
];

const STEP = 6;

// Faixa que acompanha a costa: cada coluna repete o perfil ao longo de Z.
function buildRibbon(profile) {
  const limit = COAST.landSize;
  const columns = [];
  for (let x = -limit; x <= limit; x += STEP) columns.push(x);

  const rows = profile.length;
  const cols = columns.length;

  const distances = [0];
  for (let r = 1; r < rows; r += 1) {
    const dz = profile[r].dz - profile[r - 1].dz;
    const dy = profile[r].y - profile[r - 1].y;
    distances.push(distances[r - 1] + Math.hypot(dz, dy));
  }

  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);

  for (let c = 0; c < cols; c += 1) {
    const x = columns[c];
    const shore = shoreZAt(x);
    for (let r = 0; r < rows; r += 1) {
      const vertex = (c * rows + r) * 3;
      positions[vertex] = x;
      positions[vertex + 1] = profile[r].y;
      positions[vertex + 2] = shore + profile[r].dz;

      const uv = (c * rows + r) * 2;
      uvs[uv] = x;
      uvs[uv + 1] = distances[r];
    }
  }

  const indices = [];
  for (let c = 0; c < cols - 1; c += 1) {
    for (let r = 0; r < rows - 1; r += 1) {
      const a = c * rows + r;
      const b = (c + 1) * rows + r;
      const d = c * rows + (r + 1);
      const e = (c + 1) * rows + (r + 1);
      indices.push(a, d, b, b, d, e);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return { geometry, length: distances[rows - 1] };
}

export function createCoast(textures) {
  const group = new THREE.Group();
  group.name = 'coast';

  // --- Areia ---------------------------------------------------------------
  const beach = buildRibbon(BEACH_PROFILE);
  scaleUV(beach.geometry, 1 / TILE.sand, 1 / TILE.sand);
  const beachMesh = new THREE.Mesh(
    beach.geometry,
    new THREE.MeshStandardMaterial({
      map: textures.sand,
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
  );
  beachMesh.name = 'beach';
  beachMesh.receiveShadow = true;
  group.add(beachMesh);

  // --- Mar -----------------------------------------------------------------
  const waterGeometry = new THREE.PlaneGeometry(COAST.waterWidth, COAST.waterDepth);
  waterGeometry.rotateX(-Math.PI / 2);

  const waterNormal = textures.waterNormal;
  waterNormal.repeat.set(COAST.waterWidth / 18, COAST.waterDepth / 18);

  const water = new THREE.Mesh(
    waterGeometry,
    new THREE.MeshStandardMaterial({
      color: PALETTE.sea,
      roughness: 0.14,
      metalness: 0,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
    }),
  );
  water.position.set(0, WATER_Y, COAST.shoreZ - 30 + COAST.waterDepth / 2);
  water.name = 'sea';
  group.add(water);

  // --- Espuma na linha d'água ---------------------------------------------
  const foam = buildRibbon(FOAM_PROFILE);
  scaleUV(foam.geometry, 1 / 14, 1 / Math.max(foam.length, 1));

  const foamMesh = new THREE.Mesh(
    foam.geometry,
    new THREE.MeshBasicMaterial({
      color: PALETTE.foam,
      map: textures.foam,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  foamMesh.name = 'foam';
  foamMesh.renderOrder = 1;
  group.add(foamMesh);

  const update = (delta) => {
    waterNormal.offset.x = (waterNormal.offset.x + delta * 0.0035) % 1;
    waterNormal.offset.y = (waterNormal.offset.y + delta * 0.0018) % 1;
  };

  return { group, update };
}
