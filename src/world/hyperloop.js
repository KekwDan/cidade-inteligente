import * as THREE from 'three';
import { PALETTE } from '../config.js';
import {
  boxAt,
  createInstancedMesh,
  mergeToMesh,
  paintGeometry,
} from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Trem-bala em tubo translúcido sobre o eixo da Avenida do Porto. O traçado é
// um circuito fechado (duas retas sobre a avenida + dois retornos semicirculares
// nas pontas), então o comboio nunca desaparece nem trava no fim da linha.

const TUBE_Y = 15;
const TUBE_RADIUS = 3.2;
const HALF_SPAN = 246;
const LEG_SOUTH = 153;
const LEG_NORTH = 167;
const TURN_RADIUS = 7;
const SUPPORT_STEP = 36;
const CAR_COUNT = 5;
const CAR_SPACING = 7.4;
const TRAIN_SPEED = 34;

function buildTrackCurve() {
  const points = [];
  const add = (x, z) => {
    const last = points[points.length - 1];
    if (!last || Math.hypot(x - last.x, z - last.z) > 0.4) {
      points.push(new THREE.Vector3(x, TUBE_Y, z));
    }
  };

  for (let x = -HALF_SPAN; x <= HALF_SPAN; x += 6) add(x, LEG_NORTH);
  for (let a = -Math.PI / 2; a <= Math.PI / 2; a += 0.08) {
    add(HALF_SPAN + Math.cos(a) * TURN_RADIUS, 160 + Math.sin(a) * TURN_RADIUS);
  }
  for (let x = HALF_SPAN; x >= -HALF_SPAN; x -= 6) add(x, LEG_SOUTH);
  for (let a = Math.PI / 2; a <= (Math.PI * 3) / 2; a += 0.08) {
    add(-HALF_SPAN + Math.cos(a) * TURN_RADIUS, 160 + Math.sin(a) * TURN_RADIUS);
  }

  return new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.5);
}

function buildTube(curve, length) {
  const group = new THREE.Group();

  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 420, TUBE_RADIUS, 12, true),
    new THREE.MeshPhysicalMaterial({
      color: '#bfe9f2',
      transmission: 0.4,
      transparent: true,
      opacity: 0.17,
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

  // Anéis estruturais ao longo do tubo.
  const ringCount = Math.max(24, Math.floor(length / 9));
  const ringGeo = new THREE.TorusGeometry(TUBE_RADIUS + 0.16, 0.12, 6, 20);
  const ringMats = [];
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
    ringMats.push(i);
  }
  ringMesh.castShadow = true;
  group.add(ringMesh);

  // Faixa luminosa contínua na base do tubo.
  const glowPoints = 180;
  const glowMatrices = new Array(glowPoints).fill(0).map(() => new THREE.Matrix4());
  const glowGeo = new THREE.BoxGeometry(0.34, 0.06, 5.6);
  const glowMesh = createInstancedMesh(
    glowGeo,
    new THREE.MeshStandardMaterial({
      color: '#eafcff',
      emissive: PALETTE.cyan,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    }),
    glowMatrices,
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

function buildSupports() {
  const parts = [];
  const columnHeight = TUBE_Y - TUBE_RADIUS - 0.4;

  for (let x = -HALF_SPAN + 12; x <= HALF_SPAN - 12; x += SUPPORT_STEP) {
    for (const z of [149.9, 170.1]) {
      const column = new THREE.CylinderGeometry(0.42, 0.55, columnHeight, 8);
      column.translate(x, columnHeight / 2, z);
      parts.push(paintGeometry(column, '#c9d6e2'));
      const base = new THREE.CylinderGeometry(0.78, 0.92, 0.5, 8);
      base.translate(x, 0.25, z);
      parts.push(paintGeometry(base, '#7d8896'));
    }
    const beam = boxAt(0.7, 0.55, 21.4, x, columnHeight + 0.2, 160);
    parts.push(paintGeometry(beam, '#b8c6d3'));
    const accent = boxAt(0.5, 0.1, 20.6, x, columnHeight + 0.5, 160);
    parts.push(paintGeometry(accent, '#8fdcff'));
  }

  // Pilares de apoio dos retornos nas pontas.
  for (const x of [HALF_SPAN + TURN_RADIUS, -HALF_SPAN - TURN_RADIUS]) {
    const column = new THREE.CylinderGeometry(0.6, 0.8, columnHeight, 8);
    column.translate(x, columnHeight / 2, 160);
    parts.push(paintGeometry(column, '#c9d6e2'));
    const cap = boxAt(3.2, 0.4, 5.2, x, columnHeight + 0.2, 160);
    parts.push(paintGeometry(cap, '#b8c6d3'));
  }

  const mesh = mergeToMesh(
    parts,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.55 }),
    'hyperloop-supports',
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildTrain() {
  const shell = mergeToMesh(
    [
      // Fuselagem alongada (eixo +z é a frente).
      new THREE.CapsuleGeometry(1.12, 5.2, 5, 14).rotateX(Math.PI / 2).scale(1, 0.86, 1),
      // Bico aerodinâmico.
      new THREE.ConeGeometry(1.02, 2.5, 14).rotateX(Math.PI / 2).translate(0, 0, 3.9),
      // Cabine panorâmica.
      new THREE.SphereGeometry(0.95, 12, 8).scale(1, 0.55, 1.6).translate(0, 0.62, 1.9),
      // Saia inferior.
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
  const random = mulberry32((layout.config?.seed ?? 1) + 5150);

  const curve = buildTrackCurve();
  const length = curve.getLength();

  const { group: tubeGroup } = buildTube(curve, length);
  group.add(tubeGroup);
  group.add(buildSupports());

  // Comboio articulado.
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
    const bodyMesh = new THREE.Mesh(shell, shellMat);
    const glowMesh = new THREE.Mesh(glow, glowMat);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.28, 0.2, 3.4),
      accentMat,
    );
    stripe.position.set(0, 0.16, -0.2);
    car.add(bodyMesh, glowMesh, stripe);
    car.scale.setScalar(i === 0 ? 1 : 0.98);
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

      // Inclinação suave nas curvas dos retornos.
      curve.getTangentAt((t + 0.004) % 1, ahead);
      const turn = ahead.x * tangent.z - ahead.z * tangent.x;
      car.rotateZ(THREE.MathUtils.clamp(turn * 5.5, -0.22, 0.22));
    }
  }

  update(0);

  return {
    group,
    update,
    stats: {
      length: Math.round(length),
      cars: cars.length,
      supports: Math.floor((HALF_SPAN * 2) / SUPPORT_STEP),
      glowMat,
    },
  };
}
