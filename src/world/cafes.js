import * as THREE from 'three';
import { boxAt, createInstancedMesh, mergeToMesh } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Térreos vivos: cafés e restaurantes de calçada nas frentes comerciais e
// históricas, com mesas, cadeiras, guarda-sóis e luzes quentes penduradas.

function tableGeometry() {
  return mergeToMesh(
    [
      new THREE.CylinderGeometry(0.44, 0.44, 0.06, 10).translate(0, 0.74, 0),
      new THREE.CylinderGeometry(0.055, 0.055, 0.72, 6).translate(0, 0.37, 0),
      new THREE.CylinderGeometry(0.28, 0.33, 0.05, 8).translate(0, 0.03, 0),
    ],
    null,
  ).geometry;
}

function chairGeometry() {
  return mergeToMesh(
    [
      boxAt(0.42, 0.06, 0.42, 0, 0.45, 0),
      boxAt(0.42, 0.4, 0.06, 0, 0.65, -0.18),
      boxAt(0.06, 0.45, 0.06, -0.16, 0.22, -0.16),
      boxAt(0.06, 0.45, 0.06, 0.16, 0.22, -0.16),
    ],
    null,
  ).geometry;
}

function umbrellaGeometry() {
  const pole = new THREE.CylinderGeometry(0.045, 0.045, 2.4, 6);
  pole.translate(0, 1.2, 0);
  const canopy = new THREE.ConeGeometry(1.55, 0.55, 8);
  canopy.translate(0, 2.45, 0);
  return mergeToMesh([pole, canopy], null).geometry;
}

const UMBRELLA_TONES = ['#f4efe6', '#e8792f', '#2f8fb5', '#e8b63c', '#9fd9c8'];

export function createStreetCafes(layout, lighting) {
  const random = mulberry32(layout.config.seed + 1307);
  const group = new THREE.Group();
  group.name = 'street-cafes';

  const tableMatrices = [];
  const chairMatrices = [];
  const umbrellaMatrices = [];
  const umbrellaColors = [];
  const bulbMatrices = [];

  const base = layout.curbHeight + 0.02;
  const dummy = new THREE.Object3D();

  const zones = new Set(['commerce', 'historic', 'skyscrapers', 'plaza', 'waterfront', 'portodigital', 'marcozero']);

  for (const block of layout.blocks) {
    if (!zones.has(block.zone)) continue;
    // Frente de quadra: 2,2 m dentro da borda do quarteirão (calçada larga).
    const inset = 2.2;
    const inner = 1.9;

    const sides = [
      { x0: block.minX + 13, x1: block.maxX - 13, z: block.maxZ - inset, axis: 'x', sign: 1 },
      { x0: block.minX + 13, x1: block.maxX - 13, z: block.minZ + inset, axis: 'x', sign: -1 },
      { z0: block.minZ + 13, z1: block.maxZ - 13, x: block.maxX - inset, axis: 'z', sign: 1 },
      { z0: block.minZ + 13, z1: block.maxZ - 13, x: block.minX + inset, axis: 'z', sign: -1 },
    ];

    for (const side of sides) {
      const from = side.axis === 'x' ? side.x0 : side.z0;
      const to = side.axis === 'x' ? side.x1 : side.z1;
      const length = to - from;
      if (length < 22) continue;

      // 1 grupo de mesas a cada 16 m de testada.
      const groups = Math.floor(length / 16);
      for (let g = 0; g < groups; g += 1) {
        const t = from + 8 + g * 16;
        for (let k = 0; k < 2; k += 1) {
          const along = t + k * 2.6 - 1.3;
          const x = side.axis === 'x' ? along : side.x;
          const z = side.axis === 'x' ? side.z : along;
          tableMatrices.push(new THREE.Matrix4().makeTranslation(x, base, z));

          for (let c = 0; c < 3; c += 1) {
            const angle = (c / 3) * Math.PI * 2 + (k % 2) * 0.4;
            const m = new THREE.Matrix4().makeRotationY(angle + Math.PI);
            m.setPosition(x + Math.cos(angle) * 0.82, base, z + Math.sin(angle) * 0.82);
            chairMatrices.push(m);
          }

          // Guarda-sol a cada duas mesas
          if (k === 0) {
            const ux = side.axis === 'x' ? t + 1.3 : side.x - side.sign * 0.9;
            const uz = side.axis === 'x' ? side.z - side.sign * 0.9 : t + 1.3;
            const m = new THREE.Matrix4().makeTranslation(ux, base, uz);
            umbrellaMatrices.push(m);
            umbrellaColors.push(UMBRELLA_TONES[Math.floor(random() * UMBRELLA_TONES.length)]);
          }
        }

        // Lâmpadas quentes penduradas sobre a calçada
        for (let b = 0; b < 3; b += 1) {
          const along = t - 1.6 + b * 1.6;
          const x = side.axis === 'x' ? along : side.x - side.sign * 1.1;
          const z = side.axis === 'x' ? side.z - side.sign * 1.1 : along;
          bulbMatrices.push(new THREE.Matrix4().makeTranslation(x, base + 3.15, z));
        }
      }
    }
  }

  const add = (geometry, material, matrices, colors, name) => {
    if (matrices.length === 0) return null;
    const mesh = createInstancedMesh(geometry, material, matrices, colors, name);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  add(
    tableGeometry(),
    new THREE.MeshStandardMaterial({ color: '#f6f1e4', roughness: 0.62, metalness: 0.08 }),
    tableMatrices,
    null,
    'cafe-tables',
  );
  add(
    chairGeometry(),
    new THREE.MeshStandardMaterial({ color: '#4a5560', roughness: 0.7, metalness: 0.18 }),
    chairMatrices,
    null,
    'cafe-chairs',
  );
  add(
    umbrellaGeometry(),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78, side: THREE.DoubleSide }),
    umbrellaMatrices,
    umbrellaColors,
    'cafe-umbrellas',
  );
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe7bd',
    emissive: '#ffb15a',
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });
  if (lighting) lighting.registerEmissive(bulbMat, 'lamp');
  add(
    new THREE.SphereGeometry(0.12, 6, 5),
    bulbMat,
    bulbMatrices,
    null,
    'cafe-bulbs',
  );

  return {
    group,
    stats: {
      tables: tableMatrices.length,
      chairs: chairMatrices.length,
      umbrellas: umbrellaMatrices.length,
    },
  };
}
