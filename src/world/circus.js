import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { islandRadiusAt } from './islandShape.js';

const TENT = 15;
const APRON = 19;
const WALL = 5.2;
const ROOF = 9;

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

function distanceToRect(x, z, rect) {
  const dx = Math.max(rect.minX - x, 0, x - rect.maxX);
  const dz = Math.max(rect.minZ - z, 0, z - rect.maxZ);
  return Math.hypot(dx, dz);
}

// Procura a área mais folgada do cinturão para a lona. Dá preferência à faixa
// sul, entre a cidade e a praia, que é a mais visível.
function findCircusSpot(layout) {
  const footprint = APRON + 1;
  const city = {
    minX: layout.minX,
    maxX: layout.maxX,
    minZ: layout.minZ,
    maxZ: layout.maxZ,
  };
  const candidates = [];

  for (let x = -180; x <= 180; x += 5) {
    for (let z = -180; z <= 180; z += 5) {
      const square = {
        minX: x - footprint,
        maxX: x + footprint,
        minZ: z - footprint,
        maxZ: z + footprint,
      };
      if (overlap(square, city, 8)) continue;
      if (layout.roadRects.some((road) => overlap(square, roadRect(road), 6))) continue;
      if (!islandFits(square, 8)) continue;

      let clearance = Infinity;
      for (const road of layout.roadRects) {
        clearance = Math.min(clearance, distanceToRect(x, z, roadRect(road)));
      }
      candidates.push({ x, z, clearance });
    }
  }

  if (candidates.length === 0) return null;

  const south = candidates.filter((spot) => spot.z > 110);
  const pool = south.length > 0 ? south : candidates;
  pool.sort((a, b) => b.clearance - a.clearance);
  return pool[0];
}

function buildCircus(spot, textures) {
  const group = new THREE.Group();
  group.name = 'circus';

  const baseY = 0.025;
  const stripe = new THREE.MeshStandardMaterial({
    map: textures.circus,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });

  const marqueeTexture = textures.circus.clone();
  marqueeTexture.repeat.set(2, 1);
  marqueeTexture.needsUpdate = true;

  // Praça de cimento onde a lona é montada
  const apronGeometry = new THREE.CircleGeometry(APRON, 56);
  apronGeometry.rotateX(-Math.PI / 2);
  apronGeometry.translate(spot.x, 0.02, spot.z);
  const apron = new THREE.Mesh(
    apronGeometry,
    new THREE.MeshStandardMaterial({ color: '#a9a49a', roughness: 1 }),
  );
  apron.name = 'circus-apron';
  apron.receiveShadow = true;
  group.add(apron);

  // Lona: parede e cúpula listradas
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(TENT, TENT, WALL, 44, 1, true),
    stripe,
  );
  wall.position.set(spot.x, baseY + WALL / 2, spot.z);
  wall.castShadow = true;
  wall.receiveShadow = true;
  wall.name = 'circus-wall';
  group.add(wall);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(TENT + 2, ROOF, 44), stripe);
  roof.position.set(spot.x, baseY + WALL + ROOF / 2, spot.z);
  roof.castShadow = true;
  roof.receiveShadow = true;
  roof.name = 'circus-roof';
  group.add(roof);

  // Mastro e bandeira no topo
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 4.8, 8),
    new THREE.MeshStandardMaterial({ color: '#5b5f63', roughness: 0.5, metalness: 0.5 }),
  );
  pole.position.set(spot.x, baseY + WALL + ROOF + 2.4, spot.z);
  group.add(pole);

  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 1.4, 0.07),
    new THREE.MeshStandardMaterial({ color: PALETTE.canopy[0], side: THREE.DoubleSide }),
  );
  flag.position.set(spot.x + 1.5, baseY + WALL + ROOF + 4.3, spot.z);
  group.add(flag);

  // Entrada virada para a cidade
  const length = Math.hypot(spot.x, spot.z) || 1;
  const dirX = -spot.x / length;
  const dirZ = -spot.z / length;
  const angle = Math.atan2(dirX, dirZ);

  const marquee = new THREE.Mesh(
    new THREE.BoxGeometry(7.8, 4.8, 5),
    new THREE.MeshStandardMaterial({ map: marqueeTexture, roughness: 0.9, side: THREE.DoubleSide }),
  );
  marquee.position.set(
    spot.x + dirX * (TENT + 1),
    baseY + 2.4,
    spot.z + dirZ * (TENT + 1),
  );
  marquee.rotation.y = angle;
  marquee.castShadow = true;
  marquee.name = 'circus-entrance';
  group.add(marquee);

  const booth = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 3, 2.8),
    new THREE.MeshStandardMaterial({ color: PALETTE.canopy[1], roughness: 0.8 }),
  );
  booth.position.set(
    spot.x + dirX * (TENT + 6) - dirZ * 6,
    baseY + 1.5,
    spot.z + dirZ * (TENT + 6) + dirX * 6,
  );
  booth.rotation.y = angle;
  booth.castShadow = true;
  booth.name = 'circus-ticket';
  group.add(booth);

  return group;
}

export function createCircus(layout, textures) {
  const group = new THREE.Group();
  group.name = 'circus-zone';

  const spot = findCircusSpot(layout);
  if (!spot) {
    group.userData.spot = null;
    return group;
  }

  group.add(buildCircus(spot, textures));
  group.userData.spot = spot;
  group.userData.apron = APRON;
  return group;
}

export { APRON as CIRCUS_APRON, TENT as CIRCUS_TENT };
