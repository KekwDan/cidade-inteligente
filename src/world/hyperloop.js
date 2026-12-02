import * as THREE from 'three';
import { PALETTE } from '../config.js';
import {
  boxAt,
  createInstancedMesh,
  mergeToMesh,
  paintGeometry,
} from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Trem-bala em tubo translúcido: circuito fechado que dá a volta no centro da
// cidade pelas avenidas x = ±160 e z = ±160, com curvas amplas dentro dos
// cruzamentos. Os pórticos de apoio ficam sempre nas calçadas/canteiros — nunca
// sobre a pista — e desaparecem nos cruzamentos, onde o tubo vence o vão.

const TUBE_Y = 15;
const TUBE_RADIUS = 3.2;
const LEG = 160;
const CORNER_RADIUS = 12;
const SUPPORT_STEP = 34;
const SUPPORT_SKIP = 14;
const CAR_COUNT = 5;
const CAR_SPACING = 8.6;
const TRAIN_SPEED = 34;

const STREET_OFFSETS = [-160, -80, 0, 80, 160];

function buildTrackCurve() {
  const points = [];
  const add = (x, z) => {
    const last = points[points.length - 1];
    if (!last || Math.hypot(x - last.x, z - last.z) > 0.4) {
      points.push(new THREE.Vector3(x, TUBE_Y, z));
    }
  };

  const straightEnd = LEG - CORNER_RADIUS;
  const corner = (cx, cz, from, to) => {
    const steps = 14;
    for (let i = 0; i <= steps; i += 1) {
      const a = THREE.MathUtils.lerp(from, to, i / steps);
      add(cx + Math.cos(a) * CORNER_RADIUS, cz + Math.sin(a) * CORNER_RADIUS);
    }
  };

  // Sul (z = 160) no sentido +x, contorna o canto sudeste para o leste.
  for (let x = -straightEnd; x <= straightEnd; x += 6) add(x, LEG);
  corner(straightEnd, straightEnd, Math.PI / 2, 0);
  // Leste (x = 160) no sentido -z.
  for (let z = straightEnd; z >= -straightEnd; z -= 6) add(LEG, z);
  corner(straightEnd, -straightEnd, 0, -Math.PI / 2);
  // Norte (z = -160) no sentido -x.
  for (let x = straightEnd; x >= -straightEnd; x -= 6) add(x, -LEG);
  corner(-straightEnd, -straightEnd, -Math.PI / 2, -Math.PI);
  // Oeste (x = -160) no sentido +z.
  for (let z = -straightEnd; z <= straightEnd; z += 6) add(-LEG, z);
  corner(-straightEnd, straightEnd, Math.PI, Math.PI / 2);

  return new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.5);
}

function buildTube(curve, length) {
  const group = new THREE.Group();

  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 520, TUBE_RADIUS, 12, true),
    new THREE.MeshPhysicalMaterial({
      color: '#bfe9f2',
      transmission: 0.4,
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    }),
  );
  tube.name = 'hyperloop-tube-glass';
  tube.renderOrder = 2;
  group.add(tube);

  const ringCount = Math.max(40, Math.floor(length / 9));
  const ringGeo = new THREE.TorusGeometry(TUBE_RADIUS + 0.16, 0.12, 6, 20);
  const ringMesh = createInstancedMesh(
    ringGeo,
    new THREE.MeshStandardMaterial({ color: '#dce8f2', roughness: 0.35, metalness: 0.7 }),
    new Array(ringCount).fill(0).map(() => new THREE.Matrix4()),
    null,
    'hyperloop-rings',
  );
  const dummy = new THREE.Object3D();
  const tangent = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < ringCount; i += 1) {
    const t = i / ringCount;
    curve.getPointAt(t, dummy.position);
    curve.getTangentAt(t, tangent);
    dummy.quaternion.setFromUnitVectors(zAxis, tangent);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ringMesh.setMatrixAt(i, dummy.matrix);
  }
  ringMesh.castShadow = true;
  group.add(ringMesh);

  const glowPoints = 220;
  const glowMesh = createInstancedMesh(
    new THREE.BoxGeometry(0.34, 0.06, 5.6),
    new THREE.MeshStandardMaterial({
      color: '#eafcff',
      emissive: PALETTE.cyan,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    }),
    new Array(glowPoints).fill(0).map(() => new THREE.Matrix4()),
    null,
    'hyperloop-glow',
  );
  const glowDummy = new THREE.Object3D();
  for (let i = 0; i < glowPoints; i += 1) {
    const t = i / glowPoints;
    curve.getPointAt(t, glowDummy.position);
    curve.getTangentAt(t, tangent);
    glowDummy.quaternion.setFromUnitVectors(zAxis, tangent);
    glowDummy.position.y -= TUBE_RADIUS - 0.12;
    glowDummy.updateMatrix();
    glowMesh.setMatrixAt(i, glowDummy.matrix);
  }
  group.add(glowMesh);

  return { group, glowMat: glowMesh.material };
}

// Um pórtico local: duas colunas na calçada + travessa sob o tubo.
function portalGeometry(halfSpan) {
  const columnHeight = TUBE_Y - TUBE_RADIUS - 0.4;
  const parts = [];
  for (const side of [-1, 1]) {
    const column = new THREE.CylinderGeometry(0.4, 0.52, columnHeight, 8);
    column.translate(side * halfSpan, columnHeight / 2, 0);
    parts.push(paintGeometry(column, '#c9d6e2'));
    const base = new THREE.CylinderGeometry(0.72, 0.86, 0.45, 8);
    base.translate(side * halfSpan, 0.225, 0);
    parts.push(paintGeometry(base, '#7d8896'));
  }
  parts.push(paintGeometry(boxAt(halfSpan * 2 + 0.8, 0.55, 0.7, 0, columnHeight + 0.2, 0), '#b8c6d3'));
  parts.push(paintGeometry(boxAt(halfSpan * 2 + 0.4, 0.1, 0.5, 0, columnHeight + 0.52, 0), '#8fdcff'));
  return mergeToMesh(
    parts,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.55 }),
    'hyperloop-portal',
  ).geometry;
}

function buildSupports() {
  const spots = [];
  const nearCross = (value) => STREET_OFFSETS.some((offset) => Math.abs(value - offset) < SUPPORT_SKIP);
  const straightEnd = LEG - CORNER_RADIUS;

  // Sul (z = 160, avenida de 16 m): colunas 10.2 m do eixo, na calçada.
  for (let x = -straightEnd + 16; x <= straightEnd - 16; x += SUPPORT_STEP) {
    if (!nearCross(x)) spots.push({ x, z: LEG, rotY: Math.PI / 2, wide: true });
  }
  // Leste e oeste (x = ±160, ruas de 10 m): colunas 6.6 m do eixo.
  for (let z = straightEnd - 16; z >= -straightEnd + 16; z -= SUPPORT_STEP) {
    if (!nearCross(z)) spots.push({ x: LEG, z, rotY: 0, wide: false });
  }
  // Norte (z = -160, rua de 10 m).
  for (let x = straightEnd - 16; x >= -straightEnd + 16; x -= SUPPORT_STEP) {
    if (!nearCross(x)) spots.push({ x, z: -LEG, rotY: Math.PI / 2, wide: false });
  }
  for (let z = -straightEnd + 16; z <= straightEnd - 16; z += SUPPORT_STEP) {
    if (!nearCross(z)) spots.push({ x: -LEG, z, rotY: 0, wide: false });
  }

  const narrowGeo = portalGeometry(6.6);
  const wideGeo = portalGeometry(10.2);
  const mats = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0.55,
  });

  const narrow = spots.filter((spot) => !spot.wide);
  const wide = spots.filter((spot) => spot.wide);
  const dummy = new THREE.Object3D();
  const build = (list, geo, name) => {
    const mesh = new THREE.InstancedMesh(
      geo,
      mats,
      Math.max(1, list.length),
    );
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    list.forEach((spot, index) => {
      dummy.position.set(spot.x, 0, spot.z);
      dummy.rotation.set(0, spot.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.count = list.length;
    mesh.instanceMatrix.needsUpdate = true;
    return mesh;
  };

  return {
    group: [build(narrow, narrowGeo, 'hyperloop-supports-narrow'), build(wide, wideGeo, 'hyperloop-supports-wide')],
    spots,
  };
}

// Três estações na reta do circuito. O trem reduz, para, espera o embarque e
// segue. Torre de acesso e apoios ficam sempre na calçada.
const STATIONS = [
  { t: 0.086, towerX: 10.2, name: 'CENTRO' },
  { t: 0.28, towerX: 6.6, name: 'PORTO DIGITAL' },
  { t: 0.57, towerX: 6.6, name: 'NORTE' },
];

const PLATFORM_X = 4.9;
const PLATFORM_Y = 13.9;
const PLATFORM_LENGTH = 24;

function buildStations(curve, length) {
  const group = new THREE.Group();
  group.name = 'hyperloop-stations';
  const stations = [];
  const metalParts = [];
  const glassParts = [];
  const glowParts = [];
  const accentParts = [];
  const railParts = [];

  for (const def of STATIONS) {
    const s = def.t * length;
    const point = curve.getPointAt(s / length);
    const tangent = curve.getTangentAt(s / length);
    const yaw = Math.atan2(tangent.x, tangent.z);
    const lateral = { x: tangent.z, z: -tangent.x };
    const half = PLATFORM_LENGTH / 2;

    // Placa de piso da plataforma (ao lado do tubo) e passarela até a torre.
    metalParts.push(
      paintGeometry(
        boxAt(2.9, 0.34, PLATFORM_LENGTH, PLATFORM_X, PLATFORM_Y, 0).rotateY(0),
        '#b9c4cf',
      ),
    );
    metalParts.push(
      paintGeometry(
        boxAt(2.4, 0.3, 4.4, (PLATFORM_X + def.towerX) / 2, PLATFORM_Y, 0),
        '#aab6c2',
      ),
    );

    // Torre de acesso (elevador) apoiada na calçada.
    metalParts.push(
      paintGeometry(boxAt(1.3, PLATFORM_Y, 3.0, def.towerX, PLATFORM_Y / 2, 0), '#98a6b4'),
    );
    glassParts.push(
      paintGeometry(boxAt(3.2, PLATFORM_Y - 0.4, 4.4, def.towerX, PLATFORM_Y / 2, 0), '#cfeaf2'),
    );
    metalParts.push(
      paintGeometry(boxAt(3.4, 0.4, 4.6, def.towerX, PLATFORM_Y + 0.2, 0), '#8f9dab'),
    );
    // Hall de entrada no térreo.
    metalParts.push(
      paintGeometry(boxAt(3.8, 0.25, 5.2, def.towerX, 3.6, 0), '#8f9dab'),
    );
    glowParts.push(
      paintGeometry(boxAt(0.14, 0.12, 4.4, def.towerX - 1.62, 3.5, 0), '#e8fbff'),
    );

    // Cobertura de vidro e nervuras.
    glassParts.push(
      paintGeometry(boxAt(5.2, 0.14, PLATFORM_LENGTH + 2, 6.2, PLATFORM_Y + 4.8, 0), '#d8f2f8'),
    );
    for (let z = -half; z <= half; z += 4) {
      metalParts.push(
        paintGeometry(boxAt(5.4, 0.12, 0.22, 6.2, PLATFORM_Y + 4.7, z), '#7e8b98'),
      );
    }
    for (const z of [-half + 1, half - 1]) {
      metalParts.push(
        paintGeometry(new THREE.CylinderGeometry(0.09, 0.11, 4.8, 6).translate(8.6, PLATFORM_Y + 2.4, z), '#8b98a5'),
      );
    }

    // Guarda-corpo do fundo da plataforma.
    for (let z = -half; z <= half; z += 3) {
      railParts.push(
        paintGeometry(boxAt(0.07, 1.1, 0.07, 6.32, PLATFORM_Y + 0.72, z), '#4a5765'),
      );
    }
    railParts.push(
      paintGeometry(boxAt(0.06, 0.07, PLATFORM_LENGTH, 6.32, PLATFORM_Y + 1.26, 0), '#4a5765'),
    );

    // Faixa luminosa na borda e portais de embarque ligando plataforma e tubo.
    glowParts.push(
      paintGeometry(boxAt(0.1, 0.05, PLATFORM_LENGTH, 3.52, PLATFORM_Y + 0.19, 0), '#e8fbff'),
    );
    for (const z of [-7, 0, 7]) {
      accentParts.push(
        paintGeometry(boxAt(1.9, 2.3, 0.16, 3.9, PLATFORM_Y + 1.2, z - 1.5), '#1f6f7d'),
      );
      accentParts.push(
        paintGeometry(boxAt(1.9, 2.3, 0.16, 3.9, PLATFORM_Y + 1.2, z + 1.5), '#1f6f7d'),
      );
      glowParts.push(
        paintGeometry(boxAt(1.7, 0.08, 0.12, 3.9, PLATFORM_Y + 2.3, z - 1.5), '#eaf7fa'),
      );
    }

    // Placa da estação sobre a plataforma.
    accentParts.push(
      paintGeometry(boxAt(0.14, 0.9, 3.6, 5.6, PLATFORM_Y + 2.9, 0), '#1f6f7d'),
    );
    glowParts.push(
      paintGeometry(boxAt(0.16, 0.1, 2.6, 5.6, PLATFORM_Y + 3.2, 0), '#eaf7fa'),
    );

    const stationGroup = new THREE.Group();
    stationGroup.position.set(point.x, 0, point.z);
    stationGroup.rotation.y = yaw;
    stationGroup.add(
      mergeToMesh(metalParts.splice(0), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.5 }), `hyperloop-station-metal-${def.name}`),
      mergeToMesh(railParts.splice(0), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.65 }), `hyperloop-station-rail-${def.name}`),
      mergeToMesh(accentParts.splice(0), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 }), `hyperloop-station-accent-${def.name}`),
      mergeToMesh(glassParts.splice(0), new THREE.MeshPhysicalMaterial({ color: '#d7f4fb', transparent: true, opacity: 0.22, roughness: 0.06, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false, clearcoat: 0.5 }), `hyperloop-station-glass-${def.name}`),
      mergeToMesh(glowParts.splice(0), stationGlowMaterial(), `hyperloop-station-glow-${def.name}`),
    );
    group.add(stationGroup);

    stations.push({
      name: def.name,
      s,
      t: s / length,
      x: point.x + lateral.x * PLATFORM_X,
      z: point.z + lateral.z * PLATFORM_X,
      y: PLATFORM_Y + 0.17,
      yaw,
      towerX: def.towerX,
      ground: { x: point.x + lateral.x * def.towerX, z: point.z + lateral.z * def.towerX },
    });
  }

  return { group, stations };
}

let stationGlowCache = null;
function stationGlowMaterial() {
  if (!stationGlowCache) {
    stationGlowCache = new THREE.MeshStandardMaterial({
      color: '#eafcff',
      emissive: PALETTE.cyan,
      emissiveIntensity: 1.2,
      roughness: 0.3,
    });
  }
  return stationGlowCache;
}

function buildTrain() {
  const shell = mergeToMesh(
    [
      new THREE.CapsuleGeometry(1.12, 5.2, 5, 14).rotateX(Math.PI / 2).scale(1, 0.86, 1),
      new THREE.ConeGeometry(1.02, 2.5, 14).rotateX(Math.PI / 2).translate(0, 0, 3.9),
      new THREE.SphereGeometry(0.95, 12, 8).scale(1, 0.55, 1.6).translate(0, 0.62, 1.9),
      new THREE.BoxGeometry(1.5, 0.24, 6.4).translate(0, -0.86, 0),
    ],
    null,
  ).geometry;

  const glow = mergeToMesh(
    [
      new THREE.BoxGeometry(1.9, 0.07, 0.18).translate(0, 0.38, 4.6),
      new THREE.BoxGeometry(0.12, 0.09, 5.0).translate(-1.0, 0.18, -0.1),
      new THREE.BoxGeometry(0.12, 0.09, 5.0).translate(1.0, 0.18, -0.1),
      new THREE.BoxGeometry(1.25, 0.05, 5.4).translate(0, -0.93, 0),
    ],
    null,
  ).geometry;

  return { shell, glow };
}

export function createHyperloop(layout, lighting) {
  const group = new THREE.Group();
  group.name = 'hyperloop';

  const curve = buildTrackCurve();
  const length = curve.getLength();

  const { group: tubeGroup } = buildTube(curve, length);
  group.add(tubeGroup);
  const supports = buildSupports();
  group.add(...supports.group);
  const stationBuild = buildStations(curve, length);
  group.add(stationBuild.group);
  if (lighting) lighting.registerEmissive(stationGlowMaterial(), 'lamp');

  const { shell, glow } = buildTrain();
  const shellMat = new THREE.MeshStandardMaterial({
    color: '#eef6fa',
    roughness: 0.22,
    metalness: 0.6,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#1f4d6b',
    roughness: 0.3,
    metalness: 0.5,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#d8fbff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  if (lighting) lighting.registerEmissive(glowMat, 'neon');

  const cars = [];
  for (let i = 0; i < CAR_COUNT; i += 1) {
    const car = new THREE.Group();
    car.add(new THREE.Mesh(shell, shellMat), new THREE.Mesh(glow, glowMat));
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.2, 3.4), accentMat);
    stripe.position.set(0, 0.16, -0.2);
    car.add(stripe);
    group.add(car);
    cars.push(car);
  }

  const spacingT = CAR_SPACING / length;
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);

  // Paradas: aproxima freando, para na plataforma, espera o embarque e segue.
  const stops = stationBuild.stations.map((station) => station.s);
  let distance = 0;
  let nextStop = 0;
  let dwell = 0;
  let speed = TRAIN_SPEED;

  function update(delta) {
    let toStop = stops[nextStop] - distance;
    if (toStop < 0) toStop += length;

    if (dwell > 0) {
      speed = 0;
      dwell -= delta;
      if (dwell <= 0) nextStop = (nextStop + 1) % stops.length;
    } else {
      const braking = Math.sqrt(Math.max(0, 2 * 1.3 * Math.max(0, toStop - 0.5)));
      const target = Math.min(TRAIN_SPEED, braking + 0.2);
      speed += THREE.MathUtils.clamp(target - speed, -7 * delta, 4 * delta);
      speed = Math.max(0, speed);
      if (distance + speed * delta >= stops[nextStop] && toStop < 1.6) {
        speed = 0;
        dwell = 5.5;
      }
    }

    distance = (distance + speed * delta) % length;
    const progress = distance / length;

    for (let i = 0; i < cars.length; i += 1) {
      const t = (progress - i * spacingT + 1) % 1;
      const car = cars[i];
      curve.getPointAt(t, point);
      curve.getTangentAt(t, tangent);
      car.position.copy(point);
      car.quaternion.setFromUnitVectors(zAxis, tangent);

      curve.getTangentAt((t + 0.004) % 1, ahead);
      const turn = ahead.x * tangent.z - ahead.z * tangent.x;
      car.rotateZ(THREE.MathUtils.clamp(turn * 5.5, -0.2, 0.2));
    }
  }

  update(0);

  layout.hyperloop = {
    curve,
    length,
    supportSpots: supports.spots,
    stations: stationBuild.stations,
  };

  return {
    group,
    update,
    stats: {
      length: Math.round(length),
      cars: cars.length,
      supports: supports.spots.length,
      stations: stationBuild.stations.length,
      loop: { minX: -LEG, maxX: LEG, minZ: -LEG, maxZ: LEG },
      glowMat,
    },
  };
}
