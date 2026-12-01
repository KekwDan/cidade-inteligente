import * as THREE from 'three';
import { ISLAND, PALETTE } from '../config.js';
import { ringRibbon, scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';
import { islandOffsetAt } from './islandShape.js';

// Nível do mar: um pouco abaixo do terreno para o disco de terra não brigar
// com a água na projeção.
export const WATER_Y = -0.05;

// Raio onde a areia começa: logo depois do calçadão.
const BEACH_BASE = ISLAND.landRadius + ISLAND.boardwalkWidth;

// Perfil radial da praia (deslocamento a partir do calçadão): duna, declive
// e fundo raso sob a água. A mesma borda irregular vale para toda a faixa.
const BEACH_PROFILE = [
  { r: 0, y: ISLAND.deckHeight },
  { r: ISLAND.beachWidth * 0.18, y: ISLAND.beachCrest * 0.76 },
  { r: ISLAND.beachWidth * 0.36, y: ISLAND.beachCrest },
  { r: ISLAND.beachWidth * 0.62, y: 0.26 },
  { r: ISLAND.beachWidth * 0.88, y: 0.04 },
  { r: ISLAND.beachWidth, y: WATER_Y },
  { r: ISLAND.beachWidth + 8, y: -0.6 },
  { r: ISLAND.beachWidth + 24, y: -1.7 },
  { r: ISLAND.beachWidth + 58, y: -3.2 },
];

// Altura da areia a uma distância (em metros) da borda do calçadão. Usada
// pelas estruturas construídas na praia (doca, parque, academia).
export function beachHeightAt(offset) {
  if (offset <= BEACH_PROFILE[0].r) return BEACH_PROFILE[0].y;
  for (let i = 1; i < BEACH_PROFILE.length; i += 1) {
    if (offset <= BEACH_PROFILE[i].r) {
      const previous = BEACH_PROFILE[i - 1];
      const current = BEACH_PROFILE[i];
      const t = (offset - previous.r) / (current.r - previous.r);
      return previous.y + (current.y - previous.y) * t;
    }
  }
  return BEACH_PROFILE[BEACH_PROFILE.length - 1].y;
}

const FOAM_PROFILE = [
  { r: ISLAND.beachWidth - 2, y: WATER_Y + 0.012 },
  { r: ISLAND.beachWidth + 14, y: WATER_Y + 0.012 },
];

const beachOptions = { baseRadius: BEACH_BASE, radiusAt: islandOffsetAt };

export function createCoast(textures) {
  const group = new THREE.Group();
  group.name = 'coast';

  // --- Areia ---------------------------------------------------------------
  const beach = ringRibbon(BEACH_PROFILE, ISLAND.segments, beachOptions);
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
  const radius = ISLAND.waterSize / 2;
  const waterGeometry = new THREE.CircleGeometry(radius, ISLAND.segments);
  waterGeometry.rotateX(-Math.PI / 2);

  const waterNormal = textures.waterNormal;
  waterNormal.repeat.set(ISLAND.waterSize / 18, ISLAND.waterSize / 18);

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
  water.position.y = WATER_Y;
  water.name = 'sea';
  group.add(water);

  // --- Espuma acompanhando a linha d'água -----------------------------------
  const foam = ringRibbon(FOAM_PROFILE, ISLAND.segments, beachOptions);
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
