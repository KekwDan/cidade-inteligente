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

// Caixa com centro deslocado para (x, y, z).
export function boxAt(width, height, depth, x = 0, y = 0, z = 0) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.translate(x, y, z);
  return geometry;
}

// Pinta todas as vértices de uma geometria com uma cor uniforme (vertexColors).
export function paintGeometry(geometry, hex) {
  const color = new THREE.Color(hex);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// Anel centrado na origem. `profile` descreve a distância radial (`r`, em
// relação a `baseRadius`) e a altura de cada faixa.
export function ringRibbon(
  profile,
  segments = 192,
  { baseRadius = 0, radiusAt = null } = {},
) {
  const cols = segments + 1;
  const rows = profile.length;

  const distances = [0];
  for (let r = 1; r < rows; r += 1) {
    const dr = profile[r].r - profile[r - 1].r;
    const dy = profile[r].y - profile[r - 1].y;
    distances.push(distances[r - 1] + Math.hypot(dr, dy));
  }

  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);

  for (let c = 0; c < cols; c += 1) {
    const theta = (c / segments) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const variation = radiusAt ? radiusAt(theta) : 0;
    for (let r = 0; r < rows; r += 1) {
      const index = c * rows + r;
      const radius = baseRadius + variation + profile[r].r;
      positions[index * 3] = cos * radius;
      positions[index * 3 + 1] = profile[r].y;
      positions[index * 3 + 2] = sin * radius;
      uvs[index * 2] = theta * radius;
      uvs[index * 2 + 1] = distances[r];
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

  return { geometry, length: distances[rows - 1] };
}

// Disco deitado em XZ com a borda livre: `radiusAt(theta)` devolve o raio de
// cada ponto do contorno. As UVs ficam em metros de mundo.
export function discGeometry(radiusAt, segments = 192) {
  const count = segments + 2;
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);

  for (let c = 0; c <= segments; c += 1) {
    const theta = (c / segments) * Math.PI * 2;
    const radius = radiusAt(theta);
    const index = 1 + c;
    const x = Math.cos(theta) * radius;
    const z = Math.sin(theta) * radius;
    positions[index * 3] = x;
    positions[index * 3 + 1] = 0;
    positions[index * 3 + 2] = z;
    uvs[index * 2] = x;
    uvs[index * 2 + 1] = z;
  }

  const indices = [];
  for (let c = 0; c < segments; c += 1) {
    indices.push(0, 1 + c + 1, 1 + c);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Junta várias peças em uma única malha (1 draw call) e descarta os rascunhos.
export function mergeToMesh(geometries, material, name = '') {
  const merged = mergeGeometries(geometries);
  geometries.forEach((geometry) => geometry.dispose());
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  return mesh;
}

// Cria um InstancedMesh otimizado a partir de matrizes e cores opcionais.
export function createInstancedMesh(geometry, material, matrices, colors = null, name = '') {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  mesh.name = name;
  const color = new THREE.Color();
  for (let i = 0; i < matrices.length; i += 1) {
    mesh.setMatrixAt(i, matrices[i]);
    if (colors && colors[i]) {
      color.set(colors[i]);
      mesh.setColorAt(i, color);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}
