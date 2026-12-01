import * as THREE from 'three';
import { COAST } from '../config.js';
import { scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';
import { shoreZAt } from './coast.js';

// Continente: retângulo grande que termina exatamente onde a areia começa,
// acompanhando a curva da costa.
export function createGround(layout, textures) {
  const limit = COAST.landSize;
  const beachStart = (x) => shoreZAt(x) - COAST.beachWidth;
  const toShapeY = (worldZ) => -worldZ;

  const shape = new THREE.Shape();
  shape.moveTo(-limit, toShapeY(-limit));
  shape.lineTo(limit, toShapeY(-limit));
  shape.lineTo(limit, toShapeY(beachStart(limit)));
  for (let x = limit; x >= -limit; x -= 8) {
    shape.lineTo(x, toShapeY(beachStart(x)));
  }
  shape.closePath();

  const geometry = new THREE.ShapeGeometry(shape, 4);
  geometry.rotateX(-Math.PI / 2);
  // ShapeGeometry usa as coordenadas do plano como UV: converte metros em repetições.
  scaleUV(geometry, 1 / TILE.ground, 1 / TILE.ground);

  const material = new THREE.MeshStandardMaterial({
    map: textures.ground,
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'ground';
  mesh.receiveShadow = true;
  return mesh;
}
