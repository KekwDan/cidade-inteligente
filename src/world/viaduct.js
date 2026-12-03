import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, mergeToMesh, paintGeometry, profileSweep } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { findWalkwaySpecs } from './walkways.js';
import { createClosedPath } from '../lib/path.js';
import { ROAD_Y } from './roads.js';

// Elevado da Avenida Central. Tabuleiro, rampas, muretas e guarda-corpos são
// varridos sobre um único perfil de altura: a pista nasce no asfalto, sobe sem
// degrau, corre plana e desce de volta ao nível da avenida. Nada de caixas
// justapostas — não existe emenda, degrau ou buraco em nenhum ponto. Os veículos
// seguem exatamente esse mesmo perfil, com inclinação real nas rampas.

const DECK_Y = 11.4;
const DECK_WIDTH = 13;
const RAMP = 56;
const FLAT_START = -176;
const FLAT_END = 88;
const FOOT_START = FLAT_START - RAMP;
const FOOT_END = FLAT_END + RAMP;
const DECK_THICKNESS = 0.68;
const STEP = 2;

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const smooth = (t) => t * t * (3 - 2 * t);

function heightAt(z) {
  if (z <= FLAT_START) {
    const t = clamp01((z - FOOT_START) / (FLAT_START - FOOT_START));
    return 0.06 + (DECK_Y - 0.06) * smooth(t);
  }
  if (z >= FLAT_END) {
    const t = clamp01((z - FLAT_END) / (FOOT_END - FLAT_END));
    return DECK_Y - (DECK_Y - 0.06) * smooth(t);
  }
  return DECK_Y;
}

function createStations() {
  const stations = [];
  for (let z = FOOT_START; z <= FOOT_END + 0.001; z += STEP) {
    const s = Math.min(z, FOOT_END);
    stations.push({ s, y: heightAt(s) });
  }
  if (stations[stations.length - 1].s < FOOT_END) {
    stations.push({ s: FOOT_END, y: heightAt(FOOT_END) });
  }
  return stations;
}

export function createViaduct(layout, lighting) {
  const random = mulberry32(layout.config.seed + 1501);
  const group = new THREE.Group();
  group.name = 'viaduct';

  const avenue = layout.streets.find((street) => street.axis === 'z' && street.kind === 'avenue');
  if (!avenue) return { group, update: () => {}, stats: { cars: 0 } };

  const x = avenue.offset;
  const stations = createStations();

  const concrete = [];
  const white = [];
  const asphalt = [];
  const markings = [];
  const glow = [];

  // 1. Tabuleiro contínuo, do pé da rampa norte ao pé da rampa sul
  asphalt.push(
    profileSweep(stations, {
      axis: 'z',
      width: DECK_WIDTH,
      height: DECK_THICKNESS,
      yOffset: -DECK_THICKNESS,
      color: '#242a33',
    }),
  );

  // 2. Vigas de borda e viga central sob o tabuleiro
  for (const side of [-1, 1]) {
    concrete.push(
      profileSweep(stations, {
        axis: 'z',
        lateral: side * (DECK_WIDTH / 2 + 0.35),
        width: 0.7,
        height: 1.05,
        yOffset: -1.0,
        color: '#ded7c7',
      }),
    );
  }
  concrete.push(
    profileSweep(stations, {
      axis: 'z',
      width: 9.2,
      height: 0.8,
      yOffset: -1.48,
      color: '#d3ccbc',
    }),
  );

  // 3. Muretas, guarda-corpos e fita luminosa, acompanhando as rampas
  for (const side of [-1, 1]) {
    const lateral = side * (DECK_WIDTH / 2 - 0.05);
    white.push(
      profileSweep(stations, { axis: 'z', lateral, width: 0.4, height: 1.1, color: '#f1ece0' }),
    );
    white.push(
      profileSweep(stations, {
        axis: 'z',
        lateral,
        width: 0.64,
        height: 0.16,
        yOffset: 1.1,
        color: '#f8f4ea',
      }),
    );
    glow.push(
      profileSweep(stations, {
        axis: 'z',
        lateral: side * (DECK_WIDTH / 2 - 0.34),
        width: 0.09,
        height: 0.09,
        yOffset: 0.62,
        color: '#ffcf8d',
      }),
    );
  }

  // 4. Sinalização pintada sobre o próprio perfil (não flutua nas rampas)
  for (const side of [-1, 1]) {
    markings.push(
      profileSweep(stations, {
        axis: 'z',
        lateral: side * 0.2,
        width: 0.13,
        height: 0.03,
        yOffset: 0.012,
        color: '#f2c531',
      }),
    );
    markings.push(
      profileSweep(stations, {
        axis: 'z',
        lateral: side * (DECK_WIDTH / 2 - 1.15),
        width: 0.14,
        height: 0.03,
        yOffset: 0.012,
        color: '#e9e5d8',
      }),
    );
  }

  // 5. Pilares no canteiro central, com travessa sob a viga. Fora de
  // cruzamentos e de passarelas — nenhum pilar atravessa carro ou pedestre.
  const crossZ = (layout.intersections ?? [])
    .filter((node) => Math.abs(node.x - x) < 2)
    .map((node) => node.z);
  const walkwayZ = findWalkwaySpecs(layout)
    .filter((spec) => spec.axis === 'x' && spec.x1 < x + 8 && spec.x2 > x - 8)
    .map((spec) => spec.z);

  for (let z = FOOT_START + 8; z < FOOT_END - 6; z += 22) {
    if (crossZ.some((cz) => Math.abs(cz - z) < 15)) continue;
    if (walkwayZ.some((wz) => Math.abs(wz - z) < 5)) continue;

    const deck = heightAt(z);
    if (deck < 3.6) continue;

    const girderBottom = deck - 1.48;
    const columnHeight = girderBottom - 0.18;
    if (columnHeight < 1.2) continue;
    concrete.push(paintGeometry(boxAt(3.6, 0.2, 3.2, x, 0.1, z), '#6e7784'));
    concrete.push(paintGeometry(boxAt(3.0, 0.34, 2.8, x, 0.37, z), '#cfc7b5'));
    concrete.push(
      paintGeometry(boxAt(2.0, columnHeight, 2.0, x, 0.2 + columnHeight / 2, z), '#ddd6c6'),
    );
    concrete.push(paintGeometry(boxAt(9.6, 0.9, 2.3, x, girderBottom - 0.45, z), '#e6e0d2'));
  }

  // 6. Postes de iluminação apenas no trecho plano
  for (let z = FLAT_START + 14; z < FLAT_END - 10; z += 34) {
    for (const side of [-1, 1]) {
      const px = x + side * (DECK_WIDTH / 2 - 0.55);
      white.push(paintGeometry(boxAt(0.16, 3.4, 0.16, px, DECK_Y + 1.7, z), '#e8e4d6'));
      glow.push(
        paintGeometry(
          new THREE.SphereGeometry(0.2, 7, 5).translate(px, DECK_Y + 3.55, z),
          '#ffd9a0',
        ),
      );
    }
  }

  // A via elevada reserva seu próprio solo: árvores e postes ficam fora da
  // faixa das rampas e do tabuleiro.
  layout.landmarkExclusions = layout.landmarkExclusions ?? [];
  layout.landmarkExclusions.push({
    minX: x - DECK_WIDTH / 2 - 3,
    maxX: x + DECK_WIDTH / 2 + 3,
    minZ: FOOT_START - 2,
    maxZ: FOOT_END + 2,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.06,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0.2,
  });
  const asphaltMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.08,
  });
  const markingMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.68,
    metalness: 0.04,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#ffe6bd',
    emissive: '#ffb15a',
    emissiveIntensity: 1.2,
    vertexColors: true,
    roughness: 0.35,
  });
  if (lighting) lighting.registerEmissive(glowMat, 'lamp');

  const addMesh = (geometries, material, name, shadow = true) => {
    const mesh = mergeToMesh(geometries, material, name);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  addMesh(concrete, concreteMat, 'viaduct-concrete');
  addMesh(asphalt, asphaltMat, 'viaduct-deck', false);
  addMesh(white, whiteMat, 'viaduct-rails');
  addMesh(markings, markingMat, 'viaduct-markings', false);
  addMesh(glow, glowMat, 'viaduct-lights', false);

  // 7. Tráfego próprio, preso ao perfil (sem flutuar e sem cortar a rampa)
  const carGeo = mergeToMesh(
    [boxAt(1.7, 0.55, 3.7, 0, 0.36, 0), boxAt(1.35, 0.42, 1.9, 0, 0.79, -0.12)],
    null,
  ).geometry;
  const busGeo = mergeToMesh(
    [boxAt(2.3, 2.5, 9.6, 0, 1.33, 0), boxAt(2.36, 0.9, 8.4, 0, 2.21, -0.2)],
    null,
  ).geometry;

  // --- Circuitos fechados: tabuleiro + avenida térrea ---------------------
  // O carro desce a rampa, continua na avenida, faz o retorno em U e volta a
  // subir. O fim da pista elevada deixou de ser o fim da rota: nada é
  // teleportado, escondido ou reiniciado no meio do caminho.
  const LANE_A = 2.2;
  const LANE_B = 4.4;
  const DECK_LANE = 2.9;
  const TURN_SOUTH_A = FOOT_END + 2.5;
  const TURN_SOUTH_B = FOOT_END + 3.5;
  const TURN_NORTH_A = FOOT_START - 22;
  const TURN_NORTH_B = FOOT_START - 20;

  function deckRun(points, fromZ, toZ, laneX) {
    const step = toZ > fromZ ? 2 : -2;
    for (let z = fromZ; step > 0 ? z <= toZ : z >= toZ; z += step) {
      points.push({ x: x + laneX, y: heightAt(z), z });
    }
  }

  const pointsA = [];
  deckRun(pointsA, FOOT_START, FOOT_END, DECK_LANE);
  for (let k = 1; k <= 8; k += 1) {
    const t = k / 8;
    pointsA.push({
      x: x + DECK_LANE + (LANE_A - DECK_LANE) * t,
      y: ROAD_Y,
      z: FOOT_END + (TURN_SOUTH_A - FOOT_END) * t,
    });
  }
  for (let k = 1; k <= 16; k += 1) {
    const phi = (k / 16) * Math.PI;
    pointsA.push({ x: x + LANE_A * Math.cos(phi), y: ROAD_Y, z: TURN_SOUTH_A + LANE_A * Math.sin(phi) });
  }
  for (let z = TURN_SOUTH_A; z > TURN_NORTH_A; z -= 2) {
    pointsA.push({ x: x - LANE_A, y: ROAD_Y, z });
  }
  for (let k = 1; k <= 16; k += 1) {
    const phi = (k / 16) * Math.PI;
    pointsA.push({ x: x - LANE_A * Math.cos(phi), y: ROAD_Y, z: TURN_NORTH_A - LANE_A * Math.sin(phi) });
  }
  for (let z = TURN_NORTH_A; z < FOOT_START - 1; z += 2) {
    pointsA.push({ x: x + LANE_A, y: ROAD_Y, z });
  }

  const pointsB = [];
  deckRun(pointsB, FOOT_END, FOOT_START, -DECK_LANE);
  for (let k = 1; k <= 8; k += 1) {
    const t = k / 8;
    pointsB.push({
      x: x - DECK_LANE + (-LANE_B + DECK_LANE) * t,
      y: ROAD_Y,
      z: FOOT_END - 3.5 * t,
    });
  }
  for (let z = FOOT_END - 3.5; z > TURN_NORTH_B; z -= 2) {
    pointsB.push({ x: x - LANE_B, y: ROAD_Y, z });
  }
  for (let k = 1; k <= 16; k += 1) {
    const phi = (k / 16) * Math.PI;
    pointsB.push({ x: x - LANE_B * Math.cos(phi), y: ROAD_Y, z: TURN_NORTH_B - LANE_B * Math.sin(phi) });
  }
  for (let z = TURN_NORTH_B; z < TURN_SOUTH_B; z += 2) {
    pointsB.push({ x: x + LANE_B, y: ROAD_Y, z });
  }
  for (let k = 1; k <= 16; k += 1) {
    const phi = (k / 16) * Math.PI;
    pointsB.push({ x: x + LANE_B * Math.cos(phi), y: ROAD_Y, z: TURN_SOUTH_B + LANE_B * Math.sin(phi) });
  }
  for (let z = TURN_SOUTH_B; z > FOOT_END + 0.5; z -= 1) {
    pointsB.push({ x: x - LANE_B, y: ROAD_Y, z });
  }
  for (let k = 1; k <= 8; k += 1) {
    const t = k / 8;
    pointsB.push({
      x: x - LANE_B + (LANE_B - DECK_LANE) * t,
      y: ROAD_Y,
      z: FOOT_END + 0.5 - 0.5 * t,
    });
  }

  const circuits = [
    { path: createClosedPath(pointsA), cars: [], buses: [] },
    { path: createClosedPath(pointsB), cars: [], buses: [] },
  ];
  for (const circuit of circuits) {
    for (let i = 0; i < 13; i += 1) {
      const record = {
        progress: (i / 13) * circuit.path.length,
        color: ['#e4ecf4', '#f2c14e', '#d9694f', '#2fb3b0', '#3e5266', '#f4efe6'][i % 6],
        slot: 0,
      };
      if (i % 5 === 4) circuit.buses.push(record);
      else circuit.cars.push(record);
    }
  }

  const cars = circuits.flatMap((circuit) => circuit.cars);
  const buses = circuits.flatMap((circuit) => circuit.buses);
  cars.forEach((car, index) => {
    car.slot = index;
  });
  buses.forEach((bus, index) => {
    bus.slot = index;
  });

  const carMesh = createInstancedMesh(
    carGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.6 }),
    cars.map(() => new THREE.Matrix4()),
    cars.map((car) => car.color),
    'viaduct-cars',
  );
  const busMesh = createInstancedMesh(
    busGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.3 }),
    buses.map(() => new THREE.Matrix4()),
    buses.map((_, i) => (i % 2 === 0 ? '#c8322e' : '#2c62a8')),
    'viaduct-buses',
  );
  carMesh.castShadow = true;
  busMesh.castShadow = true;
  group.add(carMesh, busMesh);

  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const SPEED = 11.5;

  function placeCircuit(mesh, circuit, records, delta) {
    for (const record of records) {
      record.progress = (record.progress + SPEED * delta) % circuit.path.length;
      circuit.path.at(record.progress, pose);
      dummy.position.set(pose.x, pose.y - 0.085, pose.z);
      dummy.rotation.set(pose.pitch, pose.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(record.slot, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function update(delta) {
    for (const circuit of circuits) {
      placeCircuit(carMesh, circuit, circuit.cars, delta);
      placeCircuit(busMesh, circuit, circuit.buses, delta);
    }
  }

  update(0);

  return {
    group,
    update,
    stats: {
      cars: cars.length + buses.length,
      deck: { x, from: FOOT_START, to: FOOT_END, height: DECK_Y },
    },
  };
}
