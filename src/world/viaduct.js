import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, mergeToMesh, paintGeometry } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Via elevada sobre a avenida central: tabuleiro com guarda-corpos, pilares no
// canteiro central, rampas suaves nas cabeceiras e tráfego próprio por cima.
// O fluxo de baixo continua livre, sem travessia de prédios.

const DECK_Y = 9.4;
const DECK_WIDTH = 13;
const SPAN_START = -150;
const SPAN_END = 128;
const RAMP = 44;

export function createViaduct(layout, lighting) {
  const random = mulberry32(layout.config.seed + 1501);
  const group = new THREE.Group();
  group.name = 'viaduct';

  const avenue = layout.streets.find((street) => street.axis === 'z' && street.kind === 'avenue');
  if (!avenue) return { group, update: () => {}, stats: { cars: 0 } };

  const x = avenue.offset;
  const concrete = [];
  const white = [];
  const asphalt = [];
  const glow = [];
  const add = (bucket, geometry, color) => bucket.push(paintGeometry(geometry, color));

  const deckLength = SPAN_END - SPAN_START;
  const cz = (SPAN_START + SPAN_END) / 2;

  // 1. Tabuleiro, laje inferior e viga de borda
  add(asphalt, boxAt(DECK_WIDTH, 0.55, deckLength, x, DECK_Y, cz), '#242a33');
  add(concrete, boxAt(DECK_WIDTH + 1.6, 0.7, deckLength, x, DECK_Y - 0.6, cz), '#d8d2c4');
  add(concrete, boxAt(DECK_WIDTH + 2.2, 0.32, deckLength, x, DECK_Y - 1.05, cz), '#c6bfae');

  // 2. Guarda-corpos com faixa refletiva
  for (const side of [-1, 1]) {
    const rz = side * (DECK_WIDTH / 2 - 0.2);
    for (let z = SPAN_START; z <= SPAN_END; z += 3) {
      add(white, boxAt(0.16, 1.2, 0.16, x + rz, DECK_Y + 1.1, z), '#f2eee2');
    }
    add(white, boxAt(0.22, 0.18, deckLength, x + rz, DECK_Y + 1.72, cz), '#f7f3e8');
    add(concrete, boxAt(0.5, 0.5, deckLength, x + rz, DECK_Y + 0.5, cz), '#e6e0d2');
  }

  // 3. Pilares no canteiro central, com travessa de apoio
  for (let z = SPAN_START + 16; z < SPAN_END - 10; z += 30) {
    add(concrete, boxAt(1.8, DECK_Y - 1.2, 1.8, x, (DECK_Y - 1.2) / 2, z), '#ded7c7');
    add(concrete, boxAt(1.1, 1.1, 1.1, x, 0.55, z), '#cfc7b5');
    add(concrete, boxAt(9, 0.85, 1.6, x, DECK_Y - 1.5, z), '#e3ddcd');
  }

  // 4. Rampas de acesso suaves nas duas cabeceiras
  for (const dir of [-1, 1]) {
    const angle = Math.atan2(DECK_Y - 0.5, RAMP);
    const startZ = dir < 0 ? SPAN_START : SPAN_END;
    const ramp = new THREE.BoxGeometry(DECK_WIDTH, 0.5, RAMP);
    ramp.rotateX(dir < 0 ? angle : -angle);
    ramp.translate(x, DECK_Y / 2 + 0.2, startZ + dir * (RAMP / 2) * Math.cos(angle));
    add(asphalt, ramp, '#252b34');
    // Mureta da rampa
    for (const side of [-1, 1]) {
      const wall = new THREE.BoxGeometry(0.32, 1.1, RAMP);
      wall.rotateX(dir < 0 ? angle : -angle);
      wall.translate(
        x + side * (DECK_WIDTH / 2 - 0.2),
        DECK_Y / 2 + 0.75,
        startZ + dir * (RAMP / 2) * Math.cos(angle),
      );
      add(concrete, wall, '#e6e0d2');
    }
  }

  // 5. Iluminação da via elevada
  for (let z = SPAN_START + 20; z < SPAN_END; z += 34) {
    for (const side of [-1, 1]) {
      add(white, boxAt(0.14, 3.6, 0.14, x + side * (DECK_WIDTH / 2 - 0.6), DECK_Y + 1.8, z), '#e8e4d6');
      add(glow, new THREE.SphereGeometry(0.18, 6, 5).translate(x + side * (DECK_WIDTH / 2 - 0.6), DECK_Y + 3.7, z), '#ffd9a0');
    }
  }

  const concreteMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.06 });
  const whiteMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 });
  const asphaltMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.08 });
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
  addMesh(glow, glowMat, 'viaduct-lights', false);

  // 6. Tráfego da via elevada
  const carGeo = mergeToMesh(
    [boxAt(1.7, 0.55, 3.7, 0, 0.4, 0), boxAt(1.35, 0.42, 1.9, 0, 0.82, -0.12)],
    null,
  ).geometry;
  const busGeo = mergeToMesh(
    [boxAt(2.3, 2.2, 8.4, 0, 1.5, 0), boxAt(2.36, 0.85, 7.2, 0, 2.05, -0.2)],
    null,
  ).geometry;

  const cars = [];
  const buses = [];
  for (let i = 0; i < 16; i += 1) {
    const record = {
      offset: i / 16 + random() * 0.02,
      dir: i % 2 === 0 ? 1 : -1,
      lane: i % 2 === 0 ? 2.9 : -2.9,
      speed: 0.05 + random() * 0.03,
      color: ['#e4ecf4', '#f2c14e', '#d9694f', '#2fb3b0', '#3e5266', '#f4efe6'][i % 6],
    };
    if (i % 5 === 0) buses.push(record);
    else cars.push(record);
  }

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
  let elapsed = 0;

  function place(mesh, list) {
    for (let i = 0; i < list.length; i += 1) {
      const car = list[i];
      const t = ((car.offset + elapsed * car.speed * car.dir) % 1 + 1) % 1;
      const z = car.dir > 0
        ? SPAN_START + t * deckLength
        : SPAN_END - t * deckLength;
      dummy.position.set(x + car.lane, DECK_Y + 0.7, z);
      dummy.rotation.set(0, car.dir > 0 ? 0 : Math.PI, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function update(delta) {
    elapsed += delta;
    place(carMesh, cars);
    place(busMesh, buses);
  }

  update(0);

  return {
    group,
    update,
    stats: { cars: cars.length + buses.length, deck: { x, from: SPAN_START, to: SPAN_END } },
  };
}
