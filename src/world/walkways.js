import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, mergeToMesh } from '../lib/geometry.js';

const DECK_Y = 6.6; // Altura livre sobre o asfalto para veículos e circulação.
const DECK_WIDTH = 3.2;

// Passarelas elevadas conectando quarteirões estratégicos do centro tecnológico
// e área comercial, com pilares apoiados exatamente sobre as calçadas.
export function findWalkwaySpecs(layout) {
  return findBridgeSpecs(layout);
}

function findBridgeSpecs(layout) {
  const blockAt = (x, z) =>
    layout.blocks.find(
      (block) =>
        !block.eastBank &&
        x >= block.minX &&
        x <= block.maxX &&
        z >= block.minZ &&
        z <= block.maxZ,
    );

  // Pares de pontos (um dentro de cada quarteirão) que devem ser ligados por
  // passarela. Os blocos são resolvidos por coordenada, sem ids fixos: a malha
  // pode mudar de seed sem que a passarela aponte para o quarteirão errado.
  const pairs = [
    { a: [-70, 44], b: [9, 44], axis: 'x', color: PALETTE.cyan },
    { a: [42, 44], b: [42, 96], axis: 'z', color: PALETTE.teal },
    { a: [-70, 100], b: [9, 100], axis: 'x', color: PALETTE.amber },
    { a: [-120, -110], b: [-120, -50], axis: 'z', color: PALETTE.cyan },
  ];

  const specs = [];
  for (const pair of pairs) {
    const ba = blockAt(...pair.a);
    const bb = blockAt(...pair.b);
    if (!ba || !bb || ba === bb) continue;

    if (pair.axis === 'x') {
      const left = ba.centerX < bb.centerX ? ba : bb;
      const right = ba.centerX < bb.centerX ? bb : ba;
      // Pilares ancorados 1.6 m dentro da borda da calçada de cada bloco.
      const x1 = left.maxX - 1.6;
      const x2 = right.minX + 1.6;
      const z = THREE.MathUtils.clamp(
        pair.a[1],
        Math.max(left.minZ, right.minZ) + 6,
        Math.min(left.maxZ, right.maxZ) - 6,
      );
      if (x2 - x1 > 6 && x2 - x1 < 36) {
        specs.push({ axis: 'x', x1, x2, z, color: pair.color });
      }
    } else {
      const north = ba.centerZ < bb.centerZ ? ba : bb;
      const south = ba.centerZ < bb.centerZ ? bb : ba;
      const z1 = north.maxZ - 1.6;
      const z2 = south.minZ + 1.6;
      const x = THREE.MathUtils.clamp(
        pair.a[0],
        Math.max(north.minX, south.minX) + 6,
        Math.min(north.maxX, south.maxX) - 6,
      );
      if (z2 - z1 > 6 && z2 - z1 < 36) {
        specs.push({ axis: 'z', z1, z2, x, color: pair.color });
      }
    }
  }
  return specs;
}

export function createWalkways(layout, lighting) {
  const group = new THREE.Group();
  group.name = 'elevated-walkways';

  const specs = findBridgeSpecs(layout);
  if (specs.length === 0) return group;

  const structure = [];
  const glass = [];
  const glow = [];

  const groundBase = layout.curbHeight;

  for (const spec of specs) {
    if (spec.axis === 'x') {
      const len = spec.x2 - spec.x1;
      const cx = (spec.x1 + spec.x2) / 2;
      const cz = spec.z;

      // Tabuleiro e cobertura leve
      structure.push(boxAt(len + 1.2, 0.36, DECK_WIDTH, cx, DECK_Y, cz));
      structure.push(boxAt(len + 0.8, 0.14, DECK_WIDTH + 0.3, cx, DECK_Y + 2.75, cz));

      // Guarda-corpos translúcidos laterais
      for (const side of [-1, 1]) {
        glass.push(boxAt(len, 1.15, 0.08, cx, DECK_Y + 0.72, cz + side * (DECK_WIDTH / 2 - 0.1)));
        // Montantes estruturais da cobertura
        for (let k = -1; k <= 1; k += 1) {
          structure.push(boxAt(0.14, 2.75, 0.14, cx + k * (len * 0.38), DECK_Y + 1.38, cz + side * (DECK_WIDTH / 2 - 0.12)));
        }
      }

      // Pilares de sustentação apoiados nas calçadas (fora do asfalto)
      for (const px of [spec.x1, spec.x2]) {
        for (const side of [-1, 1]) {
          const h = DECK_Y - groundBase;
          structure.push(boxAt(0.42, h, 0.42, px, groundBase + h / 2, cz + side * (DECK_WIDTH / 2 - 0.35)));
        }
        // Capitel de apoio
        structure.push(boxAt(0.75, 0.35, DECK_WIDTH, px, DECK_Y - 0.25, cz));
      }

      // Faixa luminosa sob o tabuleiro e na borda superior
      glow.push(boxAt(len - 0.4, 0.08, 0.14, cx, DECK_Y - 0.2, cz + DECK_WIDTH / 2 - 0.12));
      glow.push(boxAt(len - 0.4, 0.08, 0.14, cx, DECK_Y - 0.2, cz - DECK_WIDTH / 2 + 0.12));
    } else {
      const len = spec.z2 - spec.z1;
      const cx = spec.x;
      const cz = (spec.z1 + spec.z2) / 2;

      structure.push(boxAt(DECK_WIDTH, 0.36, len + 1.2, cx, DECK_Y, cz));
      structure.push(boxAt(DECK_WIDTH + 0.3, 0.14, len + 0.8, cx, DECK_Y + 2.75, cz));

      for (const side of [-1, 1]) {
        glass.push(boxAt(0.08, 1.15, len, cx + side * (DECK_WIDTH / 2 - 0.1), DECK_Y + 0.72, cz));
        for (let k = -1; k <= 1; k += 1) {
          structure.push(boxAt(0.14, 2.75, 0.14, cx + side * (DECK_WIDTH / 2 - 0.12), DECK_Y + 1.38, cz + k * (len * 0.38)));
        }
      }

      for (const pz of [spec.z1, spec.z2]) {
        for (const side of [-1, 1]) {
          const h = DECK_Y - groundBase;
          structure.push(boxAt(0.42, h, 0.42, cx + side * (DECK_WIDTH / 2 - 0.35), groundBase + h / 2, pz));
        }
        structure.push(boxAt(DECK_WIDTH, 0.35, 0.75, cx, DECK_Y - 0.25, pz));
      }

      glow.push(boxAt(0.14, 0.08, len - 0.4, cx + DECK_WIDTH / 2 - 0.12, DECK_Y - 0.2, cz));
      glow.push(boxAt(0.14, 0.08, len - 0.4, cx - DECK_WIDTH / 2 + 0.12, DECK_Y - 0.2, cz));
    }
  }

  const structureMesh = mergeToMesh(
    structure,
    new THREE.MeshStandardMaterial({
      color: '#cdd6e0',
      roughness: 0.42,
      metalness: 0.58,
    }),
    'walkway-structure',
  );
  structureMesh.castShadow = true;
  structureMesh.receiveShadow = true;

  const glassMesh = mergeToMesh(
    glass,
    new THREE.MeshStandardMaterial({
      color: '#88d8f0',
      roughness: 0.15,
      metalness: 0.2,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    }),
    'walkway-glass',
  );

  const glowMat = new THREE.MeshStandardMaterial({
    color: '#b8fbff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  if (lighting) lighting.registerEmissive(glowMat, 'neon');
  const glowMesh = mergeToMesh(glow, glowMat, 'walkway-glow');

  group.add(structureMesh, glassMesh, glowMesh);
  return group;
}
