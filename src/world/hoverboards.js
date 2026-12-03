import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, mergeToMesh } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Pilotos em hoverboards futuristas (estilo Ben 10): prancha flutuante com
// propulsão aditiva na base, leve balanço e inclinação nas curvas.
// Tudo desenhado com InstancedMesh (4 draw calls) para não pesar o FPS.

const RIDERS = 44;
const BOARD_LIFT = 0.62;
const LANE = 0.78;

const BOARD_TONES = [PALETTE.cyan, PALETTE.teal, PALETTE.violet, PALETTE.amber, PALETTE.magenta];
const SUITS = ['#1d2a3a', '#2b3a55', '#3d4a63', '#e8f2ff', '#ff6b8a', '#1ee3b5', '#8e6bff', '#ffd166'];
const SKIN = ['#f1c9a5', '#e0ac7e', '#c68863', '#a96b47', '#7d4f34', '#5a3826'];

const pick = (random, list) => list[Math.floor(random() * list.length)];

function shortAngle(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function boardGeometry() {
  return mergeToMesh(
    [
      boxAt(0.7, 0.1, 1.55, 0, 0, 0),
      boxAt(0.5, 0.05, 0.34, 0, 0.02, 0.66),
      boxAt(0.5, 0.05, 0.34, 0, 0.02, -0.62),
      boxAt(0.16, 0.12, 0.3, 0.25, -0.08, 0.42),
      boxAt(0.16, 0.12, 0.3, -0.25, -0.08, 0.42),
    ],
    null,
  ).geometry;
}

function glowGeometry() {
  return mergeToMesh(
    [
      // Cone de propulsão apontando para o chão.
      new THREE.ConeGeometry(0.46, 0.62, 12, 1, true)
        .rotateX(Math.PI)
        .translate(0, -0.4, 0),
      new THREE.TorusGeometry(0.5, 0.028, 4, 22).rotateX(Math.PI / 2).translate(0, -0.12, 0),
    ],
    null,
  ).geometry;
}

function riderBodyGeometry() {
  return mergeToMesh(
    [
      boxAt(0.34, 0.5, 0.22, 0, 1.02, 0),
      boxAt(0.1, 0.5, 0.14, 0.24, 1.06, 0.06),
      boxAt(0.1, 0.5, 0.14, -0.24, 1.06, 0.06),
      boxAt(0.13, 0.62, 0.15, 0.09, 0.42, 0),
      boxAt(0.13, 0.62, 0.15, -0.09, 0.42, 0),
      boxAt(0.15, 0.07, 0.26, 0.09, 0.07, 0.04),
      boxAt(0.15, 0.07, 0.26, -0.09, 0.07, 0.04),
    ],
    null,
  ).geometry;
}

// Loop retangular pelo eixo da calçada de cada quarteirão: nada de asfalto,
// nada de lote de prédio.
function buildPaths(layout, random) {
  const paths = layout.blocks
    .filter((block) => !block.eastBank || block.zone === 'historic')
    .map((block) => {
      const inset = (block.sidewalk ?? 4.5) * 0.58;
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
    })
    .filter((path) => path.w > 26 && path.d > 26);

  for (let i = paths.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [paths[i], paths[j]] = [paths[j], paths[i]];
  }
  return paths.slice(0, 12);
}

function pointOnLoop(path, distance) {
  const per = path.perimeter;
  let t = ((distance % per) + per) % per;
  if (t < path.w) return { x: path.minX + t, z: path.minZ, dx: 1, dz: 0 };
  t -= path.w;
  if (t < path.d) return { x: path.maxX, z: path.minZ + t, dx: 0, dz: 1 };
  t -= path.d;
  if (t < path.w) return { x: path.maxX - t, z: path.maxZ, dx: -1, dz: 0 };
  t -= path.w;
  return { x: path.minX, z: path.maxZ - t, dx: 0, dz: -1 };
}

export function createHoverboards(layout, lighting) {
  const group = new THREE.Group();
  group.name = 'hoverboards';

  const random = mulberry32((layout.config?.seed ?? 1) + 9127);
  const paths = buildPaths(layout, random);
  if (paths.length === 0) return { group, update: () => {}, stats: { riders: 0 } };

  const baseY = (layout.curbHeight ?? 0.18) + BOARD_LIFT;

  // Distribui os pilotos entre as rotas, com sentido e faixa próprios.
  const riders = [];
  for (let i = 0; i < RIDERS; i += 1) {
    const path = paths[i % paths.length];
    riders.push({
      path,
      s: random() * path.perimeter,
      dir: random() < 0.32 ? -1 : 1,
      speed: 6.5 + random() * 4.5,
      lane: random() < 0.5 ? LANE : -LANE,
      bob: random() * Math.PI * 2,
      yaw: 0,
      roll: 0,
      tone: pick(random, BOARD_TONES),
      suit: pick(random, SUITS),
      skin: pick(random, SKIN),
    });
  }

  const boardMesh = new THREE.InstancedMesh(
    boardGeometry(),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.34, metalness: 0.55 }),
    riders.length,
  );
  boardMesh.name = 'hoverboard-decks';
  boardMesh.castShadow = true;
  boardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const glowMesh = new THREE.InstancedMesh(
    glowGeometry(),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    riders.length,
  );
  glowMesh.name = 'hoverboard-thrusters';
  glowMesh.renderOrder = 3;
  glowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const bodyMesh = new THREE.InstancedMesh(
    riderBodyGeometry(),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, metalness: 0.08 }),
    riders.length,
  );
  bodyMesh.name = 'hoverboard-riders';
  bodyMesh.castShadow = true;
  bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const headMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.13, 8, 6).translate(0, 1.44, 0),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, metalness: 0 }),
    riders.length,
  );
  headMesh.name = 'hoverboard-heads';
  headMesh.castShadow = true;
  headMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const color = new THREE.Color();
  riders.forEach((rider, index) => {
    color.set(rider.tone);
    glowMesh.setColorAt(index, color);
    color.set(rider.suit);
    bodyMesh.setColorAt(index, color);
    color.set(rider.skin);
    headMesh.setColorAt(index, color);
  });
  if (glowMesh.instanceColor) glowMesh.instanceColor.needsUpdate = true;
  if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
  if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;

  group.add(boardMesh, glowMesh, bodyMesh, headMesh);
  if (lighting) lighting.registerEmissive(glowMesh.material, 'neon');

  const dummy = new THREE.Object3D();

  function updateMatrices() {
    for (let i = 0; i < riders.length; i += 1) {
      const rider = riders[i];
      const point = pointOnLoop(rider.path, rider.s);
      // Normal lateral do caminho para separar as duas faixas de tráfego.
      const nx = point.dz;
      const nz = -point.dx;

      dummy.position.set(
        point.x + nx * rider.lane,
        baseY + Math.sin(rider.bob) * 0.07,
        point.z + nz * rider.lane,
      );
      dummy.rotation.set(0, rider.yaw, rider.roll, 'YXZ');
      dummy.updateMatrix();
      boardMesh.setMatrixAt(i, dummy.matrix);
      glowMesh.setMatrixAt(i, dummy.matrix);
      bodyMesh.setMatrixAt(i, dummy.matrix);
      headMesh.setMatrixAt(i, dummy.matrix);
    }
    boardMesh.instanceMatrix.needsUpdate = true;
    glowMesh.instanceMatrix.needsUpdate = true;
    bodyMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
  }

  let elapsed = 0;

  function update(delta) {
    elapsed += delta;
    const blend = lighting?.getBlend?.() ?? 0;
    glowMesh.material.opacity = 0.62 + blend * 0.3;

    for (const rider of riders) {
      rider.s += rider.speed * delta * rider.dir;
      rider.bob += delta * (2.4 + rider.speed * 0.05);

      const point = pointOnLoop(rider.path, rider.s);
      const ahead = pointOnLoop(rider.path, rider.s + rider.dir * 1.8);
      const targetYaw = Math.atan2(ahead.x - point.x, ahead.z - point.z);
      const previous = rider.yaw;
      rider.yaw += shortAngle(targetYaw - rider.yaw) * (1 - Math.exp(-delta * 7.5));

      // Inclinação proporcional à taxa de curva (quanto mais fechada, mais deita).
      const rate = delta > 1e-4 ? shortAngle(rider.yaw - previous) / delta : 0;
      const targetRoll = THREE.MathUtils.clamp(-rate * 0.16, -0.42, 0.42);
      rider.roll += (targetRoll - rider.roll) * (1 - Math.exp(-delta * 6));
    }

    updateMatrices();
  }

  // Posiciona tudo já no primeiro frame (sem "pop" de origem).
  for (const rider of riders) {
    const point = pointOnLoop(rider.path, rider.s);
    rider.yaw = Math.atan2(point.dx, point.dz);
  }
  updateMatrices();

  return {
    group,
    update,
    stats: { riders: riders.length, routes: paths.length },
  };
}
