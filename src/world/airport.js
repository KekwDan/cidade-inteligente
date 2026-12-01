import * as THREE from 'three';
import { PALETTE } from '../config.js';
import {
  boxAt,
  createInstancedMesh,
  flatRect,
  mergeToMesh,
  paintGeometry,
  scaleUV,
} from '../lib/geometry.js';
import { TILE } from '../textures.js';

function createAircraftGeometry() {
  const parts = [
    // Fuselagem aerodinâmica (nariz em +Z)
    new THREE.CylinderGeometry(0.65, 0.9, 13.5, 10).rotateX(Math.PI / 2),
    new THREE.ConeGeometry(0.65, 2.8, 10).rotateX(Math.PI / 2).translate(0, -0.05, 8.15),
    // Asas principais enflechadas
    boxAt(15.2, 0.18, 2.8, 0, -0.1, -0.6),
    // Cauda vertical e estabilizadores
    boxAt(0.18, 2.7, 2.2, 0, 1.45, -5.6),
    boxAt(5.2, 0.14, 1.4, 0, 0.2, -5.8),
    // Propulsores sob as asas
    new THREE.CylinderGeometry(0.42, 0.42, 2.4, 8).rotateX(Math.PI / 2).translate(-3.4, -0.45, 0.2),
    new THREE.CylinderGeometry(0.42, 0.42, 2.4, 8).rotateX(Math.PI / 2).translate(3.4, -0.45, 0.2),
  ];
  return mergeToMesh(parts, null).geometry;
}

// Cerca de segurança perimetral em volta de todo o aeroporto, com abertura e
// pórtico de controle apenas na rua de acesso ao terminal.
function createSecurityFence(anchor, lighting) {
  const minX = 135;
  const maxX = 228;
  const minZ = -124;
  const maxZ = 124;
  const gateMinZ = anchor.z - 5.5;
  const gateMaxZ = anchor.z + 5.5;

  const fenceH = 2.8;
  const step = 6;
  const postMatrices = [];
  const railParts = [];
  const panelParts = [];
  const dummy = new THREE.Object3D();

  const addSegment = (x1, z1, x2, z2) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return;

    const count = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      dummy.position.set(x1 + dx * t, 0, z1 + dz * t);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      postMatrices.push(dummy.matrix.clone());
    }

    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const alongZ = Math.abs(dz) > Math.abs(dx);
    const w = alongZ ? 0.1 : len;
    const d = alongZ ? len : 0.1;

    // Travessas inferior, média e superior
    railParts.push(boxAt(w, 0.1, d, cx, 0.35, cz));
    railParts.push(boxAt(w, 0.1, d, cx, 1.5, cz));
    railParts.push(boxAt(w, 0.14, d, cx, fenceH, cz));

    // Painel semitransparente de gradil
    panelParts.push(boxAt(alongZ ? 0.04 : len, fenceH - 0.5, alongZ ? len : 0.04, cx, fenceH / 2 + 0.1, cz));
  };

  // Lado Norte, Sul e Leste contínuos
  addSegment(minX, minZ, maxX, minZ);
  addSegment(maxX, minZ, maxX, maxZ);
  addSegment(maxX, maxZ, minX, maxZ);

  // Lado Oeste dividido na entrada da via do terminal
  addSegment(minX, minZ, minX, gateMinZ);
  addSegment(minX, gateMaxZ, minX, maxZ);

  // Pórtico de segurança na entrada do aeroporto
  const gateSpan = gateMaxZ - gateMinZ;
  railParts.push(boxAt(0.45, 5.2, 0.45, minX, 2.6, gateMinZ));
  railParts.push(boxAt(0.45, 5.2, 0.45, minX, 2.6, gateMaxZ));
  railParts.push(boxAt(0.55, 0.45, gateSpan + 0.6, minX, 5.2, anchor.z));

  const gateLightGeo = boxAt(0.6, 0.16, gateSpan, minX, 4.92, anchor.z);
  const gateLightMat = new THREE.MeshStandardMaterial({
    color: '#b8f8ff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  if (lighting) lighting.registerEmissive(gateLightMat, 'neon');

  const postGeo = new THREE.CylinderGeometry(0.08, 0.1, fenceH + 0.2, 6);
  postGeo.translate(0, (fenceH + 0.2) / 2, 0);
  const postMat = new THREE.MeshStandardMaterial({
    color: '#465363',
    roughness: 0.45,
    metalness: 0.7,
  });

  const railMesh = mergeToMesh(
    railParts,
    new THREE.MeshStandardMaterial({
      color: '#5c6b7c',
      roughness: 0.48,
      metalness: 0.65,
    }),
    'airport-fence-rails',
  );
  railMesh.castShadow = true;

  const panelMesh = mergeToMesh(
    panelParts,
    new THREE.MeshStandardMaterial({
      color: '#88a8c0',
      roughness: 0.35,
      metalness: 0.4,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    }),
    'airport-fence-mesh',
  );

  const postsInst = createInstancedMesh(
    postGeo,
    postMat,
    postMatrices,
    null,
    'airport-fence-posts',
  );
  postsInst.castShadow = true;

  const group = new THREE.Group();
  group.name = 'airport-security-fence';
  group.add(postsInst, railMesh, panelMesh, new THREE.Mesh(gateLightGeo, gateLightMat));
  return group;
}

// Avalia uma trajetória suave por trechos com desaceleração/aceleração realista.
function sampleFlightSegment(p0, p1, u, easing = 'linear') {
  let e = u;
  if (easing === 'easeOut') e = 1 - Math.pow(1 - u, 2.1);
  else if (easing === 'easeIn') e = Math.pow(u, 2.2);
  else if (easing === 'smooth') e = u * u * (3 - 2 * u);

  return {
    x: THREE.MathUtils.lerp(p0.x, p1.x, e),
    y: THREE.MathUtils.lerp(p0.y, p1.y, e),
    z: THREE.MathUtils.lerp(p0.z, p1.z, e),
    yaw: p0.yaw !== undefined && p1.yaw !== undefined ? lerpAngle(p0.yaw, p1.yaw, e) : null,
    pitch: THREE.MathUtils.lerp(p0.pitch ?? 0, p1.pitch ?? 0, e),
  };
}

function lerpAngle(a, b, t) {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

// Estado da aeronave para pouso vindo do norte ou decolagem rumo ao sul.
function placeArrival(mesh, t, gateZ, runwayX, taxiX) {
  // t em [0..1] ao longo de ~14s: aproximação -> pouso -> táxi -> portão
  const yGround = 1.1;
  mesh.visible = true;

  if (t < 0.42) {
    // Aproximação final do norte rumo à cabeceira sul (pista sentido +Z)
    const u = t / 0.42;
    const pose = sampleFlightSegment(
      { x: runwayX, y: 74, z: -560, yaw: 0, pitch: -0.07 },
      { x: runwayX, y: yGround, z: -88, yaw: 0, pitch: 0.04 },
      u,
      'linear',
    );
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(pose.pitch, pose.yaw, 0);
  } else if (t < 0.64) {
    // Desaceleração na pista até o conector sul (z = +32)
    const u = (t - 0.42) / 0.22;
    const pose = sampleFlightSegment(
      { x: runwayX, y: yGround, z: -88, yaw: 0, pitch: 0.03 },
      { x: runwayX, y: yGround, z: 32, yaw: 0, pitch: 0 },
      u,
      'easeOut',
    );
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(pose.pitch, pose.yaw, 0);
  } else if (t < 0.74) {
    // Saída da pista pelo conector z = +32 até a taxiway
    const u = (t - 0.64) / 0.1;
    const pose = sampleFlightSegment(
      { x: runwayX, y: yGround, z: 32, yaw: -Math.PI / 2 },
      { x: taxiX, y: yGround, z: 32, yaw: -Math.PI / 2 },
      u,
      'smooth',
    );
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(0, lerpAngle(0, -Math.PI / 2, Math.min(1, u * 3)), 0);
  } else if (t < 0.9) {
    // Táxi norte até a altura do portão
    const u = (t - 0.74) / 0.16;
    const pose = sampleFlightSegment(
      { x: taxiX, y: yGround, z: 32, yaw: Math.PI },
      { x: taxiX, y: yGround, z: gateZ, yaw: Math.PI },
      u,
      'smooth',
    );
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(0, lerpAngle(-Math.PI / 2, Math.PI, Math.min(1, u * 3.5)), 0);
  } else {
    // Entrada final no portão de embarque virado para o terminal (-X)
    const u = (t - 0.9) / 0.1;
    const pose = sampleFlightSegment(
      { x: taxiX, y: yGround, z: gateZ, yaw: -Math.PI / 2 },
      { x: 164, y: yGround, z: gateZ, yaw: -Math.PI / 2 },
      u,
      'easeOut',
    );
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(0, lerpAngle(Math.PI, -Math.PI / 2, Math.min(1, u * 3)), 0);
  }
}

function placeDeparture(mesh, t, gateZ, runwayX, taxiX) {
  // t em [0..1] ao longo de ~14s: saída do portão -> táxi -> corrida -> decolagem sul
  const yGround = 1.1;
  mesh.visible = true;

  if (t < 0.12) {
    // Saída do portão até a taxiway
    const u = t / 0.12;
    const pose = sampleFlightSegment(
      { x: 164, y: yGround, z: gateZ, yaw: Math.PI / 2 },
      { x: taxiX, y: yGround, z: gateZ, yaw: Math.PI / 2 },
      u,
      'smooth',
    );
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(0, lerpAngle(-Math.PI / 2, Math.PI / 2, Math.min(1, u * 2.5)), 0);
  } else if (t < 0.34) {
    // Táxi pela taxiway até o conector norte (z = -92)
    const u = (t - 0.12) / 0.22;
    const pose = sampleFlightSegment(
      { x: taxiX, y: yGround, z: gateZ, yaw: Math.PI },
      { x: taxiX, y: yGround, z: -92, yaw: Math.PI },
      u,
      'smooth',
    );
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(0, lerpAngle(Math.PI / 2, Math.PI, Math.min(1, u * 3)), 0);
  } else if (t < 0.44) {
    // Alinhamento na cabeceira norte da pista (z = -92)
    const u = (t - 0.34) / 0.1;
    const pose = sampleFlightSegment(
      { x: taxiX, y: yGround, z: -92, yaw: Math.PI / 2 },
      { x: runwayX, y: yGround, z: -92, yaw: Math.PI / 2 },
      u,
      'smooth',
    );
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(0, lerpAngle(Math.PI, Math.PI / 2, Math.min(1, u * 3)), 0);
  } else if (t < 0.66) {
    // Corrida de decolagem sentido sul (+Z)
    const u = (t - 0.44) / 0.22;
    const pose = sampleFlightSegment(
      { x: runwayX, y: yGround, z: -92, yaw: 0, pitch: 0 },
      { x: runwayX, y: yGround, z: 36, yaw: 0, pitch: 0.08 },
      u,
      'easeIn',
    );
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(pose.pitch, lerpAngle(Math.PI / 2, 0, Math.min(1, u * 5)), 0);
  } else {
    // Subida inicial e partida para longe da ilha
    const u = (t - 0.66) / 0.34;
    const pose = sampleFlightSegment(
      { x: runwayX, y: yGround, z: 36, yaw: 0, pitch: 0.18 },
      { x: runwayX, y: 92, z: 580, yaw: 0, pitch: 0.14 },
      u,
      'easeIn',
    );
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(pose.pitch, 0, 0);
  }
}

// Aeroporto Futurístico na ala leste da ilha retangular com cerca perimetral e
// ciclo periódico de pouso de uma aeronave seguido da decolagem de outra.
export function createAirport(layout, textures, lighting) {
  const group = new THREE.Group();
  group.name = 'airport';

  const anchor = layout.airportAnchor ?? { x: 148, z: -33.1 };

  // O aeroporto ocupa a ala leste da ilha, fora do envelope da malha viária
  // (que termina em cityWidth/2). O grupo é deslocado em X para que a cerca
  // oeste encontre o fim da via de acesso, deixando a área só para ele.
  const AIRPORT_OFFSET_X = 151;
  group.position.x = AIRPORT_OFFSET_X;
  const gate = { x: anchor.x - AIRPORT_OFFSET_X, z: anchor.z };

  const runwayX = 208;
  const runwayW = 24;
  const runwayLen = 236;
  const taxiX = 178;
  const taxiW = 10;
  const taxiLen = 196;

  // --- 1. Superfícies pavimentadas -----------------------------------------
  const asphaltPieces = [];
  const addAsphalt = (w, d, x, z) => {
    const g = flatRect(w, d, x, z, 0.03);
    scaleUV(g, w / TILE.asphalt, d / TILE.asphalt);
    asphaltPieces.push(g);
  };

  addAsphalt(runwayW, runwayLen, runwayX, 0);
  addAsphalt(taxiW, taxiLen, taxiX, 0);
  for (const cz of [-92, -32, 32, 92]) {
    addAsphalt(runwayX - taxiX, 9, (runwayX + taxiX) / 2, cz);
  }
  addAsphalt(28, 108, 160, 0);
  addAsphalt(14, 24, gate.x + 8, gate.z);

  const asphaltMesh = mergeToMesh(
    asphaltPieces,
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      roughness: 0.86,
      metalness: 0.08,
    }),
    'airport-asphalt',
  );
  asphaltMesh.receiveShadow = true;
  group.add(asphaltMesh);

  // --- 2. Pintura da pista e taxiway ---------------------------------------
  const whiteMarks = [];
  const yellowMarks = [];

  for (let z = -runwayLen / 2 + 16; z <= runwayLen / 2 - 16; z += 12) {
    whiteMarks.push(flatRect(0.55, 6.5, runwayX, z, 0.044));
  }
  whiteMarks.push(flatRect(0.35, runwayLen - 6, runwayX - runwayW / 2 + 1.1, 0, 0.044));
  whiteMarks.push(flatRect(0.35, runwayLen - 6, runwayX + runwayW / 2 - 1.1, 0, 0.044));

  for (const endZ of [-runwayLen / 2 + 6, runwayLen / 2 - 6]) {
    for (let k = -3; k <= 3; k += 1) {
      if (k === 0) continue;
      whiteMarks.push(flatRect(1.1, 7.5, runwayX + k * 2.6, endZ, 0.044));
    }
  }

  yellowMarks.push(flatRect(0.28, taxiLen - 8, taxiX, 0, 0.044));
  for (const cz of [-92, -32, 32, 92]) {
    yellowMarks.push(flatRect(runwayX - taxiX - 8, 0.28, (runwayX + taxiX) / 2, cz, 0.044));
  }

  const whiteMesh = mergeToMesh(
    whiteMarks,
    new THREE.MeshStandardMaterial({ color: '#e6eef7', roughness: 0.68 }),
    'airport-markings-white',
  );
  const yellowMesh = mergeToMesh(
    yellowMarks,
    new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.72 }),
    'airport-markings-yellow',
  );
  whiteMesh.receiveShadow = true;
  yellowMesh.receiveShadow = true;
  group.add(whiteMesh, yellowMesh);

  // --- 3. Luzes de pista (InstancedMesh) -----------------------------------
  const lightGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.22, 6);
  lightGeo.translate(0, 0.11, 0);
  const dummy = new THREE.Object3D();
  const lightMatrices = [];
  const lightColors = [];

  for (let z = -runwayLen / 2 + 4; z <= runwayLen / 2 - 4; z += 12) {
    for (const side of [-1, 1]) {
      dummy.position.set(runwayX + side * (runwayW / 2 - 0.5), 0.03, z);
      dummy.updateMatrix();
      lightMatrices.push(dummy.matrix.clone());
      lightColors.push(Math.abs(z) > runwayLen / 2 - 20 ? PALETTE.amber : PALETTE.cyan);
    }
  }
  const runwayLightsMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  if (lighting) lighting.registerEmissive(runwayLightsMat, 'neon');
  const lightsInst = createInstancedMesh(
    lightGeo,
    runwayLightsMat,
    lightMatrices,
    lightColors,
    'airport-runway-lights',
  );
  group.add(lightsInst);

  // --- 4. Terminal, Torre de Controle e Hangar -----------------------------
  const walls = [];
  const roofs = [];
  const glow = [];

  roofs.push(paintGeometry(boxAt(18, 0.22, 64, 146, 0.11, -12), '#9aa6b4'));

  const termX = 146;
  const termZ = -10;
  walls.push(paintGeometry(boxAt(11.5, 8.2, 48, termX, 4.1, termZ), '#d8e4f0'));
  roofs.push(paintGeometry(boxAt(14.5, 0.65, 53, termX + 0.8, 8.5, termZ), '#435263'));
  glow.push(paintGeometry(boxAt(14.7, 0.2, 53.2, termX + 0.8, 8.15, termZ), PALETTE.cyan));

  roofs.push(paintGeometry(boxAt(4.2, 0.28, 22, termX - 7.5, 4.2, gate.z), '#516072'));
  glow.push(paintGeometry(boxAt(0.18, 0.16, 20, termX - 9.4, 4.08, gate.z), PALETTE.teal));

  for (const bz of [-22, 4]) {
    walls.push(paintGeometry(boxAt(8.5, 2.2, 2.4, termX + 9.5, 3.8, bz), '#cdd8e4'));
    roofs.push(paintGeometry(boxAt(0.6, 2.8, 0.6, termX + 12.6, 1.4, bz), '#4d5b6c'));
  }

  const towerX = 152;
  const towerZ = -56;
  walls.push(paintGeometry(new THREE.CylinderGeometry(1.4, 2.1, 24, 8).translate(towerX, 12, towerZ), '#d5e0ec'));
  walls.push(paintGeometry(new THREE.CylinderGeometry(4.4, 2.8, 4.2, 8).translate(towerX, 25.8, towerZ), '#80d8f0'));
  roofs.push(paintGeometry(new THREE.CylinderGeometry(4.9, 4.9, 0.5, 8).translate(towerX, 28.1, towerZ), '#3a4656'));
  glow.push(paintGeometry(new THREE.TorusGeometry(4.5, 0.16, 8, 24).rotateX(Math.PI / 2).translate(towerX, 27.6, towerZ), PALETTE.cyan));
  roofs.push(paintGeometry(new THREE.CylinderGeometry(0.08, 0.22, 6.2, 6).translate(towerX, 31.4, towerZ), '#b8c6d8'));

  const hangarX = 150;
  const hangarZ = 42;
  walls.push(paintGeometry(boxAt(15, 7.6, 22, hangarX, 3.8, hangarZ), '#c5d1de'));
  roofs.push(paintGeometry(boxAt(16, 0.6, 23, hangarX, 7.8, hangarZ), '#445264'));
  glow.push(paintGeometry(boxAt(0.24, 0.24, 21.5, hangarX + 7.6, 7.3, hangarZ), PALETTE.amber));

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.commercialFacade,
    emissive: '#ffffff',
    emissiveMap: textures.commercialEmissive,
    emissiveIntensity: 0.25,
    vertexColors: true,
    roughness: 0.4,
    metalness: 0.28,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.45,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#ffffff',
    emissiveIntensity: 1.15,
    vertexColors: true,
    roughness: 0.22,
  });

  if (lighting) {
    lighting.registerEmissive(wallMat, 'window');
    lighting.registerEmissive(glowMat, 'neon');
  }

  const wallMesh = mergeToMesh(walls, wallMat, 'airport-buildings');
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  const roofMesh = mergeToMesh(roofs, roofMat, 'airport-roofs');
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  const glowMesh = mergeToMesh(glow, glowMat, 'airport-glow');

  group.add(wallMesh, roofMesh, glowMesh);

  // --- 5. Cerca de segurança ao redor de todo o aeroporto ----------------
  group.add(createSecurityFence(gate, lighting));

  // --- 6. Aeronaves: ciclo periódico de chegada/pouso seguido de partida ---
  const aircraftGeo = createAircraftGeometry();
  const planeMatA = new THREE.MeshStandardMaterial({
    color: '#eef5fc',
    roughness: 0.26,
    metalness: 0.55,
  });
  const planeMatB = new THREE.MeshStandardMaterial({
    color: '#dcebf7',
    roughness: 0.26,
    metalness: 0.55,
  });

  const planeA = new THREE.Mesh(aircraftGeo, planeMatA);
  planeA.name = 'airport-aircraft-a';
  planeA.rotation.order = 'YXZ';
  planeA.castShadow = true;

  const planeB = new THREE.Mesh(aircraftGeo, planeMatB);
  planeB.name = 'airport-aircraft-b';
  planeB.rotation.order = 'YXZ';
  planeB.castShadow = true;

  group.add(planeA, planeB);

  const GATE_A_Z = -22;
  const GATE_B_Z = 4;

  // Ciclo alternado de 60s:
  //  0..14s : A chega do norte, pousa e estaciona no Portão A; B aguarda no Portão B.
  // 14..16s : pausa operacional no pátio.
  // 16..30s : B sai do Portão B, taxia e decola para o sul; A fica no Portão A.
  // 30..44s : B retorna/chega do norte, pousa e estaciona no Portão B; A aguarda no Portão A.
  // 44..46s : pausa operacional no pátio.
  // 46..60s : A sai do Portão A, taxia e decola para o sul; B fica no Portão B.
  let elapsed = 2.0; // Começa com o avião A já em aproximação final visível

  function parkAtGate(mesh, gateZ) {
    mesh.visible = true;
    mesh.position.set(164, 1.1, gateZ);
    mesh.rotation.set(0, -Math.PI / 2, 0);
  }

  function update(delta) {
    elapsed += delta;
    const t = elapsed % 60;

    if (t < 14) {
      placeArrival(planeA, t / 14, GATE_A_Z, runwayX, taxiX);
      parkAtGate(planeB, GATE_B_Z);
    } else if (t < 16) {
      parkAtGate(planeA, GATE_A_Z);
      parkAtGate(planeB, GATE_B_Z);
    } else if (t < 30) {
      parkAtGate(planeA, GATE_A_Z);
      placeDeparture(planeB, (t - 16) / 14, GATE_B_Z, runwayX, taxiX);
    } else if (t < 44) {
      parkAtGate(planeA, GATE_A_Z);
      placeArrival(planeB, (t - 30) / 14, GATE_B_Z, runwayX, taxiX);
    } else if (t < 46) {
      parkAtGate(planeA, GATE_A_Z);
      parkAtGate(planeB, GATE_B_Z);
    } else {
      placeDeparture(planeA, (t - 46) / 14, GATE_A_Z, runwayX, taxiX);
      parkAtGate(planeB, GATE_B_Z);
    }
  }

  update(0);
  return { group, update };
}
