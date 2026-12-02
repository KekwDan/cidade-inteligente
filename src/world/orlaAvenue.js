import * as THREE from 'three';
import { ISLAND, PALETTE } from '../config.js';
import {
  boxAt,
  createInstancedMesh,
  flatRect,
  mergeToMesh,
  paintGeometry,
  scaleUV,
} from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { TILE } from '../textures.js';

// Avenida Litorânea: pista contínua entre os quarteirões da orla e a faixa de
// pedestres. A separação é física — meio-fio, canteiro elevado com vegetação e
// guarda-corpo — e a calçada da avenida encontra a esplanada no mesmo nível,
// sem degrau nem corte. As ruas da cidade morrem na avenida em travessias
// marcadas, e os veículos cedem passagem a quem atravessa.

export const AVENUE = {
  xMin: -258,
  xMax: 258,
  roadFrom: 260,
  roadTo: 272,
  centerZ: 266,
  // Faixas: duas no sentido oeste (lado da cidade) e duas no sentido leste.
  laneZ: [262.4, 264.6, 267.4, 269.6],
  laneDir: [-1, -1, 1, 1],
  walkFrom: 272,
  walkTo: 280.4,
  walkY: 0.175,
  planterFrom: 272.6,
  planterTo: 275.2,
  planterCap: 0.81,
  railTop: 1.68,
  deckY: ISLAND.deckHeight,
  crossingHalf: 1.8,
  crossingXs: [0, -80, 80, -160, 160, -240, 240],
};

const ROAD_Y = 0.03;
const MARK_Y = 0.048;
const LANE_WIDTH = 2.2;
const CAR_LENGTH = 4.2;
const DETECTION = 30;

const STONE = '#9c968a';
const STONE_CAP = '#d3c9b6';
const SOIL = '#4a3f33';
const METAL = '#49545f';
const WHITE_PAINT = '#f2efe2';
const YELLOW_PAINT = '#f2c531';

function sidewalkJoint(bucket, x) {
  bucket.push(paintGeometry(boxAt(0.05, 0.006, 8.4, x, AVENUE.walkY + 0.004, 276.2), '#8f897c'));
}

// Rampa de meio-fio na boca de cada travessia: liga o asfalto à calçada sem
// degrau seco.
function curbRamp(parts, x) {
  const w = 3.6;
  const z0 = AVENUE.roadTo;
  const z1 = AVENUE.roadTo + 1.4;
  const y0 = ROAD_Y + 0.004;
  const y1 = AVENUE.walkY;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array([
    x - w / 2, y0, z0,
    x - w / 2, y1, z1,
    x + w / 2, y1, z1,
    x + w / 2, y0, z0,
  ]);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  parts.push(paintGeometry(geometry, '#b3ac9d'));
}

function grassTuftGeometry() {
  const blades = [];
  for (let i = 0; i < 6; i += 1) {
    const height = 0.3 + ((i * 3) % 5) * 0.06;
    const blade = new THREE.ConeGeometry(0.045, height, 4);
    blade.translate(0, height / 2, 0);
    blade.rotateZ(((i / 6) - 0.5) * 0.8);
    blade.rotateX((i % 2 === 0 ? 1 : -1) * (0.1 + (i % 3) * 0.06));
    blade.translate(((i / 6) - 0.5) * 0.14, 0, ((i % 3) - 1) * 0.09);
    blades.push(blade);
  }
  return mergeToMesh(blades, null).geometry;
}

function buildBarrier(group, lighting, random) {
  const topParts = [];
  const metalParts = [];
  const grassMatrices = [];
  const grassColors = [];
  const shrubMatrices = [];
  const shrubColors = [];
  const dummy = new THREE.Object3D();

  const half = AVENUE.crossingHalf;
  const gaps = AVENUE.crossingXs
    .map((x) => [x - half - 0.2, x + half + 0.2])
    .sort((a, b) => a[0] - b[0]);

  const spans = [];
  let cursor = AVENUE.xMin;
  for (const [from, to] of gaps) {
    if (from > cursor + 0.5) spans.push([cursor, from]);
    cursor = Math.max(cursor, to);
  }
  if (AVENUE.xMax > cursor + 0.5) spans.push([cursor, AVENUE.xMax]);

  const midZ = (AVENUE.planterFrom + AVENUE.planterTo) / 2;
  const capWidth = AVENUE.planterTo - AVENUE.planterFrom + 0.12;
  const plantWidth = AVENUE.planterTo - AVENUE.planterFrom;

  const GRASS_TONES = ['#4f7f4a', '#5f8f4f', '#6d9a55', '#3f6b45', '#7fa463'];
  const SHRUB_TONES = ['#39664a', '#447552', '#2f5a41', '#4c7d54'];

  for (const [a, b] of spans) {
    const length = b - a;
    const mid = (a + b) / 2;

    // Corpo de pedra do canteiro, apoiado na calçada.
    topParts.push(
      paintGeometry(
        boxAt(length, 0.545, plantWidth, mid, AVENUE.walkY + 0.2725, midZ),
        STONE,
      ),
    );
    // Capa de pedra e terra.
    topParts.push(
      paintGeometry(boxAt(length, 0.09, capWidth, mid, AVENUE.planterCap - 0.045, midZ), STONE_CAP),
    );
    topParts.push(
      paintGeometry(boxAt(length - 0.24, 0.02, plantWidth - 0.5, mid, AVENUE.planterCap - 0.02, midZ), SOIL),
    );

    // Guarda-corpo baixo sobre o canteiro.
    for (let x = a + 0.6; x <= b - 0.4; x += 2.6) {
      metalParts.push(paintGeometry(boxAt(0.09, 0.86, 0.09, x, AVENUE.planterCap + 0.43, midZ), METAL));
    }
    for (const railY of [1.2, 1.62]) {
      metalParts.push(paintGeometry(boxAt(length - 0.3, 0.07, 0.06, mid, railY, midZ), METAL));
    }

    // Vegetação costeira: gramíneas dos dois lados e arbustos espaçados.
    for (let x = a + 0.35; x <= b - 0.3; x += 0.82) {
      for (const side of [-1, 1]) {
        dummy.position.set(
          x + (random() - 0.5) * 0.3,
          AVENUE.planterCap,
          midZ + side * 0.62 + (random() - 0.5) * 0.22,
        );
        dummy.rotation.set(0, random() * Math.PI * 2, 0);
        const scale = 0.78 + random() * 0.5;
        dummy.scale.set(scale, scale * (0.85 + random() * 0.4), scale);
        dummy.updateMatrix();
        grassMatrices.push(dummy.matrix.clone());
        grassColors.push(GRASS_TONES[Math.floor(random() * GRASS_TONES.length)]);
      }
      if (random() > 0.72) {
        dummy.position.set(x, AVENUE.planterCap, midZ + (random() - 0.5) * 1.1);
        dummy.rotation.set(0, random() * Math.PI * 2, 0);
        const scale = 0.55 + random() * 0.45;
        dummy.scale.set(scale * 1.2, scale * 0.85, scale * 1.2);
        dummy.updateMatrix();
        const geometry = new THREE.IcosahedronGeometry(0.5, 0);
        geometry.scale(1, 0.72, 1);
        geometry.translate(0, 0.34, 0);
        const matrix = new THREE.Matrix4().compose(
          dummy.position,
          dummy.quaternion,
          dummy.scale,
        );
        shrubMatrices.push(matrix.multiply(new THREE.Matrix4().makeTranslation(0, AVENUE.planterCap, 0)));
        shrubColors.push(SHRUB_TONES[Math.floor(random() * SHRUB_TONES.length)]);
      }
    }
  }

  const stoneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.03 });
  const metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.65 });

  const capMesh = mergeToMesh(topParts, stoneMat, 'orla-avenue-planter');
  capMesh.receiveShadow = true;
  capMesh.castShadow = true;
  const railMesh = mergeToMesh(metalParts, metalMat, 'orla-avenue-rail');
  railMesh.castShadow = true;

  const shrubGeo = new THREE.IcosahedronGeometry(0.5, 0);
  shrubGeo.scale(1, 0.72, 1);
  shrubGeo.translate(0, 0.34, 0);
  const grass = createInstancedMesh(
    grassTuftGeometry(),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }),
    grassMatrices,
    grassColors,
    'orla-avenue-grass',
  );
  const shrubs = createInstancedMesh(
    shrubGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.94, flatShading: true }),
    shrubMatrices,
    shrubColors,
    'orla-avenue-shrubs',
  );
  grass.castShadow = true;
  grass.receiveShadow = true;
  shrubs.castShadow = true;

  group.add(capMesh, railMesh, grass, shrubs);
  return { grass: grassMatrices.length, shrubs: shrubMatrices.length };
}

function buildLamps(group, lighting) {
  const poles = [];
  const heads = [];

  for (let x = AVENUE.xMin + 18; x <= AVENUE.xMax - 18; x += 34) {
    const z = 278.6;
    const pole = new THREE.CylinderGeometry(0.1, 0.14, 4.6, 7);
    pole.translate(x, AVENUE.walkY + 2.3, z);
    poles.push(paintGeometry(pole, '#3f4a56'));

    const arm = boxAt(0.12, 0.11, 1.35, x, AVENUE.walkY + 4.55, z - 0.62);
    poles.push(paintGeometry(arm, '#3f4a56'));

    const head = boxAt(0.46, 0.16, 0.95, x, AVENUE.walkY + 4.46, z - 1.28);
    poles.push(paintGeometry(head, '#2f3944'));

    heads.push(paintGeometry(boxAt(0.34, 0.05, 0.72, x, AVENUE.walkY + 4.37, z - 1.28), '#eafcff'));
  }

  const poleMesh = mergeToMesh(
    poles,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.6 }),
    'orla-avenue-lamp-poles',
  );
  poleMesh.castShadow = true;

  const glowMat = new THREE.MeshStandardMaterial({
    color: '#eafcff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  if (lighting) lighting.registerEmissive(glowMat, 'lamp');

  group.add(poleMesh, mergeToMesh(heads, glowMat, 'orla-avenue-lamp-heads'));
}

function buildCrosswalkSigns(parts, glowParts) {
  for (const x of AVENUE.crossingXs) {
    const z = 276.3;
    const pole = new THREE.CylinderGeometry(0.055, 0.07, 2.4, 6);
    pole.translate(x + 2.7, AVENUE.walkY + 1.2, z);
    parts.push(paintGeometry(pole, '#3f4a56'));

    const board = boxAt(0.66, 0.66, 0.06, x + 2.7, AVENUE.walkY + 2.15, z);
    parts.push(paintGeometry(board, '#1f6f7d'));

    // Pictograma de pedestre (duas faixas claras).
    parts.push(paintGeometry(boxAt(0.4, 0.08, 0.04, x + 2.7, AVENUE.walkY + 2.28, z - 0.05), '#eaf7fa'));
    parts.push(paintGeometry(boxAt(0.26, 0.07, 0.04, x + 2.7, AVENUE.walkY + 2.12, z - 0.05), '#eaf7fa'));
    glowParts.push(paintGeometry(boxAt(0.58, 0.04, 0.05, x + 2.7, AVENUE.walkY + 1.83, z + 0.04), '#e8fbff'));
  }
}

function createFleet(group, lighting, crossings) {
  const random = mulberry32(20261202);
  const span = AVENUE.xMax - AVENUE.xMin;
  const palette = ['#e4ecf4', '#cad9e8', '#3e5266', '#d8e8f2', '#7fd8e8', '#f2c14e', '#d9694f', '#2fb3b0', '#f4efe6'];
  const cars = [];

  const lanes = AVENUE.laneZ.map((z, index) => {
    const dir = AVENUE.laneDir[index];
    const lane = { z, dir, cars: [] };
    for (let k = 0; k < 6; k += 1) {
      const progress = ((k + 0.35) / 6) * span;
      const car = {
        progress,
        s: dir > 0 ? AVENUE.xMin + progress : AVENUE.xMax - progress,
        speed: 6 + random() * 3,
        cruise: 7.5 + random() * 3.2,
        length: CAR_LENGTH,
        color: palette[cars.length % palette.length],
        slot: cars.length,
      };
      cars.push(car);
      lane.cars.push(car);
    }
    lane.cars.sort((a, b) => a.progress - b.progress);
    return lane;
  });

  const bodyGeo = mergeToMesh(
    [
      boxAt(1.72, 0.58, 3.7, 0, 0.42, 0),
      boxAt(1.42, 0.46, 2.0, 0, 0.88, -0.12),
    ],
    null,
  ).geometry;
  const lightGeo = mergeToMesh(
    [
      boxAt(1.42, 0.13, 0.1, 0, 0.5, 1.86),
      boxAt(1.42, 0.13, 0.1, 0, 0.5, -1.86),
    ],
    null,
  ).geometry;

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.6 });
  const lightMat = new THREE.MeshStandardMaterial({
    color: '#b5f8ff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.3,
    roughness: 0.2,
  });
  if (lighting) lighting.registerEmissive(lightMat, 'neon');

  const empty = () => new THREE.Matrix4();
  const bodyMesh = createInstancedMesh(
    bodyGeo,
    bodyMat,
    cars.map(empty),
    cars.map((car) => car.color),
    'orla-avenue-cars',
  );
  const lightMesh = createInstancedMesh(
    lightGeo,
    lightMat,
    cars.map(empty),
    null,
    'orla-avenue-car-lights',
  );
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh, lightMesh);

  const dummy = new THREE.Object3D();

  function update(delta) {
    for (const lane of lanes) {
      lane.cars.sort((a, b) => a.progress - b.progress);

      for (let i = lane.cars.length - 1; i >= 0; i -= 1) {
        const car = lane.cars[i];
        const ahead = i === lane.cars.length - 1 ? null : lane.cars[i + 1];
        let gap = ahead ? ahead.progress - car.progress - ahead.length : Infinity;

        // Cede passagem a pedestres nas travessias marcadas.
        for (const crossing of crossings) {
          if (crossing.waiting + crossing.walking <= 0) continue;
          const stopAt = crossing.x - lane.dir * 4.4;
          const aheadDist = (stopAt - car.s) * lane.dir;
          if (aheadDist < -0.6 || aheadDist > DETECTION) continue;
          gap = Math.min(gap, Math.max(0, aheadDist));
        }

        const safeSpeed = Number.isFinite(gap)
          ? Math.sqrt(Math.max(0, 2 * 6.8 * Math.max(0, gap - 1.3)))
          : Infinity;
        const target = Math.min(car.cruise, safeSpeed);
        const rate = target > car.speed ? 3.4 : 9.5;
        car.speed += THREE.MathUtils.clamp(target - car.speed, -rate * delta, rate * delta);
        car.speed = Math.max(0, car.speed);
        car.progress += car.speed * delta;

        if (ahead && ahead.progress > car.progress) {
          const limit = ahead.progress - (ahead.length + 0.9);
          if (car.progress > limit) {
            car.progress = Math.max(0, limit);
            car.speed = 0;
          }
        }

        if (car.progress > span) {
          const blocked = lane.cars.some(
            (other) => other !== car && other.progress < car.length + 7,
          );
          if (!blocked) {
            car.progress = 0;
            car.speed = car.cruise * 0.5;
          } else {
            car.progress = span;
            car.speed = 0;
          }
        }
        car.s = lane.dir > 0 ? AVENUE.xMin + car.progress : AVENUE.xMax - car.progress;
      }

      for (const car of lane.cars) {
        dummy.position.set(car.s, ROAD_Y + 0.02, lane.z);
        dummy.rotation.set(0, lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodyMesh.setMatrixAt(car.slot, dummy.matrix);
        lightMesh.setMatrixAt(car.slot, dummy.matrix);
      }
    }

    bodyMesh.instanceMatrix.needsUpdate = true;
    lightMesh.instanceMatrix.needsUpdate = true;
  }

  update(0);

  return { group, update, lanes, cars, stats: { vehicles: cars.length, lanes: lanes.length } };
}

export function createCoastalAvenue(layout, lighting) {
  const group = new THREE.Group();
  group.name = 'orla-avenue';
  const random = mulberry32((layout.config?.seed ?? 1) + 6121);

  // --- Pista ---------------------------------------------------------------
  const roadLength = AVENUE.xMax - AVENUE.xMin;
  const roadGeo = new THREE.PlaneGeometry(roadLength, AVENUE.roadTo - AVENUE.roadFrom);
  roadGeo.rotateX(-Math.PI / 2);
  roadGeo.translate(0, ROAD_Y, AVENUE.centerZ);
  scaleUV(roadGeo, 1 / TILE.asphalt, 1 / TILE.asphalt);

  const asphaltParts = [roadGeo];
  for (const x of [AVENUE.xMin, AVENUE.xMax]) {
    const disc = new THREE.CircleGeometry(12.5, 28);
    disc.rotateX(-Math.PI / 2);
    disc.translate(x, ROAD_Y + 0.006, AVENUE.centerZ);
    scaleUV(disc, 1 / TILE.asphalt, 1 / TILE.asphalt);
    asphaltParts.push(disc);
  }

  const asphalt = mergeToMesh(
    asphaltParts,
    new THREE.MeshStandardMaterial({ map: null, color: '#2a2f38', roughness: 0.9, metalness: 0.06 }),
    'orla-avenue-asphalt',
  );
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // --- Calçada contínua, no mesmo nível da esplanada -----------------------
  const walkParts = [];
  const walk = boxAt(
    roadLength,
    AVENUE.walkY,
    AVENUE.walkTo - AVENUE.walkFrom,
    0,
    AVENUE.walkY / 2,
    (AVENUE.walkFrom + AVENUE.walkTo) / 2,
  );
  walkParts.push(paintGeometry(walk, '#c6bdab'));
  for (let x = AVENUE.xMin + 2; x < AVENUE.xMax; x += 4) sidewalkJoint(walkParts, x);
  for (const x of AVENUE.crossingXs) curbRamp(walkParts, x);

  const walkMesh = mergeToMesh(
    walkParts,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 }),
    'orla-avenue-sidewalk',
  );
  walkMesh.receiveShadow = true;
  group.add(walkMesh);

  // --- Sinalização horizontal ---------------------------------------------
  const white = [];
  const yellow = [];

  // Eixo duplo amarelo contínuo.
  for (const z of [AVENUE.centerZ - 0.17, AVENUE.centerZ + 0.17]) {
    white.push(paintGeometry(flatRect(roadLength, 0.12, 0, z, MARK_Y), YELLOW_PAINT));
  }
  // Bordas e divisórias entre as duas faixas de cada sentido.
  for (const z of [AVENUE.roadFrom + 0.42, AVENUE.roadTo - 0.42]) {
    white.push(paintGeometry(flatRect(roadLength, 0.12, 0, z, MARK_Y), WHITE_PAINT));
  }
  for (const z of [263.5, 268.5]) {
    for (let x = AVENUE.xMin + 1; x < AVENUE.xMax - 3; x += 6) {
      white.push(paintGeometry(flatRect(3, 0.12, x + 1.5, z, MARK_Y), WHITE_PAINT));
    }
  }

  // Travessias de pedestres (zebrado) e linhas de retenção.
  const crossings = AVENUE.crossingXs.map((x, index) => ({
    index,
    x,
    waiting: 0,
    walking: 0,
  }));

  for (const crossing of crossings) {
    for (let z = 260.85; z < 271.2; z += 1.12) {
      white.push(
        paintGeometry(flatRect(3.2, 0.5, crossing.x, z, MARK_Y + 0.002), WHITE_PAINT),
      );
    }
    for (const [z, dir] of [
      [262.4, -1],
      [264.6, -1],
      [267.4, 1],
      [269.6, 1],
    ]) {
      const stopX = crossing.x - dir * 4.4;
      white.push(paintGeometry(flatRect(0.34, 2.0, stopX, z, MARK_Y), WHITE_PAINT));
    }
  }

  const signageParts = [];
  const signGlow = [];
  buildCrosswalkSigns(signageParts, signGlow);
  signageParts.push(mergeToMesh(white, null).geometry);
  signageParts.push(mergeToMesh(yellow, null).geometry);

  const paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.04 });
  const paintMesh = mergeToMesh(signageParts, paintMat, 'orla-avenue-markings');
  paintMesh.receiveShadow = true;
  group.add(paintMesh);

  // --- Canteiro central de separação --------------------------------------
  const barrier = buildBarrier(group, lighting, random);
  buildLamps(group, lighting);

  const glowMat = new THREE.MeshStandardMaterial({
    color: '#eafcff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  if (lighting) lighting.registerEmissive(glowMat, 'lamp');
  group.add(mergeToMesh(signGlow, glowMat, 'orla-avenue-sign-glow'));

  // --- Tráfego da avenida --------------------------------------------------
  const fleet = createFleet(group, lighting, crossings);

  function canCross(x) {
    const crossing = crossings.find((item) => Math.abs(item.x - x) < 6);
    if (!crossing) return true;
    for (const lane of fleet.lanes) {
      for (const car of lane.cars) {
        if (Math.abs(car.s - crossing.x) < 3.4) return false;
        const approaching =
          lane.dir > 0
            ? car.s < crossing.x - 1.5 && crossing.x - car.s < 24
            : car.s > crossing.x + 1.5 && car.s - crossing.x < 24;
        if (approaching && car.speed > 1.6) return false;
      }
    }
    return true;
  }

  const api = {
    group,
    crossings,
    canCross,
    update: (delta) => fleet.update(delta),
    avenue: AVENUE,
    stats: {
      crossings: crossings.length,
      vehicles: fleet.stats.vehicles,
      grass: barrier.grass,
      shrubs: barrier.shrubs,
    },
  };

  layout.coastalAvenue = api;
  return api;
}
