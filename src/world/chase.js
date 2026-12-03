import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, mergeToMesh, paintGeometry } from '../lib/geometry.js';

// Perseguição aérea contínua ligada à lore do outdoor "PROCURADOS": um carro
// esportivo em fuga cruza a cidade num loop fechado, com três viaturas
// policiais na cola. Nada pousa, nada estaciona: o grupo não conversa com os
// vertiportos nem com o tráfego aéreo comum, só com a iluminação dia/noite.
//
// A rota desce rasante sobre a areia da orla, sobe acima da cobertura dos
// arranha-céus, passa por baixo do outdoor, cruza o Porto Digital e o eixo da
// ponte estaiada e volta à praia. O roll vem da curvatura da própria curva e o
// pitch da tangente vertical, então as curvas parecem pilotagem, não trilho.

// Pontos do loop (x, altitude, z). As altitudes baixas só acontecem sobre a
// praia e o mar; sobre a malha urbana a rota fica acima dos ~81 m do edifício
// mais alto (torre + coroa + antena).
const LOOP = [
  [236, 46, 302],
  [150, 44, 312],
  [60, 48, 306],
  [-40, 56, 296],
  [-140, 62, 286],
  [-196, 74, 246],
  [-212, 84, 150],
  [-196, 88, 40],
  [-132, 90, -92],
  [-30, 88, -170],
  [96, 86, -152],
  [172, 90, -40],
  [150, 118, 62],
  [10, 158, 34], // rasante logo abaixo do outdoor de PROCURADOS
  [120, 112, 108],
  [212, 84, 118], // Porto Digital
  [286, 70, 150], // eixo da ponte estaiada
  [332, 66, 182], // margem leste
  [352, 58, 238],
  [330, 50, 276],
  [280, 46, 300],
];

// Velocidades em m/s: o fugitivo anda ~3x o carro voador comum (26 m/s).
const FUGITIVE_SPEED = 86;
const CLOSING_SPEED = 1.9; // m/s com que as viaturas fecham/abrem distância

const SIREN_PERIOD = 0.62; // segundos por semiciclo do giroflex

const GOLD = {
  body: '#1d2129',
  panel: '#2a3040',
  trim: '#c79a3a',
  glass: '#080d16',
};

const POLICE = {
  white: '#eef2f6',
  black: '#151a22',
  silver: '#9aa8b8',
  glass: '#0a1018',
  red: '#ff2b2b',
  blue: '#2f7dff',
};

const clamp = THREE.MathUtils.clamp;

// --- Peças: cada geometria pintada entra numa única malha por material ------
function painted(geometry, color) {
  return paintGeometry(geometry, color);
}

function cylinderX(radiusTop, radiusBottom, height, segments, x, y, z) {
  return new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments)
    .rotateX(Math.PI / 2)
    .translate(x, y, z);
}

// Carro dos fugitivos: chassi baixo e largo, cabine bolha escura, aerofólio
// alto, aletas traseiras e dois propulsores em tubo com anel de neon.
function buildFugitiveGeometry() {
  const parts = [
    // Monocoque rebaixado e bico em cunha.
    painted(boxAt(2.24, 0.34, 5.1, 0, 0, 0), GOLD.body),
    painted(boxAt(2.02, 0.2, 4.1, 0, -0.2, 0.15), GOLD.panel),
    painted(boxAt(1.82, 0.26, 1.6, 0, -0.02, 2.5), GOLD.body),
    painted(boxAt(1.44, 0.18, 0.9, 0, 0.02, 3.3), GOLD.trim),
    // Splitter dianteiro e canards.
    painted(boxAt(2.3, 0.07, 0.52, 0, -0.26, 3.0), GOLD.panel),
    painted(boxAt(0.72, 0.06, 0.36, 1.08, 0.06, 1.8), GOLD.trim),
    painted(boxAt(0.72, 0.06, 0.36, -1.08, 0.06, 1.8), GOLD.trim),
    // Quadris musculosos e túnel central.
    painted(boxAt(0.66, 0.36, 2.3, 0.9, 0.1, -1.25), GOLD.body),
    painted(boxAt(0.66, 0.36, 2.3, -0.9, 0.1, -1.25), GOLD.body),
    painted(boxAt(0.52, 0.2, 2.7, 0, 0.42, -0.45), GOLD.panel),
    // Saias laterais em dourado.
    painted(boxAt(0.1, 0.12, 3.0, 1.12, -0.14, 0.2), GOLD.trim),
    painted(boxAt(0.1, 0.12, 3.0, -1.12, -0.14, 0.2), GOLD.trim),
    // Propulsores tubulares.
    painted(cylinderX(0.33, 0.36, 1.9, 12, 0.95, 0.06, -1.5), GOLD.panel),
    painted(cylinderX(0.33, 0.36, 1.9, 12, -0.95, 0.06, -1.5), GOLD.panel),
    // Aletas verticais e deck traseiro.
    painted(boxAt(0.09, 0.68, 0.92, 1.03, 0.46, -2.3), GOLD.trim),
    painted(boxAt(0.09, 0.68, 0.92, -1.03, 0.46, -2.3), GOLD.trim),
    painted(boxAt(2.06, 0.2, 1.15, 0, 0.3, -1.95), GOLD.body),
    // Aerofólio: lâmina + dois suportes.
    painted(boxAt(2.52, 0.08, 0.56, 0, 0.9, -2.62), GOLD.panel),
    painted(boxAt(0.1, 0.52, 0.2, 0.86, 0.62, -2.6), GOLD.trim),
    painted(boxAt(0.1, 0.52, 0.2, -0.86, 0.62, -2.6), GOLD.trim),
  ];
  return mergeToMesh(parts, null, 'fugitive-body').geometry;
}

function buildFugitiveGlass() {
  return mergeToMesh(
    [
      new THREE.SphereGeometry(0.86, 14, 10).scale(1.02, 0.44, 1.5).translate(0, 0.36, 0.42),
      new THREE.BoxGeometry(0.06, 0.3, 0.9).translate(1.02, 0.34, -0.6),
      new THREE.BoxGeometry(0.06, 0.3, 0.9).translate(-1.02, 0.34, -0.6),
    ],
    null,
    'fugitive-glass',
  ).geometry;
}

function buildFugitiveNeon() {
  return mergeToMesh(
    [
      // Barra traseira e anéis dos propulsores.
      painted(boxAt(2.16, 0.07, 0.12, 0, 0.34, -2.78), PALETTE.cyan),
      painted(new THREE.TorusGeometry(0.32, 0.05, 6, 16).translate(0.95, 0.06, -2.44), PALETTE.cyan),
      painted(new THREE.TorusGeometry(0.32, 0.05, 6, 16).translate(-0.95, 0.06, -2.44), PALETTE.cyan),
      // Faixa de piso (underglow) e vinco dourado do bico.
      painted(boxAt(1.9, 0.05, 0.14, 0, -0.23, 0.9), PALETTE.cyan),
      painted(boxAt(1.2, 0.04, 0.1, 0, 0.16, 3.35), GOLD.trim),
    ],
    null,
    'fugitive-neon',
  ).geometry;
}

// Viatura tática: monobloco prateado, capô e teto pretos, barra de giroflex.
function buildPoliceGeometry() {
  const parts = [
    painted(boxAt(2.14, 0.56, 5.0, 0, 0.06, 0), POLICE.white),
    painted(boxAt(2.2, 0.24, 3.1, 0, -0.24, 0.2), POLICE.silver),
    // Capô, teto e faixa lateral pretos.
    painted(boxAt(1.9, 0.1, 1.3, 0, 0.36, 2.05), POLICE.black),
    painted(boxAt(1.72, 0.12, 2.0, 0, 0.62, -0.35), POLICE.black),
    painted(boxAt(2.2, 0.1, 3.6, 0, 0.16, -0.3), POLICE.black),
    // Portas com reforço prateado e para-choques.
    painted(boxAt(0.06, 0.42, 2.2, 1.09, 0.12, 0.5), POLICE.silver),
    painted(boxAt(0.06, 0.42, 2.2, -1.09, 0.12, 0.5), POLICE.silver),
    painted(boxAt(2.3, 0.18, 0.4, 0, -0.06, 2.55), POLICE.black),
    painted(boxAt(2.3, 0.18, 0.4, 0, -0.06, -2.5), POLICE.black),
    // Propulsores laterais e aletas curtas.
    painted(cylinderX(0.3, 0.33, 1.6, 10, 1.0, 0.02, -1.2), POLICE.silver),
    painted(cylinderX(0.3, 0.33, 1.6, 10, -1.0, 0.02, -1.2), POLICE.silver),
    painted(boxAt(0.08, 0.52, 0.7, 1.0, 0.4, -2.15), POLICE.black),
    painted(boxAt(0.08, 0.52, 0.7, -1.0, 0.4, -2.15), POLICE.black),
    // Base preta da barra de luzes.
    painted(boxAt(1.5, 0.12, 0.34, 0, 0.76, 0.15), POLICE.black),
    painted(boxAt(0.5, 0.16, 0.3, 0, 0.84, 1.1), POLICE.black),
  ];
  return mergeToMesh(parts, null, 'police-body').geometry;
}

function buildPoliceGlass() {
  return mergeToMesh(
    [
      new THREE.BoxGeometry(1.5, 0.34, 1.9).translate(0, 0.62, 0.6),
    ],
    null,
    'police-glass',
  ).geometry;
}

function buildPoliceNeon() {
  return mergeToMesh(
    [
      painted(boxAt(2.0, 0.06, 0.1, 0, 0.2, -2.52), PALETTE.cyan),
      painted(boxAt(0.1, 0.05, 1.1, 1.0, -0.06, -1.9), PALETTE.cyan),
      painted(boxAt(0.1, 0.05, 1.1, -1.0, -0.06, -1.9), PALETTE.cyan),
    ],
    null,
    'police-neon',
  ).geometry;
}

function buildSirenLens(side) {
  return new THREE.BoxGeometry(0.66, 0.14, 0.24).translate(side * 0.36, 0.85, 0.15);
}

// Rastro dos propulsores: cone com ápice na boca do tubo e base para trás.
function buildTrail(color, length, radius) {
  const geometry = new THREE.ConeGeometry(radius, length, 10, 1, true)
    .rotateX(Math.PI / 2)
    .translate(0, 0, -length / 2);
  return new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
}

export function createChase(layout, lighting) {
  const group = new THREE.Group();
  group.name = 'aerial-chase';

  const curve = new THREE.CatmullRomCurve3(
    LOOP.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    true,
    'catmullrom',
    0.5,
  );
  const length = curve.getLength();

  // --- Materiais compartilhados -------------------------------------------
  const bodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.82,
    roughness: 0.28,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0b1220',
    metalness: 0.95,
    roughness: 0.06,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 1.4,
  });
  const neonMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#ffffff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.1,
  });
  if (lighting) lighting.registerEmissive(neonMat, 'neon');

  const fugitiveBody = buildFugitiveGeometry();
  const fugitiveGlass = buildFugitiveGlass();
  const fugitiveNeon = buildFugitiveNeon();
  const policeBody = buildPoliceGeometry();
  const policeGlass = buildPoliceGlass();
  const policeNeon = buildPoliceNeon();
  const redLensGeo = buildSirenLens(-1);
  const blueLensGeo = buildSirenLens(1);

  function makeVehicle(prefix) {
    const root = new THREE.Group();
    root.name = prefix;
    root.rotation.order = 'YXZ';
    return root;
  }

  // --- Fugitivo ------------------------------------------------------------
  const fugitiveRoot = makeVehicle('fugitive');
  const fugitive = { root: fugitiveRoot, roll: 0, pitch: 0 };
  const fugitiveGroup = fugitiveRoot;
  const fugitiveBodyMesh = new THREE.Mesh(fugitiveBody, bodyMat);
  const fugitiveGlassMesh = new THREE.Mesh(fugitiveGlass, glassMat);
  const fugitiveNeonMesh = new THREE.Mesh(fugitiveNeon, neonMat);
  fugitiveGroup.add(fugitiveBodyMesh, fugitiveGlassMesh, fugitiveNeonMesh);

  const fugitiveTrails = [
    buildTrail('#7ff6ff', 4.6, 0.26),
    buildTrail('#7ff6ff', 4.6, 0.26),
  ];
  fugitiveTrails[0].position.set(0.95, 0.06, -2.4);
  fugitiveTrails[1].position.set(-0.95, 0.06, -2.4);
  fugitiveGroup.add(...fugitiveTrails);

  const fugitiveLight = new THREE.PointLight(PALETTE.cyan, 22, 60, 2);
  fugitiveLight.position.set(0, -0.1, -2.2);
  fugitiveGroup.add(fugitiveLight);
  group.add(fugitiveGroup);

  // --- Viaturas ------------------------------------------------------------
  const police = [];
  const FORMATION = [
    { lag: 15, lateral: 0.2, bob: 0.55, rollBias: 0.02, waveRate: 0.7 },
    { lag: 26, lateral: -8.4, bob: 0.8, rollBias: -0.04, waveRate: 0.55 },
    { lag: 30, lateral: 8.1, bob: 0.7, rollBias: 0.03, waveRate: 0.62 },
  ];

  for (let i = 0; i < FORMATION.length; i += 1) {
    const root = makeVehicle(`pursuit-${i + 1}`);
    root.add(
      new THREE.Mesh(policeBody, bodyMat),
      new THREE.Mesh(policeGlass, glassMat),
      new THREE.Mesh(policeNeon, neonMat),
    );

    // Giroflex: lentes emissivas próprias (piscam alternadas) + luz local.
    const redMat = new THREE.MeshStandardMaterial({
      color: '#3a0a0a',
      emissive: POLICE.red,
      emissiveIntensity: 3,
      roughness: 0.3,
    });
    const blueMat = new THREE.MeshStandardMaterial({
      color: '#08153a',
      emissive: POLICE.blue,
      emissiveIntensity: 3,
      roughness: 0.3,
    });
    root.add(new THREE.Mesh(redLensGeo, redMat), new THREE.Mesh(blueLensGeo, blueMat));

    const beacon = new THREE.PointLight(POLICE.red, 30, 78, 2);
    beacon.position.set(0, 1.1, 0.15);
    root.add(beacon);

    const trails = [buildTrail('#bfe8ff', 3.2, 0.2), buildTrail('#bfe8ff', 3.2, 0.2)];
    trails[0].position.set(1.0, 0.02, -2.0);
    trails[1].position.set(-1.0, 0.02, -2.0);
    root.add(...trails);

    group.add(root);
    police.push({
      root,
      redMat,
      blueMat,
      beacon,
      trails,
      ...FORMATION[i],
      phase: i * 2.1,
      lagCurrent: FORMATION[i].lag,
      lateralCurrent: FORMATION[i].lateral,
      roll: 0,
      pitch: 0,
    });
  }

  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const right = new THREE.Vector3();

  let t = 0.18;
  let time = 0;

  // Orientação comum: yaw da tangente, pitch da subida/descida, roll do banco.
  function orient(node, tangentVec, aheadVec, dt, extraRoll = 0) {
    const turn = aheadVec.x * tangentVec.z - aheadVec.z * tangentVec.x;
    const bank = clamp(turn * 4.2, -0.5, 0.5);
    node.roll += (bank + extraRoll - node.roll) * Math.min(1, dt * 2.8);
    node.pitch = clamp(-Math.asin(clamp(tangentVec.y, -0.4, 0.4)), -0.28, 0.28);
    node.root.rotation.set(node.pitch, Math.atan2(tangentVec.x, tangentVec.z), node.roll);
  }

  function update(delta) {
    const dt = Math.min(delta, 0.05);
    time += dt;
    t = (t + (FUGITIVE_SPEED * dt) / length) % 1;

    // Fugitivo.
    curve.getPointAt(t, point);
    curve.getTangentAt(t, tangent);
    curve.getTangentAt((t + 0.01) % 1, ahead);

    // Turbulência leve: correção de piloto, não trilho.
    point.y += Math.sin(time * 1.35) * 0.45 + Math.sin(time * 3.1) * 0.16;
    fugitive.root.position.copy(point);
    orient(fugitive, tangent, ahead, dt, Math.sin(time * 0.9) * 0.05);

    for (const car of police) {
      // Atraso próprio: fecha e abre alguns metros, sem bloco rígido.
      const targetLag = car.lag + Math.sin(time * car.waveRate + car.phase) * 3.4;
      car.lagCurrent += (targetLag - car.lagCurrent) * Math.min(1, dt * 1.1);
      const ct = (t - car.lagCurrent / length + 1) % 1;

      const targetLateral = car.lateral + Math.sin(time * 0.8 + car.phase * 0.7) * 0.55;
      car.lateralCurrent += (targetLateral - car.lateralCurrent) * Math.min(1, dt * 0.9);

      curve.getPointAt(ct, point);
      curve.getTangentAt(ct, tangent);
      curve.getTangentAt((ct + 0.012) % 1, ahead);

      right.set(tangent.z, 0, -tangent.x).normalize();
      point.addScaledVector(right, car.lateralCurrent);
      point.y += Math.sin(time * 1.6 + car.phase) * car.bob * 0.6
        + Math.sin(time * 2.7 + car.phase * 1.7) * car.bob * 0.25;

      car.root.position.copy(point);
      orient(car, tangent, ahead, dt, car.rollBias + Math.sin(time * 1.2 + car.phase) * 0.04);

      // Giroflex alternado (vermelho / azul), mais forte à noite.
      const night = lighting?.getBlend ? lighting.getBlend() : 0;
      const strobe = Math.max(0, Math.sin(time * ((Math.PI * 2) / SIREN_PERIOD) + car.phase * 3.4));
      const redOn = strobe ** 3;
      const blueOn = (1 - strobe) ** 3;
      car.redMat.emissiveIntensity = 0.7 + redOn * (7 + night * 6);
      car.blueMat.emissiveIntensity = 0.7 + blueOn * (7 + night * 6);
      car.beacon.color.set(redOn > blueOn ? POLICE.red : POLICE.blue);
      car.beacon.intensity = (1.5 + Math.max(redOn, blueOn) * 22) * (1 + night * 0.8);

      for (const trail of car.trails) {
        trail.material.opacity = 0.18 + 0.22 * (1 - Math.min(1, car.lagCurrent / 34));
      }
    }

    // Propulsores pulsando; à noite o neon já sobe pelo registro do lighting.
    const flicker = 0.85 + Math.sin(time * 19) * 0.1 + Math.sin(time * 7.3) * 0.05;
    neonMat.emissiveIntensity = 2.2 * (0.8 + (lighting?.getBlend ? lighting.getBlend() : 0) * 0.9) * flicker;
    fugitiveLight.intensity = 16 + Math.sin(time * 23) * 4;
    for (const trail of fugitiveTrails) {
      trail.material.opacity = 0.38 + Math.sin(time * 21) * 0.1;
    }
  }

  update(0);

  return {
    group,
    update,
    curve,
    stats: {
      length: Math.round(length),
      vehicles: 1 + police.length,
      lapSeconds: +(length / FUGITIVE_SPEED).toFixed(1),
    },
  };
}
