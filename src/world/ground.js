import * as THREE from 'three';
import { ISLAND } from '../config.js';
import { discGeometry, scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';
import { islandRadiusAt } from './islandShape.js';

// Platô urbano elevado da ilha: disco com contorno orgânico que encontra a esplanada costeira.
export function createGround(textures) {
  const geometry = discGeometry(islandRadiusAt, ISLAND.segments);
  scaleUV(geometry, 1 / TILE.ground, 1 / TILE.ground);

  const material = new THREE.MeshStandardMaterial({
    map: textures.ground,
    roughness: 0.94,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'ground';
  mesh.receiveShadow = true;
  return mesh;
}
