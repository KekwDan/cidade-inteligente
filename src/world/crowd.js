import * as THREE from 'three';
import { boxAt, createInstancedMesh, mergeToMesh } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { DRY_BEACH_OFFSET, WATER_Y, sandHeightAt, sandPointAt } from './beach.js';

// População dinâmica da cidade. Tudo é desenhado com InstancedMesh (corpo,
// cabeça e pets) para manter o FPS alto mesmo com quase mil personagens.

const TOTAL_PEOPLE = 1700;
const PET_RATIO = 0.06;
const CHILD_SCALE = 0.65;

const SKIN_TONES = ['#f1c9a5', '#e0ac7e', '#c68863', '#a96b47', '#7d4f34', '#5a3826'];
const WARDROBE = {
  sun: ['#ff6b8a', '#ffd166', '#06d6a0', '#4cc9f0', '#f95738', '#f2f4f8', '#b5179e', '#ff9f1c'],
  urban: ['#2b2d42', '#457b9d', '#e9c46a', '#e76f51', '#f1faee', '#6d6875', '#264653', '#3d5a80'],
  park: ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b', '#8e6bff', '#f2f4f8'],
  residential: ['#8d99ae', '#edf2f4', '#a8dadc', '#e9c46a', '#cdb4db', '#bde0fe'],
};
const FUR_TONES = ['#8d5524', '#c68642', '#e0ac69', '#f1c27d', '#3b2f2f', '#6b4f3a', '#d9d9d9'];

const pick = (random, list) => list[Math.floor(random() * list.length)];
const lerp = THREE.MathUtils.lerp;

function thetaToU(theta, prom) {
  return (theta - prom.arcStart) / (prom.arcEnd - prom.arcStart);
}

function characterGeometries() {
  const clothes = mergeToMesh(
    [
      boxAt(0.37, 0.54, 0.23, 0, 1.03, 0),
      boxAt(0.1, 0.46, 0.13, 0.235, 1.02, 0),
      boxAt(0.1, 0.46, 0.13, -0.235, 1.02, 0),
      boxAt(0.13, 0.56, 0.16, 0.09, 0.28, 0),
      boxAt(0.13, 0.56, 0.16, -0.09, 0.28, 0),
      boxAt(0.14, 0.08, 0.24, 0.09, 0.04, 0.03),
      boxAt(0.14, 0.08, 0.24, -0.09, 0.04, 0.03),
    ],
    null,
  ).geometry;

  const skin = mergeToMesh(
    [
      new THREE.SphereGeometry(0.125, 8, 6).translate(0, 1.53, 0),
      boxAt(0.1, 0.1, 0.1, 0, 1.42, 0),
    ],
    null,
  ).geometry;

  return { clothes, skin };
}

function petGeometry() {
  const parts = [
    boxAt(0.3, 0.3, 0.66, 0, 0.47, 0),
    boxAt(0.26, 0.22, 0.2, 0, 0.5, 0.36),
    new THREE.SphereGeometry(0.16, 8, 6).translate(0, 0.66, 0.42),
    boxAt(0.14, 0.1, 0.2, 0, 0.62, 0.55),
    new THREE.ConeGeometry(0.07, 0.16, 4).translate(0.09, 0.82, 0.38),
    new THREE.ConeGeometry(0.07, 0.16, 4).translate(-0.09, 0.82, 0.38),
    boxAt(0.07, 0.32, 0.08, 0.1, 0.16, 0.24),
    boxAt(0.07, 0.32, 0.08, -0.1, 0.16, 0.24),
    boxAt(0.07, 0.32, 0.08, 0.1, 0.16, -0.24),
    boxAt(0.07, 0.32, 0.08, -0.1, 0.16, -0.24),
    new THREE.CylinderGeometry(0.045, 0.02, 0.42, 5).rotateX(-0.9).translate(0, 0.62, -0.44),
  ];
  return mergeToMesh(parts, null).geometry;
}

function makeLoopPath(block, inset) {
  const minX = block.minX + inset;
  const maxX = block.maxX - inset;
  const minZ = block.minZ + inset;
  const maxZ = block.maxZ - inset;
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    w: maxX - minX,
    d: maxZ - minZ,
    perimeter: 2 * (maxX - minX + maxZ - minZ),
  };
}

function pointOnLoop(path, progress) {
  const per = path.perimeter;
  let t = (((progress % 1) + 1) % 1) * per;
  if (t < path.w) return { x: path.minX + t, z: path.minZ, dx: 1, dz: 0 };
  t -= path.w;
  if (t < path.d) return { x: path.maxX, z: path.minZ + t, dx: 0, dz: 1 };
  t -= path.d;
  if (t < path.w) return { x: path.maxX - t, z: path.maxZ, dx: -1, dz: 0 };
  t -= path.w;
  return { x: path.minX, z: path.maxZ - t, dx: 0, dz: -1 };
}

export function createCrowd(layout, lighting, traffic) {
  const random = mulberry32(layout.config.seed + 733);
  const prom = layout.promenade ?? {
    arcStart: Math.PI * 0.235,
    arcEnd: Math.PI * 0.785,
    yAt: (theta, offset) => sandHeightAt(theta, offset),
  };
  const park = layout.amusementArea;
  const people = [];
  const children = [];

  const pushPerson = (record) => {
    const person = {
      mode: 'walk',
      scale: 1,
      speed: 1.1 + random() * 0.9,
      dir: random() > 0.5 ? 1 : -1,
      phase: random() * Math.PI * 2,
      color: pick(random, WARDROBE.urban),
      skin: pick(random, SKIN_TONES),
      isChild: false,
      reg: 'urban',
      ...record,
    };
    if (person.isChild) person.scale = CHILD_SCALE;
    people.push(person);
    if (person.isChild) children.push(person);
    return person;
  };

  // --- 1. Praia e calçadão: caminhada, sol, vôlei e natação ---------------
  for (let i = 0; i < 150; i += 1) {
    const isChild = random() < 0.14;
    const jogging = !isChild && random() < 0.16;
    pushPerson({
      kind: 'arc',
      reg: 'beach',
      mode: 'walk',
      theta: lerp(prom.arcStart + 0.01, prom.arcEnd - 0.01, random()),
      offset: 3 + random() * 16,
      speed: jogging ? 2.6 + random() * 0.9 : 0.8 + random() * 0.8,
      isChild,
      color: pick(random, WARDROBE.sun),
    });
  }

  for (let i = 0; i < 40; i += 1) {
    pushPerson({
      kind: 'arc',
      reg: 'beach',
      mode: 'walk',
      theta: lerp(prom.arcStart, prom.arcEnd, 0.3 + random() * 0.4),
      thetaMin: lerp(prom.arcStart, prom.arcEnd, 0.3),
      thetaMax: lerp(prom.arcStart, prom.arcEnd, 0.7),
      offset: DRY_BEACH_OFFSET - 13 + random() * 8,
      speed: 0.7 + random() * 0.7,
      isChild: random() < 0.18,
      color: pick(random, WARDROBE.sun),
    });
  }

  const beachSpots = (layout.beachSpots ?? []).slice();
  for (let i = 0; i < 55 && beachSpots.length > 0; i += 1) {
    const spot = beachSpots[Math.floor(random() * beachSpots.length)];
    const theta = spot.theta + (random() - 0.5) * 0.004;
    const offset = spot.offset + (random() - 0.5) * 2.2;
    pushPerson({
      kind: 'static',
      reg: 'beach',
      mode: 'lie',
      theta,
      offset,
      x: 0,
      z: 0,
      rot: -theta + (random() - 0.5) * 0.8,
      color: pick(random, WARDROBE.sun),
    });
  }

  for (let i = 0; i < 30; i += 1) {
    pushPerson({
      kind: 'static',
      reg: 'beach',
      mode: 'swim',
      theta: lerp(prom.arcStart + 0.05, prom.arcEnd - 0.05, random()),
      offset: DRY_BEACH_OFFSET + 2 + random() * 14,
      phase: random() * 6,
      color: pick(random, WARDROBE.sun),
    });
  }

  for (let i = 0; i < 25; i += 1) {
    const courtU = [0.27, 0.5, 0.73][i % 3];
    pushPerson({
      kind: 'static',
      reg: 'beach',
      mode: 'play',
      theta: lerp(prom.arcStart, prom.arcEnd, courtU) + (random() - 0.5) * 0.004,
      offset: 7 + random() * 10,
      phase: random() * 6,
      speed: 1,
      isChild: random() < 0.2,
      color: pick(random, WARDROBE.sun),
    });
  }

  // --- 1c. Estações do trem-bala: passageiros esperando o embarque --------
  for (const station of layout.hyperloop?.stations ?? []) {
    const tx = Math.sin(station.yaw);
    const tz = Math.cos(station.yaw);
    const lx = Math.cos(station.yaw);
    const lz = -Math.sin(station.yaw);

    for (let i = 0; i < 9; i += 1) {
      const along = (random() - 0.5) * 9.4;
      const across = (random() - 0.5) * 1.1;
      pushPerson({
        kind: 'static',
        reg: 'urban',
        mode: 'idle',
        x: station.x + tx * along + lx * across,
        z: station.z + tz * along + lz * across,
        y: station.y,
        rot: Math.atan2(-lx, -lz) + (random() - 0.5) * 0.6,
        isChild: random() < 0.12,
        color: pick(random, WARDROBE.urban),
      });
    }

    // Gente chegando pelo hall térreo da torre de acesso.
    for (let i = 0; i < 3; i += 1) {
      pushPerson({
        kind: 'static',
        reg: 'urban',
        mode: 'idle',
        x: station.ground.x + (random() - 0.5) * 3.2,
        z: station.ground.z + (random() - 0.5) * 3.2,
        y: 0.19,
        rot: random() * Math.PI * 2,
        color: pick(random, WARDROBE.urban),
      });
    }
  }

  // --- 2. Parque de diversões: filas, mesas e caminhada ------------------
  if (park) {
    const roamers = 120;
    for (let i = 0; i < roamers; i += 1) {
      pushPerson({
        kind: 'park',
        reg: 'park',
        mode: 'walk',
        x: lerp(park.cx - park.width / 2 + 7, park.cx + park.width / 2 - 7, random()),
        z: lerp(park.z0 + 7, park.z1 - 7, random()),
        targetX: 0,
        targetZ: 0,
        y: park.y,
        isChild: random() < 0.22,
        color: pick(random, WARDROBE.park),
      });
    }

    const queues = layout.amusementQueues ?? [];
    for (let i = 0; i < 60 && queues.length > 0; i += 1) {
      const queue = queues[i % queues.length];
      const spot = Math.floor(i / queues.length);
      pushPerson({
        kind: 'static',
        reg: 'park',
        mode: 'queued',
        x: queue.x + (spot % 2) * 0.8,
        z: queue.z + spot * 0.85,
        y: park.y,
        rot: Math.PI,
        phase: random() * 6,
        isChild: random() < 0.24,
        color: pick(random, WARDROBE.park),
      });
    }

    const seats = layout.amusementSeats ?? [];
    for (let i = 0; i < 30 && seats.length > 0; i += 1) {
      const seat = seats[i % seats.length];
      pushPerson({
        kind: 'static',
        reg: 'park',
        mode: 'sit',
        x: seat.x + (random() - 0.5) * 1.6,
        z: seat.z + (random() - 0.5) * 1.2,
        y: park.y,
        rot: random() * Math.PI * 2,
        isChild: random() < 0.24,
        color: pick(random, WARDROBE.park),
      });
    }
  }

  // --- 3. Quarteirões urbanos -------------------------------------------
  const blocksByZone = (zone) => layout.blocks.filter((block) => block.zone === zone);
  const addLoopPeople = (blocks, count, wardrobe, childChance) => {
    if (blocks.length === 0) return;
    for (let i = 0; i < count; i += 1) {
      const block = blocks[i % blocks.length];
      const path = makeLoopPath(block, Math.max(1.4, block.sidewalk * 0.55));
      const mode = random() < 0.16 ? 'idle' : 'walk';
      pushPerson({
        kind: 'loop',
        reg: block.zone === 'residential' ? 'residential' : 'urban',
        mode,
        path,
        progress: random(),
        y: layout.curbHeight,
        isChild: random() < childChance,
        color: pick(random, wardrobe),
      });
    }
  };

  const commerce = blocksByZone('commerce');
  const plazas = blocksByZone('plaza');
  const skyscrapers = blocksByZone('skyscrapers');
  const residential = blocksByZone('residential');

  addLoopPeople(commerce.concat(plazas), 240, WARDROBE.urban, 0.12);
  addLoopPeople(skyscrapers, 130, WARDROBE.urban, 0.08);
  addLoopPeople(residential, 190, WARDROBE.residential, 0.2);

  // --- 3b. Multidão dos marcos: Marco Zero, Porto Digital e margem do canal --
  const marcos = layout.marcos?.spots ?? [];
  for (const spot of marcos) {
    const count = 18 * (spot.weight ?? 3);
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * spot.radius;
      const x = spot.x + Math.cos(angle) * radius;
      const z = spot.z + Math.sin(angle) * radius;
      const wander = 2.5 + random() * 5;
      pushPerson({
        kind: 'wander',
        reg: spot.reg ?? 'urban',
        mode: random() < 0.22 ? 'idle' : 'walk',
        x,
        z,
        homeX: x,
        homeZ: z,
        targetX: x,
        targetZ: z,
        wander,
        y: spot.y ?? layout.curbHeight,
        rot: random() * Math.PI * 2,
        isChild: random() < 0.18,
        color: pick(random, WARDROBE.urban),
      });
    }
  }

  // --- 4. Arredores do aeroporto (baixa densidade) ----------------------
  const airportAnchor = layout.airportAnchor ?? { x: 280, z: -78 };
  const airportPath = {
    minX: airportAnchor.x - 6,
    maxX: airportAnchor.x + 14,
    minZ: airportAnchor.z - 9,
    maxZ: airportAnchor.z + 9,
    w: 20,
    d: 18,
    perimeter: 76,
  };
      for (let i = 0; i < 20; i += 1) {
    pushPerson({
      kind: 'loop',
      reg: 'airport',
      mode: 'walk',
      path: airportPath,
      progress: random(),
      y: layout.curbHeight,
      isChild: random() < 0.1,
      color: pick(random, WARDROBE.urban),
    });
  }

  // --- 5. Pedestres que atravessam na faixa, só no sinal vermelho -------
  const crossers = [];
  if (traffic) {
    const signals = traffic.signals.slice(0, 14);
    for (const signal of signals) {
      for (let k = 0; k < 2; k += 1) {
        if (people.length >= TOTAL_PEOPLE) break;
        const x0 = signal.x - signal.vWidth / 2 - 2.6;
        const x1 = signal.x + signal.vWidth / 2 + 2.6;
        const person = pushPerson({
          kind: 'cross',
          reg: 'urban',
          mode: 'wait',
          signal,
          x: k === 0 ? x0 : x1,
          z: signal.z + (k === 0 ? 1.2 : -1.2),
          y: 0.06,
          dir: k === 0 ? 1 : -1,
          x0,
          x1,
          wait: random() * 3,
          cross: 0,
          speed: 1.15 + random() * 0.35,
          color: pick(random, WARDROBE.urban),
        });
        crossers.push(person);
      }
    }
  }

  // Preenche a população restante distribuída por todos os setores.
  const fillBlocks = commerce.concat(skyscrapers, plazas, residential);
  const plazaCores = layout.plazaCores ?? [];
  let fillIndex = 0;
  while (people.length < TOTAL_PEOPLE && fillBlocks.length > 0) {
    const block = fillBlocks[fillIndex % fillBlocks.length];
    fillIndex += 1;

    // Um terço da população restante ocupa as praças de miolo de quadra.
    if (plazaCores.length > 0 && fillIndex % 3 === 0) {
      const core = plazaCores[fillIndex % plazaCores.length];
      const rect = core.rect;
      const x = rect.minX + 2 + random() * (rect.maxX - rect.minX - 4);
      const z = rect.minZ + 2 + random() * (rect.maxZ - rect.minZ - 4);
      pushPerson({
        kind: 'wander',
        reg: block.zone === 'residential' ? 'residential' : 'urban',
        mode: random() < 0.35 ? 'idle' : 'walk',
        x,
        z,
        homeX: x,
        homeZ: z,
        targetX: x,
        targetZ: z,
        wander: 2 + random() * 3.5,
        y: layout.curbHeight + 0.03,
        rot: random() * Math.PI * 2,
        isChild: random() < 0.16,
        color: pick(random, WARDROBE.urban),
      });
      continue;
    }

    pushPerson({
      kind: 'loop',
      reg: block.zone === 'residential' ? 'residential' : 'urban',
      mode: 'walk',
      path: makeLoopPath(block, Math.max(1.4, block.sidewalk * 0.55)),
      progress: random(),
      y: layout.curbHeight,
      isChild: random() < 0.1,
      color: pick(random, block.zone === 'residential' ? WARDROBE.residential : WARDROBE.urban),
    });
  }

  // --- 6. Pets: exatamente 6% da população, sempre acompanhados ---------
  const petCount = Math.floor(people.length * PET_RATIO);
  const petOwners = people.filter((person) => {
    if (
      person.kind === 'cross' ||
      (person.mode !== 'walk' && person.mode !== 'idle')
    ) return false;
    if (person.reg === 'airport') return false;
    if (person.reg === 'park') {
      // Apenas a praça de entrada do parque; nunca sobre brinquedos.
      if (!park || person.z > park.z0 + 36) return false;
      const rides = Object.values(layout.amusementRides ?? {});
      if (rides.some((ride) => Math.hypot(person.x - ride.x, person.z - ride.z) < 26)) return false;
    }
    return [
      'beach',
      'residential',
      'urban',
      'park',
    ].includes(person.reg);
  });
  const childOwners = petOwners.filter((person) => person.isChild);
  const adultOwners = petOwners.filter((person) => !person.isChild);
  const pets = [];

  for (let i = 0; i < petCount; i += 1) {
    const small = random() < 0.55;
    let owner;
    if (small && childOwners.length > 0) {
      owner = childOwners[i % childOwners.length];
    } else {
      owner = adultOwners[(i * 3) % Math.max(1, adultOwners.length)];
    }
    if (!owner) break;
    pets.push({
      owner,
      side: random() > 0.5 ? 1 : -1,
      lateral: 0.62 + random() * 0.36,
      ahead: -0.15 + random() * 0.45,
      scale: small ? 0.62 + random() * 0.12 : 0.95 + random() * 0.3,
      fur: pick(random, FUR_TONES),
      phase: random() * 6,
      x: owner.x ?? 0,
      y: 0,
      z: owner.z ?? 0,
      rot: 0,
    });
  }

  // --- 7. InstancedMesh -------------------------------------------------
  const character = characterGeometries();
  const clothesMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, metalness: 0.02 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, metalness: 0 });
  const petMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0 });

  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const empty = new THREE.Matrix4();

  const clothes = createInstancedMesh(
    character.clothes,
    clothesMat,
    people.map(() => empty),
    people.map((person) => person.color),
    'crowd-clothes',
  );
  const heads = createInstancedMesh(
    character.skin,
    skinMat,
    people.map(() => empty),
    people.map((person) => person.skin),
    'crowd-heads',
  );
  const petMesh = createInstancedMesh(
    petGeometry(),
    petMat,
    pets.map(() => empty),
    pets.map((pet) => pet.fur),
    'crowd-pets',
  );
  clothes.castShadow = true;
  heads.castShadow = true;
  petMesh.castShadow = true;

  const group = new THREE.Group();
  group.name = 'crowd';
  group.add(clothes, heads, petMesh);

  // --- 8. Atualização ---------------------------------------------------
  let elapsed = 0;

  function updatePerson(person, time) {
    let y = person.y ?? layout.curbHeight;
    let rot = person.rot ?? 0;
    let bob = 0;
    let roll = 0;

    if (person.kind === 'arc') {
      const radius = 300;
      // Movimento contínuo em metros por segundo ao longo do arco.
      person.theta += ((person.dir * person.speed) / radius) * (time - (person.lastTime ?? time));
      person.lastTime = time;
      const thetaMin = person.thetaMin ?? prom.arcStart + 0.01;
      const thetaMax = person.thetaMax ?? prom.arcEnd - 0.01;
      if (person.theta > thetaMax) person.theta = thetaMin;
      if (person.theta < thetaMin) person.theta = thetaMax;

      const point = sandPointAt(person.theta, person.offset);
      y = person.offset <= 26 ? prom.yAt(person.theta, person.offset) : point.y;
      rot = person.dir > 0
        ? Math.atan2(-Math.sin(person.theta), Math.cos(person.theta))
        : Math.atan2(Math.sin(person.theta), -Math.cos(person.theta));
      person.x = point.x;
      person.z = point.z;
      bob = Math.abs(Math.sin(time * 6.2 + person.phase)) * 0.05 * person.speed;
      roll = Math.sin(time * 6.2 + person.phase) * 0.035;
    } else if (person.kind === 'loop') {
      person.progress += (person.dir * person.speed * (time - (person.lastTime ?? time))) / person.path.perimeter;
      person.lastTime = time;
      const point = pointOnLoop(person.path, person.progress);
      person.x = point.x;
      person.z = point.z;
      rot = Math.atan2(point.dx * person.dir, point.dz * person.dir);
      bob = person.mode === 'idle' ? 0 : Math.abs(Math.sin(time * 6.4 + person.phase)) * 0.05;
      roll = person.mode === 'idle' ? Math.sin(time * 1.2 + person.phase) * 0.02 : Math.sin(time * 6.4 + person.phase) * 0.03;
    } else if (person.kind === 'wander') {
      if (Math.hypot(person.targetX - person.x, person.targetZ - person.z) < 1.4) {
        person.targetX = person.homeX + (random() - 0.5) * person.wander * 4;
        person.targetZ = person.homeZ + (random() - 0.5) * person.wander * 4;
      }
      const dx = person.targetX - person.x;
      const dz = person.targetZ - person.z;
      const len = Math.hypot(dx, dz) || 1;
      const dt = time - (person.lastTime ?? time);
      if (person.mode !== 'idle') {
        person.x += (dx / len) * person.speed * 0.8 * dt;
        person.z += (dz / len) * person.speed * 0.8 * dt;
        rot = Math.atan2(dx, dz);
        bob = Math.abs(Math.sin(time * 6.2 + person.phase)) * 0.05;
      } else {
        rot = (person.rot ?? rot) + Math.sin(time * 0.8 + person.phase) * 0.08;
        bob = Math.sin(time * 1.6 + person.phase) * 0.012;
      }
      person.lastTime = time;
      y = person.y ?? layout.curbHeight;
    } else if (person.kind === 'park') {
      if (!person.targetX || Math.hypot(person.targetX - person.x, person.targetZ - person.z) < 1.6) {
        person.targetX = lerp(park.cx - park.width / 2 + 6, park.cx + park.width / 2 - 6, random());
        person.targetZ = lerp(park.z0 + 6, park.z1 - 6, random());
      }
      const dx = person.targetX - person.x;
      const dz = person.targetZ - person.z;
      const len = Math.hypot(dx, dz) || 1;
      person.x += (dx / len) * person.speed * 0.75 * (time - (person.lastTime ?? time));
      person.z += (dz / len) * person.speed * 0.75 * (time - (person.lastTime ?? time));
      person.lastTime = time;
      rot = Math.atan2(dx, dz);
      y = park.y;
      bob = Math.abs(Math.sin(time * 6.2 + person.phase)) * 0.05;
    } else if (person.kind === 'cross') {
      const canWalk = person.signal
        ? traffic.canCrossAt(person.signal, 'z')
        : traffic.canCross('z');
      if (person.mode === 'wait') {
        if (person.signal) traffic.requestPedestrianAt(person.signal, 'z');
        else traffic.requestPedestrian('z');
        person.wait -= time - (person.lastTime ?? time);
        y = person.y;
        rot = person.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        const crossingTime = Math.abs(person.x1 - person.x0) / person.speed;
        const window = person.signal ? traffic.pedestrianWindow(person.signal, 'z') : Infinity;
        if (person.wait <= 0 && canWalk && window > crossingTime + 0.8) {
          person.mode = 'crossing';
          person.cross = 0;
        }
      } else if (person.mode === 'crossing') {
        person.cross = Math.min(1, person.cross + person.speed * (time - (person.lastTime ?? time)) / Math.abs(person.x1 - person.x0));
        person.x = lerp(person.x0, person.x1, person.dir > 0 ? person.cross : 1 - person.cross);
        y = person.y;
        rot = person.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        bob = Math.abs(Math.sin(time * 6.6 + person.phase)) * 0.05;
        if (person.cross >= 1) {
          person.mode = 'wait';
          person.wait = 4 + random() * 5;
          person.dir *= -1;
        }
      }
      person.lastTime = time;
    } else {
      // static: sol, natação, quadra, fila ou mesa
      person.lastTime = time;
      if (person.mode === 'lie' || person.mode === 'swim' || person.mode === 'play') {
        const point = sandPointAt(person.theta, person.offset);
        person.x = point.x;
        person.z = point.z;
        if (person.mode === 'swim') y = WATER_Y - 0.28;
        else if (person.mode === 'play') y = prom.yAt(person.theta, person.offset);
        else y = point.y;
        rot = person.rot ?? rot;
      } else {
        y = person.y ?? layout.curbHeight;
      }
    }

    // Posiciona o modelo
    let px = person.x ?? 0;
    let pz = person.z ?? 0;
    let py = y;
    let rx = 0;
    let ry = rot;
    let rz = roll;
    let scale = person.scale;

    if (person.mode === 'lie') {
      py += 0.22 * scale;
      rx = -Math.PI / 2;
      ry = rot;
      rz = 0;
    } else if (person.mode === 'swim') {
      rx = -1.15;
      py += Math.sin(time * 1.6 + person.phase) * 0.06;
      ry = rot;
      rz = 0;
    } else if (person.mode === 'sit') {
      py -= 0.34 * scale;
      scale *= 0.86;
    } else if (person.mode === 'play') {
      const local = (time * 2.2 + person.phase) % 1;
      py += Math.sin(local * Math.PI) * 0.5;
      ry = rot + Math.sin(time * 1.8 + person.phase) * 0.35;
    } else if (person.mode === 'queued' || person.mode === 'idle') {
      bob = Math.sin(time * 1.6 + person.phase) * 0.012;
      ry = rot + Math.sin(time * 0.9 + person.phase) * 0.06;
    } else {
      py += bob;
    }

    person.worldX = px;
    person.worldY = py;
    person.worldZ = pz;
    person.worldRot = ry;

    dummy.position.set(px, py, pz);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    return dummy.matrix;
  }

  function update(delta) {
    elapsed += delta;
    const time = elapsed;

    for (let i = 0; i < people.length; i += 1) {
      const matrix = updatePerson(people[i], time);
      clothes.setMatrixAt(i, matrix);
      heads.setMatrixAt(i, matrix);
    }

    for (let i = 0; i < pets.length; i += 1) {
      const pet = pets[i];
      const owner = pet.owner;
      const heading = owner.worldRot ?? 0;
      const fx = Math.sin(heading);
      const fz = Math.cos(heading);
      const rx = fz;
      const rz = -fx;
      const x = (owner.worldX ?? 0) + rx * pet.lateral * pet.side + fx * pet.ahead;
      const z = (owner.worldZ ?? 0) + rz * pet.lateral * pet.side + fz * pet.ahead;
      const y = owner.worldY ?? 0;
      pet.x = x;
      pet.z = z;
      pet.rot = heading + Math.sin(time * 4 + pet.phase) * 0.06;

      dummy.position.set(x, y + Math.abs(Math.sin(time * 7 + pet.phase)) * 0.03, z);
      dummy.rotation.set(0, pet.rot, 0);
      dummy.scale.set(pet.scale, pet.scale, pet.scale);
      dummy.updateMatrix();
      petMesh.setMatrixAt(i, dummy.matrix);
    }

    clothes.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    petMesh.instanceMatrix.needsUpdate = true;
  }

  update(0);

  return {
    group,
    update,
    debug: { people, pets },
    stats: {
      people: people.length,
      pets: pets.length,
      petRatio: pets.length / Math.max(1, people.length),
      children: people.filter((person) => person.isChild).length,
      crossers: crossers.length,
    },
  };
}
