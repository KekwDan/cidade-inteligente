import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, mergeToMesh, paintGeometry } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Programa urbano dos miolos de quadra: cada bloco recebe uma praça de bolso,
// pátio ajardinado ou quadra de esporte por metro quadrado, com caminhos,
// bancos, pérgulas, mesas e arborização na densidade pedida (1 árvore/45 m²).

function treeParts() {
  const trunk = new THREE.CylinderGeometry(0.16, 0.24, 2.6, 6);
  trunk.translate(0, 1.3, 0);
  const crown = mergeToMesh(
    [
      new THREE.SphereGeometry(1.7, 7, 5).translate(0, 3.4, 0),
      new THREE.SphereGeometry(1.2, 6, 4).translate(0.9, 3.0, 0.5),
      new THREE.SphereGeometry(1.05, 6, 4).translate(-0.85, 3.15, -0.55),
    ],
    null,
  ).geometry;
  return { trunk, crown };
}

function benchGeometry() {
  return mergeToMesh(
    [
      boxAt(1.9, 0.1, 0.52, 0, 0.46, 0),
      boxAt(1.9, 0.46, 0.1, 0, 0.7, -0.24),
      boxAt(0.12, 0.46, 0.46, -0.8, 0.23, 0),
      boxAt(0.12, 0.46, 0.46, 0.8, 0.23, 0),
    ],
    null,
  ).geometry;
}

function tableGeometry() {
  return mergeToMesh(
    [
      new THREE.CylinderGeometry(0.45, 0.45, 0.06, 10).translate(0, 0.74, 0),
      new THREE.CylinderGeometry(0.06, 0.06, 0.72, 6).translate(0, 0.37, 0),
      new THREE.CylinderGeometry(0.3, 0.34, 0.05, 8).translate(0, 0.03, 0),
    ],
    null,
  ).geometry;
}

function chairGeometry() {
  return mergeToMesh(
    [
      boxAt(0.42, 0.06, 0.42, 0, 0.45, 0),
      boxAt(0.42, 0.42, 0.06, 0, 0.66, -0.18),
      boxAt(0.06, 0.45, 0.06, -0.16, 0.22, -0.16),
      boxAt(0.06, 0.45, 0.06, 0.16, 0.22, -0.16),
    ],
    null,
  ).geometry;
}

function umbrellaParts() {
  const pole = new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6);
  pole.translate(0, 1.25, 0);
  const canopy = new THREE.ConeGeometry(1.75, 0.62, 8);
  canopy.translate(0, 2.55, 0);
  return { pole: mergeToMesh([pole], null).geometry, canopy: mergeToMesh([canopy], null).geometry };
}

function coreRect(block, inset) {
  const lot = block.lot;
  return {
    minX: lot.minX + inset,
    maxX: lot.maxX - inset,
    minZ: lot.minZ + inset,
    maxZ: lot.maxZ - inset,
  };
}

function rectFree(rect, buildings) {
  return !buildings.some(
    (other) =>
      rect.minX < other.maxX + 1.5 &&
      rect.maxX > other.minX - 1.5 &&
      rect.minZ < other.maxZ + 1.5 &&
      rect.maxZ > other.minZ - 1.5,
  );
}

export function createBlockPlazas(layout, lighting) {
  const random = mulberry32(layout.config.seed + 1201);
  const group = new THREE.Group();
  group.name = 'block-plazas';

  const base = layout.curbHeight + 0.03;
  const buildings = layout.buildingRects ?? [];

  const paving = [];
  const lawn = [];
  const wood = [];
  const metal = [];
  const glow = [];
  const treeMatrices = [];
  const treeColors = [];
  const benchMatrices = [];
  const tableMatrices = [];
  const chairMatrices = [];
  const umbPoleMatrices = [];
  const umbCanopyMatrices = [];
  const umbCanopyColors = [];

  const pushBox = (bucket, w, h, d, x, y, z, color) => {
    bucket.push(paintGeometry(boxAt(w, h, d, x, y, z), color));
  };

  const dummy = new THREE.Object3D();
  const cores = [];

  for (const block of layout.blocks) {
    if (
      block.zone === 'mall' ||
      block.zone === 'plaza' ||
      block.zone === 'marcozero' ||
      block.zone === 'portodigital' ||
      block.zone === 'historic' ||
      block.zone === 'waterfront'
    ) {
      continue;
    }

    // Recuo por profundidade de fachada: o comércio constrói 12,5 m de loja,
    // então o miolo livre começa a 14 m; o residencial, a 17 m.
    const inset = block.zone === 'skyscrapers' ? 22 : block.zone === 'commerce' ? 11 : 17;
    const core = coreRect(block, inset);
    const w = core.maxX - core.minX;
    const d = core.maxZ - core.minZ;
    if (w < 12 || d < 12) continue;
    if (!rectFree(core, buildings)) continue;

    const cx = (core.minX + core.maxX) / 2;
    const cz = (core.minZ + core.maxZ) / 2;
    const area = w * d;
    // Programa por função da quadra: o centro tecnológico ganha jardim de
    // convivência, o comércio ganha terraço de café e o residencial alterna
    // quadra de esporte e jardim de bairro. Nenhum miolo fica vazio.
    const program = block.zone === 'skyscrapers'
      ? 'garden'
      : block.zone === 'commerce'
        ? 'cafe'
        : block.id % 2 === 0
          ? 'court'
          : 'garden';

    // 1. Piso permeável / caminho central em cruz
    pushBox(paving, w, 0.08, d, cx, base, cz, '#d8cdb6');
    const pathW = 3.2;
    pushBox(paving, pathW, 0.1, d, cx, base + 0.04, cz, '#e9dfc8');
    pushBox(paving, w, 0.1, pathW, cx, base + 0.04, cz, '#e9dfc8');

    if (program === 'court') {
      pushBox(lawn, w - 6, 0.12, d - 6, cx, base + 0.06, cz, '#2f7d5b');
      pushBox(paving, w - 8, 0.06, 0.22, cx, base + 0.14, cz - d / 2 + 6, '#f4efe4');
      pushBox(paving, w - 8, 0.06, 0.22, cx, base + 0.14, cz + d / 2 - 6, '#f4efe4');
      pushBox(paving, 0.22, 0.06, d - 8, cx, base + 0.14, cz, '#f4efe4');
      // Traves de futebol de salão
      for (const sx of [-1, 1]) {
        pushBox(metal, 0.14, 2.2, 0.14, cx + sx * (w / 2 - 5), base + 1.1, cz - d / 2 + 7, '#e8e4d8');
        pushBox(metal, 0.14, 2.2, 0.14, cx + sx * (w / 2 - 5), base + 1.1, cz + d / 2 - 7, '#e8e4d8');
      }
    } else {
      // Canteiros gramados nos cantos, deixando clareira central
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          pushBox(
            lawn,
            w * 0.34,
            0.12,
            d * 0.34,
            cx + sx * (w / 2 - w * 0.19),
            base + 0.06,
            cz + sz * (d / 2 - d * 0.19),
            '#3d8a5f',
          );
        }
      }
    }

    if (program === 'cafe') {
      // Pérgula sombreada no miolo com mesas e guarda-sóis
      const pergW = Math.min(w - 8, 15);
      const pergD = Math.min(d - 8, 11);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          pushBox(wood, 0.3, 3.1, 0.3, cx + sx * pergW / 2, base + 1.55, cz + sz * pergD / 2, '#a9825a');
        }
      }
      pushBox(wood, pergW + 1.2, 0.22, pergD + 1.2, cx, base + 3.2, cz, '#8f6a45');
      for (let i = 0; i < 3; i += 1) {
        for (let j = 0; j < 2; j += 1) {
          const tx = cx - pergW / 2 + 2.6 + i * ((pergW - 5) / 2);
          const tz = cz - pergD / 2 + 2.8 + j * ((pergD - 4) / 1);
          tableMatrices.push(new THREE.Matrix4().makeTranslation(tx, base, tz));
          for (let c = 0; c < 3; c += 1) {
            const angle = (c / 3) * Math.PI * 2;
            const m = new THREE.Matrix4().makeRotationY(angle + Math.PI);
            m.setPosition(tx + Math.cos(angle) * 0.85, base, tz + Math.sin(angle) * 0.85);
            chairMatrices.push(m);
          }
        }
      }
      for (let i = 0; i < 2; i += 1) {
        const ux = cx + (i === 0 ? -1 : 1) * (pergW / 2 + 2.4);
        const uz = cz;
        const pole = new THREE.Matrix4().makeTranslation(ux, base, uz);
        umbPoleMatrices.push(pole);
        umbCanopyMatrices.push(pole.clone());
        umbCanopyColors.push(i === 0 ? '#f2e6cf' : '#e8792f');
      }
    }

    // Bancos virados para o caminho central
    const benchCount = Math.max(2, Math.min(6, Math.round(w / 9) + 1));
    for (let i = 0; i < benchCount; i += 1) {
      const t = (i + 0.5) / benchCount;
      const bx = core.minX + t * w;
      for (const sz of [-1, 1]) {
        const m = new THREE.Matrix4().makeRotationY(sz > 0 ? Math.PI : 0);
        m.setPosition(bx, base, cz + sz * (pathW / 2 + 0.55));
        benchMatrices.push(m);
      }
    }

    // Iluminação de praça (postes baixos âmbar)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lx = cx + sx * (w / 2 - 1.6);
        const lz = cz + sz * (d / 2 - 1.6);
        pushBox(metal, 0.14, 3.2, 0.14, lx, base + 1.6, lz, '#3c4650');
        const lamp = new THREE.SphereGeometry(0.2, 7, 5);
        lamp.translate(lx, base + 3.3, lz);
        glow.push(paintGeometry(lamp, '#ffd9a0'));
      }
    }

    // Arborização: 1 árvore a cada ~45 m² de área verde, com clareiras
    const greenArea = program === 'court' ? area * 0.45 : area * 0.62;
    const treeCount = Math.max(2, Math.min(11, Math.round(greenArea / 45)));
    let placed = 0;
    for (let attempt = 0; attempt < treeCount * 6 && placed < treeCount; attempt += 1) {
      const tx = core.minX + 2 + random() * (w - 4);
      const tz = core.minZ + 2 + random() * (d - 4);
      // Mantém o caminho central e a clareira da praça livres
      if (Math.abs(tx - cx) < pathW / 2 + 1.6) continue;
      if (Math.abs(tz - cz) < pathW / 2 + 1.6) continue;
      if (Math.hypot(tx - cx, tz - cz) < Math.min(w, d) * 0.18) continue;

      dummy.position.set(tx, base, tz);
      dummy.rotation.set(0, random() * Math.PI * 2, 0);
      const scale = 0.78 + random() * 0.4;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      treeMatrices.push(dummy.matrix.clone());
      treeColors.push(PALETTE.foliage[Math.floor(random() * PALETTE.foliage.length)]);
      placed += 1;
    }

    cores.push({ rect: core, program, area });
  }

  const addMesh = (geometries, material, name, castShadow = true) => {
    if (geometries.length === 0) return;
    const mesh = mergeToMesh(geometries, material, name);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  addMesh(paving, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.03 }), 'plaza-paving', false);
  addMesh(lawn, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), 'plaza-lawn', false);
  addMesh(wood, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 }), 'plaza-wood');
  addMesh(metal, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 }), 'plaza-metal');
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#fff1d0',
    emissive: '#ffb85e',
    emissiveIntensity: 1.1,
    vertexColors: true,
    roughness: 0.4,
  });
  if (lighting) lighting.registerEmissive(glowMat, 'lamp');
  addMesh(glow, glowMat, 'plaza-glow', false);

  if (treeMatrices.length > 0) {
    const geo = treeParts();
    const trunks = createInstancedMesh(
      geo.trunk,
      new THREE.MeshStandardMaterial({ color: '#6b5544', roughness: 0.92 }),
      treeMatrices,
      null,
      'plaza-tree-trunks',
    );
    const crowns = createInstancedMesh(
      geo.crown,
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, metalness: 0.04 }),
      treeMatrices,
      treeColors,
      'plaza-tree-crowns',
    );
    trunks.castShadow = true;
    crowns.castShadow = true;
    group.add(trunks, crowns);
  }

  const instanced = (geometry, material, matrices, colors, name) => {
    if (matrices.length === 0) return;
    const mesh = createInstancedMesh(geometry, material, matrices, colors, name);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  instanced(
    benchGeometry(),
    new THREE.MeshStandardMaterial({ color: '#a97f54', roughness: 0.85, metalness: 0.05 }),
    benchMatrices,
    null,
    'plaza-benches',
  );
  instanced(
    tableGeometry(),
    new THREE.MeshStandardMaterial({ color: '#f2ece0', roughness: 0.7, metalness: 0.08 }),
    tableMatrices,
    null,
    'plaza-tables',
  );
  instanced(
    chairGeometry(),
    new THREE.MeshStandardMaterial({ color: '#3d4a52', roughness: 0.72, metalness: 0.15 }),
    chairMatrices,
    null,
    'plaza-chairs',
  );
  instanced(
    umbrellaParts().pole,
    new THREE.MeshStandardMaterial({ color: '#7d6a52', roughness: 0.8 }),
    umbPoleMatrices,
    null,
    'plaza-umbrella-poles',
  );
  instanced(
    umbrellaParts().canopy,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, side: THREE.DoubleSide }),
    umbCanopyMatrices,
    umbCanopyColors,
    'plaza-umbrellas',
  );

  // Impede que a arborização viária entre nas praças de miolo.
  layout.plazaCores = cores;
  layout.buildingRects = layout.buildingRects ?? [];
  for (const core of cores) layout.buildingRects.push(core.rect);

  return {
    group,
    stats: {
      plazas: cores.length,
      trees: treeMatrices.length,
      benches: benchMatrices.length,
      tables: tableMatrices.length,
    },
  };
}
