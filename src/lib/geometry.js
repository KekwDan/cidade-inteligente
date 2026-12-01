import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Multiplica as UVs para que a textura repita em escala de mundo
// (1 repetição a cada `tile` metros), independente do tamanho da peça.
export function scaleUV(geometry, su, sv) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  uv.needsUpdate = true;
  return geometry;
}

// Retângulo plano deitado no plano XZ, centralizado em (x, z).
export function flatRect(width, depth, x, z, y = 0) {
  const geometry = new THREE.PlaneGeometry(width, depth);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(x, y, z);
  return geometry;
}

// Junta várias peças em uma única malha (1 draw call).
export function mergeToMesh(geometries, material, name = '') {
  const merged = mergeGeometries(geometries);
  geometries.forEach((geometry) => geometry.dispose());
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  return mesh;
}
