import * as THREE from 'three';
import { ISLAND, PALETTE } from '../config.js';
import { boxAt, mergeToMesh, paintGeometry } from '../lib/geometry.js';

// Parque de Diversões Futurístico montado em um píer sobre a praia de areia
// amarela e o mar, conectado diretamente à esplanada sul e à Avenida Central.
export function createAmusementPark(layout, lighting) {
  const group = new THREE.Group();
  group.name = 'amusement-park';

  const anchor = layout.amusementAnchor ?? { x: 3.35, z: 213.4 };
  const cx = anchor.x;
  const esplanadeEdgeZ = anchor.z; // ~213.4: borda externa da esplanada costeira

  const deckY = ISLAND.deckHeight; // 0.18
  const pierY = 0.85; // Elevação do píer sobre a praia e as ondas

  const walkwayWidth = 14;
  const walkwayLength = 30; // Cruza a faixa de areia (213 -> 241) e abre logo após a arrebentação
  const walkwayStartZ = esplanadeEdgeZ + 2.4;
  const platformZ = walkwayStartZ + walkwayLength; // ~245.5
  const platformWidth = 58;
  const platformDepth = 54;
  const platformCenterZ = platformZ + platformDepth / 2; // ~272.5

  const metalParts = [];
  const deckParts = [];
  const glowCyan = [];
  const glowMagenta = [];
  const glowAmber = [];

  // --- 1. Rampa de acesso na esplanada + passadiço sobre a praia -----------
  const rampGeo = new THREE.PlaneGeometry(walkwayWidth, 3.0, 1, 1);
  rampGeo.rotateX(-Math.PI / 2);
  rampGeo.translate(cx, 0, esplanadeEdgeZ + 0.9);
  const posAttr = rampGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i += 1) {
    const t = (posAttr.getZ(i) - (esplanadeEdgeZ - 0.6)) / 3.0;
    posAttr.setY(i, THREE.MathUtils.lerp(deckY, pierY, THREE.MathUtils.clamp(t, 0, 1)));
  }
  posAttr.needsUpdate = true;
  rampGeo.computeVertexNormals();
  deckParts.push(paintGeometry(rampGeo, '#8e9aa8'));

  // Piso do passadiço sobre a praia e a rebentação
  deckParts.push(
    paintGeometry(
      boxAt(walkwayWidth, 0.38, walkwayLength, cx, pierY - 0.19, walkwayStartZ + walkwayLength / 2),
      '#8b97a6',
    ),
  );

  // Plataforma ampla do parque sobre o mar
  deckParts.push(
    paintGeometry(
      boxAt(platformWidth, 0.44, platformDepth, cx, pierY - 0.22, platformCenterZ),
      '#94a0ae',
    ),
  );

  // Estacas estruturais do passadiço e da plataforma até o fundo arenoso/marinho
  const seaFloor = ISLAND.waterLevel - 2.1; // -4.5
  const pileHeight = pierY - seaFloor;
  const pileMidY = seaFloor + pileHeight / 2;

  for (let z = walkwayStartZ + 4; z < platformZ; z += 9) {
    for (const side of [-1, 1]) {
      const pile = new THREE.CylinderGeometry(0.38, 0.48, pileHeight, 8);
      pile.translate(cx + side * (walkwayWidth / 2 - 1.0), pileMidY, z);
      metalParts.push(paintGeometry(pile, '#465260'));
    }
  }

  for (let x = cx - 24; x <= cx + 24; x += 12) {
    for (let z = platformZ + 6; z <= platformZ + platformDepth - 6; z += 14) {
      const pile = new THREE.CylinderGeometry(0.48, 0.58, pileHeight, 8);
      pile.translate(x, pileMidY, z);
      metalParts.push(paintGeometry(pile, '#465260'));
    }
  }

  // Guarda-corpos e frisos luminosos do passadiço
  const railY = pierY + 0.52;
  for (const side of [-1, 1]) {
    const gx = cx + side * (walkwayWidth / 2 - 0.22);
    metalParts.push(paintGeometry(boxAt(0.16, 1.02, walkwayLength, gx, railY, walkwayStartZ + walkwayLength / 2), '#3d4958'));
    glowCyan.push(boxAt(0.12, 0.12, walkwayLength, gx, pierY + 0.08, walkwayStartZ + walkwayLength / 2));
  }

  // Guarda-corpos da plataforma principal
  const halfPW = platformWidth / 2;
  const sideRailW = halfPW - walkwayWidth / 2;
  for (const side of [-1, 1]) {
    const px = cx + side * (halfPW - 0.22);
    metalParts.push(paintGeometry(boxAt(0.16, 1.02, platformDepth, px, railY, platformCenterZ), '#3d4958'));
    glowCyan.push(boxAt(0.12, 0.12, platformDepth, px, pierY + 0.08, platformCenterZ));

    // Fechamento frontal da plataforma nas laterais da boca do passadiço
    const entryCenterX = cx + side * (walkwayWidth / 2 + sideRailW / 2);
    metalParts.push(paintGeometry(boxAt(sideRailW, 1.02, 0.16, entryCenterX, railY, platformZ + 0.22), '#3d4958'));
    glowCyan.push(boxAt(sideRailW, 0.12, 0.12, entryCenterX, pierY + 0.08, platformZ + 0.22));
  }
  metalParts.push(paintGeometry(boxAt(platformWidth, 1.02, 0.16, cx, railY, platformZ + platformDepth - 0.22), '#3d4958'));
  glowCyan.push(boxAt(platformWidth, 0.12, 0.12, cx, pierY + 0.08, platformZ + platformDepth - 0.22));

  // Trilhos luminosos centrais no piso do passadiço
  glowCyan.push(boxAt(0.24, 0.04, walkwayLength + 10, cx - 2.0, pierY + 0.03, walkwayStartZ + walkwayLength / 2 + 4));
  glowCyan.push(boxAt(0.24, 0.04, walkwayLength + 10, cx + 2.0, pierY + 0.03, walkwayStartZ + walkwayLength / 2 + 4));

  // --- 2. Portal de entrada no início do píer sobre a praia ----------------
  for (const gz of [walkwayStartZ + 3, walkwayStartZ + 11]) {
    const arch = new THREE.TorusGeometry(6.4, 0.36, 8, 28, Math.PI);
    arch.translate(cx, pierY, gz);
    metalParts.push(paintGeometry(arch, '#d4dfeb'));

    const archGlow = new THREE.TorusGeometry(6.05, 0.14, 8, 28, Math.PI);
    archGlow.translate(cx, pierY, gz);
    glowCyan.push(archGlow);
  }

  // Quiosques/bilheteria laterais na transição do passadiço para a plataforma
  for (const side of [-1, 1]) {
    const bx = cx + side * 12;
    const bz = platformZ + 5;
    metalParts.push(paintGeometry(boxAt(4.8, 3.0, 3.4, bx, pierY + 1.5, bz), '#425062'));
    glowAmber.push(boxAt(5.0, 0.2, 3.6, bx, pierY + 3.05, bz));
  }

  // --- 3. Roda-Gigante Luminosa sobre a plataforma do píer ----------------
  const wheelX = cx - 12;
  const wheelZ = platformCenterZ + 3;
  const wheelRadius = 14.5;
  const hubY = 17.5;

  deckParts.push(
    paintGeometry(
      new THREE.CylinderGeometry(7.0, 7.6, 0.42, 24).translate(wheelX, pierY + 0.21, wheelZ),
      '#687686',
    ),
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

  const rimMat = new THREE.MeshStandardMaterial({
    color: '#d8e4f0',
    roughness: 0.35,
    metalness: 0.72,
  });
  const wheelCyanMat = new THREE.MeshStandardMaterial({
    color: '#b8faff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  const wheelMagMat = new THREE.MeshStandardMaterial({
    color: '#ffc6e0',
    emissive: PALETTE.magenta,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  if (lighting) {
    lighting.registerEmissive(wheelCyanMat, 'neon');
    lighting.registerEmissive(wheelMagMat, 'neon');
  }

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
  const axle = new THREE.CylinderGeometry(0.85, 0.85, 5.4, 14).rotateX(Math.PI / 2);
  rotorMetal.push(axle);

  wheelGroup.add(
    mergeToMesh(rotorMetal, rimMat, 'ferris-rotor-metal'),
    mergeToMesh(rotorCyan, wheelCyanMat, 'ferris-rotor-glow'),
  );

  const podShellGeo = new THREE.CylinderGeometry(0.95, 0.75, 1.7, 8);
  podShellGeo.translate(0, -1.1, 0);
  const podGlowGeo = new THREE.TorusGeometry(0.88, 0.1, 6, 12);
  podGlowGeo.rotateX(Math.PI / 2);
  podGlowGeo.translate(0, -1.85, 0);

  const podShellMat = new THREE.MeshStandardMaterial({
    color: '#e6f4ff',
    roughness: 0.2,
    metalness: 0.3,
  });

  const pods = [];
  for (let i = 0; i < spokeCount; i += 1) {
    const angle = (i * Math.PI * 2) / spokeCount;
    const pod = new THREE.Group();
    pod.position.set(Math.cos(angle) * wheelRadius, Math.sin(angle) * wheelRadius, 0);
    const shell = new THREE.Mesh(podShellGeo, podShellMat);
    const ring = new THREE.Mesh(podGlowGeo, i % 2 === 0 ? wheelMagMat : wheelCyanMat);
    shell.castShadow = true;
    pod.add(shell, ring);
    wheelGroup.add(pod);
    pods.push(pod);
  }
  group.add(wheelGroup);

  // --- 4. Torre de Observação / Queda Livre Tecnológica --------------------
  const towerX = cx + 17;
  const towerZ = platformZ + 16;
  const towerH = 38;

  deckParts.push(
    paintGeometry(
      new THREE.CylinderGeometry(4.6, 5.2, 0.45, 16).translate(towerX, pierY + 0.22, towerZ),
      '#5e6c7c',
    ),
  );
  const core = new THREE.CylinderGeometry(1.15, 1.55, towerH, 8).translate(towerX, pierY + towerH / 2, towerZ);
  metalParts.push(paintGeometry(core, '#cad6e4'));

  for (let a = 0; a < 4; a += 1) {
    const ang = (a * Math.PI) / 2;
    const ox = Math.cos(ang) * 1.42;
    const oz = Math.sin(ang) * 1.42;
    glowCyan.push(boxAt(0.16, towerH - 2, 0.16, towerX + ox, pierY + towerH / 2, towerZ + oz));
  }

  const cap = new THREE.CylinderGeometry(2.6, 1.4, 2.4, 8).translate(towerX, pierY + towerH + 1.0, towerZ);
  metalParts.push(paintGeometry(cap, '#3b4757'));
  const capRing = new THREE.TorusGeometry(2.5, 0.18, 8, 24)
    .rotateX(Math.PI / 2)
    .translate(towerX, pierY + towerH + 1.8, towerZ);
  glowMagenta.push(capRing);
  const needle = new THREE.CylinderGeometry(0.08, 0.22, 6.0, 6).translate(towerX, pierY + towerH + 5.0, towerZ);
  metalParts.push(paintGeometry(needle, '#d8e4f0'));

  const dropCarriage = new THREE.Group();
  dropCarriage.name = 'freefall-carriage';
  dropCarriage.position.set(towerX, pierY + 4, towerZ);

  const carRing = new THREE.Mesh(
    new THREE.CylinderGeometry(3.3, 3.1, 1.15, 12, 1, false),
    new THREE.MeshStandardMaterial({ color: '#2f3a47', roughness: 0.4, metalness: 0.65 }),
  );
  carRing.castShadow = true;
  const carGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffe3ad',
    emissive: PALETTE.amber,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  if (lighting) lighting.registerEmissive(carGlowMat, 'neon');
  const carGlow = new THREE.Mesh(
    new THREE.TorusGeometry(3.35, 0.16, 8, 24).rotateX(Math.PI / 2),
    carGlowMat,
  );
  carGlow.position.y = -0.35;
  dropCarriage.add(carRing, carGlow);
  group.add(dropCarriage);

  // --- 5. Carrossel Gravitacional sobre o píer -----------------------------
  const carX = cx + 14;
  const carZ = platformZ + 39;

  deckParts.push(
    paintGeometry(
      new THREE.CylinderGeometry(8.2, 8.8, 0.42, 24).translate(carX, pierY + 0.21, carZ),
      '#637180',
    ),
  );
  const carPillar = new THREE.CylinderGeometry(0.95, 1.25, 6.8, 12).translate(carX, pierY + 3.4, carZ);
  metalParts.push(paintGeometry(carPillar, '#c2cedc'));

  const carouselRotor = new THREE.Group();
  carouselRotor.name = 'hover-carousel-rotor';
  carouselRotor.position.set(carX, pierY, carZ);

  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(8.6, 2.2, 16),
    new THREE.MeshStandardMaterial({ color: '#394656', roughness: 0.45, metalness: 0.6 }),
  );
  canopy.position.y = 7.2;
  canopy.castShadow = true;
  const canopyGlow = new THREE.Mesh(
    new THREE.TorusGeometry(8.4, 0.16, 8, 32).rotateX(Math.PI / 2),
    wheelCyanMat,
  );
  canopyGlow.position.y = 6.15;
  carouselRotor.add(canopy, canopyGlow);

  const hoverPods = [];
  const hoverPodGeo = new THREE.SphereGeometry(0.75, 10, 8);
  hoverPodGeo.scale(1.2, 0.65, 1.6);
  const hoverPodMat = new THREE.MeshStandardMaterial({
    color: '#f2f7fc',
    emissive: PALETTE.teal,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.3,
  });
  if (lighting) lighting.registerEmissive(hoverPodMat, 'neon');

  for (let i = 0; i < 8; i += 1) {
    const ang = (i * Math.PI * 2) / 8;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 6), rimMat);
    arm.position.set(Math.cos(ang) * 5.6, 4.2, Math.sin(ang) * 5.6);
    carouselRotor.add(arm);

    const hPod = new THREE.Mesh(hoverPodGeo, hoverPodMat);
    hPod.position.set(Math.cos(ang) * 5.6, 2.0, Math.sin(ang) * 5.6);
    hPod.rotation.y = -ang;
    hPod.castShadow = true;
    carouselRotor.add(hPod);
    hoverPods.push({ mesh: hPod, phase: i * 0.8 });
  }
  group.add(carouselRotor);

  // --- Mesclagem das malhas estáticas -------------------------------------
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

  const cyanMat = new THREE.MeshStandardMaterial({
    color: '#b8fbff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.2,
    roughness: 0.22,
  });
  const magMat = new THREE.MeshStandardMaterial({
    color: '#ffc8e2',
    emissive: PALETTE.magenta,
    emissiveIntensity: 1.2,
    roughness: 0.22,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: '#ffe6b8',
    emissive: PALETTE.amber,
    emissiveIntensity: 1.15,
    roughness: 0.22,
  });

  if (lighting) {
    lighting.registerEmissive(cyanMat, 'neon');
    lighting.registerEmissive(magMat, 'neon');
    lighting.registerEmissive(amberMat, 'neon');
  }

  group.add(
    deckMesh,
    metalMesh,
    mergeToMesh(glowCyan, cyanMat, 'amusement-glow-cyan'),
    mergeToMesh(glowMagenta, magMat, 'amusement-glow-magenta'),
    mergeToMesh(glowAmber, amberMat, 'amusement-glow-amber'),
  );

  // --- Loop de animação leve -----------------------------------------------
  let elapsed = 0;
  function update(delta) {
    elapsed += delta;

    wheelGroup.rotation.z = elapsed * 0.24;
    for (const pod of pods) {
      pod.rotation.z = -wheelGroup.rotation.z;
    }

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
    } else {
      hNorm = 0;
    }
    dropCarriage.position.y = pierY + 2.8 + hNorm * (towerH - 6.5);

    carouselRotor.rotation.y = elapsed * 0.55;
    for (const item of hoverPods) {
      item.mesh.position.y = 2.0 + Math.sin(elapsed * 2.4 + item.phase) * 0.42;
    }
  }

  return { group, update };
}
