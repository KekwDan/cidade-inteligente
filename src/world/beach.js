import * as THREE from 'three';
import { ISLAND } from '../config.js';
import { islandRadiusAt } from './islandShape.js';

// Praia sul contínua: toda a matemática da faixa de areia vive aqui para que
// litoral, calçadão, píer e população usem exatamente a mesma superfície.

export const WATER_Y = ISLAND.waterLevel;

// Arco da praia (sul da ilha), ampliado em relação à versão anterior.
export const BEACH_ARC_START = Math.PI * 0.2;
export const BEACH_ARC_END = Math.PI * 0.82;
export const BEACH_SEGMENTS = 168;
export const BEACH_ROWS = 46;

// Perfil contínuo: duna seca -> linha d'água -> fundo submerso.
// A faixa seca foi ampliada (~2,5x a área anterior), com relevo suave em spline.
const PROFILE_CONTROL = [
  [4.6, -1.7],
  [12.0, -1.52],
  [22.0, -1.33],
  [34.0, -1.35],
  [46.0, -1.5],
  [58.0, -1.72],
  [70.0, -1.98],
  [82.0, -2.3],
  [92.0, -2.65],
  [104.0, -3.1],
  [118.0, -3.7],
];

function sampleProfile(rows) {
  const curve = new THREE.CatmullRomCurve3(
    PROFILE_CONTROL.map(([r, y]) => new THREE.Vector3(r, y, 0)),
    false,
    'catmullrom',
    0.5,
  );
  return curve.getSpacedPoints(rows - 1).map((point) => ({ r: point.x, y: point.y }));
}

export const BEACH_PROFILE = sampleProfile(BEACH_ROWS);

// Primeira linha do perfil já abaixo do nível do mar (linha d'água).
export const WATER_ROW = (() => {
  const index = BEACH_PROFILE.findIndex((row) => row.y <= WATER_Y);
  return index < 0 ? BEACH_PROFILE.length - 1 : index;
})();

// Largura radial da areia seca no trecho central da praia.
export const DRY_BEACH_OFFSET = BEACH_PROFILE[WATER_ROW].r;

export function beachUFromTheta(theta) {
  return THREE.MathUtils.clamp(
    (theta - BEACH_ARC_START) / (BEACH_ARC_END - BEACH_ARC_START),
    0,
    1,
  );
}

// A praia afunila suavemente nas duas pontas para fundir no acostamento.
export function beachWidthScale(u) {
  const taper = Math.sin(THREE.MathUtils.clamp(u, 0, 1) * Math.PI);
  return 0.22 + 0.78 * Math.pow(taper, 0.55);
}

export function beachEdgeRadius(theta) {
  return islandRadiusAt(theta) + ISLAND.boardwalkWidth;
}

export function profileRowAt(position) {
  const clamped = THREE.MathUtils.clamp(position, 0, BEACH_PROFILE.length - 1);
  const index = Math.floor(clamped);
  const next = Math.min(BEACH_PROFILE.length - 1, index + 1);
  const f = clamped - index;
  return {
    r: THREE.MathUtils.lerp(BEACH_PROFILE[index].r, BEACH_PROFILE[next].r, f),
    y: THREE.MathUtils.lerp(BEACH_PROFILE[index].y, BEACH_PROFILE[next].y, f),
  };
}

function radialOffsetFor(u, offset) {
  const widthScale = beachWidthScale(u);
  return offset * widthScale + (1 - widthScale) * 2.5;
}

// Ponto da praia por linha (fracionária) do perfil, no arco informado.
export function beachRowPoint(theta, rowPosition) {
  const u = beachUFromTheta(theta);
  const taper = Math.sin(u * Math.PI);
  const row = profileRowAt(rowPosition);
  const radius = beachEdgeRadius(theta) + radialOffsetFor(u, row.r);
  return {
    x: Math.cos(theta) * radius,
    y: THREE.MathUtils.lerp(WATER_Y - 0.85, row.y, taper),
    z: Math.sin(theta) * radius,
  };
}

// Altura da areia em um deslocamento radial a partir da borda da esplanada.
export function sandHeightAt(theta, offset) {
  const u = beachUFromTheta(theta);
  const taper = Math.sin(u * Math.PI);
  const widthScale = beachWidthScale(u);
  const profileR = (offset - (1 - widthScale) * 2.5) / Math.max(0.08, widthScale);
  const lastRow = BEACH_PROFILE.length - 1;
  const found = BEACH_PROFILE.findIndex((point) => point.r >= profileR);
  const row = profileRowAt(found < 0 ? lastRow : found);
  return THREE.MathUtils.lerp(WATER_Y - 0.85, row.y, taper);
}

// Altura exata da malha de areia num deslocamento radial: interpola entre as
// linhas do perfil como o próprio mesh faz, sem degraus de amostragem. Usada
// por acessos e trilhas que precisam pousar exatamente sobre a areia.
export function beachSurfaceY(theta, offset) {
  const u = beachUFromTheta(theta);
  const taper = Math.sin(u * Math.PI);
  const widthScale = beachWidthScale(u);
  const profileR = (offset - (1 - widthScale) * 2.5) / Math.max(0.08, widthScale);
  const rows = BEACH_PROFILE;
  let rowPosition = rows.length - 1;

  for (let i = 1; i < rows.length; i += 1) {
    if (rows[i].r >= profileR) {
      const span = rows[i].r - rows[i - 1].r;
      const t = THREE.MathUtils.clamp((profileR - rows[i - 1].r) / Math.max(1e-6, span), 0, 1);
      rowPosition = i - 1 + t;
      break;
    }
  }

  const row = profileRowAt(rowPosition);
  return THREE.MathUtils.lerp(WATER_Y - 0.85, row.y, taper);
}

// Posição cartesiana a partir de um deslocamento radial (metros) na praia.
export function sandPointAt(theta, offset) {
  const radius = beachEdgeRadius(theta) + radialOffsetFor(beachUFromTheta(theta), offset);
  return {
    x: Math.cos(theta) * radius,
    y: sandHeightAt(theta, offset),
    z: Math.sin(theta) * radius,
  };
}

// Profundidade aproximada do leito marinho, usada pelo shader do oceano.
export function seabedDepthAt(theta, radius) {
  const u = beachUFromTheta(theta);
  if (u < -0.015 || u > 1.015) return 1.8;

  const edgeR = beachEdgeRadius(theta);
  const offset = radius - edgeR;
  if (offset < 0) return 0;

  const taper = Math.sin(u * Math.PI);
  const widthScale = beachWidthScale(u);
  const profileR = (offset - (1 - widthScale) * 2.5) / Math.max(0.08, widthScale);
  const lastRow = BEACH_PROFILE.length - 1;
  const found = BEACH_PROFILE.findIndex((point) => point.r >= profileR);
  const row = profileRowAt(found < 0 ? lastRow : found);
  const y = THREE.MathUtils.lerp(WATER_Y - 0.85, row.y, taper);
  return THREE.MathUtils.clamp(WATER_Y - y, 0, 2.4);
}
