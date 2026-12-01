import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from '../config.js';
import { mulberry32 } from '../lib/random.js';

// Uma janela por repetição de textura: 3,2 m de largura por 3,1 m de altura.
const BAY = 3.2;
const FLOOR = 3.1;

const HOUSE_COLORS = ['#e8dcc7', '#ddc9ad', '#cdbaa1', '#e4d4c4', '#c5c1b1', '#e9dab9', '#b9c6c0'];
const TOWER_COLORS = ['#d9d6ce', '#c9c5bb', '#d0cabe', '#c3c9cf', '#ded9cd', '#b8bcc0'];

// Comércio de rua: cada tipo tem cor de fachada e toldo próprios.
const COMMERCE = [
  { type: 'padaria', color: '#e9d9b4', awning: '#c98a3c' },
  { type: 'bar', color: '#d9c8b2', awning: '#8f3b3b' },
  { type: 'pet', color: '#d3e2df', awning: '#2f7d8a' },
  { type: 'mercado', color: '#e2dbc8', awning: '#4f8a5b' },
];

const SIDES = ['south', 'north', 'east', 'west'];

function paint(geometry, hex) {
  const color = new THREE.Color(hex);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// Janelas com tamanho constante: cada face do volume recebe a escala certa.
function scaleBoxUV(geometry, w, h, d) {
  const uv = geometry.attributes.uv;
  const faces = [
    { su: d / BAY, sv: h / FLOOR },
    { su: d / BAY, sv: h / FLOOR },
    { su: w / BAY, sv: d / BAY },
    { su: w / BAY, sv: d / BAY },
    { su: w / BAY, sv: h / FLOOR },
    { su: w / BAY, sv: h / FLOOR },
  ];

  for (let face = 0; face < 6; face += 1) {
    const { su, sv } = faces[face];
    for (let i = 0; i < 4; i += 1) {
      const index = face * 4 + i;
      uv.setXY(index, uv.getX(index) * su, uv.getY(index) * sv);
    }
  }
  uv.needsUpdate = true;
}

function sideRect(side, lot, from, to, depth) {
  switch (side) {
    case 'south':
      return { minX: from, maxX: to, minZ: lot.maxZ - depth, maxZ: lot.maxZ };
    case 'north':
      return { minX: from, maxX: to, minZ: lot.minZ, maxZ: lot.minZ + depth };
    case 'east':
      return { minX: lot.maxX - depth, maxX: lot.maxX, minZ: from, maxZ: to };
    default:
      return { minX: lot.minX, maxX: lot.minX + depth, minZ: from, maxZ: to };
  }
}

function overlaps(placed, rect) {
  return placed.some(
    (other) =>
      rect.minX < other.maxX + 0.3 &&
      rect.maxX > other.minX - 0.3 &&
      rect.minZ < other.maxZ + 0.3 &&
      rect.maxZ > other.minZ - 0.3,
  );
}

export function createBuildings(layout, textures) {
  const random = mulberry32(layout.config.seed + 91);

  const group = new THREE.Group();
  group.name = 'buildings';

  const walls = [];
  const flatRoofs = [];
  const pitchedRoofs = [];
  const awnings = [];

  const base = layout.curbHeight + 0.02;

  const addVolume = (rect, height, color) => {
    const w = rect.maxX - rect.minX;
    const d = rect.maxZ - rect.minZ;
    if (w < 3 || d < 3) return null;

    const geometry = new THREE.BoxGeometry(w, height, d);
    scaleBoxUV(geometry, w, height, d);
    geometry.translate(
      (rect.minX + rect.maxX) / 2,
      base + height / 2,
      (rect.minZ + rect.maxZ) / 2,
    );
    paint(geometry, color);
    walls.push(geometry);

    return { w, d };
  };

  const addPitchedRoof = (rect, height, tint) => {
    const w = rect.maxX - rect.minX;
    const d = rect.maxZ - rect.minZ;
    const roofHeight = 1.1 + Math.min(w, d) * 0.08;

    const geometry = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
    geometry.rotateY(Math.PI / 4);
    geometry.scale(w + 0.9, roofHeight, d + 0.9);
    geometry.translate(
      (rect.minX + rect.maxX) / 2,
      base + height + roofHeight / 2,
      (rect.minZ + rect.maxZ) / 2,
    );
    paint(geometry, tint);
    pitchedRoofs.push(geometry);
  };

  const addFlatRoof = (rect, height) => {
    const w = rect.maxX - rect.minX;
    const d = rect.maxZ - rect.minZ;
    const geometry = new THREE.BoxGeometry(w - 0.5, 0.35, d - 0.5);
    geometry.translate(
      (rect.minX + rect.maxX) / 2,
      base + height + 0.17,
      (rect.minZ + rect.maxZ) / 2,
    );
    flatRoofs.push(geometry);
  };

  // Toldo sobre a calçada: marca a loja na frente do lote.
  const addAwning = (rect, side, color) => {
    const reach = 1.5;
    const y = base + 2.95;

    if (side === 'south' || side === 'north') {
      const z = side === 'south' ? rect.maxZ + reach / 2 : rect.minZ - reach / 2;
      const geometry = new THREE.BoxGeometry(rect.maxX - rect.minX, 0.22, reach);
      geometry.translate((rect.minX + rect.maxX) / 2, y, z);
      paint(geometry, color);
      awnings.push(geometry);
    } else {
      const x = side === 'east' ? rect.maxX + reach / 2 : rect.minX - reach / 2;
      const geometry = new THREE.BoxGeometry(reach, 0.22, rect.maxZ - rect.minZ);
      geometry.translate(x, y, (rect.minZ + rect.maxZ) / 2);
      paint(geometry, color);
      awnings.push(geometry);
    }
  };

  // Áreas reservadas para estacionamento: nenhum prédio entra em cima.
  const reserved = layout.parkingAreas ?? [];
  const reservedBlock = (block) =>
    reserved.some((area) => overlaps([area], {
      minX: block.minX,
      maxX: block.maxX,
      minZ: block.minZ,
      maxZ: block.maxZ,
    }));

  // A maior quadra livre perto do centro recebe o shopping.
  let shopping = null;
  for (const block of layout.blocks) {
    if (reservedBlock(block)) continue;
    const distance = Math.hypot(block.centerX, block.centerZ);
    if (distance > 120) continue;
    const area = (block.maxX - block.minX) * (block.maxZ - block.minZ);
    if (!shopping || area > shopping.area) shopping = { block, area };
  }

  for (const block of layout.blocks) {
    const lot = block.lot;
    const lw = lot.maxX - lot.minX;
    const ld = lot.maxZ - lot.minZ;
    if (lw < 6 || ld < 6) continue;

    if (shopping && block.id === shopping.block.id) {
      const inset = Math.min(7, Math.min(lw, ld) * 0.16);
      const rect = {
        minX: lot.minX + inset,
        maxX: lot.maxX - inset,
        minZ: lot.minZ + inset,
        maxZ: lot.maxZ - inset,
      };
      const height = 11 + Math.min(6, (rect.maxX - rect.minX) * 0.07);
      if (addVolume(rect, height, '#dcdfe2')) {
        addFlatRoof(rect, height);
        addAwning(rect, 'south', '#2f7d8a');
        addAwning(rect, 'north', '#2f7d8a');
      }
      continue;
    }

    const central = Math.hypot(block.centerX, block.centerZ) < 95;
    const program =
      central && Math.min(lw, ld) > 30
        ? 'towers'
        : random() < 0.58
          ? 'houses'
          : 'towers';

    const maxDepth = Math.min(lw, ld) * 0.42;
    const depth = program === 'towers' ? Math.min(16, maxDepth) : Math.min(10.5, maxDepth);
    const gap = program === 'towers' ? 1.8 : 1.2;
    const minWidth = program === 'towers' ? 11 : 7;
    const maxWidth = program === 'towers' ? 19 : 13;

    const placed = [];

    for (const side of SIDES) {
      const horizontalSide = side === 'south' || side === 'north';
      const start = horizontalSide ? lot.minX : lot.minZ;
      const end = horizontalSide ? lot.maxX : lot.maxZ;

      let cursor = start;
      while (end - cursor > 5) {
        let width = minWidth + random() * (maxWidth - minWidth);
        if (end - cursor - width < minWidth * 0.8) width = end - cursor;

        const rect = sideRect(side, lot, cursor, cursor + width, depth);
        cursor += width + gap;

        if (overlaps(placed, rect)) continue;
        if (reserved.some((area) => overlaps([area], rect))) continue;

        let height = 4.2 + random() * 3.2;
        let color = HOUSE_COLORS[Math.floor(random() * HOUSE_COLORS.length)];
        let kind = 'house';
        let awning = null;

        if (program === 'towers') {
          kind = 'tower';
          height = 12 + random() * 18;
          color = TOWER_COLORS[Math.floor(random() * TOWER_COLORS.length)];
        } else if (random() < 0.3) {
          const shop = COMMERCE[Math.floor(random() * COMMERCE.length)];
          kind = 'shop';
          height = 3.9 + random() * 1.4;
          color = shop.color;
          awning = shop.awning;
        }

        if (!addVolume(rect, height, color)) continue;
        placed.push(rect);

        if (kind === 'house') {
          addPitchedRoof(rect, height, random() < 0.5 ? PALETTE.roofTile : '#96503a');
        } else {
          addFlatRoof(rect, height);
        }

        if (awning) addAwning(rect, side, awning);
      }
    }
  }

  const addMesh = (geometries, material, name) => {
    if (geometries.length === 0) return;
    const geometry = mergeGeometries(geometries);
    geometries.forEach((item) => item.dispose());
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  addMesh(
    walls,
    new THREE.MeshStandardMaterial({
      map: textures.facade,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0,
    }),
    'building-walls',
  );
  addMesh(
    flatRoofs,
    new THREE.MeshStandardMaterial({ color: PALETTE.flatRoof, roughness: 1 }),
    'building-flat-roofs',
  );
  addMesh(
    pitchedRoofs,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    'building-pitched-roofs',
  );
  addMesh(
    awnings,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      side: THREE.DoubleSide,
    }),
    'building-awnings',
  );

  return group;
}
