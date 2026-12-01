import { ISLAND } from '../config.js';

// Contorno da ilha: soma de ondas de frequências diferentes — enseadas largas,
// pontas médias e um tremor fino — para a borda não ser um círculo perfeito.
// A soma é normalizada em 0..1 para o raio nunca cair abaixo do terreno
// urbano, garantindo que a malha retangular fique sempre dentro da ilha.
const WAVES = [
  { freq: 3, phase: 0.9, weight: 0.55 },
  { freq: 5, phase: -1.7, weight: 0.3 },
  { freq: 9, phase: 2.4, weight: 0.15 },
  { freq: 17, phase: 0.4, weight: 0.08 },
];

const WEIGHT_SUM = WAVES.reduce((sum, wave) => sum + wave.weight, 0);

function wobble(theta) {
  let value = 0;
  for (const wave of WAVES) {
    value += wave.weight * Math.sin(theta * wave.freq + wave.phase);
  }
  return value;
}

// Raio da borda do terreno (calçadão incluso) em um ângulo.
export function islandRadiusAt(theta) {
  return (
    ISLAND.landRadius +
    ISLAND.radiusBias * ((wobble(theta) + WEIGHT_SUM) / (WEIGHT_SUM * 2))
  );
}

// Deslocamento em relação ao raio mínimo: é o que as faixas (calçadão, areia)
// somam ao próprio raio-base para acompanhar a mesma borda.
export function islandOffsetAt(theta) {
  return islandRadiusAt(theta) - ISLAND.landRadius;
}

// Raio e direção da normal (para fora) na borda, para o mobiliário acompanhar
// a curva da costa em vez de olhar para um centro imaginário.
export function islandFrameAt(theta) {
  const step = 0.002;
  const radius = islandRadiusAt(theta);
  const slope =
    (islandRadiusAt(theta + step) - islandRadiusAt(theta - step)) / (2 * step);

  const cos = Math.cos(theta);
  const sin = Math.sin(theta);

  // Tangente da curva (derivada da posição) e normal para fora.
  const tangentX = slope * cos - radius * sin;
  const tangentZ = slope * sin + radius * cos;
  const normalX = tangentZ;
  const normalZ = -tangentX;

  return { radius, normalAngle: Math.atan2(normalX, normalZ) };
}
