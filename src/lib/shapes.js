import * as THREE from 'three';

// Retângulo com cantos arredondados, centrado na origem do plano XY.
// Usado nas calçadas, nos lotes e nas peças que precisam de raio de concordância.
export function roundedRectShape(width, depth, radius) {
  const halfW = width / 2;
  const halfD = depth / 2;
  const r = Math.max(0, Math.min(radius, halfW, halfD));
  const shape = new THREE.Shape();

  shape.moveTo(-halfW + r, -halfD);
  shape.lineTo(halfW - r, -halfD);
  shape.quadraticCurveTo(halfW, -halfD, halfW, -halfD + r);
  shape.lineTo(halfW, halfD - r);
  shape.quadraticCurveTo(halfW, halfD, halfW - r, halfD);
  shape.lineTo(-halfW + r, halfD);
  shape.quadraticCurveTo(-halfW, halfD, -halfW, halfD - r);
  shape.lineTo(-halfW, -halfD + r);
  shape.quadraticCurveTo(-halfW, -halfD, -halfW + r, -halfD);

  return shape;
}
