import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { createInstancedMesh, mergeToMesh, paintGeometry } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Tráfego aéreo futurístico: veículos compactos em três corredores de altitude
// distinta, todos em loops fechados (sem ponto de fuga) e acima da cobertura
// mais alta da cidade (~81 m), para não cruzar torres, viadutos nem o pátio do
// aeroporto. O roll vem da curvatura da rota, como um banco de aeronave.

const CRUISE = 26;
const CAR_COUNT = 7;

const ROUTES = [
  {
    name: 'corredor-central',
    altitude: 92,
    color: '#7fe8ff',
    points: [
      [16, -210], [16, -60], [18, 60], [16, 190],
      [-16, 210], [-18, 80], [-16, -70], [-14, -200],
    ],
  },
  {
    name: 'orla',
    altitude: 112,
    color: '#ffd27a',
    points: [
      [64, 292], [20, 300], [-24, 296], [-72, 286],
      [-118, 272], [-150, 250], [-110, 218], [-60, 224],
      [-8, 234], [44, 240], [88, 254], [96, 274],
    ],
  },
  {
    name: 'eixo-comercial',
    altitude: 132,
    color: '#ff9bd8',
    points: [
      [196, 70], [90, 74], [-20, 78], [-150, 84],
      [-196, 104], [-150, 116], [-10, 110], [110, 108], [198, 102],
    ],
  },
];

export function buildFlyingCarGeometries() {
  const body = mergeToMesh(
    [
      // Fuselagem compacta em pílula achatada.
      new THREE.CapsuleGeometry(0.62, 2.4, 4, 10).rotateX(Math.PI / 2).scale(1.15, 0.62, 1),
      // Cabine/visão dianteira.
      new THREE.SphereGeometry(0.52, 10, 7).scale(1.1, 0.5, 1.35).translate(0, 0.26, 0.35),
      // Propulsores laterais.
      new THREE.CylinderGeometry(0.28, 0.34, 1.5, 8).rotateX(Math.PI / 2).translate(-0.82, 0.02, -0.1),
      new THREE.CylinderGeometry(0.28, 0.34, 1.5, 8).rotateX(Math.PI / 2).translate(0.82, 0.02, -0.1),
      // Aletas traseiras.
      new THREE.BoxGeometry(1.9, 0.08, 0.7).translate(0, 0.1, -1.5),
      new THREE.BoxGeometry(0.1, 0.5, 0.8).translate(0, 0.34, -1.6),
    ],
    null,
  ).geometry;

  const glow = mergeToMesh(
    [
      new THREE.BoxGeometry(1.55, 0.055, 0.1).translate(0, 0.02, 1.42),
      new THREE.BoxGeometry(0.16, 0.1, 1.2).translate(-0.84, 0.02, -0.9),
      new THREE.BoxGeometry(0.16, 0.1, 1.2).translate(0.84, 0.02, -0.9),
      new THREE.BoxGeometry(0.5, 0.09, 0.1).translate(0, 0.16, -1.86),
      new THREE.BoxGeometry(0.7, 0.04, 0.06).translate(0, 0.06, 0.9),
    ],
    null,
  ).geometry;

  return { body, glow };
}

export function createSkyTraffic(layout, lighting) {
  const group = new THREE.Group();
  group.name = 'sky-traffic';
  const random = mulberry32((layout.config?.seed ?? 1) + 8871);

  const routes = ROUTES.map((route) => {
    const curve = new THREE.CatmullRomCurve3(
      route.points.map(([x, z]) => new THREE.Vector3(x, route.altitude, z)),
      true,
      'catmullrom',
      0.5,
    );
    return { ...route, curve, length: curve.getLength() };
  });

  const { body, glow } = buildFlyingCarGeometries();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.24,
    metalness: 0.72,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#d8fbff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  if (lighting) lighting.registerEmissive(glowMat, 'neon');

  const palette = ['#dfe9f2', '#a9d8e8', '#2f3d4f', '#f2c14e', '#e8792f', '#7fd8e8', '#f4efe6'];
  const fleet = [];
  for (const route of routes) {
    for (let i = 0; i < CAR_COUNT; i += 1) {
      fleet.push({
        route,
        t: (i + route.points.length * 0.03) / CAR_COUNT + random() * 0.03,
        speed: CRUISE + random() * 9,
        color: palette[Math.floor(random() * palette.length)],
        roll: 0,
      });
    }
  }

  const empty = () => new THREE.Matrix4();
  const bodies = createInstancedMesh(
    body,
    bodyMat,
    fleet.map(empty),
    fleet.map((car) => car.color),
    'sky-car-bodies',
  );
  const glows = createInstancedMesh(
    glow,
    glowMat,
    fleet.map(empty),
    null,
    'sky-car-lights',
  );
  bodies.castShadow = false;
  group.add(bodies, glows);

  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const tangent = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const point = new THREE.Vector3();

  function update(delta) {
    for (let i = 0; i < fleet.length; i += 1) {
      const car = fleet[i];
      car.t = (car.t + (car.speed * delta) / car.route.length) % 1;

      car.route.curve.getPointAt(car.t, point);
      car.route.curve.getTangentAt(car.t, tangent);
      car.route.curve.getTangentAt((car.t + 0.012) % 1, ahead);

      // Curvatura horizontal -> banco suave nas curvas.
      const turn = ahead.x * tangent.z - ahead.z * tangent.x;
      const targetRoll = THREE.MathUtils.clamp(turn * 4.6, -0.46, 0.46);
      car.roll += (targetRoll - car.roll) * Math.min(1, delta * 2.6);

      dummy.position.copy(point);
      dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), car.roll);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bodies.setMatrixAt(i, dummy.matrix);
      glows.setMatrixAt(i, dummy.matrix);
    }

    bodies.instanceMatrix.needsUpdate = true;
    glows.instanceMatrix.needsUpdate = true;
  }

  update(0);

  return {
    group,
    update,
    stats: { vehicles: fleet.length, routes: routes.length },
  };
}
