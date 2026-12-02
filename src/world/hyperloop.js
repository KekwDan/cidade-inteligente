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
  let progress = 0;

  function update(delta) {
    progress = (progress + (TRAIN_SPEED * delta) / length) % 1;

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
  };

  return {
    group,
    update,
    stats: {
      length: Math.round(length),
      cars: cars.length,
      supports: supports.spots.length,
      loop: { minX: -LEG, maxX: LEG, minZ: -LEG, maxZ: LEG },
      glowMat,
    },
  };
}
