import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, mergeToMesh } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { createClosedPath } from '../lib/path.js';
import { ROAD_Y } from './roads.js';

// Fluxo de veículos em circuitos fechados. Cada via vira um circuito contínuo
// (ida por uma faixa, retorno pela outra e retornos em U nas pontas), então o
// carro que chega ao fim simplesmente continua rodando: não existe teleporte,
// não existe visible = false e ninguém desaparece na borda da cidade.
//
// Os semáforos continuam valendo: cada circuito conhece as linhas de parada
// dos cruzamentos que atravessa e usa a fase do sinal do eixo correspondente.

const CAR_LENGTH = 4.2;
const DETECTION = 46;
const STOP_MARGIN = 1.6;
const STRAIGHT_STEP = 1.8;
const ARC_STEPS = 14;
const STREET_LANE = 2.6;
const RING_LANE = 2.2;
const RING_CORNER = 6;

function signalColor(signal, axis) {
  if (axis === 'z') {
    if (signal.phase === 'zGreen') return 'green';
    if (signal.phase === 'zAmber') return 'amber';
    return 'red';
  }
  if (signal.phase === 'xGreen') return 'green';
  if (signal.phase === 'xAmber') return 'amber';
  return 'red';
}

// --- 1. Traçados ---------------------------------------------------------
function streetPoints(street, lane) {
  const from = Math.min(street.from, street.to);
  const to = Math.max(street.from, street.to);
  const points = [];
  const push = (along, lateral) => {
    if (street.axis === 'z') points.push({ x: street.offset + lateral, y: ROAD_Y, z: along });
    else points.push({ x: along, y: ROAD_Y, z: street.offset + lateral });
  };

  const outEnd = to - lane;
  for (let a = from; a < outEnd - 0.01; a += STRAIGHT_STEP) push(a, lane);
  for (let k = 1; k <= ARC_STEPS; k += 1) {
    const phi = (k / ARC_STEPS) * Math.PI;
    push(outEnd + lane * Math.sin(phi), lane * Math.cos(phi));
  }
  for (let a = outEnd - STRAIGHT_STEP; a > from + lane + 0.01; a -= STRAIGHT_STEP) push(a, -lane);
  for (let k = 1; k <= ARC_STEPS; k += 1) {
    const phi = (k / ARC_STEPS) * Math.PI;
    push(from + lane - lane * Math.sin(phi), -lane * Math.cos(phi));
  }
  return points;
}

function ringTraversal(ring, direction) {
  const lane = RING_LANE;
  const inset = direction > 0 ? lane : -lane;
  const x0 = ring.minX + inset;
  const x1 = ring.maxX - inset;
  const z0 = ring.minZ + inset;
  const z1 = ring.maxZ - inset;
  const radius = RING_CORNER;
  const points = [];
  const zones = [];
  let distance = 0;

  const push = (x, z) => {
    const last = points[points.length - 1];
    if (last) distance += Math.hypot(x - last.x, z - last.z);
    points.push({ x, y: ROAD_Y, z });
  };
  const straight = (ax, az, bx, bz) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      push(ax + (bx - ax) * t, az + (bz - az) * t);
    }
  };
  const corner = (cx, cz, from, to) => {
    const start = distance;
    for (let i = 0; i <= 6; i += 1) {
      const angle = from + ((to - from) * i) / 6;
      push(cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius);
    }
    zones.push([start, distance]);
  };

  straight(x0 + radius, z0, x1 - radius, z0);
  corner(x1 - radius, z0 + radius, -Math.PI / 2, 0);
  straight(x1, z0 + radius, x1, z1 - radius);
  corner(x1 - radius, z1 - radius, 0, Math.PI / 2);
  straight(x1 - radius, z1, x0 + radius, z1);
  corner(x0 + radius, z1 - radius, Math.PI / 2, Math.PI);
  straight(x0, z1 - radius, x0, z0 + radius);
  corner(x0 + radius, z0 + radius, Math.PI, Math.PI * 1.5);

  return { points, zones };
}

function attachStops(circuit, signals) {
  const { street, lane } = circuit;
  const from = Math.min(street.from, street.to);
  const to = Math.max(street.from, street.to);
  const outEnd = to - lane;
  const arc = Math.PI * lane;
  const returnStart = outEnd - from + arc;

  for (const signal of signals) {
    if (street.axis === 'z' && Math.abs(signal.x - street.offset) < 1.2) {
      const half = signal.hWidth / 2 + STOP_MARGIN;
      const out = signal.z - half;
      const back = signal.z + half;
      const sOut = out - from;
      if (sOut > 1 && sOut < outEnd - from - 1) {
        circuit.stops.push({ s: sOut, signal, axis: 'z' });
      }
      const sBack = returnStart + (outEnd - back);
      if (back < outEnd - 1 && sBack > returnStart + 1) {
        circuit.stops.push({ s: sBack, signal, axis: 'z' });
      }
    } else if (street.axis === 'x' && Math.abs(signal.z - street.offset) < 1.2) {
      const half = signal.vWidth / 2 + STOP_MARGIN;
      const out = signal.x - half;
      const back = signal.x + half;
      const sOut = out - from;
      if (sOut > 1 && sOut < outEnd - from - 1) {
        circuit.stops.push({ s: sOut, signal, axis: 'x' });
      }
      const sBack = returnStart + (outEnd - back);
      if (back < outEnd - 1 && sBack > returnStart + 1) {
        circuit.stops.push({ s: sBack, signal, axis: 'x' });
      }
    }
  }
}

export function createVehicleFlow(layout, lighting, signals) {
  const random = mulberry32(layout.config.seed + 515);
  const circuits = [];

  for (const street of layout.streets) {
    if (street.kind !== 'avenue' && street.kind !== 'street') continue;
    // A Avenida Central é o corredor do elevado: quem circula nela é o viaduto.
    if (street.axis === 'z' && Math.abs(street.offset) < 0.5) continue;
    const span = Math.abs(street.to - street.from);
    if (span < 60) continue;

    const lane = Math.min(STREET_LANE, street.width / 2 - 1.7);
    if (span < 2 * lane + 20) continue;

    const points = streetPoints(street, lane);
    const path = createClosedPath(points);
    const arc = Math.PI * lane;
    const straight = span - lane;
    const circuit = {
      name: `via-${street.axis}-${Math.round(street.offset)}`,
      kind: street.kind,
      axis: street.axis,
      street,
      lane,
      path,
      length: path.length,
      stops: [],
      turnZones: [
        [straight - 2, straight + arc + 2],
        [2 * straight + arc - 2, path.length],
      ],
      cars: [],
    };
    attachStops(circuit, signals);
    circuits.push(circuit);
  }

  if (layout.airportRing) {
    for (const direction of [1, -1]) {
      const traversal = ringTraversal(layout.airportRing, direction);
      const path = createClosedPath(traversal.points);
      const zones = traversal.zones.map(([a, b]) =>
        direction > 0 ? [a, b] : [path.length - b, path.length - a],
      );
      circuits.push({
        name: `anel-aeroporto-${direction > 0 ? 'horario' : 'anti-horario'}`,
        kind: 'ring',
        axis: null,
        ring: true,
        lane: RING_LANE,
        path,
        length: path.length,
        stops: [],
        turnZones: zones,
        cars: [],
      });
    }
  }

  // --- 2. Frota -----------------------------------------------------------
  const palette = ['#e4ecf4', '#cad9e8', '#3e5266', '#d8e8f2', '#7fd8e8', '#f2c14e', '#d9694f', '#2fb3b0', '#f4efe6', '#e8792f'];
  const busPalette = ['#c8322e', '#2c62a8', '#d94a3d', '#1f56a8'];
  let sedanIndex = 0;
  let busIndex = 0;
  let truckIndex = 0;

  for (const circuit of circuits) {
    const isAvenue = circuit.kind === 'avenue';
    const count = circuit.ring ? 8 : isAvenue ? 10 : 7;
    for (let k = 0; k < count; k += 1) {
      const type = isAvenue || circuit.ring ? (k === 2 ? 'bus' : 'car') : k === 3 ? 'truck' : 'car';
      const car = {
        progress: ((k + 0.35) / count) * circuit.length,
        speed: 7 + random() * 4,
        cruise: (circuit.ring ? 10 : 8.5) + random() * 4,
        type,
        length: type === 'bus' ? 9.8 : type === 'truck' ? 7.0 : CAR_LENGTH,
        color:
          type === 'bus'
            ? busPalette[busIndex % busPalette.length]
            : type === 'truck'
              ? ['#dfe4e8', '#c8d2dc', '#e8dcc0'][truckIndex % 3]
              : palette[sedanIndex % palette.length],
        slot: type === 'car' ? sedanIndex++ : type === 'bus' ? busIndex++ : truckIndex++,
      };
      circuit.cars.push(car);
    }
    circuit.cars.sort((a, b) => a.progress - b.progress);
  }

  // --- 3. Malhas ----------------------------------------------------------
  const bodyGeo = mergeToMesh(
    [boxAt(1.65, 0.56, 3.6, 0, 0.42, 0), boxAt(1.36, 0.42, 1.9, 0, 0.84, -0.1)],
    null,
  ).geometry;
  const lightGeo = mergeToMesh(
    [
      boxAt(1.4, 0.14, 0.1, 0, 0.46, 1.82),
      boxAt(1.4, 0.14, 0.1, 0, 0.46, -1.82),
    ],
    null,
  ).geometry;
  const busGeo = mergeToMesh(
    [
      boxAt(2.4, 2.5, 9.8, 0, 1.55, 0),
      boxAt(2.46, 0.95, 8.4, 0, 2.15, -0.2),
      boxAt(2.3, 0.32, 9.4, 0, 0.34, 0),
    ],
    null,
  ).geometry;
  const truckGeo = mergeToMesh(
    [
      boxAt(2.2, 1.9, 2.4, 0, 1.35, 2.2),
      boxAt(2.3, 2.3, 4.6, 0, 1.7, -1.1),
      boxAt(2.1, 0.35, 6.8, 0, 0.38, 0),
    ],
    null,
  ).geometry;

  const allCars = circuits.flatMap((circuit) => circuit.cars);
  const sedans = allCars.filter((car) => car.type === 'car');
  const buses = allCars.filter((car) => car.type === 'bus');
  const trucks = allCars.filter((car) => car.type === 'truck');

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.28, metalness: 0.65 });
  const heavyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42, metalness: 0.35 });
  const lightMat = new THREE.MeshStandardMaterial({
    color: '#b5f8ff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  if (lighting) lighting.registerEmissive(lightMat, 'neon');

  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';

  const bodyMesh = createInstancedMesh(
    bodyGeo,
    bodyMat,
    sedans.map(() => new THREE.Matrix4()),
    sedans.map((car) => car.color),
    'autonomous-vehicles',
  );
  const lightMesh = createInstancedMesh(
    lightGeo,
    lightMat,
    sedans.map(() => new THREE.Matrix4()),
    null,
    'vehicle-lights',
  );
  const busMesh = createInstancedMesh(
    busGeo,
    heavyMat,
    buses.map(() => new THREE.Matrix4()),
    buses.map((car) => car.color),
    'urban-buses',
  );
  const truckMesh = createInstancedMesh(
    truckGeo,
    heavyMat,
    trucks.map(() => new THREE.Matrix4()),
    trucks.map((car) => car.color),
    'city-trucks',
  );
  bodyMesh.castShadow = true;
  busMesh.castShadow = true;
  truckMesh.castShadow = true;

  const group = new THREE.Group();
  group.name = 'vehicle-flow';
  group.add(bodyMesh, lightMesh, busMesh, truckMesh);

  const pose = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, yaw: 0, pitch: 0 };

  function update(delta) {
    for (const circuit of circuits) {
      const length = circuit.length;
      const list = circuit.cars;
      const count = list.length;
      list.sort((a, b) => a.progress - b.progress);

      // Foto do início do quadro: a posição de cada carro é comparada com a
      // do companheiro à frente antes de qualquer movimento. Sem isso, um
      // carro que fecha a volta e reaparece no início do circuito seria lido
      // como "à frente" pelo carro de trás e o empurraria para o fim da pista.
      for (const car of list) car.frameStart = car.progress;

      for (let i = count - 1; i >= 0; i -= 1) {
        const car = list[i];
        const last = i === count - 1;
        const ahead = count > 1 ? list[(i + 1) % count] : null;

        let gap = Infinity;
        if (ahead) {
          gap = ahead.frameStart - car.frameStart + (last ? length : 0) - (ahead.length + 1.2);
        }

        let signalGap = Infinity;
        for (const stop of circuit.stops) {
          const aheadDistance = (stop.s - car.progress + length) % length;
          if (aheadDistance > DETECTION) continue;
          const color = signalColor(stop.signal, stop.axis);
          if (color === 'green') continue;
          if (color === 'amber' && aheadDistance < 2.5) continue;
          if (aheadDistance < signalGap) signalGap = aheadDistance;
          stop.signal.demand[stop.axis] += 1;
        }
        if (signalGap < gap) gap = signalGap;

        const turning = circuit.turnZones.some(
          ([from, to]) => car.progress >= from && car.progress <= to,
        );
        const cruise = car.cruise * (turning ? 0.45 : 1);
        const safeSpeed = Number.isFinite(gap)
          ? Math.sqrt(Math.max(0, 2 * 7.5 * Math.max(0, gap - 1.4)))
          : Infinity;
        const target = Math.min(cruise, safeSpeed);
        const rate = target > car.speed ? 4.2 : 11.5;
        car.speed = Math.max(
          0,
          car.speed + THREE.MathUtils.clamp(target - car.speed, -rate * delta, rate * delta),
        );
        car.progress += car.speed * delta;
        if (car.progress >= length) car.progress -= length;

        if (ahead) {
          const aheadProgress = ahead.frameStart + (last ? length : 0);
          const limit = aheadProgress - (ahead.length + 0.8);
          if (limit < length && car.progress > limit) {
            car.progress = limit < 0 ? limit + length : limit;
            car.speed = 0;
          }
        }
      }

      for (const car of list) {
        circuit.path.at(car.progress, pose);
        dummy.position.set(pose.x, pose.y, pose.z);
        dummy.rotation.set(pose.pitch, pose.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        if (car.type === 'bus') {
          busMesh.setMatrixAt(car.slot, dummy.matrix);
        } else if (car.type === 'truck') {
          truckMesh.setMatrixAt(car.slot, dummy.matrix);
        } else {
          bodyMesh.setMatrixAt(car.slot, dummy.matrix);
          lightMesh.setMatrixAt(car.slot, dummy.matrix);
        }
      }
    }

    bodyMesh.instanceMatrix.needsUpdate = true;
    lightMesh.instanceMatrix.needsUpdate = true;
    busMesh.instanceMatrix.needsUpdate = true;
    truckMesh.instanceMatrix.needsUpdate = true;
  }

  update(0);

  return {
    group,
    update,
    circuits,
    debug: { lanes: circuits },
    stats: {
      circuits: circuits.length,
      vehicles: allCars.length,
      buses: buses.length,
      trucks: trucks.length,
      stops: circuits.reduce((total, circuit) => total + circuit.stops.length, 0),
    },
  };
}
