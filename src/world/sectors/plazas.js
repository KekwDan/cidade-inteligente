import * as THREE from 'three';
import { PALETTE } from '../../config.js';
import { boxAt, paintGeometry } from '../../lib/geometry.js';
import { rectSize } from './common.js';

// Praças urbanas futurísticas nos blocos abertos (centro tecnológico e comércio):
// piso escalonado, espelho d'água luminoso, escultura/anel tecnológico e pérgolas.
export function buildPlazaBlock(block, base, buckets, buildingRects) {
  const lot = block.lot;
  const { w, d, cx, cz } = rectSize(lot);
  if (w < 10 || d < 10) return;

  const radius = Math.min(w, d) * 0.28;

  // Plataforma circular elevada em dois degraus
  const step1 = new THREE.CylinderGeometry(radius + 1.6, radius + 2.0, 0.22, 24);
  step1.translate(cx, base + 0.11, cz);
  paintGeometry(step1, '#c9d3de');
  buckets.trim.push(step1);

  const basin = new THREE.CylinderGeometry(radius, radius, 0.14, 24);
  basin.translate(cx, base + 0.26, cz);
  paintGeometry(basin, '#156b86');
  buckets.roof.push(basin);

  // Anel luminoso da fonte tecnológica
  const ring = new THREE.TorusGeometry(radius * 0.68, 0.18, 8, 28);
  ring.rotateX(Math.PI / 2);
  ring.translate(cx, base + 0.36, cz);
  paintGeometry(ring, PALETTE.cyan);
  buckets.emissive.push(ring);

  // Escultura / totem central
  const pylon = new THREE.CylinderGeometry(0.32, 0.62, 5.2, 6);
  pylon.translate(cx, base + 2.8, cz);
  paintGeometry(pylon, '#475668');
  buckets.trim.push(pylon);

  const halo = new THREE.TorusGeometry(1.6, 0.12, 8, 24);
  halo.rotateX(Math.PI / 4);
  halo.translate(cx, base + 4.9, cz);
  paintGeometry(halo, PALETTE.teal);
  buckets.emissive.push(halo);

  // Pérgolas modernas nos cantos da praça
  const offsetX = Math.max(4, w * 0.32);
  const offsetZ = Math.max(4, d * 0.32);
  for (const sx of [-1, 1]) {
    const px = cx + sx * offsetX;
    const pz = cz - offsetZ;
    buckets.trim.push(paintGeometry(boxAt(0.24, 3.2, 0.24, px - 1.4, base + 1.6, pz), '#556272'));
    buckets.trim.push(paintGeometry(boxAt(0.24, 3.2, 0.24, px + 1.4, base + 1.6, pz), '#556272'));
    buckets.roof.push(paintGeometry(boxAt(3.8, 0.16, 2.2, px, base + 3.25, pz), '#9aa7b5'));
    buckets.trim.push(paintGeometry(boxAt(2.8, 0.45, 0.7, px, base + 0.24, pz), '#cfd8e2'));
  }

  // Reserva o centro da fonte para evitar árvores dentro do espelho d'água
  buildingRects.push({
    minX: cx - radius - 2,
    maxX: cx + radius + 2,
    minZ: cz - radius - 2,
    maxZ: cz + radius + 2,
  });
}
