import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { flatRect, mergeToMesh, paintGeometry, scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';
import { ROAD_Y } from './roads.js';

// Contorno viário do aeroporto: quatro vias de mão dupla fechando um anel em
// volta do pátio (x 272..392 / z -132..132), por fora da cerca e sem tocar a
// pista, o terminal ou o canal. O anel liga-se à cidade em dois pontos: pela
// Avenida do Aeroporto (z = -80), que termina nele em vez de morrer no portão,
// e por uma ligação nova com a rua da ponte (x = 360), que sobe da margem
// leste até a perna sul — nenhum trecho do anel fica sem saída.

export const AIRPORT_RING = {
  minX: 272,
  maxX: 392,
  minZ: -132,
  maxZ: 132,
  width: 9,
};

const HALF = AIRPORT_RING.width / 2;
const EDGE_INSET = 0.55;

export function createAirportBypass(layout, textures, lighting) {
  const group = new THREE.Group();
  group.name = 'airport-bypass';

  const { minX, maxX, minZ, maxZ } = AIRPORT_RING;
  const west = minX - HALF;
  const east = maxX + HALF;
  const north = minZ - HALF;
  const south = maxZ + HALF;
  const legX0 = minX + HALF;
  const legX1 = maxX - HALF;
  const legZ0 = minZ + HALF;
  const legZ1 = maxZ - HALF;

  // O acesso do aeroporto corta a perna oeste em z = -80: asfalto, meio-fio e
  // sinalização abrem exatamente a largura da via de acesso (14 m).
  const junction = { minZ: -87, maxZ: -73 };

  layout.airportRing = { ...AIRPORT_RING };

  const asphalt = [];
  const addAsphalt = (w, d, x, z) => {
    const geometry = flatRect(w, d, x, z, ROAD_Y);
    scaleUV(geometry, w / TILE.asphalt, d / TILE.asphalt);
    asphalt.push(geometry);
  };

  // Pernas norte/sul cobrem as esquinas; leste/oeste entram entre elas, sem
  // sobreposição de asfalto (evita z-fighting no cruzamento).
  addAsphalt(east - west, AIRPORT_RING.width, (west + east) / 2, north + HALF);
  addAsphalt(east - west, AIRPORT_RING.width, (west + east) / 2, south - HALF);
  addAsphalt(AIRPORT_RING.width, legZ1 - legZ0, east - HALF, (legZ0 + legZ1) / 2);

  const westRuns = [
    { from: legZ0, to: junction.minZ },
    { from: junction.maxZ, to: legZ1 },
  ];
  for (const run of westRuns) {
    addAsphalt(AIRPORT_RING.width, run.to - run.from, west + HALF, (run.from + run.to) / 2);
  }

  // Ligação com a margem leste: a rua da ponte (x = 360) sobe até a perna sul
  // do anel, fechando o segundo acesso do aeroporto à cidade.
  const link = { x: 360, width: 14, from: south - HALF, to: 160 };
  link.length = link.to - link.from;
  link.center = (link.from + link.to) / 2;
  addAsphalt(link.width, link.length, link.x, link.center);

  const asphaltMesh = mergeToMesh(
    asphalt,
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      roughness: 0.88,
      metalness: 0.08,
    }),
    'airport-bypass-asphalt',
  );
  asphaltMesh.receiveShadow = true;
  group.add(asphaltMesh);

  // --- Meio-fio e calçada --------------------------------------------------
  const trim = [];
  const Curb = (w, d, x, z) =>
    paintGeometry(new THREE.BoxGeometry(w, 0.2, d).translate(x, 0.1, z), PALETTE.curb);
  const Walk = (w, d, x, z) =>
    paintGeometry(new THREE.BoxGeometry(w, 0.18, d).translate(x, 0.09, z), PALETTE.sidewalk);

  const curbW = 0.32;
  const walkW = 2.2;

  // Pernas norte/sul: borda externa e interna, entre as esquinas. A borda
  // externa sul abre na largura da ligação com a margem leste, para a rua não
  // nascer atrás de um meio-fio.
  trim.push(Curb(legX1 - legX0, curbW, (legX0 + legX1) / 2, north - curbW / 2));
  trim.push(Walk(legX1 - legX0, walkW, (legX0 + legX1) / 2, north - curbW - walkW / 2));

  const southRuns = [
    { from: legX0, to: link.x - link.width / 2 },
    { from: link.x + link.width / 2, to: legX1 },
  ];
  for (const run of southRuns) {
    const span = run.to - run.from;
    if (span < 0.5) continue;
    const center = (run.from + run.to) / 2;
    trim.push(Curb(span, curbW, center, south + curbW / 2));
    trim.push(Walk(span, walkW, center, south + curbW + walkW / 2));
  }
  // Bordas internas (voltadas para o pátio) do par norte/sul.
  trim.push(Curb(legX1 - legX0, curbW, (legX0 + legX1) / 2, legZ0 + curbW / 2));
  trim.push(Walk(legX1 - legX0, walkW, (legX0 + legX1) / 2, legZ0 + curbW + walkW / 2));
  trim.push(Curb(legX1 - legX0, curbW, (legX0 + legX1) / 2, legZ1 - curbW / 2));
  trim.push(Walk(legX1 - legX0, walkW, (legX0 + legX1) / 2, legZ1 - curbW - walkW / 2));

  // Perna leste.
  trim.push(Curb(curbW, legZ1 - legZ0, east + curbW / 2, (legZ0 + legZ1) / 2));
  trim.push(Walk(walkW, legZ1 - legZ0, east + curbW + walkW / 2, (legZ0 + legZ1) / 2));
  trim.push(Curb(curbW, legZ1 - legZ0, legX1 - curbW / 2, (legZ0 + legZ1) / 2));
  trim.push(Walk(walkW, legZ1 - legZ0, legX1 - curbW - walkW / 2, (legZ0 + legZ1) / 2));

  // Perna oeste, aberta no acesso do aeroporto.
  for (const run of westRuns) {
    const depth = run.to - run.from;
    const center = (run.from + run.to) / 2;
    trim.push(Curb(curbW, depth, west - curbW / 2, center));
    trim.push(Walk(walkW, depth, west - curbW - walkW / 2, center));
    trim.push(Curb(curbW, depth, legX0 + curbW / 2, center));
    trim.push(Walk(walkW, depth, legX0 + curbW + walkW / 2, center));
  }

  // Meio-fio e calçada da ligação com a margem leste.
  for (const side of [-1, 1]) {
    trim.push(Curb(curbW, link.length, link.x + side * (link.width / 2 + curbW / 2), link.center));
    trim.push(Walk(walkW, link.length, link.x + side * (link.width / 2 + curbW + walkW / 2), link.center));
  }

  const trimMesh = mergeToMesh(
    trim,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.06 }),
    'airport-bypass-trim',
  );
  trimMesh.receiveShadow = true;
  trimMesh.castShadow = true;
  group.add(trimMesh);

  // --- Sinalização ---------------------------------------------------------
  const MARK_Y = 0.048;
  const white = [];
  const dashed = [];
  const edgeOffset = HALF - EDGE_INSET;

  const horizontalEdges = (zCenter) => {
    for (const side of [-1, 1]) {
      white.push(flatRect(legX1 - legX0, 0.13, (legX0 + legX1) / 2, zCenter + side * edgeOffset, MARK_Y));
    }
    for (let x = legX0 + 2; x < legX1 - 2; x += 6) {
      dashed.push(flatRect(3, 0.13, x + 1.5, zCenter, MARK_Y));
    }
  };
  horizontalEdges(north);
  horizontalEdges(south);

  const verticalEdges = (xCenter, run) => {
    for (const side of [-1, 1]) {
      white.push(flatRect(0.13, run.to - run.from, xCenter + side * edgeOffset, (run.from + run.to) / 2, MARK_Y));
    }
    for (let z = run.from + 2; z < run.to - 2; z += 6) {
      dashed.push(flatRect(0.13, 3, xCenter, z + 1.5, MARK_Y));
    }
  };
  verticalEdges(east, { from: legZ0, to: legZ1 });
  for (const run of westRuns) verticalEdges(west, run);

  // Eixos da ligação com a margem leste.
  for (const side of [-1, 1]) {
    white.push(
      flatRect(0.13, link.length, link.x + side * (link.width / 2 - EDGE_INSET), link.center, MARK_Y),
    );
  }
  for (let z = link.from + 2; z < link.to - 2; z += 6) {
    dashed.push(flatRect(0.13, 3, link.x, z + 1.5, MARK_Y));
  }

  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f2efe2', roughness: 0.7, metalness: 0.04 });
  const dashedMat = new THREE.MeshStandardMaterial({ color: '#f2c531', roughness: 0.62, metalness: 0.05 });
  const whiteMesh = mergeToMesh(white, whiteMat, 'airport-bypass-edges');
  const dashedMesh = mergeToMesh(dashed, dashedMat, 'airport-bypass-center');
  whiteMesh.receiveShadow = true;
  dashedMesh.receiveShadow = true;
  group.add(whiteMesh, dashedMesh);

  // Balizas discretas nas quatro esquinas do anel.
  const beaconMat = new THREE.MeshStandardMaterial({
    color: '#c8fbff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });
  if (lighting) lighting.registerEmissive(beaconMat, 'neon');
  const beacons = [];
  for (const x of [west + 0.7, east - 0.7]) {
    for (const z of [north + 0.7, south - 0.7]) {
      beacons.push(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8).translate(x, 0.25, z));
    }
  }
  group.add(mergeToMesh(beacons, beaconMat, 'airport-bypass-beacons'));

  // Árvores e mobiliário não entram no anel.
  layout.landmarkExclusions = layout.landmarkExclusions ?? [];
  layout.landmarkExclusions.push({ minX: west - 6, maxX: east + 6, minZ: north - 6, maxZ: south + 6 });
  layout.landmarkExclusions.push({
    minX: link.x - link.width / 2 - 4,
    maxX: link.x + link.width / 2 + 4,
    minZ: link.from - 2,
    maxZ: link.to + 2,
  });

  return {
    group,
    stats: {
      ring: AIRPORT_RING,
      length: 2 * (maxX - minX) + 2 * (maxZ - minZ),
    },
  };
}
