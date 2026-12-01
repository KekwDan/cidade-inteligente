import { ISLAND } from '../config.js';

// Contorno retangular arredondado da ilha: calcula a distância exata da origem
// até a borda do retângulo [minX, maxX] x [minZ, maxZ] com cantos de raio R.
export function islandRadiusAt(theta) {
  const ux = Math.cos(theta);
  const uz = Math.sin(theta);
  const r = ISLAND.cornerRadius;

  const limitX = ux >= 0 ? ISLAND.maxX : -ISLAND.minX;
  const limitZ = uz >= 0 ? ISLAND.maxZ : -ISLAND.minZ;
  const ax = Math.abs(ux);
  const az = Math.abs(uz);

  const cx = Math.max(0, limitX - r);
  const cz = Math.max(0, limitZ - r);

  // Testa primeiro as faces retas (leste/oeste e norte/sul)
  if (ax > 1e-6) {
    const tSide = limitX / ax;
    if (tSide * az <= cz + 1e-6) return tSide;
  }
  if (az > 1e-6) {
    const tTop = limitZ / az;
    if (tTop * ax <= cx + 1e-6) return tTop;
  }

  // Canto arredondado: interseção do raio com o círculo de centro (cx, cz) e raio r
  const b = ax * cx + az * cz;
  const c = cx * cx + cz * cz - r * r;
  return b + Math.sqrt(Math.max(0, b * b - c));
}

// Deslocamento em relação ao raio-base para compor faixas paralelas à borda.
export function islandOffsetAt(theta) {
  return islandRadiusAt(theta) - ISLAND.landRadius;
}

// Raio e normal externa da borda para alinhar bancos, quiosques e balizadores.
export function islandFrameAt(theta) {
  const step = 0.002;
  const radius = islandRadiusAt(theta);
  const slope =
    (islandRadiusAt(theta + step) - islandRadiusAt(theta - step)) / (2 * step);

  const cos = Math.cos(theta);
  const sin = Math.sin(theta);

  const tangentX = slope * cos - radius * sin;
  const tangentZ = slope * sin + radius * cos;
  const normalX = tangentZ;
  const normalZ = -tangentX;

  return { radius, normalAngle: Math.atan2(normalX, normalZ) };
}
