import * as THREE from 'three';
import { ISLAND, PALETTE } from '../config.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';
import { beachHeightAt } from './coast.js';

const BOARDWALK_EDGE = () => ISLAND.landRadius + ISLAND.boardwalkWidth;

// Doca: medidas em metros. O parque fica sobre a plataforma da ponta.
const PIER = {
  width: 12,
  deckY: 1.05,
  steps: 4,
  stepDepth: 0.62,
  deckLength: 120,
  platformWidth: 46,
  platformDepth: 42,
};

// Bancada na areia: posição, giro (frente para o mar) e altura do piso.
function beachFrame(angle, offset) {
  const radius = BOARDWALK_EDGE() + offset;
  return {
    x: Math.cos(angle) * radius,
    z: Math.sin(angle) * radius,
    rotation: Math.PI / 2 - angle,
    ground: beachHeightAt(offset),
  };
}

function place(group, frame) {
  group.position.set(frame.x, frame.ground, frame.z);
  group.rotation.y = frame.rotation;
  return group;
}

function box(width, height, depth, x = 0, y = 0, z = 0) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.translate(x, y, z);
  return geometry;
}

function paint(geometry, hex) {
  const color = new THREE.Color(hex);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function mergeInto(geometries, material, name) {
  const merged = mergeGeometries(geometries);
  geometries.forEach((geometry) => geometry.dispose());
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function woodMesh(geometries, name) {
  return mergeInto(
    geometries,
    new THREE.MeshStandardMaterial({ color: PALETTE.wood, roughness: 0.85 }),
    name,
  );
}

function metalMesh(geometries, color, name, options = {}) {
  return mergeInto(
    geometries,
    new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.55, ...options }),
    name,
  );
}

// --- Parque de diversões (construído na origem, para ir sobre a doca) --------

function createFerrisWheel() {
  const group = new THREE.Group();
  group.name = 'ferris-wheel';

  const radius = 11;
  const hubY = 13;
  const metal = [];

  // Torres de sustentação
  for (const side of [-1, 1]) {
    metal.push(box(0.55, hubY, 0.55, side * 5.6, hubY / 2, 0));
    metal.push(box(1.7, 0.4, 1.7, side * 5.6, 0.2, 0));
  }
  metal.push(box(11.2, 0.5, 0.5, 0, hubY, 0));

  // Aros duplos
  for (const side of [-1, 1]) {
    const rim = new THREE.TorusGeometry(radius, 0.22, 8, 40);
    rim.translate(0, hubY, side * 0.9);
    metal.push(rim);
  }

  // Raios
  const spokes = 10;
  for (let i = 0; i < spokes; i += 1) {
    const spoke = new THREE.BoxGeometry(0.14, radius * 2 - 1, 0.14);
    spoke.rotateZ((i * Math.PI) / spokes);
    spoke.translate(0, hubY, 0);
    metal.push(spoke);
  }

  // Eixo
  const hub = new THREE.CylinderGeometry(0.55, 0.55, 2.6, 12);
  hub.rotateX(Math.PI / 2);
  hub.translate(0, hubY, 0);
  metal.push(hub);

  group.add(metalMesh(metal, '#d9d4cb', 'ferris-frame'));

  // A roda fica de perfil para o mar: girada 90° em relação ao eixo da doca.
  group.rotation.y = Math.PI / 2;

  // Cadeirinhas
  const gondolas = [];
  const colors = PALETTE.canopy;
  for (let i = 0; i < spokes; i += 1) {
    const angle = (i * Math.PI * 2) / spokes;
    const x = Math.cos(angle) * radius;
    const y = hubY + Math.sin(angle) * radius - 0.9;
    gondolas.push(paint(box(1.5, 1.1, 1.4, x, y, 0), colors[i % colors.length]));
  }

  const cabinMesh = mergeInto(
    gondolas,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
    'ferris-cabins',
  );
  group.add(cabinMesh);

  return group;
}

function createCarousel(textures) {
  const group = new THREE.Group();
  group.name = 'carousel';

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 5.2, 0.5, 32),
    new THREE.MeshStandardMaterial({ color: '#ded6c6', roughness: 0.9 }),
  );
  base.position.y = 0.25;
  base.receiveShadow = true;
  group.add(base);

  const poles = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI * 2) / 8;
    poles.push(
      new THREE.CylinderGeometry(0.1, 0.1, 3.6, 8).translate(
        Math.cos(angle) * 4,
        2.3,
        Math.sin(angle) * 4,
      ),
    );
  }
  poles.push(new THREE.CylinderGeometry(0.24, 0.24, 4.4, 10).translate(0, 2.7, 0));
  group.add(metalMesh(poles, '#c9b98f', 'carousel-poles'));

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(5.8, 2.6, 24),
    new THREE.MeshStandardMaterial({ map: textures.circus, roughness: 0.9, side: THREE.DoubleSide }),
  );
  roof.position.y = 5.2;
  roof.castShadow = true;
  roof.name = 'carousel-roof';
  group.add(roof);

  return group;
}

function buildAmusement(textures) {
  const group = new THREE.Group();
  group.name = 'amusement-park';

  // Calçamento onde os brinquedos ficam apoiados
  const pavement = [];
  for (const spot of [
    { x: -9, z: 0, r: 14 },
    { x: 13, z: 5, r: 7 },
  ]) {
    const disc = new THREE.CircleGeometry(spot.r, 40);
    disc.rotateX(-Math.PI / 2);
    disc.translate(spot.x, 0.03, spot.z);
    pavement.push(disc);
  }
  const floor = mergeInto(
    pavement,
    new THREE.MeshStandardMaterial({ color: '#b3a894', roughness: 1 }),
    'amusement-floor',
  );
  group.add(floor);

  const wheel = createFerrisWheel();
  wheel.position.set(-9, 0.05, 0);
  group.add(wheel);

  const carousel = createCarousel(textures);
  carousel.position.set(13, 0.05, 5);
  group.add(carousel);

  return group;
}

// --- Doca --------------------------------------------------------------------

function createPier(textures) {
  const group = new THREE.Group();
  group.name = 'pier';

  const { width, deckY, steps, stepDepth, deckLength, platformWidth, platformDepth } = PIER;
  const deckStart = steps * stepDepth;
  const platformZ = deckStart + deckLength;
  const centerZ = platformZ + platformDepth / 2;
  const halfWidth = platformWidth / 2;

  const plankMaterial = new THREE.MeshStandardMaterial({
    map: textures.boardwalk,
    roughness: 0.88,
  });

  // Piso de tábuas
  const top = new THREE.PlaneGeometry(width, deckLength);
  top.rotateX(-Math.PI / 2);
  top.translate(0, deckY, deckStart + deckLength / 2);
  scaleUV(top, width / TILE.boardwalk, deckLength / TILE.boardwalk);
  const deckTop = new THREE.Mesh(top, plankMaterial);
  deckTop.name = 'pier-deck';
  deckTop.receiveShadow = true;
  group.add(deckTop);

  // Plataforma da ponta
  const endTop = new THREE.PlaneGeometry(platformWidth, platformDepth);
  endTop.rotateX(-Math.PI / 2);
  endTop.translate(0, deckY, centerZ);
  scaleUV(endTop, platformWidth / TILE.boardwalk, platformDepth / TILE.boardwalk);
  const endDeck = new THREE.Mesh(endTop, plankMaterial);
  endDeck.name = 'pier-platform';
  endDeck.receiveShadow = true;
  group.add(endDeck);

  const structure = [];

  // Escada de acesso a partir do calçadão
  for (let i = 0; i < steps; i += 1) {
    const height = ISLAND.deckHeight + ((deckY - ISLAND.deckHeight) * (i + 1)) / steps;
    structure.push(box(6, height, stepDepth, 0, height / 2, stepDepth * (i + 0.5)));
  }

  // Vigas laterais do passadiço
  for (const side of [-1, 1]) {
    structure.push(box(0.34, 0.34, deckLength, side * (width / 2 - 0.2), deckY - 0.25, deckStart + deckLength / 2));
  }

  // Estacas do passadiço
  for (let z = deckStart + 2; z < deckStart + deckLength; z += 7) {
    for (const side of [-1, 1]) {
      structure.push(box(0.4, deckY + 1.3, 0.4, side * (width / 2 - 0.4), (deckY - 1.3) / 2, z));
    }
  }

  // Estacas da plataforma
  for (const x of [-18, -6, 6, 18]) {
    for (const z of [platformZ + 5, centerZ, platformZ + platformDepth - 5]) {
      structure.push(box(0.55, deckY + 1.6, 0.55, x, (deckY - 1.6) / 2, z));
    }
  }

  // Guarda-corpo do passadiço
  for (const side of [-1, 1]) {
    structure.push(box(0.09, 0.09, deckLength, side * (width / 2 - 0.15), deckY + 1.02, deckStart + deckLength / 2));
    for (let z = deckStart + 1; z <= deckStart + deckLength; z += 6.4) {
      structure.push(box(0.12, 1.05, 0.12, side * (width / 2 - 0.15), deckY + 0.5, z));
    }
  }

  // Guarda-corpo da plataforma: lados, borda do mar e entrada
  const railY = deckY + 1.02;
  for (const side of [-1, 1]) {
    const x = side * (halfWidth - 0.15);
    structure.push(box(0.09, 0.09, platformDepth, x, railY, centerZ));
    for (let z = platformZ + 1; z < platformZ + platformDepth; z += 5) {
      structure.push(box(0.12, 1.05, 0.12, x, deckY + 0.5, z));
    }
  }

  structure.push(box(platformWidth, 0.09, 0.09, 0, railY, platformZ + platformDepth - 0.15));
  for (let x = -halfWidth + 1; x < halfWidth; x += 5) {
    structure.push(box(0.12, 1.05, 0.12, x, deckY + 0.5, platformZ + platformDepth - 0.15));
  }

  const entryLength = halfWidth - width / 2;
  for (const side of [-1, 1]) {
    const start = side * (width / 2);
    const center = side * (width / 2 + entryLength / 2);
    structure.push(box(entryLength, 0.09, 0.09, center, railY, platformZ + 0.15));
    structure.push(box(0.12, 1.05, 0.12, start + side * 0.2, deckY + 0.5, platformZ + 0.15));
    structure.push(box(0.12, 1.05, 0.12, side * (halfWidth - 1), deckY + 0.5, platformZ + 0.15));
  }

  group.add(woodMesh(structure, 'pier-structure'));

  // Parque de diversões montado sobre a plataforma
  const park = buildAmusement(textures);
  park.position.set(0, deckY + 0.02, centerZ);
  group.add(park);

  return group;
}

// --- Área de musculação -------------------------------------------------------

function createGym(frame) {
  const group = new THREE.Group();
  group.name = 'beach-gym';

  const floor = new THREE.PlaneGeometry(17, 11);
  floor.rotateX(-Math.PI / 2);
  floor.translate(0, 0.03, 0);
  const mat = new THREE.Mesh(
    floor,
    new THREE.MeshStandardMaterial({ color: '#454b4e', roughness: 1 }),
  );
  mat.name = 'gym-floor';
  mat.receiveShadow = true;
  group.add(mat);

  const structure = [];
  const bars = [];

  // Barra fixa
  for (const side of [-1, 1]) {
    structure.push(box(0.12, 2.4, 0.12, -5.5, 1.2, side * 2.4));
  }
  bars.push(box(0.09, 0.09, 4.9, -5.5, 2.36, 0));

  // Barras paralelas
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      structure.push(box(0.1, 1.15, 0.1, sx * 0.65, 0.58, sz * 2));
    }
    bars.push(box(0.08, 0.08, 4.1, sx * 0.65, 1.15, 0));
  }

  // Banco de supino com suporte
  structure.push(box(2.3, 0.28, 0.65, 4.6, 0.5, 0));
  for (const side of [-1, 1]) {
    structure.push(box(0.18, 0.5, 0.5, 3.7, 0.25, side * 0.55));
    structure.push(box(0.16, 2.1, 0.16, 5.6, 1.05, side * 0.65));
  }
  bars.push(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8).rotateZ(Math.PI / 2).translate(5.6, 2.1, 0));

  // Pesos no chão
  for (let i = 0; i < 3; i += 1) {
    bars.push(
      new THREE.CylinderGeometry(0.28, 0.28, 0.2, 10)
        .rotateZ(Math.PI / 2)
        .translate(7.2, 0.2, -1.6 + i * 1.4),
    );
  }

  group.add(metalMesh(structure, '#40484d', 'gym-frame'));
  group.add(metalMesh(bars, PALETTE.centerLine, 'gym-bars'));

  return place(group, frame);
}

// --- Montagem -----------------------------------------------------------------

export function createSeaside(textures) {
  const group = new THREE.Group();
  group.name = 'seaside';

  const south = Math.PI / 2;

  // A doca é construída em cotas absolutas (a partir do nível do calçadão),
  // então o grupo fica na cota zero e só gira/translada no plano.
  const pier = createPier(textures);
  const pierFrame = beachFrame(south, 0);
  pier.position.set(pierFrame.x, 0, pierFrame.z);
  pier.rotation.y = pierFrame.rotation;
  group.add(pier);

  group.add(createGym(beachFrame(south - 0.2, 10)));

  return group;
}
