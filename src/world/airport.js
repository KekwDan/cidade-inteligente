import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, flatRect, mergeToMesh, paintGeometry, scaleUV } from '../lib/geometry.js';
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

// Aeroporto Futurístico na ala leste da ilha retangular:
// pista de pouso/decolagem iluminada, taxiway, pátio, terminal envidraçado,
// torre de controle panorâmica, hangar e aeronaves (estacionadas + em voo).
export function createAirport(layout, textures, lighting) {
  const group = new THREE.Group();
  group.name = 'airport';

  const anchor = layout.airportAnchor ?? { x: 148, z: -33.1 };
  const runwayX = 208;
  const runwayW = 24;
  const runwayLen = 236;
  const taxiX = 178;
  const taxiW = 10;
  const taxiLen = 196;

  // --- 1. Superfícies pavimentadas (pista, taxiway, conectores e pátio) -----
  const asphaltPieces = [];
  const addAsphalt = (w, d, x, z) => {
    const g = flatRect(w, d, x, z, 0.03);
    scaleUV(g, w / TILE.asphalt, d / TILE.asphalt);
    asphaltPieces.push(g);
  };

  // Pista principal N-S
  addAsphalt(runwayW, runwayLen, runwayX, 0);
  // Taxiway paralela
  addAsphalt(taxiW, taxiLen, taxiX, 0);
  // Conectores entre taxiway e pista
  for (const cz of [-92, -32, 32, 92]) {
    addAsphalt(runwayX - taxiX, 9, (runwayX + taxiX) / 2, cz);
  }
  // Pátio de embarque junto ao terminal
  addAsphalt(28, 108, 160, 0);
  // Rotatória/chegada conectando com a rua de acesso leste
  addAsphalt(14, 24, anchor.x - 1, anchor.z);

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

  // --- 2. Pintura e sinalização da pista -----------------------------------
  const whiteMarks = [];
  const yellowMarks = [];

  // Faixa tracejada central da pista
  for (let z = -runwayLen / 2 + 16; z <= runwayLen / 2 - 16; z += 12) {
    whiteMarks.push(flatRect(0.55, 6.5, runwayX, z, 0.044));
  }
  // Bordas contínuas da pista
  whiteMarks.push(flatRect(0.35, runwayLen - 6, runwayX - runwayW / 2 + 1.1, 0, 0.044));
  whiteMarks.push(flatRect(0.35, runwayLen - 6, runwayX + runwayW / 2 - 1.1, 0, 0.044));

  // Cabeceiras (barras de limiar)
  for (const endZ of [-runwayLen / 2 + 6, runwayLen / 2 - 6]) {
    for (let k = -3; k <= 3; k += 1) {
      if (k === 0) continue;
      whiteMarks.push(flatRect(1.1, 7.5, runwayX + k * 2.6, endZ, 0.044));
    }
  }

  // Eixo amarelo da taxiway e conectores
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

  // --- 4. Edificações: Terminal, Torre de Controle e Hangar ----------------
  const walls = [];
  const roofs = [];
  const glow = [];

  // Plataforma de calçada do terminal
  roofs.push(paintGeometry(boxAt(18, 0.22, 64, 146, 0.11, -12), '#9aa6b4'));

  // Terminal Futurístico (corpo envidraçado + cobertura em asa)
  const termX = 146;
  const termZ = -10;
  walls.push(paintGeometry(boxAt(11.5, 8.2, 48, termX, 4.1, termZ), '#d8e4f0'));
  roofs.push(paintGeometry(boxAt(14.5, 0.65, 53, termX + 0.8, 8.5, termZ), '#435263'));
  glow.push(paintGeometry(boxAt(14.7, 0.2, 53.2, termX + 0.8, 8.15, termZ), PALETTE.cyan));

  // Marquise de embarque voltada para a rua de acesso (lado oeste)
  roofs.push(paintGeometry(boxAt(4.2, 0.28, 22, termX - 7.5, 4.2, anchor.z), '#516072'));
  glow.push(paintGeometry(boxAt(0.18, 0.16, 20, termX - 9.4, 4.08, anchor.z), PALETTE.teal));

  // Pontes de embarque (fingers) conectando o terminal ao pátio
  for (const bz of [-22, 4]) {
    walls.push(paintGeometry(boxAt(8.5, 2.2, 2.4, termX + 9.5, 3.8, bz), '#cdd8e4'));
    roofs.push(paintGeometry(boxAt(0.6, 2.8, 0.6, termX + 12.6, 1.4, bz), '#4d5b6c'));
  }

  // Torre de Controle de Tráfego Aéreo
  const towerX = 152;
  const towerZ = -56;
  const shaft = new THREE.CylinderGeometry(1.4, 2.1, 24, 8).translate(towerX, 12, towerZ);
  walls.push(paintGeometry(shaft, '#d5e0ec'));
  const cab = new THREE.CylinderGeometry(4.4, 2.8, 4.2, 8).translate(towerX, 25.8, towerZ);
  walls.push(paintGeometry(cab, '#80d8f0'));
  const cabRoof = new THREE.CylinderGeometry(4.9, 4.9, 0.5, 8).translate(towerX, 28.1, towerZ);
  roofs.push(paintGeometry(cabRoof, '#3a4656'));
  const cabGlow = new THREE.TorusGeometry(4.5, 0.16, 8, 24).rotateX(Math.PI / 2).translate(towerX, 27.6, towerZ);
  glow.push(paintGeometry(cabGlow, PALETTE.cyan));
  const antenna = new THREE.CylinderGeometry(0.08, 0.22, 6.2, 6).translate(towerX, 31.4, towerZ);
  roofs.push(paintGeometry(antenna, '#b8c6d8'));

  // Hangar Tecnológico ao sul do pátio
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

  // --- 5. Aeronaves futurísticas (2 estacionadas + 1 em circuito de voo) ----
  const aircraftGeo = createAircraftGeometry();
  const aircraftMat = new THREE.MeshStandardMaterial({
    color: '#eef5fc',
    roughness: 0.26,
    metalness: 0.55,
  });

  const parkedA = new THREE.Mesh(aircraftGeo, aircraftMat);
  parkedA.position.set(164, 1.1, -22);
  parkedA.rotation.y = -Math.PI / 2;
  parkedA.castShadow = true;

  const parkedB = new THREE.Mesh(aircraftGeo, aircraftMat);
  parkedB.position.set(164, 1.1, 4);
  parkedB.rotation.y = -Math.PI / 2;
  parkedB.castShadow = true;

  const flyingJet = new THREE.Mesh(aircraftGeo, aircraftMat);
  flyingJet.castShadow = true;
  flyingJet.name = 'airport-flying-aircraft';

  group.add(parkedA, parkedB, flyingJet);

  // Circuito aéreo suave alinhado com a pista (aproximação e decolagem)
  let elapsed = 0;
  function update(delta) {
    elapsed += delta;
    const t = (elapsed * 0.08) % 1;
    const angle = t * Math.PI * 2;
    const x = 185 + Math.cos(angle) * 95;
    const z = Math.sin(angle) * 165;
    const y = 38 + Math.sin(angle * 2) * 10;

    const vx = -Math.sin(angle) * 95;
    const vz = Math.cos(angle) * 165;
    flyingJet.position.set(x, y, z);
    flyingJet.rotation.set(0, Math.atan2(vx, vz), Math.sin(angle) * 0.14);
  }

  update(0);
  return { group, update };
}
