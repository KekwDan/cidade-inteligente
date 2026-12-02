import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { createInstancedMesh, mergeToMesh, paintGeometry } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import {
  BEACH_ARC_END,
  BEACH_ARC_START,
  beachEdgeRadius,
  beachSurfaceY,
} from './beach.js';

// Acessos da orla para a areia: pranchas de madeira assentadas no relevo,
// cercas baixas de madeira, vegetação costeira nos flancos e trilha de areia
// compactada até a faixa molhada. Tudo é resolvido sobre a mesma superfície de
// `beach.js`, então calçadão, acesso, areia seca e linha d'água se encaixam.

export const ORLA_ARC_START = BEACH_ARC_START + 0.035;
export const ORLA_ARC_END = BEACH_ARC_END - 0.035;

const HALF_WIDTH = 1.9; // 3,8 m livres de passagem
const DECK_START = 24.1; // começa na faixa verde do calçadão
const DECK_END = 46.8; // pousa na areia seca
const TRAIL_END = 63; // trilha compactada até a areia molhada
const SLAT_STEP = 0.58;
const SLAT_THICKNESS = 0.09;
const FENCE_FROM = 26.6;
const FENCE_TO = 44.4;

// Trecho em que a praia fica emersa de verdade: nas pontas a areia afunda na
// maré, então os acessos ficam distribuídos nessa faixa útil da costa.
const ACCESS_US = [0.2, 0.285, 0.37, 0.455, 0.54, 0.625, 0.71, 0.795];

const WOOD_TONES = ['#b78a5c', '#ad8054', '#c0956a', '#a67a4e', '#bb8f61'];
const STONE_TONE = '#9aa1a3';
const GRASS_TONES = ['#4f7f4a', '#5f8f4f', '#6d9a55', '#3f6b45', '#7fa463'];
const SHRUB_TONES = ['#39664a', '#447552', '#2f5a41', '#4c7d54'];

const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export const BEACH_ACCESSES = ACCESS_US.map((u, index) => ({
  u,
  index,
  theta: THREE.MathUtils.lerp(ORLA_ARC_START, ORLA_ARC_END, u),
}));

// Corredor de cada acesso: impede que guarda-sóis, quiosques, coqueiros e
// pedras ocupem o caminho. `pad` é a folga lateral em metros.
export function isOnAccess(theta, offset, pad = 0, maxOffset = TRAIL_END + 2) {
  if (offset < DECK_START - 2 || offset > maxOffset + pad) return false;
  const radius = beachEdgeRadius(theta) + offset;
  return BEACH_ACCESSES.some(
    (access) => Math.abs(angleDelta(theta, access.theta)) * radius < HALF_WIDTH + pad,
  );
}

function pointAt(access, s, lateral, y) {
  const baseRadius = Math.max(1, beachEdgeRadius(access.theta) + s);
  const theta = access.theta + lateral / baseRadius;
  const radius = beachEdgeRadius(theta) + s;
  return {
    x: Math.cos(theta) * radius,
    y,
    z: Math.sin(theta) * radius,
    theta,
  };
}

function heightSampler(access, promenadeYAt) {
  const startY = promenadeYAt(access.theta, DECK_START) + 0.035;
  const endY = beachSurfaceY(access.theta, DECK_END) + 0.035;
  const span = DECK_END - DECK_START;

  return (s) => {
    const t = THREE.MathUtils.clamp((s - DECK_START) / span, 0, 1);
    const ground = s <= 26 ? promenadeYAt(access.theta, s) : beachSurfaceY(access.theta, s);
    // Arco suave de madeira: sai rente ao calçadão e pousa na areia sem degrau.
    const arch = 0.14 * Math.sin(Math.PI * t);
    return Math.max(THREE.MathUtils.lerp(startY, endY, t) + arch, ground + 0.035);
  };
}

// Viga entre dois pontos, alinhada ao segmento (eixo z local no sentido dele).
function pushBeam(parts, p0, p1, y, width, height, color) {
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.001) return;

  const geometry = new THREE.BoxGeometry(width, height, length + 0.02);
  geometry.rotateY(Math.atan2(dx, dz));
  geometry.translate((p0.x + p1.x) / 2, y, (p0.z + p1.z) / 2);
  parts.push(paintGeometry(geometry, color));
}

function pushPost(parts, point, baseY, height, size, color) {
  const geometry = new THREE.BoxGeometry(size, height, size);
  geometry.translate(point.x, baseY + height / 2, point.z);
  parts.push(paintGeometry(geometry, color));
}

function buildDeck(access, promenadeYAt, parts, random) {
  const heightOf = heightSampler(access, promenadeYAt);

  // --- Pranchas transversais (deck contínuo, com junta de 2 cm) -----------
  for (let s = DECK_START + SLAT_STEP / 2; s < DECK_END - 0.12; s += SLAT_STEP) {
    const y = heightOf(s);
    const left = pointAt(access, s, -HALF_WIDTH, y);
    const right = pointAt(access, s, HALF_WIDTH, y);
    const dx = right.x - left.x;
    const dz = right.z - left.z;
    const length = Math.hypot(dx, dz);

    const geometry = new THREE.BoxGeometry(length, SLAT_THICKNESS, SLAT_STEP - 0.025);
    geometry.rotateY(Math.atan2(-dz, dx));
    geometry.translate((left.x + right.x) / 2, y - SLAT_THICKNESS / 2, (left.z + right.z) / 2);
    parts.push(paintGeometry(geometry, WOOD_TONES[Math.floor(random() * WOOD_TONES.length)]));
  }

  // --- Mureta baixa de madeira nas duas bordas ----------------------------
  let previous = null;
  for (let s = DECK_START + 0.6; s <= DECK_END - 0.2; s += 1.4) {
    const y = heightOf(s);
    const current = {
      left: pointAt(access, s, -(HALF_WIDTH + 0.04), y),
      right: pointAt(access, s, HALF_WIDTH + 0.04, y),
      y,
    };
    if (previous) {
      pushBeam(parts, previous.left, current.left, (previous.y + y) / 2 + 0.05, 0.16, 0.2, '#8f6640');
      pushBeam(parts, previous.right, current.right, (previous.y + y) / 2 + 0.05, 0.16, 0.2, '#8f6640');
    }
    previous = current;
  }

  // --- Pilaretes de apoio, enterrados na areia até o pranchado ------------
  for (let s = DECK_START + 2.4; s < DECK_END - 1.2; s += 3.6) {
    const deckY = heightOf(s);
    const ground = s <= 26 ? promenadeYAt(access.theta, s) : beachSurfaceY(access.theta, s);
    const height = deckY - ground + 0.24;
    if (height < 0.18) continue;
    for (const side of [-1, 1]) {
      pushPost(
        parts,
        pointAt(access, s, side * (HALF_WIDTH - 0.4), 0),
        ground - 0.24,
        height,
        0.16,
        '#7d5a3c',
      );
    }
  }
}

function buildFence(access, promenadeYAt, parts) {
  const heightOf = heightSampler(access, promenadeYAt);

  for (const side of [-1, 1]) {
    const posts = [];
    for (let s = FENCE_FROM; s <= FENCE_TO; s += 1.7) {
      const deckY = heightOf(s);
      const point = pointAt(access, s, side * (HALF_WIDTH + 0.08), deckY);
      pushPost(parts, point, deckY - 0.1, 1.02, 0.11, '#93683f');

      const cap = new THREE.BoxGeometry(0.16, 0.06, 0.16);
      cap.translate(point.x, deckY + 0.95, point.z);
      parts.push(paintGeometry(cap, '#c3a071'));
      posts.push({ point, deckY });
    }

    for (let i = 1; i < posts.length; i += 1) {
      const a = posts[i - 1];
      const b = posts[i];
      pushBeam(parts, a.point, b.point, (a.deckY + b.deckY) / 2 + 0.82, 0.075, 0.1, '#a87a4d');
      pushBeam(parts, a.point, b.point, (a.deckY + b.deckY) / 2 + 0.46, 0.065, 0.09, '#9a7047');
    }
  }
}

function buildEntry(access, promenadeYAt, parts, glowParts) {
  const y = promenadeYAt(access.theta, DECK_START + 0.4);

  // Plintos de pedra ladeando a boca do acesso.
  for (const side of [-1, 1]) {
    const point = pointAt(access, DECK_START + 0.6, side * (HALF_WIDTH + 0.55), y);
    const plinth = new THREE.BoxGeometry(0.62, 0.58, 0.62);
    plinth.translate(point.x, y + 0.29, point.z);
    parts.push(paintGeometry(plinth, STONE_TONE));

    const lens = new THREE.BoxGeometry(0.24, 0.07, 0.24);
    lens.translate(point.x, y + 0.6, point.z);
    glowParts.push(paintGeometry(lens, '#e8fbff'));
  }

  // Poste baixo com placa do acesso no início da passarela.
  const signPoint = pointAt(access, DECK_START + 0.9, -(HALF_WIDTH + 0.62), y);
  // Placa levemente girada: legível para quem vem do calçadão e para quem já
  // está na areia.
  const yaw = Math.PI / 2 - access.theta + 0.52;
  const signParts = [];

  const post = new THREE.BoxGeometry(0.1, 1.5, 0.1);
  post.translate(0, 0.75, 0);
  signParts.push(paintGeometry(post, '#8f6640'));

  const board = new THREE.BoxGeometry(0.98, 0.44, 0.08);
  board.translate(0, 1.36, 0);
  signParts.push(paintGeometry(board, '#1f6f7d'));

  const stripeA = new THREE.BoxGeometry(0.64, 0.06, 0.11);
  stripeA.translate(0, 1.45, 0);
  signParts.push(paintGeometry(stripeA, '#eaf7fa'));

  const stripeB = new THREE.BoxGeometry(0.42, 0.05, 0.11);
  stripeB.translate(0, 1.3, 0);
  signParts.push(paintGeometry(stripeB, '#eaf7fa'));

  for (const piece of signParts) {
    piece.rotateY(yaw);
    piece.translate(signPoint.x, y, signPoint.z);
    parts.push(piece);
  }
}

// Trilha de areia compactada, afinando até a faixa molhada.
function buildTrail(access, index) {
  const steps = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const s = THREE.MathUtils.lerp(DECK_END - 0.4, TRAIL_END, t);
    const taper = 1 - 0.6 * THREE.MathUtils.smoothstep(t, 0.68, 1);
    const width = THREE.MathUtils.lerp(3.4, 1.5, Math.pow(t, 0.85)) * taper;
    const meander = Math.sin(t * Math.PI * 1.3) * 0.16;
    const y = beachSurfaceY(access.theta, s) + 0.02;

    for (const side of [-1, 1]) {
      const point = pointAt(access, s, meander + (side * width) / 2, y);
      positions.push(point.x, y, point.z);
      uvs.push(t * 6, side < 0 ? 0 : 1);
    }
  }

  for (let i = 0; i < steps; i += 1) {
    const a = i * 2;
    const b = a + 2;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return paintGeometry(geometry, index % 2 === 0 ? '#d9c394' : '#d4be8f');
}

function grassTuftGeometry() {
  const blades = [];
  for (let i = 0; i < 7; i += 1) {
    const height = 0.36 + ((i * 3) % 5) * 0.07;
    const blade = new THREE.ConeGeometry(0.05, height, 4);
    blade.translate(0, height / 2, 0);
    blade.rotateZ(((i / 7) - 0.5) * 0.85);
    blade.rotateX(((i % 2 === 0 ? 1 : -1) * (0.12 + (i % 3) * 0.07)));
    blade.translate(((i / 7) - 0.5) * 0.16, 0, ((i % 3) - 1) * 0.11);
    blades.push(blade);
  }
  return mergeToMesh(blades, null).geometry;
}

function shrubGeometry() {
  const geometry = new THREE.IcosahedronGeometry(0.55, 1);
  geometry.scale(1, 0.72, 1);
  geometry.translate(0, 0.4, 0);
  return geometry;
}

export function createBeachAccess(layout, lighting, promenadeYAt) {
  const group = new THREE.Group();
  group.name = 'beach-access';

  const random = mulberry32((layout.config?.seed ?? 1) + 4242);
  const parts = [];
  const glowParts = [];
  const trails = [];

  for (const access of BEACH_ACCESSES) {
    buildDeck(access, promenadeYAt, parts, random);
    buildFence(access, promenadeYAt, parts);
    buildEntry(access, promenadeYAt, parts, glowParts);
    trails.push(buildTrail(access, access.index));
  }

  const timber = mergeToMesh(
    parts,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 }),
    'beach-access-timber',
  );
  timber.castShadow = true;
  timber.receiveShadow = true;
  group.add(timber);

  const trailMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const trailMesh = mergeToMesh(trails, trailMat, 'beach-access-trails');
  trailMesh.receiveShadow = true;
  group.add(trailMesh);

  // --- Vegetação rasteira e arbustos nos flancos ---------------------------
  const grassMatrices = [];
  const grassColors = [];
  const shrubMatrices = [];
  const shrubColors = [];
  const dummy = new THREE.Object3D();

  for (const access of BEACH_ACCESSES) {
    for (const side of [-1, 1]) {
      for (let s = 24.6; s < 45.2; s += 0.9) {
        const lateral = side * (HALF_WIDTH + 0.62 + random() * 3.0);
        const point = pointAt(access, s + (random() - 0.5) * 0.5, lateral, 0);
        const baseY = s <= 26 ? promenadeYAt(access.theta, s) : beachSurfaceY(access.theta, s);

        for (let k = 0; k < 2; k += 1) {
          dummy.position.set(
            point.x + (random() - 0.5) * 0.35,
            baseY - 0.03,
            point.z + (random() - 0.5) * 0.35,
          );
          dummy.rotation.set(0, random() * Math.PI * 2, 0);
          const scale = 0.75 + random() * 0.55;
          dummy.scale.set(scale, scale * (0.8 + random() * 0.5), scale);
          dummy.updateMatrix();
          grassMatrices.push(dummy.matrix.clone());
          grassColors.push(GRASS_TONES[Math.floor(random() * GRASS_TONES.length)]);
        }

        if (s % 2.7 < 0.9 && random() > 0.35) {
          const shrub = pointAt(access, s, side * (HALF_WIDTH + 1.2 + random() * 2.2), 0);
          dummy.position.set(shrub.x, baseY - 0.08, shrub.z);
          dummy.rotation.set(0, random() * Math.PI * 2, 0);
          const scale = 0.6 + random() * 0.6;
          dummy.scale.set(scale * 1.15, scale * 0.85, scale * 1.15);
          dummy.updateMatrix();
          shrubMatrices.push(dummy.matrix.clone());
          shrubColors.push(SHRUB_TONES[Math.floor(random() * SHRUB_TONES.length)]);
        }
      }
    }
  }

  const grassMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
  const shrubMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.94, flatShading: true });

  const grass = createInstancedMesh(
    grassTuftGeometry(),
    grassMat,
    grassMatrices,
    grassColors,
    'beach-access-grass',
  );
  grass.castShadow = true;
  grass.receiveShadow = true;

  const shrubs = createInstancedMesh(
    shrubGeometry(),
    shrubMat,
    shrubMatrices,
    shrubColors,
    'beach-access-shrubs',
  );
  shrubs.castShadow = true;

  group.add(grass, shrubs);

  // --- Luminárias baixas dos plintos (modo noturno) -----------------------
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#eafcff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  if (lighting) lighting.registerEmissive(glowMat, 'lamp');
  group.add(mergeToMesh(glowParts, glowMat, 'beach-access-lights'));

  layout.beachAccesses = BEACH_ACCESSES;

  return group;
}
