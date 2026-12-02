import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, mergeToMesh } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { islandRadiusAt } from './islandShape.js';

function pointInRect(x, z, rect, margin = 0) {
  return (
    x >= rect.minX - margin &&
    x <= rect.maxX + margin &&
    z >= rect.minZ - margin &&
    z <= rect.maxZ + margin
  );
}

const roadBox = (r) => ({
  minX: r.x - r.w / 2,
  maxX: r.x + r.w / 2,
  minZ: r.z - r.d / 2,
  maxZ: r.z + r.d / 2,
});

function createStreetLamps(layout, lighting) {
  const poleParts = [
    new THREE.CylinderGeometry(0.08, 0.13, 4.8, 6).translate(0, 2.4, 0),
    boxAt(0.1, 0.1, 1.35, 0, 4.78, 0.62),
  ];
  const headGeo = boxAt(0.32, 0.12, 0.68, 0, 4.72, 1.08);
  const poleGeo = mergeToMesh(poleParts, null).geometry;

  const matrices = [];
  const base = layout.curbHeight;
  const dummy = new THREE.Object3D();

  // Postes nos cantos e laterais das quadras voltados para ruas principais
  for (const block of layout.blocks) {
    const bw = block.maxX - block.minX;
    const bd = block.maxZ - block.minZ;
    const inset = 0.7;

    // Lados sul e norte
    if (bw > 22) {
      const count = Math.max(2, Math.floor(bw / 24));
      for (let i = 0; i < count; i += 1) {
        const x = block.minX + 6 + ((i + 0.5) / count) * (bw - 12);
        dummy.position.set(x, base, block.maxZ - inset);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());

        dummy.position.set(x, base, block.minZ + inset);
        dummy.rotation.set(0, Math.PI, 0);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
      }
    }

    // Lados leste e oeste em quadras grandes
    if (bd > 34) {
      const count = Math.max(1, Math.floor(bd / 28));
      for (let i = 0; i < count; i += 1) {
        const z = block.minZ + 8 + ((i + 0.5) / count) * (bd - 16);
        dummy.position.set(block.maxX - inset, base, z);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
      }
    }
  }

  const poleMat = new THREE.MeshStandardMaterial({
    color: '#3f4a59',
    roughness: 0.4,
    metalness: 0.72,
  });
  // Poste com luz âmbar quente (iluminação urbana em camadas).
  const headMat = new THREE.MeshStandardMaterial({
    color: '#ffeccd',
    emissive: '#ffb469',
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });
  if (lighting) lighting.registerEmissive(headMat, 'lamp');

  const poles = createInstancedMesh(poleGeo, poleMat, matrices, null, 'street-lamp-poles');
  const heads = createInstancedMesh(headGeo, headMat, matrices, null, 'street-lamp-heads');
  poles.castShadow = true;

  const group = new THREE.Group();
  group.name = 'street-lamps';
  group.add(poles, heads);
  return group;
}

function createTrees(layout, random) {
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.3, 6);
  trunkGeo.translate(0, 1.15, 0);

  // Copa frondosa (oitizeiro): massas irregulares em vez de cones
  const crownGeo = mergeToMesh(
    [
      new THREE.SphereGeometry(1.95, 7, 5).translate(0, 3.9, 0),
      new THREE.SphereGeometry(1.4, 6, 4).translate(1.0, 3.4, 0.55),
      new THREE.SphereGeometry(1.25, 6, 4).translate(-0.95, 3.6, -0.6),
      new THREE.SphereGeometry(1.1, 6, 4).translate(0.15, 4.9, -0.15),
      new THREE.SphereGeometry(0.95, 6, 4).translate(-0.4, 3.2, 0.95),
    ],
    null,
  ).geometry;

  const buildingRects = layout.buildingRects ?? [];
  const roadBoxes = layout.roadRects.map(roadBox);
  const anchor = layout.amusementAnchor ?? { x: 3.35, z: 186 };
  const parkRect = {
    minX: anchor.x - 16,
    maxX: anchor.x + 16,
    minZ: anchor.z - 22,
    maxZ: anchor.z + 90,
  };
  const airportRect = layout.airportReserve ?? {
    minX: 278,
    maxX: 386,
    minZ: -132,
    maxZ: 132,
  };

  // Faixas de pedestres e bocas de esquina ficam livres de árvores: o canteiro
  // não pode tapar a travessia nem a visada do semáforo.
  const crossingBoxes = (layout.crossings ?? []).map((crossing) =>
    crossing.axis === 'z'
      ? {
          minX: crossing.offset - crossing.width / 2 - 1.4,
          maxX: crossing.offset + crossing.width / 2 + 1.4,
          minZ: crossing.at - 2.6,
          maxZ: crossing.at + 2.6,
        }
      : {
          minX: crossing.at - 2.6,
          maxX: crossing.at + 2.6,
          minZ: crossing.offset - crossing.width / 2 - 1.4,
          maxZ: crossing.offset + crossing.width / 2 + 1.4,
        },
  );
  const cityRect = {
    minX: layout.minX,
    maxX: layout.maxX,
    minZ: layout.minZ,
    maxZ: layout.maxZ,
  };

  const matrices = [];
  const colors = [];
  const dummy = new THREE.Object3D();

  const tryAddTree = (x, y, z, scale) => {
    if (buildingRects.some((r) => pointInRect(x, z, r, 1.9))) return false;
    if (roadBoxes.some((r) => pointInRect(x, z, r, 1.6))) return false;
    if (pointInRect(x, z, parkRect, 1.5)) return false;
    if (pointInRect(x, z, airportRect, 2.5)) return false;
    if ((layout.landmarkExclusions ?? []).some((r) => pointInRect(x, z, r, 1)))
      return false;
    if (crossingBoxes.some((r) => pointInRect(x, z, r, 0.6))) return false;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * (0.9 + random() * 0.25), scale);
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());
    colors.push(PALETTE.foliage[Math.floor(random() * PALETTE.foliage.length)]);
    return true;
  };

  // 1. Vegetação pontual dentro dos quarteirões (praças e quintais residenciais)
  for (const block of layout.blocks) {
    if (block.zone !== 'residential' && block.zone !== 'plaza' && block.zone !== 'waterfront') {
      continue;
    }
    const lot = block.lot;
    const lw = lot.maxX - lot.minX;
    const ld = lot.maxZ - lot.minZ;
    // Quintais e praças: 1 árvore a cada ~45 m² de área livre, com clareira.
    const targetCount = block.zone === 'plaza'
      ? Math.max(3, Math.min(9, Math.round((lw * ld) / 55)))
      : block.zone === 'waterfront'
        ? 6
        : 5;
    let added = 0;

    for (let attempt = 0; attempt < 24 && added < targetCount; attempt += 1) {
      const tx = lot.minX + 2 + random() * Math.max(1, lw - 4);
      const tz = lot.minZ + 2 + random() * Math.max(1, ld - 4);
      if (tryAddTree(tx, layout.curbHeight, tz, 0.85 + random() * 0.4)) {
        added += 1;
      }
    }
  }

  // 2. Cinturão verde estilizado entre a malha urbana e a borda retangular da ilha
  for (let i = 0; i < 120; i += 1) {
    const theta = (i / 120) * Math.PI * 2 + (random() - 0.5) * 0.04;
    const maxR = islandRadiusAt(theta) - 6;
    const minR = 132;
    if (maxR <= minR + 4) continue;
    const r = minR + random() * (maxR - minR);
    const tx = Math.cos(theta) * r;
    const tz = Math.sin(theta) * r;
    if (pointInRect(tx, tz, cityRect, 3.5)) continue;
    if (Math.hypot(tx, tz) + 4 > islandRadiusAt(theta)) continue;
    tryAddTree(tx, 0, tz, 0.95 + random() * 0.55);
  }

  // 3. Arborização de calçada: fileiras cerradas formando túneis verdes.
  const streetPalms = [];
  for (const block of layout.blocks) {
    const inset = 2.1;
    const edges = [
      { x0: block.minX + 10, x1: block.maxX - 10, fixed: block.maxZ - inset, axis: 'x' },
      { x0: block.minX + 10, x1: block.maxX - 10, fixed: block.minZ + inset, axis: 'x' },
      { z0: block.minZ + 10, z1: block.maxZ - 10, fixed: block.maxX - inset, axis: 'z' },
      { z0: block.minZ + 10, z1: block.maxZ - 10, fixed: block.minX + inset, axis: 'z' },
    ];

    for (const edge of edges) {
      const from = edge.axis === 'x' ? edge.x0 : edge.z0;
      const to = edge.axis === 'x' ? edge.x1 : edge.z1;
      // 1 árvore a cada 15 m de testada (faixa pedida: 12–18 m).
      const spacing = 15;
      const stepCount = Math.floor((to - from) / spacing);
      for (let i = 0; i <= stepCount; i += 1) {
        const t = from + i * spacing;
        const x = edge.axis === 'x' ? t : edge.fixed;
        const z = edge.axis === 'x' ? edge.fixed : t;
        // Palmeira imperial em uma a cada quatro vagas, nas avenidas largas.
        const isPalm = (i + block.id) % 6 === 0;
        if (crossingBoxes.some((r) => pointInRect(x, z, r, 0.4))) continue;
        if (isPalm) {
          if ((layout.landmarkExclusions ?? []).some((r) => pointInRect(x, z, r, 1))) continue;
          if (buildingRects.some((r) => pointInRect(x, z, r, 1.2))) continue;
          streetPalms.push({ x, z });
        } else {
          tryAddTree(x, layout.curbHeight, z, 0.82 + random() * 0.3);
        }
      }
    }
  }

  // 4. Orla: coqueiros a cada 18 m ao longo do calçadão, sem barrar a vista.
  if (layout.waterfront) {
    const { minX, maxX, maxZ } = layout.waterfront;
    const lineZ = maxZ - 7.5;
    for (let x = minX + 12; x <= maxX - 12; x += 18) {
      if (crossingBoxes.some((r) => pointInRect(x, lineZ, r, 0.4))) continue;
      if (buildingRects.some((r) => pointInRect(x, lineZ, r, 1.6))) continue;
      streetPalms.push({ x, z: lineZ });
    }
  }

  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#5a4d45',
    roughness: 0.9,
  });
  const crownMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.72,
    metalness: 0.05,
  });

  const trunks = createInstancedMesh(trunkGeo, trunkMat, matrices, null, 'tree-trunks');
  const crowns = createInstancedMesh(crownGeo, crownMat, matrices, colors, 'tree-crowns');
  trunks.castShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const group = new THREE.Group();
  group.name = 'stylized-trees';
  group.add(trunks, crowns);

  // Palmeiras imperiais: tronco alto e anelado com coroa de folhas.
  if (streetPalms.length > 0) {
    const palmTrunkGeo = new THREE.CylinderGeometry(0.24, 0.46, 8.6, 7);
    palmTrunkGeo.translate(0, 4.3, 0);
    const fronds = [];
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const frond = new THREE.ConeGeometry(0.55, 4.2, 4);
      frond.rotateZ(Math.PI / 2.2);
      frond.rotateY(angle);
      frond.translate(Math.cos(angle) * 1.7, 8.9 + Math.sin(i) * 0.15, Math.sin(angle) * 1.7);
      fronds.push(frond);
    }
    fronds.push(new THREE.SphereGeometry(0.6, 7, 5).translate(0, 8.8, 0));

    const palmCrownGeo = mergeToMesh(fronds, null).geometry;
    const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, streetPalms.length);
    const palmCrowns = new THREE.InstancedMesh(palmCrownGeo, crownMat, streetPalms.length);
    palmTrunks.name = 'palm-trunks';
    palmCrowns.name = 'palm-crowns';

    const palmDummy = new THREE.Object3D();
    const palmColor = new THREE.Color();
    for (let i = 0; i < streetPalms.length; i += 1) {
      const spot = streetPalms[i];
      const scale = 0.9 + ((i * 29) % 17) * 0.011;
      palmDummy.position.set(spot.x, layout.curbHeight, spot.z);
      palmDummy.rotation.set(0, (i * 1.37) % 6.28, 0);
      palmDummy.scale.set(scale, scale, scale);
      palmDummy.updateMatrix();
      palmTrunks.setMatrixAt(i, palmDummy.matrix);
      palmCrowns.setMatrixAt(i, palmDummy.matrix);
      palmColor.set(i % 3 === 0 ? '#2f8f57' : i % 3 === 1 ? '#3aa567' : '#287a4a');
      palmCrowns.setColorAt(i, palmColor);
    }
    palmTrunks.instanceMatrix.needsUpdate = true;
    palmCrowns.instanceMatrix.needsUpdate = true;
    if (palmCrowns.instanceColor) palmCrowns.instanceColor.needsUpdate = true;
    palmTrunks.castShadow = true;
    palmCrowns.castShadow = true;
    group.add(palmTrunks, palmCrowns);
  }

  return group;
}

function createDrones(lighting) {
  const hullParts = [
    boxAt(0.95, 0.28, 1.35, 0, 0, 0),
    boxAt(1.85, 0.08, 0.14, 0, 0.04, 0.52),
    boxAt(1.85, 0.08, 0.14, 0, 0.04, -0.52),
  ];
  const hullGeo = mergeToMesh(hullParts, null).geometry;
  const beaconGeo = new THREE.SphereGeometry(0.16, 8, 6);
  beaconGeo.translate(0, -0.14, 0);

  const routes = [
    { cx: 4, cz: -6, rx: 52, rz: 44, y: 42, speed: 0.22, phase: 0.2 },
    { cx: 12, cz: 8, rx: 68, rz: 54, y: 50, speed: -0.18, phase: 1.8 },
    { cx: 68, cz: 42, rx: 46, rz: 36, y: 24, speed: 0.26, phase: 0.9 },
    { cx: -62, cz: -46, rx: 48, rz: 40, y: 22, speed: -0.21, phase: 2.5 },
    { cx: 3.4, cz: 244, rx: 32, rz: 24, y: 34, speed: 0.3, phase: 1.1 },
    { cx: 0, cz: 0, rx: 148, rz: 142, y: 36, speed: 0.11, phase: 3.6 },
    { cx: -50, cz: 58, rx: 42, rz: 34, y: 25, speed: 0.24, phase: 4.2 },
    { cx: 74, cz: -56, rx: 40, rz: 38, y: 28, speed: -0.23, phase: 5.0 },
  ];

  const hullMat = new THREE.MeshStandardMaterial({
    color: '#dce6f2',
    roughness: 0.3,
    metalness: 0.7,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: '#a8fbff',
    emissive: PALETTE.teal,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  if (lighting) lighting.registerEmissive(beaconMat, 'neon');

  const dummy = new THREE.Object3D();
  const initialMatrices = routes.map(() => new THREE.Matrix4());
  const hulls = createInstancedMesh(hullGeo, hullMat, initialMatrices, null, 'aerial-drones');
  const beacons = createInstancedMesh(beaconGeo, beaconMat, initialMatrices, null, 'drone-beacons');

  const group = new THREE.Group();
  group.name = 'drones';
  group.add(hulls, beacons);

  let elapsed = 0;
  function update(delta) {
    elapsed += delta;
    for (let i = 0; i < routes.length; i += 1) {
      const r = routes[i];
      const ang = r.phase + elapsed * r.speed;
      const x = r.cx + Math.cos(ang) * r.rx;
      const z = r.cz + Math.sin(ang) * r.rz;
      const y = r.y + Math.sin(elapsed * 1.6 + r.phase) * 1.1;

      const vx = -Math.sin(ang) * r.rx * r.speed;
      const vz = Math.cos(ang) * r.rz * r.speed;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.atan2(vx, vz), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hulls.setMatrixAt(i, dummy.matrix);
      beacons.setMatrixAt(i, dummy.matrix);
    }
    hulls.instanceMatrix.needsUpdate = true;
    beacons.instanceMatrix.needsUpdate = true;
  }

  update(0);
  return { group, update };
}

export function createUrbanLife(layout, lighting) {
  const random = mulberry32(layout.config.seed + 404);
  const group = new THREE.Group();
  group.name = 'urban-life';

  const lamps = createStreetLamps(layout, lighting);
  const trees = createTrees(layout, random);
  const drones = createDrones(lighting);

  group.add(lamps, trees, drones.group);

  return {
    group,
    update: (delta) => {
      drones.update(delta);
    },
  };
}
