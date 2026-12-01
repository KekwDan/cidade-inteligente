import * as THREE from 'three';
import { PALETTE } from '../../config.js';
import { paintGeometry } from '../../lib/geometry.js';
import {
  addTrimBox,
  createVolume,
  insetRect,
  rectSize,
} from './common.js';

const MALL_THEME = {
  wall: '#f0f4f8',
  accent: '#dce8f2',
  trim: '#3a4a5c',
  glass: '#a8d0e6',
  neon: PALETTE.cyan,
  neon2: PALETTE.magenta,
  neon3: PALETTE.amber,
  roof: '#4a5a6e',
};

function addMallSignage(cx, cz, base, height, w, d, buckets) {
  const signHeight = 6;
  const signY = base + height + 2;

  // Letreiro principal "SHOPPING CENTRAL" - face sul (maior)
  const mainSignW = Math.min(w * 0.85, 48);
  const mainSignH = 4.5;
  addTrimBox(buckets.emissive, mainSignW, mainSignH, 0.3, cx, signY, cz + d / 2 + 0.5, MALL_THEME.neon);
  addTrimBox(buckets.trim, mainSignW + 1, 0.4, 0.5, cx, signY + mainSignH / 2 + 0.2, cz + d / 2 + 0.5, MALL_THEME.trim);
  addTrimBox(buckets.trim, mainSignW + 1, 0.4, 0.5, cx, signY - mainSignH / 2 - 0.2, cz + d / 2 + 0.5, MALL_THEME.trim);

  // Letreiro face norte
  addTrimBox(buckets.emissive, mainSignW * 0.7, mainSignH * 0.7, 0.3, cx, signY, cz - d / 2 - 0.5, MALL_THEME.neon2);

  // Letreiros laterais "MALL" - faces leste/oeste
  const sideSignH = 3.5;
  const sideSignW = 0.3;
  addTrimBox(buckets.emissive, sideSignW, sideSignH, Math.min(d * 0.6, 32), cx + w / 2 + 0.5, signY, cz, MALL_THEME.neon3);
  addTrimBox(buckets.emissive, sideSignW, sideSignH, Math.min(d * 0.6, 32), cx - w / 2 - 0.5, signY, cz, MALL_THEME.neon3);

  // Logo/top Crown - estrutura luminosa no topo central
  const crownRadius = Math.min(w, d) * 0.18;
  const crownH = 3.5;
  const crownY = base + height + crownH / 2 + 1;

  const crownRing = new THREE.TorusGeometry(crownRadius, 0.35, 10, 32);
  crownRing.rotateX(Math.PI / 2);
  crownRing.translate(cx, crownY, cz);
  paintGeometry(crownRing, MALL_THEME.neon);
  buckets.emissive.push(crownRing);

  // Torres decorativas nos 4 cantos do telhado
  const cornerOffset = Math.min(w, d) * 0.35;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tx = cx + sx * cornerOffset;
      const tz = cz + sz * cornerOffset;
      const towerH = 5 + Math.random() * 4;
      const tower = new THREE.CylinderGeometry(0.6, 1.0, towerH, 8);
      tower.translate(tx, base + height + towerH / 2, tz);
      paintGeometry(tower, MALL_THEME.trim);
      buckets.trim.push(tower);

      const beacon = new THREE.CylinderGeometry(0.25, 0.25, 0.8, 8);
      beacon.translate(tx, base + height + towerH + 0.4, tz);
      paintGeometry(beacon, [MALL_THEME.neon, MALL_THEME.neon2, MALL_THEME.neon3][Math.floor(Math.random() * 3)]);
      buckets.emissive.push(beacon);
    }
  }

  // Faixa luminosa contínua no perímetro do telhado
  addTrimBox(buckets.emissive, w + 4, 0.25, d + 4, cx, base + height + 0.15, cz, MALL_THEME.neon);
}

function addMallEntranceCanopy(rect, side, base, buckets) {
  const { w, d, cx, cz } = rectSize(rect);
  const canopyY = base + 4.2;
  const reach = 4.5;
  const signY = base + 5.5;

  if (side === 'south' || side === 'north') {
    const dir = side === 'south' ? 1 : -1;
    const edgeZ = side === 'south' ? rect.maxZ : rect.minZ;
    
    // Marquise curva
    const canopy = new THREE.BoxGeometry(w * 0.7, 0.25, reach);
    canopy.translate(cx, canopyY, edgeZ + dir * (reach / 2));
    paintGeometry(canopy, MALL_THEME.glass);
    buckets.trim.push(canopy);

    // Colunas de apoio
    for (let i = 0; i < 3; i++) {
      const px = cx - w * 0.28 + i * w * 0.28;
      const col = new THREE.CylinderGeometry(0.4, 0.4, canopyY - base, 8);
      col.translate(px, base + (canopyY - base) / 2, edgeZ + dir * 0.3);
      paintGeometry(col, MALL_THEME.trim);
      buckets.trim.push(col);
    }

    // Letreiro "ENTRADA" na marquise
    addTrimBox(buckets.emissive, w * 0.5, 0.6, 0.15, cx, canopyY + 0.3, edgeZ + dir * 0.2, MALL_THEME.neon2);
  } else {
    const dir = side === 'east' ? 1 : -1;
    const edgeX = side === 'east' ? rect.maxX : rect.minX;
    
    const canopy = new THREE.BoxGeometry(reach, 0.25, d * 0.7);
    canopy.translate(edgeX + dir * (reach / 2), canopyY, cz);
    paintGeometry(canopy, MALL_THEME.glass);
    buckets.trim.push(canopy);

    for (let i = 0; i < 3; i++) {
      const pz = cz - d * 0.28 + i * d * 0.28;
      const col = new THREE.CylinderGeometry(0.4, 0.4, canopyY - base, 8);
      col.translate(edgeX + dir * 0.3, base + (canopyY - base) / 2, pz);
      paintGeometry(col, MALL_THEME.trim);
      buckets.trim.push(col);
    }

    addTrimBox(buckets.emissive, 0.15, 0.6, d * 0.5, edgeX + dir * 0.2, canopyY + 0.3, cz, MALL_THEME.neon2);
  }
}

function addMallAtrium(rect, base, height, buckets) {
  const { w, d, cx, cz } = rectSize(rect);
  const atriumW = w * 0.35;
  const atriumD = d * 0.35;

  // Poço de luz central (átrio)
  const atriumRect = {
    minX: cx - atriumW / 2,
    maxX: cx + atriumW / 2,
    minZ: cz - atriumD / 2,
    maxZ: cz + atriumD / 2,
  };

  // Piso do átrio (vidro reflexivo)
  const atriumFloor = new THREE.BoxGeometry(atriumW, 0.15, atriumD);
  atriumFloor.translate(cx, base + 0.08, cz);
  paintGeometry(atriumFloor, MALL_THEME.glass);
  buckets.roof.push(atriumFloor);

  // Elevadores panorâmicos nos cantos do átrio
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const ex = cx + sx * (atriumW / 2 - 1.2);
      const ez = cz + sz * (atriumD / 2 - 1.2);
      const shaft = new THREE.BoxGeometry(2.2, height + 1, 2.2);
      shaft.translate(ex, base + height / 2 + 0.5, ez);
      paintGeometry(shaft, MALL_THEME.glass);
      buckets.trim.push(shaft);

      // Luz do elevador
      addTrimBox(buckets.emissive, 1.8, height * 0.9, 1.8, ex, base + height / 2 + 0.5, ez, MALL_THEME.neon);
    }
  }

  // Escadas rolantes centrais
  const escalator = new THREE.BoxGeometry(4, 0.3, 8);
  escalator.translate(cx, base + 0.15, cz);
  paintGeometry(escalator, MALL_THEME.accent);
  buckets.trim.push(escalator);
}

export function buildMallBlock(block, base, random, buckets, buildingRects) {
  const lot = block.lot;
  const { w: lw, d: ld, cx, cz } = rectSize(lot);

  if (lw < 35 || ld < 35) return;

  // Inset generoso para deixar espaço para estacionamento/acessos
  const inset = Math.min(8, Math.min(lw, ld) * 0.1);
  const mainRect = insetRect(lot, inset);
  const { w, d } = rectSize(mainRect);

  // Altura do shopping - 3 pavimentos + mezanino
  const podiumHeight = 5.5;
  const floorHeight = 5.2;
  const numFloors = 3;
  const totalHeight = podiumHeight + numFloors * floorHeight;

  // 1. Pódio base (térreo + estacionamento coberto)
  const podiumVol = createVolume(mainRect, base - 0.04, podiumHeight + 0.04, MALL_THEME.wall, 3.8, 3.8);
  if (podiumVol) buckets.commercialWalls.push(podiumVol);
  buildingRects.push(mainRect);

  // Faixa luminosa no pódio
  addTrimBox(buckets.emissive, w + 1, 0.3, d + 1, cx, base + podiumHeight - 0.2, cz, MALL_THEME.neon);
  addTrimBox(buckets.trim, w + 1.2, 0.4, d + 1.2, cx, base + podiumHeight + 0.1, cz, MALL_THEME.trim);

  // 2. Torres de pavimentos superiores (blocos em U ao redor do átrio)
  const wingDepth = d * 0.38;
  const wingWidth = w * 0.42;
  const gap = w * 0.16;

  const wings = [
    // Asa sul
    { minX: cx - wingWidth / 2, maxX: cx + wingWidth / 2, minZ: mainRect.maxZ - wingDepth, maxZ: mainRect.maxZ },
    // Asa norte
    { minX: cx - wingWidth / 2, maxX: cx + wingWidth / 2, minZ: mainRect.minZ, maxZ: mainRect.minZ + wingDepth },
    // Asa leste
    { minX: mainRect.maxX - wingDepth, maxX: mainRect.maxX, minZ: cz - wingWidth / 2, maxZ: cz + wingWidth / 2 },
    // Asa oeste
    { minX: mainRect.minX, maxX: mainRect.minX + wingDepth, minZ: cz - wingWidth / 2, maxZ: cz + wingWidth / 2 },
  ];

  for (let i = 0; i < wings.length; i++) {
    const wing = wings[i];
    const wingSize = rectSize(wing);
    
    for (let f = 0; f < numFloors; f++) {
      const floorY = base + podiumHeight + f * floorHeight;
      const floorVol = createVolume(wing, floorY - 0.02, floorHeight + 0.04, MALL_THEME.accent, 3.6, 3.6);
      if (floorVol) buckets.commercialWalls.push(floorVol);
    }

    // Cobertura da asa
    const roofY = base + podiumHeight + numFloors * floorHeight;
    addTrimBox(buckets.roof, wingSize.w + 0.8, 0.3, wingSize.d + 0.8, wingSize.cx, roofY + 0.15, wingSize.cz, MALL_THEME.roof);
    addTrimBox(buckets.emissive, wingSize.w + 0.9, 0.15, wingSize.d + 0.9, wingSize.cx, roofY - 0.1, wingSize.cz, MALL_THEME.neon);

    // Marquises e letreiros nas entradas
    const sides = ['south', 'north', 'east', 'west'];
    addMallEntranceCanopy(wing, sides[i], base, buckets);
  }

  // 3. Átrio central envidraçado
  addMallAtrium(mainRect, base, podiumHeight + numFloors * floorHeight, buckets);

  // 4. Cobertura principal (estrutura leve sobre o átrio)
  const roofRect = insetRect(mainRect, Math.min(w, d) * 0.12);
  const roofSize = rectSize(roofRect);
  const roofHeight = 2.8;
  const roofVol = createVolume(roofRect, base + podiumHeight + numFloors * floorHeight + 0.1, roofHeight, MALL_THEME.glass, 5, 5);
  if (roofVol) {
    // Vidro mais transparente para o telhado
    buckets.trim.push(roofVol);
  }
  addTrimBox(buckets.roof, roofSize.w + 2, 0.4, roofSize.d + 2, roofSize.cx, base + podiumHeight + numFloors * floorHeight + roofHeight + 0.2, roofSize.cz, MALL_THEME.roof);
  addTrimBox(buckets.emissive, roofSize.w + 2.2, 0.2, roofSize.d + 2.2, roofSize.cx, base + podiumHeight + numFloors * floorHeight + roofHeight - 0.1, roofSize.cz, MALL_THEME.cyan);

  // 5. Letreiros monumentais
  addMallSignage(cx, cz, base, podiumHeight + numFloors * floorHeight + roofHeight, w, d, buckets);

  // 6. Estacionamento/área externa no térreo (textura diferente no lote)
  const parkingRect = insetRect(lot, 3);
  const parkingVol = createVolume(parkingRect, base - 0.02, 0.1, '#6b7a8a', 4, 4);
  if (parkingVol) buckets.roof.push(parkingVol);

  // Vagas marcadas (faixas)
  for (let i = 0; i < 4; i++) {
    const stripeZ = parkingRect.minZ + 4 + i * 12;
    if (stripeZ > parkingRect.maxZ - 4) break;
    addTrimBox(buckets.emissive, parkingRect.maxX - parkingRect.minX - 6, 0.08, 0.4, cx, base + 0.06, stripeZ, PALETTE.marking);
  }

  // Reserva área do shopping para não colocar árvores/postes
  buildingRects.push({
    minX: mainRect.minX - 5,
    maxX: mainRect.maxX + 5,
    minZ: mainRect.minZ - 5,
    maxZ: mainRect.maxZ + 5,
  });
}