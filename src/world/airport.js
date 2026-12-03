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
  // Via do portão: do acesso até o pátio do terminal, sem trecho morto no meio
  // do gramado (antes ela parava 14 m antes do pátio).
  addAsphalt(14, 38, gate.x + 8, gate.z + 7);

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

// --- 6. Aeronaves: pouso em curva suave + patrulha contínua --------------
const GATE_A_Z = -22;
const GATE_B_Z = 4;
const GROUND_Y = 1.1;

// Durações de cada etapa (segundos). O ciclo inteiro é montado a partir delas,
// e todas as fases avançam pelo deltaTime do loop principal.
const ARRIVAL_AIR = 12.5;
const ARRIVAL_ROLL = 3.5;
const ARRIVAL_TAXI = 6;
const ARRIVAL_TOTAL = ARRIVAL_AIR + ARRIVAL_ROLL + ARRIVAL_TAXI;

const DEPART_TAXI = 7;
const DEPART_ROLL = 5;
const DEPART_CLIMB = 6;
const DEPART_TOTAL = DEPART_TAXI + DEPART_ROLL + DEPART_CLIMB;

const PAUSE = 2;
const CYCLE = (ARRIVAL_TOTAL + PAUSE) * 2 + (DEPART_TOTAL + PAUSE) * 2;
const PATROL_PERIOD = 64;

const curvePoint = (x, y, z) => new THREE.Vector3(x, y, z);
const flightCurve = (points, closed = false, tension = 0.5) =>
  new THREE.CatmullRomCurve3(points, closed, 'catmullrom', tension);

// Rota de chegada: vem alto do sudoeste, sobrevoa a praia, faz a curva a leste
// da ilha e alinha com a cabeceira norte da pista descendo gradualmente.
function makeArrivalPaths(gateZ) {
  const air = flightCurve([
    curvePoint(-320, 175, 900),
    curvePoint(-160, 150, 700),
    curvePoint(20, 128, 520),
    curvePoint(190, 108, 360),
    curvePoint(330, 84, 170),
    curvePoint(390, 60, -80),
    curvePoint(390, 40, -285),
    curvePoint(320, 26, -420),
    curvePoint(240, 16, -400),
    curvePoint(208, 9, -300),
    curvePoint(208, 4.2, -190),
    curvePoint(208, 1.15, -104),
  ]);

  // Rolagem na pista desacelerando até parar.
  const roll = flightCurve([
    curvePoint(208, 1.1, -104),
    curvePoint(208, 1.1, -40),
    curvePoint(208, 1.1, 30),
    curvePoint(208, 1.1, 86),
  ], false, 0.2);

  // Táxi até o portão de embarque.
  const taxi = flightCurve([
    curvePoint(208, GROUND_Y, 86),
    curvePoint(204, GROUND_Y, 94),
    curvePoint(190, GROUND_Y, 96),
    curvePoint(178, GROUND_Y, 88),
    curvePoint(178, GROUND_Y, 56),
    curvePoint(178, GROUND_Y, 16),
    curvePoint(178, GROUND_Y, gateZ + 14),
    curvePoint(172, GROUND_Y, gateZ + 4),
    curvePoint(164, GROUND_Y, gateZ),
  ], false, 0.4);

  return { air, roll, taxi };
}

// Rota de saída: sai do portão, taxia até o conector norte, alinha na pista,
// acelera e sobe cruzando a praia em direção ao mar.
function makeDeparturePaths(gateZ) {
  const taxi = flightCurve([
    curvePoint(164, GROUND_Y, gateZ),
    curvePoint(172, GROUND_Y, gateZ - 3),
    curvePoint(178, GROUND_Y, gateZ - 15),
    curvePoint(178, GROUND_Y, -40),
    curvePoint(178, GROUND_Y, -84),
    curvePoint(184, GROUND_Y, -96),
    curvePoint(198, GROUND_Y, -101),
    curvePoint(208, GROUND_Y, -92),
    curvePoint(209, GROUND_Y, -72),
  ], false, 0.4);

  const roll = flightCurve([
    curvePoint(208, 1.1, -86),
    curvePoint(208, 1.1, -40),
    curvePoint(208, 1.1, 10),
    curvePoint(208, 1.1, 60),
    curvePoint(208, 1.1, 100),
  ], false, 0.2);

  const climb = flightCurve([
    curvePoint(208, 1.4, 100),
    curvePoint(208, 6, 142),
    curvePoint(208, 30, 240),
    curvePoint(218, 74, 400),
    curvePoint(246, 126, 590),
    curvePoint(300, 172, 800),
  ], false, 0.5);

  return { taxi, roll, climb };
}

// Patrulha em loop fechado, em altitude alta, cruzando o horizonte.
const patrolCurve = flightCurve([
  curvePoint(-980, 205, 760),
  curvePoint(-260, 238, 980),
  curvePoint(560, 252, 780),
  curvePoint(1080, 226, 300),
  curvePoint(1180, 198, -420),
  curvePoint(680, 216, -900),
  curvePoint(-180, 236, -980),
  curvePoint(-900, 210, -520),
], true, 0.5);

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
const planeMatC = new THREE.MeshStandardMaterial({
  color: '#f3f7fb',
  roughness: 0.28,
  metalness: 0.6,
});

function makePlane(material, name) {
  const mesh = new THREE.Mesh(aircraftGeo, material);
  mesh.name = name;
  mesh.rotation.order = 'YXZ';
  return mesh;
}

const planeA = makePlane(planeMatA, 'airport-aircraft-a');
planeA.castShadow = true;
const planeB = makePlane(planeMatB, 'airport-aircraft-b');
planeB.castShadow = true;
const planeC = makePlane(planeMatC, 'airport-aircraft-patrol');
planeC.castShadow = false;

group.add(planeA, planeB);

// A patrulha voa em coordenadas de mundo, então cancela o deslocamento do grupo.
const patrolAnchor = new THREE.Group();
patrolAnchor.name = 'airport-patrol';
patrolAnchor.position.x = -AIRPORT_OFFSET_X;
patrolAnchor.add(planeC);
group.add(patrolAnchor);

const arrivalPathsA = makeArrivalPaths(GATE_A_Z);
const arrivalPathsB = makeArrivalPaths(GATE_B_Z);
const departurePathsA = makeDeparturePaths(GATE_A_Z);
const departurePathsB = makeDeparturePaths(GATE_B_Z);

const _point = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _tangentPrev = new THREE.Vector3();

const smoothStep01 = (u) => u * u * (3 - 2 * u);

// Posiciona a aeronave sobre a curva, derivando guinada e arfagem do vetor
// tangente. `bankGain` > 0 inclina a asa nas curvas, proporcional à curvatura
// real da trajetória (roll aerodinâmico).
function placeOnCurve(mesh, curve, u, bankGain = 0) {
  const clamped = THREE.MathUtils.clamp(u, 0, 1);
  curve.getPointAt(clamped, _point);
  curve.getTangentAt(clamped, _tangent);

  const yaw = Math.atan2(_tangent.x, _tangent.z);
  const pitch = -Math.asin(THREE.MathUtils.clamp(_tangent.y, -1, 1));

  let roll = 0;
  if (bankGain > 0) {
    const span = 0.004;
    const a = Math.max(0, clamped - span);
    const b = Math.min(1, clamped + span);
    if (b - a > 1e-5) {
      curve.getTangentAt(a, _tangentPrev);
      const yawA = Math.atan2(_tangentPrev.x, _tangentPrev.z);
      curve.getTangentAt(b, _tangentPrev);
      const yawB = Math.atan2(_tangentPrev.x, _tangentPrev.z);
      const deltaYaw = Math.atan2(Math.sin(yawB - yawA), Math.cos(yawB - yawA));
      // Curvatura em 1/m: converte a curvatura numa inclinação de asa plausível.
      const ds = Math.max(1e-4, curve.getLength() * (b - a));
      const curvature = Math.abs(deltaYaw) / ds;
      roll = THREE.MathUtils.clamp(-Math.sign(deltaYaw) * curvature * bankGain, -0.5, 0.5);
    }
  }

  mesh.position.copy(_point);
  mesh.rotation.set(pitch, yaw, roll);
}

function parkAtGate(mesh, gateZ) {
  mesh.position.set(164, GROUND_Y, gateZ);
  mesh.rotation.set(0, -Math.PI / 2, 0);
}

function updateArrival(mesh, paths, local) {
  if (local < ARRIVAL_AIR) {
    // Aproximação: acelera e desacelera suavemente, com leve inclinação.
    placeOnCurve(mesh, paths.air, smoothStep01(local / ARRIVAL_AIR), 420);
  } else if (local < ARRIVAL_AIR + ARRIVAL_ROLL) {
    // Toque no solo e frenagem progressiva até parar.
    const u = (local - ARRIVAL_AIR) / ARRIVAL_ROLL;
    placeOnCurve(mesh, paths.roll, 1 - Math.pow(1 - u, 2.2));
  } else {
    // Táxi até o portão.
    const u = (local - ARRIVAL_AIR - ARRIVAL_ROLL) / ARRIVAL_TAXI;
    placeOnCurve(mesh, paths.taxi, smoothStep01(u));
  }
}

function updateDeparture(mesh, paths, local) {
  if (local < DEPART_TAXI) {
    placeOnCurve(mesh, paths.taxi, smoothStep01(local / DEPART_TAXI));
  } else if (local < DEPART_TAXI + DEPART_ROLL) {
    // Corrida de decolagem: aceleração crescente.
    const u = (local - DEPART_TAXI) / DEPART_ROLL;
    placeOnCurve(mesh, paths.roll, Math.pow(u, 1.8));
  } else {
    // Subida inicial, já inclinando nas curvas.
    const u = (local - DEPART_TAXI - DEPART_ROLL) / DEPART_CLIMB;
    placeOnCurve(mesh, paths.climb, 1 - Math.pow(1 - u, 1.6), 420);
  }
}

let elapsed = 4.0; // Começa com o avião A já em aproximação visível

function update(delta) {
  elapsed += delta;
  const t = elapsed % CYCLE;

  const pause1 = ARRIVAL_TOTAL + PAUSE;
  const seg2 = pause1 + DEPART_TOTAL + PAUSE;
  const seg3 = seg2 + ARRIVAL_TOTAL + PAUSE;
  const seg4 = seg3 + DEPART_TOTAL + PAUSE;

  if (t < ARRIVAL_TOTAL) {
    // A chega e pousa; B aguarda no portão.
    updateArrival(planeA, arrivalPathsA, t);
    parkAtGate(planeB, GATE_B_Z);
  } else if (t < pause1) {
    parkAtGate(planeA, GATE_A_Z);
    parkAtGate(planeB, GATE_B_Z);
  } else if (t < pause1 + DEPART_TOTAL) {
    // B sai, taxia e decola.
    parkAtGate(planeA, GATE_A_Z);
    updateDeparture(planeB, departurePathsB, t - pause1);
  } else if (t < seg2) {
    parkAtGate(planeA, GATE_A_Z);
    parkAtGate(planeB, GATE_B_Z);
  } else if (t < seg2 + ARRIVAL_TOTAL) {
    // B retorna, pousa e estaciona.
    parkAtGate(planeA, GATE_A_Z);
    updateArrival(planeB, arrivalPathsB, t - seg2);
  } else if (t < seg3) {
    parkAtGate(planeA, GATE_A_Z);
    parkAtGate(planeB, GATE_B_Z);
  } else if (t < seg3 + DEPART_TOTAL) {
    // A parte rumo ao mar.
    updateDeparture(planeA, departurePathsA, t - seg3);
    parkAtGate(planeB, GATE_B_Z);
  } else {
    parkAtGate(planeA, GATE_A_Z);
    parkAtGate(planeB, GATE_B_Z);
  }

  // Patrulha contínua cruzando o horizonte, com inclinação nas curvas.
  const patrolU = ((elapsed / PATROL_PERIOD) % 1 + 1) % 1;
  placeOnCurve(planeC, patrolCurve, patrolU, 420);
}

update(0);
return { group, update };
}
