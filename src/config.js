// Parâmetros globais da cidade. Tudo em metros (1 unidade = 1 m).
export const CITY = {
  seed: 20261201,

  // Malha de quarteirões
  blocksX: 3,
  blocksZ: 3,
  blockSize: 62, // lado do quarteirão (calçada + lote)
  roadWidth: 14, // pista completa: 4 faixas de 3.5 m
  sidewalkWidth: 4.5,
  curbHeight: 0.16,
  laneWidth: 3.5,

  // Raio de concordância dos cantos dos quarteirões (arredonda os cruzamentos)
  cornerRadius: 8,

  // As vias continuam para fora da malha, sugerindo a cidade em volta
  stubLength: 26,
};

// Costa: praia e mar ao sul da malha.
export const COAST = {
  shoreZ: 196, // posição média da linha d'água
  amplitude: 6, // ondulação da costa (m)
  wavelength: 150,
  amplitude2: 2.5,
  wavelength2: 47,

  beachWidth: 38, // largura da faixa de areia
  beachCrest: 0.34, // altura da duna
  landSize: 1100, // extensão do continente

  waterWidth: 4200,
  waterDepth: 1800,
};

export const RENDER = {
  maxPixelRatio: 2,
  shadowMapSize: 2048,
  fogNear: 210,
  fogFar: 780,
};

export const PALETTE = {
  sky: '#a9c4d8',
  fog: '#b6cbda',
  marking: '#e9e7df',
  centerLine: '#d2b04c',
  curb: '#a8a29a',
  sea: '#1f5468',
  foam: '#eaf2f4',
};
