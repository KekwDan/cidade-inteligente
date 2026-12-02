import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, mergeToMesh, paintGeometry } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { ROAD_Y } from './roads.js';

// Rede de trânsito urbano: semáforos sincronizados por eixo, controlador
// inteligente com extensão de verde por demanda, filas sem colisão e
// pedestres atravessando apenas no sinal vermelho dos veículos.

const GREEN_BASE = 14;
const GREEN_EXTENDED = 21;
const AMBER_TIME = 2.6;
const CAR_LENGTH = 4.2;
const DETECTION = 46;
const STOP_MARGIN = 1.6;

function streetKindAt(layout, axis, offset) {
  let kind = null;
  for (const street of layout.streets) {
    if (street.axis === axis && Math.abs(street.offset - offset) < 1) {
      if (!kind || street.kind === 'avenue') kind = street.kind;
    }
  }
  return kind;
}

function collectIntersections(layout) {
  // As ruas são recortadas nos cruzamentos, então usamos os segmentos de
  // asfalto e uma tolerância de meio lote viário para achar cada esquina.
  const vertical = layout.roadSegments.filter((segment) => segment.axis === 'z');
  const horizontal = layout.roadSegments.filter((segment) => segment.axis === 'x');
  const candidates = [];
  const seen = new Set();
  const JUNCTION_TOLERANCE = 12;

  for (const v of vertical) {
    const vFrom = Math.min(v.from, v.to) - JUNCTION_TOLERANCE;
    const vTo = Math.max(v.from, v.to) + JUNCTION_TOLERANCE;
    for (const h of horizontal) {
      const hFrom = Math.min(h.from, h.to) - JUNCTION_TOLERANCE;
      const hTo = Math.max(h.from, h.to) + JUNCTION_TOLERANCE;

      if (h.offset < vFrom || h.offset > vTo) continue;
      if (v.offset < hFrom || v.offset > hTo) continue;

      const vKind = streetKindAt(layout, 'z', v.offset);
      const hKind = streetKindAt(layout, 'x', h.offset);
      const major = vKind === 'avenue' || hKind === 'avenue';
      const secondary = vKind !== 'lane' || hKind !== 'lane';
      if (!major && !secondary) continue;
      if (vKind === 'alley' || hKind === 'alley') continue;

      const key = `${Math.round(v.offset)}:${Math.round(h.offset)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const score =
        (vKind === 'avenue' ? 120 : 0) +
        (hKind === 'avenue' ? 120 : 0) +
        v.width +
        h.width -
        Math.hypot(v.offset, h.offset) * 0.05;

      candidates.push({
        x: v.offset,
        z: h.offset,
        vWidth: v.width,
        hWidth: h.width,
        vKind,
        hKind,
        score,
        kind: 'street',
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // Distribui os semáforos pelos cruzamentos principais, evitando aglomerar.
  const chosen = [];
  for (const candidate of candidates) {
    if (chosen.length >= 16) break;
    if (chosen.some((other) => Math.hypot(other.x - candidate.x, other.z - candidate.z) < 24)) continue;
    chosen.push(candidate);
  }

  // Portal da avenida da orla, na chegada à esplanada sul.
  const avenue = layout.streets.find((street) => street.axis === 'z' && street.kind === 'avenue');
  if (avenue) {
    chosen.push({
      x: avenue.offset,
      z: layout.maxZ + 1.5,
      vWidth: avenue.width,
      hWidth: 15,
      kind: 'orla',
    });
  }

  return chosen;
}

function createSignals(layout, lighting) {
  const intersections = collectIntersections(layout);
  const group = new THREE.Group();
  group.name = 'traffic-signals';

  const poleParts = [];
  const headParts = [];
  const lampGeometry = new THREE.SphereGeometry(0.11, 8, 6);

  const lampMaterials = {
    red: new THREE.MeshStandardMaterial({ color: '#ff8d8d', emissive: '#ff2d3f', emissiveIntensity: 1.3, roughness: 0.3 }),
    amber: new THREE.MeshStandardMaterial({ color: '#ffe1a0', emissive: PALETTE.amber, emissiveIntensity: 1.2, roughness: 0.3 }),
    green: new THREE.MeshStandardMaterial({ color: '#a6ffe0', emissive: PALETTE.teal, emissiveIntensity: 1.3, roughness: 0.3 }),
  };
  if (lighting) {
    lighting.registerEmissive(lampMaterials.red, 'neon');
    lighting.registerEmissive(lampMaterials.amber, 'neon');
    lighting.registerEmissive(lampMaterials.green, 'neon');
  }

  const signals = intersections.map((intersection, index) => {
    const { x, z, vWidth, hWidth } = intersection;
    const vHalf = vWidth / 2;
    const hHalf = hWidth / 2;

    const corners = [
      [x - vHalf - 1.25, z - hHalf - 1.25],
      [x + vHalf + 1.25, z - hHalf - 1.25],
      [x - vHalf - 1.25, z + hHalf + 1.25],
      [x + vHalf + 1.25, z + hHalf + 1.25],
    ];

    const lampBuckets = {
      z: { red: [], amber: [], green: [] },
      x: { red: [], amber: [], green: [] },
    };

    for (const [px, pz] of corners) {
      poleParts.push(paintGeometry(new THREE.CylinderGeometry(0.09, 0.12, 3.9, 6).translate(px, 1.95, pz), '#39434f'));

      // Cabeça do eixo Z (frente para +/-Z) e do eixo X (frente para +/-X)
      headParts.push(paintGeometry(boxAt(0.3, 1.12, 0.24, px, 3.5, pz + 0.14), '#222a33'));
      headParts.push(paintGeometry(boxAt(0.24, 1.12, 0.3, px + 0.14, 3.5, pz), '#222a33'));

      for (let level = 0; level < 3; level += 1) {
        const y = 3.82 - level * 0.33;
        const key = level === 0 ? 'red' : level === 1 ? 'amber' : 'green';
        const lampZ = lampGeometry.clone();
        lampZ.translate(px, y, pz + 0.29);
        lampBuckets.z[key].push(lampZ);

        const lampX = lampGeometry.clone();
        lampX.translate(px + 0.29, y, pz);
        lampBuckets.x[key].push(lampX);
      }
    }

    const visual = {
      z: {},
      x: {},
    };
    for (const axis of ['z', 'x']) {
      for (const color of ['red', 'amber', 'green']) {
        const mesh = new THREE.Mesh(
          mergeToMesh(lampBuckets[axis][color], null).geometry,
          lampMaterials[color],
        );
        mesh.name = `traffic-lamp-${axis}-${color}-${index}`;
        group.add(mesh);
        visual[axis][color] = mesh;
      }
    }

    return {
      x,
      z,
      vWidth,
      hWidth,
      index,
      phase: index % 4 === 0 ? 'xGreen' : 'zGreen',
      timer: -(index % 5) * 3.2,
      extension: 0,
      demand: { z: 0, x: 0 },
      pedDemand: { z: 0, x: 0 },
      visual,
      offset: (index % 5) * 3.2,
    };
  });

  const poles = mergeToMesh(poleParts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.6 }), 'traffic-light-poles');
  poles.castShadow = true;
  const heads = mergeToMesh(headParts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.45 }), 'traffic-light-heads');
  heads.castShadow = true;
  group.add(poles, heads);

  return { group, signals, intersections };
}

function colorFor(signal, axis) {
  if (axis === 'z') {
    if (signal.phase === 'zGreen') return 'green';
    if (signal.phase === 'zAmber') return 'amber';
    return 'red';
  }
  if (signal.phase === 'xGreen') return 'green';
  if (signal.phase === 'xAmber') return 'amber';
  return 'red';
}

function stopCoordinate(signal, axis, dir) {
  if (axis === 'z') {
    const half = signal.hWidth / 2 + STOP_MARGIN;
    return dir > 0 ? signal.z - half : signal.z + half;
  }
  const half = signal.vWidth / 2 + STOP_MARGIN;
  return dir > 0 ? signal.x - half : signal.x + half;
}

function updateSignal(signal, delta) {
  signal.timer += delta;

  const greenTime = GREEN_BASE + signal.extension;
  if (signal.phase === 'zGreen' || signal.phase === 'xGreen') {
    const axis = signal.phase === 'zGreen' ? 'z' : 'x';
    const other = axis === 'z' ? 'x' : 'z';

    // Detecta fluxo: carros aguardando no eixo oposto ou pedestres esperando.
    if (signal.timer > GREEN_BASE - 1 && signal.timer < GREEN_EXTENDED + 0.5) {
      const waiting = signal.demand[other] > 0 || signal.pedDemand[other] > 0;
      if (waiting && signal.extension === 0) signal.extension = GREEN_EXTENDED - GREEN_BASE;
    }

    if (signal.timer >= greenTime) {
      signal.phase = axis === 'z' ? 'zAmber' : 'xAmber';
      signal.timer = 0;
    }
  } else if (signal.phase === 'zAmber' || signal.phase === 'xAmber') {
    if (signal.timer >= AMBER_TIME) {
      signal.phase = signal.phase === 'zAmber' ? 'xGreen' : 'zGreen';
      signal.timer = 0;
      signal.extension = 0;
    }
  }

  for (const axis of ['z', 'x']) {
    const color = colorFor(signal, axis);
    signal.visual[axis].red.visible = color === 'red';
    signal.visual[axis].amber.visible = color === 'amber';
    signal.visual[axis].green.visible = color === 'green';
  }
}

function createVehicleFleet(layout, lighting) {
  const random = mulberry32(layout.config.seed + 515);
  // A Avenida Central é o corredor do elevado: o tráfego dela corre sobre o
  // tabuleiro (createViaduct). Mantê-lo também no nível do asfalto faria os
  // carros atravessarem a rampa de acesso.
  const corridors = layout.streets
    .filter((street) => (street.kind === 'avenue' || street.kind === 'street') && street.to - street.from >= 60)
    .filter((street) => !(street.axis === 'z' && Math.abs(street.offset) < 0.5))
    .sort((a, b) => (a.kind === 'avenue' ? -1 : 1) - (b.kind === 'avenue' ? -1 : 1))
    .slice(0, 14);

  const lanes = [];
  const palette = ['#e4ecf4', '#cad9e8', '#3e5266', '#d8e8f2', '#7fd8e8', '#f2c14e', '#d9694f', '#2fb3b0', '#f4efe6', '#e8792f'];
  const busPalette = ['#c8322e', '#2c62a8', '#d94a3d', '#1f56a8'];
  let sedanIndex = 0;
  let busIndex = 0;
  let truckIndex = 0;

  for (const street of corridors) {
    const span = street.to - street.from;
    for (const dir of [1, -1]) {
      const lateral = dir > 0 ? -street.width * 0.23 : street.width * 0.23;
      const lane = {
        axis: street.axis,
        lanePos: street.offset + lateral,
        from: street.from,
        to: street.to,
        dir,
        span,
        cars: [],
      };
      const count = street.kind === 'avenue' ? 6 : 4;
      for (let k = 0; k < count; k += 1) {
        const progress = ((k + 0.4) / count) * span;
        const type = street.kind === 'avenue'
          ? (k === 2 ? 'bus' : 'car')
          : (k === 3 ? 'truck' : 'car');
        const car = {
          progress,
          s: dir > 0 ? street.from + progress : street.to - progress,
          speed: 6 + random() * 5,
          cruise: 8.5 + random() * 4.5,
          type,
          length: type === 'bus' ? 9.8 : type === 'truck' ? 7.0 : CAR_LENGTH,
          color: type === 'bus'
            ? busPalette[busIndex % busPalette.length]
            : type === 'truck'
              ? ['#dfe4e8', '#c8d2dc', '#e8dcc0'][truckIndex % 3]
              : palette[sedanIndex % palette.length],
          slot: type === 'car'
            ? sedanIndex++
            : type === 'bus'
              ? busIndex++
              : truckIndex++,
        };
        lane.cars.push(car);
      }
      lane.cars.sort((a, b) => a.progress - b.progress);
      lanes.push(lane);
    }
  }

  const bodyGeo = mergeToMesh(
    [
      boxAt(1.65, 0.56, 3.6, 0, 0.42, 0),
      boxAt(1.36, 0.42, 1.9, 0, 0.84, -0.1),
    ],
    null,
  ).geometry;
  const lightGeo = mergeToMesh(
    [
      boxAt(1.4, 0.14, 0.1, 0, 0.46, 1.82),
      boxAt(1.4, 0.14, 0.1, 0, 0.46, -1.82),
    ],
    null,
  ).geometry;

  // Ônibus urbanos (BRT / Grande Recife) e caminhões leves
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

  const sedans = lanes.flatMap((lane) => lane.cars).filter((car) => car.type === 'car');
  const buses = lanes.flatMap((lane) => lane.cars).filter((car) => car.type === 'bus');
  const trucks = lanes.flatMap((lane) => lane.cars).filter((car) => car.type === 'truck');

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
  group.name = 'traffic';
  group.add(bodyMesh, lightMesh, busMesh, truckMesh);

  return { group, lanes, bodyMesh, lightMesh, busMesh, truckMesh, dummy };
}

export function createTrafficNetwork(layout, lighting) {
  const { group: signalGroup, signals } = createSignals(layout, lighting);
  const fleet = createVehicleFleet(layout, lighting);
  const group = new THREE.Group();
  group.name = 'traffic-system';
  group.add(signalGroup, fleet.group);

  const { lanes, bodyMesh, lightMesh, busMesh, truckMesh, dummy } = fleet;

  function canCrossAt(signal, axis) {
    return (
      colorFor(signal, axis) === 'red' &&
      colorFor(signal, axis === 'z' ? 'x' : 'z') === 'green'
    );
  }

  function canCross(axis) {
    return signals.some((signal) => canCrossAt(signal, axis));
  }

  function requestPedestrianAt(signal, axis) {
    signal.pedDemand[axis] += 1;
  }

  // Tempo restante de verde no eixo perpendicular: janela segura para o
  // pedestre concluir a travessia antes do amarelo.
  function pedestrianWindow(signal, axis) {
    const phaseAxis = axis === 'z' ? 'x' : 'z';
    if (signal.phase !== `${phaseAxis}Green`) return 0;
    return Math.max(0, GREEN_BASE + signal.extension - signal.timer);
  }

  function requestPedestrian(axis) {
    for (const signal of signals) requestPedestrianAt(signal, axis);
  }

  function update(delta) {
    for (const signal of signals) {
      updateSignal(signal, delta);
      // Demanda é consumida a cada passo; carros e pedestres re-registram.
      signal.demand.z = 0;
      signal.demand.x = 0;
      signal.pedDemand.z = 0;
      signal.pedDemand.x = 0;
    }

    for (const lane of lanes) {
      lane.cars.sort((a, b) => a.progress - b.progress);

      for (let i = lane.cars.length - 1; i >= 0; i -= 1) {
        const car = lane.cars[i];
        const ahead = i === lane.cars.length - 1 ? null : lane.cars[i + 1];
        let gap = ahead ? ahead.progress - car.progress - (ahead.length ?? CAR_LENGTH) : Infinity;

        // Semáforos à frente no mesmo eixo
        let signalGap = Infinity;
        for (const signal of signals) {
          const onRoad = lane.axis === 'z'
            ? Math.abs(signal.x - lane.lanePos) < 9
            : Math.abs(signal.z - lane.lanePos) < 9;
          if (!onRoad) continue;
          const aheadDist = (stopCoordinate(signal, lane.axis, lane.dir) - car.s) * lane.dir;
          if (aheadDist < -1 || aheadDist > DETECTION) continue;

          const color = colorFor(signal, lane.axis);
          if (color === 'green') continue;
          if (color === 'amber' && aheadDist < 2.5) continue;
          signalGap = Math.min(signalGap, Math.max(0, aheadDist));
          signal.demand[lane.axis] += 1;
        }

        gap = Math.min(gap, signalGap);

        // Velocidade permitida respeitando fila e sinal vermelho.
        const safeSpeed = Number.isFinite(gap)
          ? Math.sqrt(Math.max(0, 2 * 7.5 * Math.max(0, gap - 1.4)))
          : Infinity;
        const target = Math.min(car.cruise, safeSpeed);
        const rate = target > car.speed ? 4.2 : 11.5;
        car.speed += THREE.MathUtils.clamp(target - car.speed, -rate * delta, rate * delta);
        car.speed = Math.max(0, car.speed);
        car.progress += car.speed * delta;

        // Trava física: nunca avança sobre a traseira do veículo à frente.
        if (ahead && ahead.progress > car.progress) {
          const limit = ahead.progress - (ahead.length + 0.8);
          if (car.progress > limit) {
            car.progress = Math.max(0, limit);
            car.speed = 0;
          }
        }

        if (car.progress > lane.span) {
          // Só reinicia na origem se houver espaço livre para o próprio veículo.
          const startBlocked = lane.cars.some(
            (other) => other !== car && other.progress < car.length + 8,
          );
          if (!startBlocked) {
            car.progress = 0;
            car.speed = car.cruise * 0.6;
          } else {
            car.progress = lane.span;
            car.speed = 0;
          }
        }
        car.s = lane.dir > 0 ? lane.from + car.progress : lane.to - car.progress;
      }

      for (const car of lane.cars) {
        if (lane.axis === 'z') {
          dummy.position.set(lane.lanePos, ROAD_Y, car.s);
          dummy.rotation.set(0, lane.dir > 0 ? 0 : Math.PI, 0);
        } else {
          dummy.position.set(car.s, ROAD_Y, lane.lanePos);
          dummy.rotation.set(0, lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
        }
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
    signals,
    canCross,
    canCrossAt,
    requestPedestrian,
    requestPedestrianAt,
    pedestrianWindow,
    debug: { lanes, signals },
    stats: {
      signals: signals.length,
      vehicles: lanes.reduce((total, lane) => total + lane.cars.length, 0),
      buses: lanes.reduce(
        (total, lane) => total + lane.cars.filter((car) => car.type === 'bus').length,
        0,
      ),
      trucks: lanes.reduce(
        (total, lane) => total + lane.cars.filter((car) => car.type === 'truck').length,
        0,
      ),
    },
  };
}
