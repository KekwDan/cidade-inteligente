import * as THREE from 'three';
import { ISLAND, PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, mergeToMesh, paintGeometry } from '../lib/geometry.js';
import { DRY_BEACH_OFFSET } from './beach.js';

// Parque de Diversões Futurístico sobre um píer ampliado, ligado à esplanada
// sul. Além da roda-gigante e da torre, abriga montanha-russa com carrinhos,
// carrossel, barco viking, barracas de jogos e praça de alimentação.
export function createAmusementPark(layout, lighting) {
  const group = new THREE.Group();
  group.name = 'amusement-park';

  const anchor = layout.amusementAnchor ?? { x: 3.35, z: 294 };
  const cx = anchor.x;
  const esplanadeEdgeZ = anchor.z;

  const pierY = 0.85; // superfície de circulação do píer
  const walkwayWidth = 15;
  const walkwayLength = DRY_BEACH_OFFSET + 12;
  const walkwayStartZ = esplanadeEdgeZ + 2.4;
  const platformZ = walkwayStartZ + walkwayLength;
  const platformWidth = 96;
  const platformDepth = 92;
  const platformCenterZ = platformZ + platformDepth / 2;

  const metalParts = [];
  const deckParts = [];
  const glowCyan = [];
  const glowMagenta = [];
  const glowAmber = [];

  // --- 1. Rampa de acesso, passadiço e plataforma -------------------------
  const rampGeo = new THREE.PlaneGeometry(walkwayWidth, 3.0, 1, 1);
  rampGeo.rotateX(-Math.PI / 2);
  rampGeo.translate(cx, 0, esplanadeEdgeZ + 0.9);
  const rampPos = rampGeo.attributes.position;
  for (let i = 0; i < rampPos.count; i += 1) {
    const t = (rampPos.getZ(i) - (esplanadeEdgeZ - 0.6)) / 3.0;
    rampPos.setY(i, THREE.MathUtils.lerp(ISLAND.deckHeight, pierY, THREE.MathUtils.clamp(t, 0, 1)));
  }
  rampPos.needsUpdate = true;
  rampGeo.computeVertexNormals();
  deckParts.push(paintGeometry(rampGeo, '#8e9aa8'));

  deckParts.push(
    paintGeometry(
      boxAt(walkwayWidth, 0.38, walkwayLength, cx, pierY - 0.19, walkwayStartZ + walkwayLength / 2),
      '#8b97a6',
    ),
  );

  deckParts.push(
    paintGeometry(
      boxAt(platformWidth, 0.44, platformDepth, cx, pierY - 0.22, platformCenterZ),
      '#94a0ae',
    ),
  );

  // Estacas estruturais do passadiço e da plataforma
  const seaFloor = ISLAND.waterLevel - 2.1;
  const pileHeight = pierY - seaFloor;
  const pileMidY = seaFloor + pileHeight / 2;

  for (let z = walkwayStartZ + 4; z < platformZ; z += 9) {
    for (const side of [-1, 1]) {
      const pile = new THREE.CylinderGeometry(0.38, 0.48, pileHeight, 8);
      pile.translate(cx + side * (walkwayWidth / 2 - 1.0), pileMidY, z);
      metalParts.push(paintGeometry(pile, '#465260'));
    }
  }

  for (let x = cx - platformWidth / 2 + 6; x <= cx + platformWidth / 2 - 6; x += 12) {
    for (let z = platformZ + 8; z <= platformZ + platformDepth - 8; z += 14) {
      const pile = new THREE.CylinderGeometry(0.48, 0.58, pileHeight, 8);
      pile.translate(x, pileMidY, z);
      metalParts.push(paintGeometry(pile, '#465260'));
    }
  }

  // Guarda-corpos do passadiço
  const railY = pierY + 0.52;
  for (const side of [-1, 1]) {
    const gx = cx + side * (walkwayWidth / 2 - 0.22);
    metalParts.push(paintGeometry(boxAt(0.16, 1.02, walkwayLength, gx, railY, walkwayStartZ + walkwayLength / 2), '#3d4958'));
    glowCyan.push(boxAt(0.12, 0.12, walkwayLength, gx, pierY + 0.08, walkwayStartZ + walkwayLength / 2));
  }

  // Guarda-corpos da plataforma
  const halfPW = platformWidth / 2;
  const sideRailW = halfPW - walkwayWidth / 2;
  for (const side of [-1, 1]) {
    const px = cx + side * (halfPW - 0.22);
    metalParts.push(paintGeometry(boxAt(0.16, 1.02, platformDepth, px, railY, platformCenterZ), '#3d4958'));
    glowCyan.push(boxAt(0.12, 0.12, platformDepth, px, pierY + 0.08, platformCenterZ));

    const entryCenterX = cx + side * (walkwayWidth / 2 + sideRailW / 2);
    metalParts.push(paintGeometry(boxAt(sideRailW, 1.02, 0.16, entryCenterX, railY, platformZ + 0.22), '#3d4958'));
    glowCyan.push(boxAt(sideRailW, 0.12, 0.12, entryCenterX, pierY + 0.08, platformZ + 0.22));
  }
  metalParts.push(paintGeometry(boxAt(platformWidth, 1.02, 0.16, cx, railY, platformZ + platformDepth - 0.22), '#3d4958'));
  glowCyan.push(boxAt(platformWidth, 0.12, 0.12, cx, pierY + 0.08, platformZ + platformDepth - 0.22));

  glowCyan.push(boxAt(0.24, 0.04, walkwayLength + 10, cx - 2.0, pierY + 0.03, walkwayStartZ + walkwayLength / 2 + 4));
  glowCyan.push(boxAt(0.24, 0.04, walkwayLength + 10, cx + 2.0, pierY + 0.03, walkwayStartZ + walkwayLength / 2 + 4));

  // Pórtico de entrada
  for (const gz of [walkwayStartZ + 4, walkwayStartZ + 13]) {
    const arch = new THREE.TorusGeometry(6.4, 0.36, 8, 28, Math.PI);
    arch.translate(cx, pierY, gz);
    metalParts.push(paintGeometry(arch, '#d4dfeb'));

    const archGlow = new THREE.TorusGeometry(6.05, 0.14, 8, 28, Math.PI);
    archGlow.translate(cx, pierY, gz);
    glowCyan.push(archGlow);
  }

  // Bilheteria
  for (const side of [-1, 1]) {
    const bx = cx + side * 12;
    const bz = platformZ + 5;
    metalParts.push(paintGeometry(boxAt(4.8, 3.0, 3.4, bx, pierY + 1.5, bz), '#425062'));
    glowAmber.push(boxAt(5.0, 0.2, 3.6, bx, pierY + 3.05, bz));
  }

  const glowMats = {
    cyan: new THREE.MeshStandardMaterial({ color: '#b8fbff', emissive: PALETTE.cyan, emissiveIntensity: 1.2, roughness: 0.22 }),
    magenta: new THREE.MeshStandardMaterial({ color: '#ffc8e2', emissive: PALETTE.magenta, emissiveIntensity: 1.2, roughness: 0.22 }),
    amber: new THREE.MeshStandardMaterial({ color: '#ffe6b8', emissive: PALETTE.amber, emissiveIntensity: 1.15, roughness: 0.22 }),
  };
  if (lighting) {
    lighting.registerEmissive(glowMats.cyan, 'neon');
    lighting.registerEmissive(glowMats.magenta, 'neon');
    lighting.registerEmissive(glowMats.amber, 'neon');
  }

  // --- 2. Roda-gigante ----------------------------------------------------
  const wheelX = cx - 30;
  const wheelZ = platformZ + 22;
  const wheelRadius = 15;
  const hubY = 18.5;

  deckParts.push(
    paintGeometry(new THREE.CylinderGeometry(7.0, 7.6, 0.42, 24).translate(wheelX, pierY + 0.21, wheelZ), '#687686'),
  );
  for (const sideZ of [-2.4, 2.4]) {
    for (const spreadX of [-1, 1]) {
      const legLen = Math.hypot(8.5, hubY);
      const leg = new THREE.CylinderGeometry(0.38, 0.56, legLen, 8);
      leg.rotateZ(spreadX * Math.atan2(8.5, hubY));
      leg.translate(wheelX + spreadX * 4.25, pierY + hubY / 2, wheelZ + sideZ);
      metalParts.push(paintGeometry(leg, '#d5dee8'));
    }
  }

  const wheelGroup = new THREE.Group();
  wheelGroup.name = 'ferris-wheel-rotor';
  wheelGroup.position.set(wheelX, pierY + hubY, wheelZ);

  const rimMat = new THREE.MeshStandardMaterial({ color: '#d8e4f0', roughness: 0.35, metalness: 0.72 });

  const rotorMetal = [];
  const rotorCyan = [];
  for (const sideZ of [-1.4, 1.4]) {
    const outerRim = new THREE.TorusGeometry(wheelRadius, 0.26, 8, 44);
    outerRim.translate(0, 0, sideZ);
    rotorMetal.push(outerRim);

    const glowRim = new THREE.TorusGeometry(wheelRadius - 0.35, 0.12, 6, 44);
    glowRim.translate(0, 0, sideZ);
    rotorCyan.push(glowRim);
  }
  const spokeCount = 12;
  for (let i = 0; i < spokeCount; i += 1) {
    const angle = (i * Math.PI * 2) / spokeCount;
    const spoke = new THREE.BoxGeometry(0.18, wheelRadius * 2, 0.18);
    spoke.rotateZ(angle);
    rotorMetal.push(spoke);
  }
  rotorMetal.push(new THREE.CylinderGeometry(0.85, 0.85, 5.4, 14).rotateX(Math.PI / 2));

  wheelGroup.add(
    mergeToMesh(rotorMetal, rimMat, 'ferris-rotor-metal'),
    mergeToMesh(rotorCyan, glowMats.cyan, 'ferris-rotor-glow'),
  );

  const podShellGeo = new THREE.CylinderGeometry(0.95, 0.75, 1.7, 8);
  podShellGeo.translate(0, -1.1, 0);
  const podGlowGeo = new THREE.TorusGeometry(0.88, 0.1, 6, 12);
  podGlowGeo.rotateX(Math.PI / 2);
  podGlowGeo.translate(0, -1.85, 0);
  const podShellMat = new THREE.MeshStandardMaterial({ color: '#e6f4ff', roughness: 0.2, metalness: 0.3 });

  const pods = [];
  for (let i = 0; i < spokeCount; i += 1) {
    const angle = (i * Math.PI * 2) / spokeCount;
    const pod = new THREE.Group();
    pod.position.set(Math.cos(angle) * wheelRadius, Math.sin(angle) * wheelRadius, 0);
    const shell = new THREE.Mesh(podShellGeo, podShellMat);
    const ring = new THREE.Mesh(podGlowGeo, i % 2 === 0 ? glowMats.magenta : glowMats.cyan);
    shell.castShadow = true;
    pod.add(shell, ring);
    wheelGroup.add(pod);
    pods.push(pod);
  }
  group.add(wheelGroup);

  // --- 3. Torre de queda livre -------------------------------------------
  const towerX = cx + 38;
  const towerZ = platformZ + 28;
  const towerH = 40;

  deckParts.push(
    paintGeometry(new THREE.CylinderGeometry(4.6, 5.2, 0.45, 16).translate(towerX, pierY + 0.22, towerZ), '#5e6c7c'),
  );
  metalParts.push(paintGeometry(new THREE.CylinderGeometry(1.15, 1.55, towerH, 8).translate(towerX, pierY + towerH / 2, towerZ), '#cad6e4'));

  for (let a = 0; a < 4; a += 1) {
    const ang = (a * Math.PI) / 2;
    glowCyan.push(
      boxAt(0.16, towerH - 2, 0.16, towerX + Math.cos(ang) * 1.42, pierY + towerH / 2, towerZ + Math.sin(ang) * 1.42),
    );
  }

  metalParts.push(paintGeometry(new THREE.CylinderGeometry(2.6, 1.4, 2.4, 8).translate(towerX, pierY + towerH + 1.0, towerZ), '#3b4757'));
  glowMagenta.push(new THREE.TorusGeometry(2.5, 0.18, 8, 24).rotateX(Math.PI / 2).translate(towerX, pierY + towerH + 1.8, towerZ));
  metalParts.push(paintGeometry(new THREE.CylinderGeometry(0.08, 0.22, 6.0, 6).translate(towerX, pierY + towerH + 5.0, towerZ), '#d8e4f0'));

  const dropCarriage = new THREE.Group();
  dropCarriage.name = 'freefall-carriage';
  dropCarriage.position.set(towerX, pierY + 4, towerZ);
  const carRing = new THREE.Mesh(
    new THREE.CylinderGeometry(3.3, 3.1, 1.15, 12, 1, false),
    new THREE.MeshStandardMaterial({ color: '#2f3a47', roughness: 0.4, metalness: 0.65 }),
  );
  carRing.castShadow = true;
  const carGlow = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.16, 8, 24).rotateX(Math.PI / 2), glowMats.amber);
  carGlow.position.y = -0.35;
  dropCarriage.add(carRing, carGlow);
  group.add(dropCarriage);

  // --- 4. Carrossel giratório --------------------------------------------
  const carX = cx - 30;
  const carZ = platformZ + 56;

  deckParts.push(
    paintGeometry(new THREE.CylinderGeometry(8.2, 8.8, 0.42, 24).translate(carX, pierY + 0.21, carZ), '#637180'),
  );
  metalParts.push(paintGeometry(new THREE.CylinderGeometry(0.95, 1.25, 7.4, 12).translate(carX, pierY + 3.7, carZ), '#c2cedc'));

  const carouselRotor = new THREE.Group();
  carouselRotor.name = 'hover-carousel-rotor';
  carouselRotor.position.set(carX, pierY, carZ);

  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(8.6, 2.4, 16),
    new THREE.MeshStandardMaterial({ color: '#3f4f62', roughness: 0.45, metalness: 0.55 }),
  );
  canopy.position.y = 8.0;
  canopy.castShadow = true;
  const canopyGlow = new THREE.Mesh(new THREE.TorusGeometry(8.4, 0.18, 8, 32).rotateX(Math.PI / 2), glowMats.magenta);
  canopyGlow.position.y = 6.85;
  carouselRotor.add(canopy, canopyGlow);

  const horseColors = ['#ffffff', '#ffd166', '#ff8fab', '#8ee3ef'];
  const horseGeo = mergeToMesh(
    [
      boxAt(0.55, 0.5, 1.15, 0, 0.55, 0),
      boxAt(0.32, 0.75, 0.32, 0, 1.05, 0.42),
      boxAt(0.2, 0.5, 0.2, 0, 0.2, 0.42),
      boxAt(0.2, 0.5, 0.2, 0, 0.2, -0.4),
    ],
    null,
  ).geometry;

  const horseMatrices = [];
  const horseInstances = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 12; i += 1) {
    const ang = (i * Math.PI * 2) / 12;
    const hx = Math.cos(ang) * 6.2;
    const hz = Math.sin(ang) * 6.2;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.6, 6), rimMat);
    arm.position.set(hx, 5.2, hz);
    carouselRotor.add(arm);
    dummy.position.set(hx, 2.0, hz);
    dummy.rotation.set(0, -ang, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    horseMatrices.push(dummy.matrix.clone());
    horseInstances.push({ phase: i * 0.7 });
  }
  const horses = createInstancedMesh(
    horseGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.2 }),
    horseMatrices,
    horseColors.concat(horseColors),
    'carousel-horses',
  );
  horses.castShadow = true;
  carouselRotor.add(horses);
  group.add(carouselRotor);

  // --- 5. Barco viking ----------------------------------------------------
  const vikingX = cx - 30;
  const vikingZ = platformZ + 82;
  const pivotY = pierY + 10.5;

  deckParts.push(
    paintGeometry(new THREE.CylinderGeometry(6.4, 7.0, 0.42, 20).translate(vikingX, pierY + 0.21, vikingZ), '#5e6c7c'),
  );
  for (const side of [-1, 1]) {
    const leg = new THREE.CylinderGeometry(0.34, 0.5, pivotY - pierY, 8);
    leg.translate(vikingX + side * 5.2, (pivotY + pierY) / 2, vikingZ);
    leg.rotateZ(-side * 0.12);
    metalParts.push(paintGeometry(leg, '#d4dfea'));
  }
  metalParts.push(paintGeometry(boxAt(12.4, 0.5, 0.6, vikingX, pivotY, vikingZ), '#c8d4e2'));

  const vikingShip = new THREE.Group();
  vikingShip.name = 'viking-ship';
  vikingShip.position.set(vikingX, pivotY, vikingZ);

  const hullParts = [
    boxAt(14, 1.5, 4.0, 0, -3.2, 0),
    boxAt(11, 0.9, 3.2, 0, -2.2, 0),
    new THREE.ConeGeometry(1.9, 3.2, 4).rotateZ(-Math.PI / 2).translate(8.0, -2.6, 0),
    new THREE.ConeGeometry(1.9, 3.2, 4).rotateZ(Math.PI / 2).translate(-8.0, -2.6, 0),
    boxAt(0.7, 3.0, 2.2, 8.4, -1.1, 0),
    boxAt(0.7, 2.4, 2.2, -8.4, -1.4, 0),
  ];
  const hull = mergeToMesh(hullParts, new THREE.MeshStandardMaterial({ color: '#8a5a3c', roughness: 0.85 }), 'viking-hull');
  hull.castShadow = true;
  const deckStrip = boxAt(13, 0.24, 3.4, 0, -2.3, 0);
  vikingShip.add(hull, new THREE.Mesh(deckStrip, new THREE.MeshStandardMaterial({ color: '#c9a06a', roughness: 0.9 })));

  const shieldGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 10).rotateX(Math.PI / 2);
  const shieldColors = [PALETTE.amber, PALETTE.magenta, '#7fd8e8', '#f2f4f8'];
  for (let i = 0; i < 8; i += 1) {
    const shield = new THREE.Mesh(shieldGeo, new THREE.MeshStandardMaterial({ color: shieldColors[i % shieldColors.length], roughness: 0.6 }));
    shield.position.set(-6.8 + i * 1.95, -2.6, 2.05);
    vikingShip.add(shield);
  }
  group.add(vikingShip);

  // --- 6. Montanha-russa com carrinhos -----------------------------------
  const coasterCx = cx + 10;
  const coasterCz = platformZ + 55;
  const coasterPoints = [];
  const coasterCount = 14;
  for (let i = 0; i < coasterCount; i += 1) {
    const angle = (i / coasterCount) * Math.PI * 2;
    const radius = 24 + Math.sin(angle * 3) * 4.2;
    const rx = Math.cos(angle) * radius;
    const rz = Math.sin(angle) * (radius * 0.82);
    const height = 4.2 + (Math.sin(angle * 2 + 0.7) + 1) * 5.4;
    coasterPoints.push(new THREE.Vector3(coasterCx + rx, pierY + height, coasterCz + rz));
  }
  const coasterCurve = new THREE.CatmullRomCurve3(coasterPoints, true, 'catmullrom', 0.6);

  const up = new THREE.Vector3(0, 1, 0);
  const railOffsetPoints = (lateral, samples = 200) => {
    const points = [];
    for (let i = 0; i < samples; i += 1) {
      const t = i / samples;
      const p = coasterCurve.getPointAt(t);
      const tangent = coasterCurve.getTangentAt(t).normalize();
      const side = new THREE.Vector3().crossVectors(tangent, up).normalize();
      points.push(p.clone().addScaledVector(side, lateral));
    }
    return points;
  };
  const railA = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railOffsetPoints(0.62), true), 220, 0.14, 5, true);
  const railB = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railOffsetPoints(-0.62), true), 220, 0.14, 5, true);
  const coasterRails = new THREE.Mesh(
    mergeToMesh([railA, railB], null).geometry,
    new THREE.MeshStandardMaterial({ color: '#d7e2ee', roughness: 0.34, metalness: 0.75 }),
  );
  coasterRails.castShadow = true;
  group.add(coasterRails);

  const tieGeo = new THREE.BoxGeometry(1.5, 0.1, 0.3);
  const tieMatrices = [];
  for (let i = 0; i < 140; i += 1) {
    const t = i / 140;
    const p = coasterCurve.getPointAt(t);
    const tangent = coasterCurve.getTangentAt(t).normalize();
    dummy.position.copy(p);
    dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    tieMatrices.push(dummy.matrix.clone());
  }
  const ties = createInstancedMesh(tieGeo, new THREE.MeshStandardMaterial({ color: '#5c6b7c', roughness: 0.5, metalness: 0.5 }), tieMatrices, null, 'coaster-ties');
  group.add(ties);

  for (let i = 0; i < 32; i += 1) {
    const p = coasterCurve.getPointAt(i / 32);
    const h = p.y - pierY;
    if (h < 2.2) continue;
    const pillar = new THREE.CylinderGeometry(0.16, 0.26, h, 6);
    pillar.translate(p.x, pierY + h / 2, p.z);
    metalParts.push(paintGeometry(pillar, '#7d8b9a'));
  }
  glowCyan.push(new THREE.TorusGeometry(24.5, 0.1, 6, 40).rotateX(Math.PI / 2).translate(coasterCx, pierY + 0.06, coasterCz));

  const cartGeo = mergeToMesh(
    [
      boxAt(1.5, 0.62, 2.5, 0, 0.34, 0),
      boxAt(1.25, 0.42, 0.9, 0, 0.78, -0.35),
      boxAt(1.45, 0.1, 0.12, 0, 0.6, 1.25),
    ],
    null,
  ).geometry;
  const cartMat = new THREE.MeshStandardMaterial({ color: '#ff5c8a', roughness: 0.32, metalness: 0.4 });
  const cartGlowMat = new THREE.MeshStandardMaterial({ color: '#a8fbff', emissive: PALETTE.cyan, emissiveIntensity: 1.4, roughness: 0.2 });
  if (lighting) lighting.registerEmissive(cartGlowMat, 'neon');

  const carts = [];
  for (let i = 0; i < 3; i += 1) {
    const cart = new THREE.Group();
    const body = new THREE.Mesh(cartGeo, cartMat);
    body.castShadow = true;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), cartGlowMat);
    beacon.position.set(0, 1.02, 0.9);
    cart.add(body, beacon);
    group.add(cart);
    carts.push(cart);
  }

  // --- 7. Barracas de jogos ----------------------------------------------
  const tentBodyParts = [];
  const tentRoofParts = [];
  const tentCounterParts = [];
  const tentSignParts = [];
  const tentCenters = [];
  const tentPositions = [
    [cx + 16, platformZ + 8],
    [cx + 21, platformZ + 8],
    [cx + 26, platformZ + 8],
    [cx + 31, platformZ + 8],
    [cx - 8, platformZ + 86],
    [cx - 3, platformZ + 86],
    [cx + 2, platformZ + 86],
  ];
  const tentColors = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b', '#8e6bff', '#38e8ff'];

  tentPositions.forEach(([tx, tz], index) => {
    const bodyColor = tentColors[index % tentColors.length];
    tentBodyParts.push(paintGeometry(boxAt(4.4, 2.6, 3.2, tx, pierY + 1.3, tz), bodyColor));
    tentCounterParts.push(paintGeometry(boxAt(4.8, 0.28, 0.7, tx, pierY + 1.0, tz + 1.85), '#f4ece0'));

    const roof = new THREE.ConeGeometry(3.5, 2.0, 4);
    roof.rotateY(Math.PI / 4);
    roof.translate(tx, pierY + 3.6, tz);
    tentRoofParts.push(paintGeometry(roof, '#f8f2e6'));

    tentSignParts.push(paintGeometry(boxAt(4.0, 0.4, 0.16, tx, pierY + 3.05, tz + 1.7), '#ffffff'));
    tentCenters.push({ x: tx, z: tz });
  });

  // --- 8. Praça de alimentação -------------------------------------------
  const foodTruckParts = [];
  const foodGlowParts = [];
  const tableMatrices = [];
  const tableUmbrellaMatrices = [];
  const tableUmbrellaColors = [];
  const tableColors = ['#f2f4f8', '#ffd166', '#ff8fab', '#8ee3ef'];

  const foodCx = cx + 22;
  const foodCz = platformZ + 82;
  const truckColors = ['#ef476f', '#06d6a0', '#ffd166', '#118ab2'];
  for (let i = 0; i < 4; i += 1) {
    const tx = foodCx - 12 + i * 8;
    const tz = foodCz + 4;
    foodTruckParts.push(paintGeometry(boxAt(6.4, 2.6, 2.6, tx, pierY + 1.6, tz), truckColors[i]));
    foodTruckParts.push(paintGeometry(boxAt(2.0, 1.9, 2.0, tx + 3.6, pierY + 1.3, tz), '#dce6f0'));
    for (const side of [-1, 1]) {
      const wheel = new THREE.CylinderGeometry(0.45, 0.45, 0.3, 10).rotateX(Math.PI / 2);
      wheel.translate(tx + side * 1.6, pierY + 0.5, tz - 1.4);
      foodTruckParts.push(paintGeometry(wheel, '#2b3340'));
    }
    foodTruckParts.push(paintGeometry(boxAt(5.6, 0.18, 1.6, tx, pierY + 3.0, tz - 1.9), '#f4f7fb'));
    foodGlowParts.push(boxAt(5.8, 0.16, 0.16, tx, pierY + 3.15, tz - 2.0));
  }

  // Mesas com guarda-sóis (duas fileiras dentro da praça de alimentação)
  for (let i = 0; i < 14; i += 1) {
    const row = i % 2;
    const col = Math.floor(i / 2);
    const tx = foodCx - 10 + col * 3.0;
    const tz = foodCz - 5 + row * 3.2;
    dummy.position.set(tx, pierY, tz);
    dummy.rotation.set(0, (i * 0.7) % (Math.PI * 2), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    tableMatrices.push(dummy.matrix.clone());

    dummy.position.set(tx, pierY + 2.5, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    tableUmbrellaMatrices.push(dummy.matrix.clone());
    tableUmbrellaColors.push(tableColors[i % tableColors.length]);
  }

  const festiveLights = [];
  const lightPositions = [];
  for (let i = 0; i < 96; i += 1) {
    const t = i / 96;
    const x = foodCx - 14 + t * 28;
    const sag = Math.sin(t * Math.PI) * 0.8;
    lightPositions.push([x, pierY + 5.4 - sag, foodCz - 8 + Math.sin(t * 5) * 0.4]);
  }
  const lightGeo = new THREE.SphereGeometry(0.11, 6, 5);
  const lightMat = new THREE.MeshStandardMaterial({ color: '#fff5cf', emissive: PALETTE.amber, emissiveIntensity: 1.8, roughness: 0.2 });
  if (lighting) lighting.registerEmissive(lightMat, 'neon');
  const lightMatrices = lightPositions.map(([x, y, z]) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  });
  festiveLights.push(createInstancedMesh(lightGeo, lightMat, lightMatrices, null, 'park-festive-lights'));

  // Postes da iluminação festiva
  for (const x of [foodCx - 14, foodCx - 4, foodCx + 6, foodCx + 14]) {
    metalParts.push(paintGeometry(boxAt(0.16, 5.6, 0.16, x, pierY + 2.8, foodCz - 8), '#3d4958'));
  }

  // --- 9. Mesclagem das malhas estáticas ---------------------------------
  const deckMesh = mergeToMesh(
    deckParts,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.12 }),
    'amusement-decks',
  );
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;

  const metalMesh = mergeToMesh(
    metalParts,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, metalness: 0.62 }),
    'amusement-structures',
  );
  metalMesh.castShadow = true;
  metalMesh.receiveShadow = true;

  const tentBodies = mergeToMesh(tentBodyParts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 'park-game-tents');
  const tentRoofs = mergeToMesh(tentRoofParts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 'park-tent-roofs');
  const tentCounters = mergeToMesh(tentCounterParts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), 'park-tent-counters');
  const tentSigns = mergeToMesh(tentSignParts, glowMats.amber, 'park-tent-signs');
  tentBodies.castShadow = true;
  tentRoofs.castShadow = true;

  const foodTrucks = mergeToMesh(foodTruckParts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 }), 'park-food-trucks');
  foodTrucks.castShadow = true;
  const foodGlow = mergeToMesh(foodGlowParts, glowMats.magenta, 'park-food-truck-glow');

  // Mesas: tampo + pé
  const tableGeo = mergeToMesh(
    [
      new THREE.CylinderGeometry(0.75, 0.75, 0.1, 12).translate(0, 0.75, 0),
      new THREE.CylinderGeometry(0.08, 0.12, 0.75, 6).translate(0, 0.38, 0),
    ],
    null,
  ).geometry;
  const tables = createInstancedMesh(tableGeo, new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.6, metalness: 0.2 }), tableMatrices, null, 'park-food-tables');
  tables.castShadow = true;

  const umbrellaPoleGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.5, 5);
  umbrellaPoleGeo.translate(0, 1.25, 0);
  const umbrellaPoles = createInstancedMesh(
    umbrellaPoleGeo,
    new THREE.MeshStandardMaterial({ color: '#e6edf4', roughness: 0.5, metalness: 0.3 }),
    tableMatrices,
    null,
    'park-food-umbrella-poles',
  );

  const tableUmbrellaGeo = new THREE.ConeGeometry(2.0, 0.7, 8, 1, true);
  const tableUmbrellas = createInstancedMesh(
    tableUmbrellaGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, side: THREE.DoubleSide }),
    tableUmbrellaMatrices,
    tableUmbrellaColors,
    'park-food-umbrellas',
  );

  group.add(
    deckMesh,
    metalMesh,
    tentBodies,
    tentRoofs,
    tentCounters,
    tentSigns,
    foodTrucks,
    foodGlow,
    tables,
    umbrellaPoles,
    tableUmbrellas,
    ...festiveLights,
    mergeToMesh(glowCyan, glowMats.cyan, 'amusement-glow-cyan'),
    mergeToMesh(glowMagenta, glowMats.magenta, 'amusement-glow-magenta'),
    mergeToMesh(glowAmber, glowMats.amber, 'amusement-glow-amber'),
  );

  // Dados de apoio para a população (filas, mesas e área do parque).
  layout.amusementArea = {
    cx,
    z0: platformZ,
    z1: platformZ + platformDepth,
    width: platformWidth,
    depth: platformDepth,
    y: pierY,
  };
  layout.amusementSeats = tableMatrices.map((matrix) => {
    const position = new THREE.Vector3().setFromMatrixPosition(matrix);
    return { x: position.x, y: pierY, z: position.z };
  });
  layout.amusementQueues = [
    { x: wheelX, z: wheelZ + 9, y: pierY },
    { x: towerX - 7, z: towerZ, y: pierY },
    { x: carX, z: carZ + 11, y: pierY },
    { x: vikingX + 9, z: vikingZ, y: pierY },
    { x: coasterCx - 20, z: coasterCz, y: pierY },
    ...tentCenters.map((tent) => ({ x: tent.x, z: tent.z + 3.4, y: pierY })),
  ];
  layout.amusementRides = { wheel: { x: wheelX, z: wheelZ }, coaster: { x: coasterCx, z: coasterCz } };

  // --- 10. Animação -------------------------------------------------------
  let elapsed = 0;
  const tmpPos = new THREE.Vector3();
  const tmpTangent = new THREE.Vector3();
  const cartQuat = new THREE.Quaternion();
  const cartUp = new THREE.Vector3(0, 1, 0);

  function update(delta) {
    elapsed += delta;

    wheelGroup.rotation.z = elapsed * 0.22;
    for (const pod of pods) pod.rotation.z = -wheelGroup.rotation.z;

    const cycle = elapsed % 11;
    let hNorm = 0;
    if (cycle < 5.2) {
      const t = cycle / 5.2;
      hNorm = t * t * (3 - 2 * t);
    } else if (cycle < 7.2) {
      hNorm = 1;
    } else if (cycle < 8.4) {
      const t = (cycle - 7.2) / 1.2;
      hNorm = t < 0.72 ? 1 - Math.pow(t / 0.72, 2) * 0.86 : 0.14 * (1 - (t - 0.72) / 0.28);
    }
    dropCarriage.position.y = pierY + 2.8 + hNorm * (towerH - 6.5);

    carouselRotor.rotation.y = elapsed * 0.55;
    for (let i = 0; i < horseInstances.length; i += 1) {
      const horse = horseInstances[i];
      const y = 1.25 + Math.sin(elapsed * 3.1 + horse.phase) * 0.4;
      dummy.position.set(Math.cos((i / horseInstances.length) * Math.PI * 2) * 6.2, y, Math.sin((i / horseInstances.length) * Math.PI * 2) * 6.2);
      dummy.rotation.set(0, -(i / horseInstances.length) * Math.PI * 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      horses.setMatrixAt(i, dummy.matrix);
    }
    horses.instanceMatrix.needsUpdate = true;

    vikingShip.rotation.z = Math.sin(elapsed * 0.85) * 0.85;

    // Carrinhos da montanha-russa distribuídos pelo circuito
    for (let i = 0; i < carts.length; i += 1) {
      const t = (elapsed * 0.045 + i * 0.028) % 1;
      coasterCurve.getPointAt(t, tmpPos);
      coasterCurve.getTangentAt(t, tmpTangent).normalize();
      carts[i].position.copy(tmpPos);
      carts[i].position.y += 0.42;
      cartQuat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tmpTangent);
      carts[i].quaternion.copy(cartQuat);
      carts[i].rotateX(Math.sin(t * Math.PI * 2) * 0.12);
    }
  }

  return { group, update };
}
