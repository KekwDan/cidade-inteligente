import * as THREE from 'three';
import { ISLAND, PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, mergeToMesh, paintGeometry, scaleUV } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { TILE } from '../textures.js';
import {
  DRY_BEACH_OFFSET,
  WATER_Y,
  beachEdgeRadius,
  sandHeightAt,
  sandPointAt,
} from './beach.js';
import {
  BEACH_ACCESSES,
  ORLA_ARC_END,
  ORLA_ARC_START,
  isOnAccess,
} from './beachAccess.js';

// Orla urbana inspirada em Boa Viagem / Parque Dona Lindu:
// calçadão largo + ciclovia + quadras + parque linear + arrecifes,
// com guarda-sóis, cadeiras e quiosques de palha na areia.

const PROMENADE_WIDTH = 26;
const PROMENADE_SEGMENTS = 150;
const ARC_START = ORLA_ARC_START;
const ARC_END = ORLA_ARC_END;

// Perfil do calçadão (deslocamento radial -> altura).
const PROMENADE_PROFILE = [
  { r: 0, y: ISLAND.deckHeight },
  { r: 2.2, y: 0.02 },
  { r: 7, y: -0.55 },
  { r: 13, y: -0.92 },
  { r: 20, y: -1.12 },
  { r: 26, y: -1.26 },
];

function profileHeight(offset) {
  const points = PROMENADE_PROFILE;
  if (offset <= points[0].r) return points[0].y;
  for (let i = 1; i < points.length; i += 1) {
    if (offset <= points[i].r) {
      const t = (offset - points[i - 1].r) / (points[i].r - points[i - 1].r);
      return THREE.MathUtils.lerp(points[i - 1].y, points[i].y, t);
    }
  }
  return points[points.length - 1].y;
}

// Piso do calçadão: nunca abaixo da areia, para não afundar nas pontas da praia.
export function promenadeYAt(theta, offset) {
  return Math.max(profileHeight(offset), sandHeightAt(theta, offset) + 0.07);
}

const COURTS = [
  { u: 0.27, sport: 'beachTennis' },
  { u: 0.5, sport: 'volleyball' },
  { u: 0.73, sport: 'basketball' },
];

function courtSpanGuard(u) {
  return COURTS.some((court) => Math.abs(u - court.u) < 0.055);
}

// Faixa anelar ao longo do arco da praia (não fecha a volta).
function arcBand(rInner, rOuter, yAt, segments = PROMENADE_SEGMENTS) {
  const cols = segments + 1;
  const positions = new Float32Array(cols * 2 * 3);
  const uvs = new Float32Array(cols * 2 * 2);

  for (let c = 0; c < cols; c += 1) {
    const theta = THREE.MathUtils.lerp(ARC_START, ARC_END, c / segments);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const edge = beachEdgeRadius(theta);

    for (let side = 0; side < 2; side += 1) {
      const offset = side === 0 ? rInner : rOuter;
      const radius = edge + offset;
      const idx = c * 2 + side;
      positions[idx * 3] = cos * radius;
      positions[idx * 3 + 1] = yAt(theta, offset);
      positions[idx * 3 + 2] = sin * radius;
      uvs[idx * 2] = theta * edge * 0.5;
      uvs[idx * 2 + 1] = offset;
    }
  }

  const indices = [];
  for (let c = 0; c < cols - 1; c += 1) {
    const a = c * 2;
    const b = (c + 1) * 2;
    const d = c * 2 + 1;
    const e = (c + 1) * 2 + 1;
    indices.push(a, b, d, b, e, d);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function pathStrip(r0, r1, yAt, color) {
  const geometry = arcBand(r0, r1, yAt);
  return paintGeometry(geometry, color);
}

function createPalmGeometries() {
  const trunk = new THREE.CylinderGeometry(0.17, 0.32, 7.2, 7);
  trunk.translate(0, 3.6, 0);

  const fronds = [];
  const frondCount = 9;
  for (let i = 0; i < frondCount; i += 1) {
    const angle = (i / frondCount) * Math.PI * 2;
    const frond = new THREE.ConeGeometry(0.46, 4.6, 4);
    frond.translate(0, 2.3, 0);
    frond.rotateX(Math.PI / 2 + 0.38);
    frond.translate(0, 7.1, 0.6);
    frond.rotateY(angle);
    fronds.push(frond);
  }
  const nuts = new THREE.SphereGeometry(0.42, 8, 6);
  nuts.translate(0, 6.8, 0);
  fronds.push(nuts);

  return { trunk, crown: mergeToMesh(fronds, null).geometry };
}

function createUmbrellaGeometries() {
  const pole = new THREE.CylinderGeometry(0.055, 0.07, 2.6, 5);
  pole.translate(0, 1.3, 0);

  const canopy = new THREE.ConeGeometry(1.95, 0.72, 8, 1, true);
  canopy.translate(0, 2.62, 0);

  const lounger = mergeToMesh(
    [
      boxAt(0.72, 0.12, 1.9, 0, 0.34, 0),
      boxAt(0.72, 0.6, 0.12, 0, 0.62, -0.9),
      boxAt(0.08, 0.34, 0.08, 0.26, 0.17, 0.7),
      boxAt(0.08, 0.34, 0.08, -0.26, 0.17, 0.7),
      boxAt(0.08, 0.34, 0.08, 0.26, 0.17, -0.7),
      boxAt(0.08, 0.34, 0.08, -0.26, 0.17, -0.7),
    ],
    null,
  ).geometry;
  return { pole, canopy, lounger };
}

function createKioskGeometries() {
  const body = new THREE.CylinderGeometry(1.85, 1.95, 2.5, 10);
  body.translate(0, 1.25, 0);
  const roof = new THREE.ConeGeometry(2.85, 1.5, 10);
  roof.translate(0, 3.25, 0);
  const counter = new THREE.BoxGeometry(1.6, 0.16, 0.8);
  counter.translate(0, 1.16, 1.85);
  return { body, roof, counter };
}

function createCourts(group) {
  const lineGeoParts = [];
  const deckParts = [];
  const posts = [];

  for (const court of COURTS) {
    const theta = THREE.MathUtils.lerp(ARC_START, ARC_END, court.u);
    const offset = 12.5;
    const radius = beachEdgeRadius(theta) + offset;
    const cx = Math.cos(theta) * radius;
    const cz = Math.sin(theta) * radius;
    const y = promenadeYAt(theta, offset) + 0.06;

    const deckColor = court.sport === 'basketball' ? '#3f7f8f' : '#4f8f6f';
    const deck = new THREE.BoxGeometry(20, 0.08, 9.4);
    deck.rotateY(theta);
    deck.translate(cx, y, cz);
    deckParts.push(paintGeometry(deck, deckColor));

    const lineColor = '#f2f7fb';
    const line = (w, d, x, z) => {
      const g = new THREE.BoxGeometry(w, 0.05, d);
      g.translate(x, 0.06, z);
      lineGeoParts.push(paintGeometry(g, lineColor));
    };
    // Contorno da quadra
    line(20, 0.14, 0, 4.3);
    line(20, 0.14, 0, -4.3);
    line(0.14, 8.6, 9.9, 0);
    line(0.14, 8.6, -9.9, 0);
    line(0.14, 8.6, 0, 0);
    line(0.14, 8.6, 5.0, 0);
    line(0.14, 8.6, -5.0, 0);

    if (court.sport === 'basketball') {
      for (const side of [-1, 1]) {
        const post = new THREE.CylinderGeometry(0.12, 0.14, 3.4, 8);
        post.translate(side * 10.6, 1.7, 0);
        posts.push(paintGeometry(post, '#4c5766'));
        const board = new THREE.BoxGeometry(0.12, 1.05, 1.8);
        board.translate(side * 10.6, 3.2, 0);
        posts.push(paintGeometry(board, '#e8f1f8'));
        const hoop = new THREE.TorusGeometry(0.34, 0.05, 6, 14);
        hoop.rotateX(Math.PI / 2);
        hoop.translate(side * 10.0, 3.0, 0);
        posts.push(paintGeometry(hoop, '#ff9a3c'));
      }
    } else {
      for (const side of [-1, 1]) {
        const post = new THREE.CylinderGeometry(0.09, 0.11, 2.6, 6);
        post.translate(side * 9.4, 1.3, 0);
        posts.push(paintGeometry(post, '#d8e2ec'));
      }
      const net = new THREE.BoxGeometry(0.05, 0.9, 8.6);
      net.translate(0, 2.05, 0);
      posts.push(paintGeometry(net, '#cfe6f2'));
    }

  }

  const decks = mergeToMesh(
    deckParts,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }),
    'orla-court-decks',
  );
  decks.receiveShadow = true;

  const lines = mergeToMesh(lineGeoParts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 'orla-court-lines');
  lines.receiveShadow = true;

  const postMesh = mergeToMesh(posts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 }), 'orla-court-posts');
  postMesh.castShadow = true;

  group.add(decks, lines, postMesh);
}

export function createOrla(layout, textures, lighting) {
  const group = new THREE.Group();
  group.name = 'orla';
  const random = mulberry32(layout.config.seed + 909);

  // --- Calçadão -----------------------------------------------------------
  const deckGeo = arcBand(0, PROMENADE_WIDTH, promenadeYAt);
  scaleUV(deckGeo, 1 / TILE.boardwalk, 1 / TILE.boardwalk);
  const deck = new THREE.Mesh(
    deckGeo,
    new THREE.MeshStandardMaterial({ map: textures.boardwalk, roughness: 0.8, metalness: 0.1 }),
  );
  deck.name = 'orla-promenade';
  deck.receiveShadow = true;
  group.add(deck);

  // Ciclovia + faixa de caminhada
  const bikeMat = new THREE.MeshStandardMaterial({ color: '#2d3f4d', roughness: 0.9, metalness: 0.04 });
  const bike = new THREE.Mesh(arcBand(19.6, 23.0, (theta, r) => promenadeYAt(theta, r) + 0.035), bikeMat);
  bike.name = 'orla-bike-lane';
  bike.receiveShadow = true;
  group.add(bike);

  const bikeLines = [];
  for (let c = 0; c < 130; c += 1) {
    const t = c / 130;
    const theta = THREE.MathUtils.lerp(ARC_START, ARC_END, t);
    const point = sandPointAt(theta, 21.3);
    bikeLines.push(
      flatStrip(theta, 21.3, 1.8, 0.12, promenadeYAt(theta, 21.3) + 0.05),
    );
  }
  const dashMat = new THREE.MeshStandardMaterial({ color: '#e8fbff', emissive: PALETTE.cyan, emissiveIntensity: 0.5, roughness: 0.4 });
  if (lighting) lighting.registerEmissive(dashMat, 'neon');
  const dashes = mergeToMesh(bikeLines, dashMat, 'orla-bike-dashes');
  group.add(dashes);

  // Faixa de parque linear (gramado) entre a ciclovia e a areia
  const grassMat = new THREE.MeshStandardMaterial({ color: '#3d7a55', roughness: 0.96 });
  const grassSpans = [];
  for (let c = 0; c < 40; c += 1) {
    const u0 = 0.03 + c * 0.024;
    const u1 = u0 + 0.019;
    if (u0 > 0.97) break;
    if (courtSpanGuard(u0 + 0.01)) continue;
    // A boca de cada acesso à praia interrompe a faixa verde do parque.
    if (BEACH_ACCESSES.some((access) => Math.abs(u0 + 0.01 - access.u) < 0.018)) continue;
    const thetaA = THREE.MathUtils.lerp(ARC_START, ARC_END, u0);
    const thetaB = THREE.MathUtils.lerp(ARC_START, ARC_END, u1);
    grassSpans.push(arcSegment(thetaA, thetaB, 23.6, 25.6, promenadeYAt));
  }
  if (grassSpans.length > 0) {
    const grass = mergeToMesh(grassSpans, grassMat, 'orla-linear-park-grass');
    grass.receiveShadow = true;
    group.add(grass);
  }

  // --- Quadras esportivas -------------------------------------------------
  createCourts(group);

  // --- Coqueiros ----------------------------------------------------------
  const palm = createPalmGeometries();
  const palmMatrices = [];
  const palmColors = [];
  const dummy = new THREE.Object3D();
  const addPalm = (theta, offset, scale) => {
    const point = sandPointAt(theta, offset);
    dummy.position.set(point.x, promenadeYAt(theta, offset), point.z);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * (0.9 + random() * 0.22), scale);
    dummy.updateMatrix();
    palmMatrices.push(dummy.matrix.clone());
    palmColors.push(PALETTE.foliage[Math.floor(random() * PALETTE.foliage.length)]);
  };

  for (let c = 0; c < 58; c += 1) {
    const u = 0.02 + (c / 57) * 0.96;
    if (courtSpanGuard(u) && c % 3 !== 0) continue;
    const theta = THREE.MathUtils.lerp(ARC_START, ARC_END, u);
    addPalm(theta, 2.0 + random() * 1.2, 0.82 + random() * 0.3);
    if (c % 2 === 0) {
      const outerTheta = theta + 0.004;
      const outerOffset = 24.0 + random() * 1.4;
      // Coqueiros não podem fechar a passarela de acesso.
      if (!isOnAccess(outerTheta, outerOffset, 1.6)) {
        addPalm(outerTheta, outerOffset, 0.75 + random() * 0.25);
      }
    }
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#8b7355', roughness: 0.92 });
  const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78 });
  const trunks = createInstancedMesh(palm.trunk, trunkMat, palmMatrices, null, 'orla-palm-trunks');
  const crowns = createInstancedMesh(palm.crown, crownMat, palmMatrices, palmColors, 'orla-palm-crowns');
  trunks.castShadow = true;
  crowns.castShadow = true;
  group.add(trunks, crowns);

  // --- Guarda-sóis, cadeiras e quiosques na areia -------------------------
  const umbrella = createUmbrellaGeometries();
  const umbrellaMatrices = [];
  const umbrellaColors = [];
  const loungerMatrices = [];
  const loungerColors = [];
  const umbrellaPalette = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b', '#f2f4f8'];
  const beachSpots = [];

  let placedUmbrellas = 0;
  for (let attempt = 0; attempt < 320 && placedUmbrellas < 88; attempt += 1) {
    const u = 0.17 + random() * 0.66;
    const theta = THREE.MathUtils.lerp(ARC_START, ARC_END, u) + (random() - 0.5) * 0.012;
    const offset = 30 + random() * Math.max(12, DRY_BEACH_OFFSET - 44);
    if (offset > DRY_BEACH_OFFSET - 12) continue;
    // Nem guarda-sol nem espreguiçadeira em cima do caminho de acesso.
    if (isOnAccess(theta, offset, 3.4)) continue;
    const point = sandPointAt(theta, offset);
    // Nas pontas a praia afunda; só instala conjuntos em areia emersa.
    if (point.y < WATER_Y + 0.5) continue;
    placedUmbrellas += 1;

    dummy.position.set(point.x, point.y, point.z);
    dummy.rotation.set(0, -theta, 0);
    dummy.scale.setScalar(0.92 + random() * 0.3);
    dummy.updateMatrix();
    umbrellaMatrices.push(dummy.matrix.clone());
    umbrellaColors.push(umbrellaPalette[Math.floor(random() * umbrellaPalette.length)]);

    for (let k = 0; k < 2; k += 1) {
      const side = k === 0 ? -1 : 1;
      const loungerTheta = theta + side * 0.00075;
      const lp = sandPointAt(loungerTheta, offset + 2.3 + random() * 0.8);
      dummy.position.set(lp.x, lp.y, lp.z);
      dummy.rotation.set(0, -theta + (side * Math.PI) / 2, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      loungerMatrices.push(dummy.matrix.clone());
      loungerColors.push(random() > 0.5 ? '#f4f7fa' : '#7fd8e8');
    }

    beachSpots.push({ x: point.x, y: point.y, z: point.z, theta, offset });
  }

  const umbPoleMat = new THREE.MeshStandardMaterial({ color: '#e6edf4', roughness: 0.5, metalness: 0.3 });
  const umbCanopyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, side: THREE.DoubleSide });
  const loungerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 });

  group.add(
    createInstancedMesh(umbrella.pole, umbPoleMat, umbrellaMatrices, null, 'orla-umbrella-poles'),
    createInstancedMesh(umbrella.canopy, umbCanopyMat, umbrellaMatrices, umbrellaColors, 'orla-umbrella-canopies'),
    createInstancedMesh(umbrella.lounger, loungerMat, loungerMatrices, loungerColors, 'orla-loungers'),
  );

  // Quiosques de palha/madeira
  const kiosk = createKioskGeometries();
  const kioskMatrices = [];
  for (let attempt = 0; attempt < 80 && kioskMatrices.length < 9; attempt += 1) {
    const u = 0.19 + random() * 0.62;
    if (courtSpanGuard(u)) continue;
    const theta = THREE.MathUtils.lerp(ARC_START, ARC_END, u);
    const offset = 26.5 + random() * 3;
    if (isOnAccess(theta, offset, 3.2)) continue;
    const point = sandPointAt(theta, offset);
    if (point.y < WATER_Y + 0.45) continue;
    dummy.position.set(point.x, point.y, point.z);
    dummy.rotation.set(0, -theta, 0);
    dummy.scale.setScalar(0.95 + random() * 0.2);
    dummy.updateMatrix();
    kioskMatrices.push(dummy.matrix.clone());
  }
  if (kioskMatrices.length > 0) {
    const strawMat = new THREE.MeshStandardMaterial({ color: '#c2a06a', roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#8a6642', roughness: 0.88 });
    const kBody = createInstancedMesh(kiosk.body, woodMat, kioskMatrices, null, 'orla-kiosk-body');
    const kRoof = createInstancedMesh(kiosk.roof, strawMat, kioskMatrices, null, 'orla-kiosk-roof');
    const kCounter = createInstancedMesh(kiosk.counter, strawMat, kioskMatrices, null, 'orla-kiosk-counter');
    kBody.castShadow = true;
    kRoof.castShadow = true;
    group.add(kBody, kRoof, kCounter);
  }

  // --- Arrecifes / enrocamento de contenção -------------------------------
  const rockGeo = new THREE.IcosahedronGeometry(1, 0);
  const rockMatrices = [];
  const rockColors = [];
  const reefSpans = [
    [0.19, 0.26],
    [0.44, 0.51],
    [0.75, 0.82],
  ];
  for (const [u0, u1] of reefSpans) {
    const count = 46;
    for (let i = 0; i < count; i += 1) {
      const u = THREE.MathUtils.lerp(u0, u1, random());
      const theta = THREE.MathUtils.lerp(ARC_START, ARC_END, u);
      const offset = DRY_BEACH_OFFSET - 20 + random() * 24;
      // Arrecifes acompanham a costa, mas nunca invadem a trilha de acesso.
      if (isOnAccess(theta, offset, 2.4)) continue;
      const point = sandPointAt(theta, offset);
      const scale = 0.9 + random() * 2.4;
      dummy.position.set(point.x, point.y + scale * 0.24, point.z);
      dummy.rotation.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
      dummy.scale.set(scale * (0.8 + random() * 0.6), scale * (0.55 + random() * 0.5), scale * (0.8 + random() * 0.6));
      dummy.updateMatrix();
      rockMatrices.push(dummy.matrix.clone());
      rockColors.push(random() > 0.5 ? '#5f6a72' : '#6f7a80');
    }
  }
  const rockInst = createInstancedMesh(
    rockGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0.04, flatShading: true }),
    rockMatrices,
    rockColors,
    'orla-reef-rocks',
  );
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  group.add(rockInst);

  // Superfície oficial do calçadão para a população caminhar corretamente.
  layout.promenade = {
    width: PROMENADE_WIDTH,
    arcStart: ARC_START,
    arcEnd: ARC_END,
    yAt: promenadeYAt,
  };
  layout.beachSpots = beachSpots;

  const update = () => {};

  return { group, update, beachSpots, promenadeYAt };
}

// Pequena faixa reta tangente usada nas linhas da ciclovia.
function flatStrip(theta, offset, length, width, y) {
  const radius = beachEdgeRadius(theta) + offset;
  const cx = Math.cos(theta) * radius;
  const cz = Math.sin(theta) * radius;
  const geometry = new THREE.BoxGeometry(length, 0.03, width);
  geometry.rotateY(theta + Math.PI / 2);
  geometry.translate(cx, y, cz);
  return geometry;
}

// Trecho curto de anel (gramado) entre duas direções.
function arcSegment(thetaA, thetaB, r0, r1, yAt, segments = 6) {
  const cols = segments + 1;
  const positions = new Float32Array(cols * 2 * 3);
  const uvs = new Float32Array(cols * 2 * 2);

  for (let c = 0; c < cols; c += 1) {
    const theta = THREE.MathUtils.lerp(thetaA, thetaB, c / segments);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const edge = beachEdgeRadius(theta);
    for (let side = 0; side < 2; side += 1) {
      const offset = side === 0 ? r0 : r1;
      const idx = c * 2 + side;
      const radius = edge + offset;
      positions[idx * 3] = cos * radius;
      positions[idx * 3 + 1] = yAt(theta, offset) + 0.045;
      positions[idx * 3 + 2] = sin * radius;
      uvs[idx * 2] = theta * 20;
      uvs[idx * 2 + 1] = side;
    }
  }

  const indices = [];
  for (let c = 0; c < cols - 1; c += 1) {
    const a = c * 2;
    const b = (c + 1) * 2;
    const d = c * 2 + 1;
    const e = (c + 1) * 2 + 1;
    indices.push(a, b, d, b, e, d);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
