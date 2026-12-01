import * as THREE from 'three';
import { RENDER } from '../config.js';

// Luz base da cidade. Vai virar o sistema de dia/noite mais adiante,
// por isso o sol já é exposto como objeto separado.
// `extent` é o raio que a sombra precisa cobrir (a ilha inteira).
export function createLighting(layout, extent = layout.radius + 60) {
  const group = new THREE.Group();
  group.name = 'lighting';

  const hemi = new THREE.HemisphereLight(0xbed7ea, 0x4a4f42, 0.9);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff2dc, 2.9);
  const distance = extent * 1.35;
  sun.position.set(distance * 0.55, distance * 0.95, distance * 0.42);
  sun.castShadow = true;

  sun.shadow.mapSize.set(RENDER.shadowMapSize, RENDER.shadowMapSize);
  sun.shadow.camera.left = -extent;
  sun.shadow.camera.right = extent;
  sun.shadow.camera.top = extent;
  sun.shadow.camera.bottom = -extent;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = distance * 3;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.25;
  sun.shadow.camera.updateProjectionMatrix();

  sun.target.position.set(0, 0, 0);
  group.add(sun, sun.target);

  return group;
}
