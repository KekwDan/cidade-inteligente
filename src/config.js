// Parâmetros globais da cidade futurística em metros (1 unidade = 1 m).
export const CITY = {
  seed: 20261201,

  // Envelope retangular da malha viária dentro da ilha
  cityWidth: 520,
  cityDepth: 520,

  // Hierarquia viária: avenida -> rua -> viela -> beco
  avenueWidth: 14,
  streetWidth: 9,
  laneWidth: 5.5,
  alleyWidth: 4,

  // Faixa de rolamento para sinalização e veículos autônomos
  trafficLane: 3.5,

  // Quarteirões: tamanho mínimo de lote e recuos
  minBlock: 17,
  sidewalkWidth: 4.5,
  curbHeight: 0.18,
  cornerRadius: 8,
  stubLength: 26,
};

// Ilha retangular elevada sobre o nível do mar: platô urbano (y = 0),
// esplanada costeira, muralha/acostamento em torno da ilha e praia de areia apenas no sul.
export const ISLAND = {
  landRadius: 280, // referência base
  minX: -280,
  maxX: 420, // ala leste ampliada para abrigar o aeroporto
  minZ: -280,
  maxZ: 280,
  cornerRadius: 48,
  boardwalkWidth: 14,
  deckHeight: 0.18,
  waterLevel: -2.4,
  seawallWidth: 6,
  beachWidth: 22,
  segments: 360,
  waterSize: 6000,
};

export const ESPLANADE = {
  benches: 44,
  benchInset: 3.2,
  kiosks: 16,
  kioskInset: 5.8,
  rimLights: 72,
};

export const RENDER = {
  maxPixelRatio: 2,
  shadowMapSize: 2048,
};

export const PALETTE = {
  ground: '#3a4b45',
  asphalt: '#242933',
  sidewalk: '#aeb6c0',
  lot: '#8c949e',
  curb: '#6e7784',
  seawall: '#515b68',
  seawallTrim: '#8c98a8',
  deck: '#7d8895',
  marking: '#dce6f2',
  centerLine: '#38d9f5',
  seaDay: '#145a73',
  seaNight: '#081d2e',
  foam: '#d9f6ff',
  cyan: '#38e8ff',
  teal: '#1ee3b5',
  amber: '#ffb347',
  magenta: '#ff4f93',
  violet: '#8e6bff',
  foliage: ['#2e8569', '#3b9c7b', '#4eb28e'],
};

export const THEMES = {
  day: {
    sky: '#9bc4e2',
    fog: '#b2d3eb',
    fogNear: 360,
    fogFar: 1380,
    sunColor: '#fff2dc',
    sunIntensity: 2.85,
    sunPosition: [215, 340, 175],
    hemiSky: '#cde4f7',
    hemiGround: '#3d4945',
    hemiIntensity: 0.82,
    exposure: 0.96,
    windowEmissive: 0.14,
    neonEmissive: 0.6,
    lampEmissive: 0.35,
    seaColor: PALETTE.seaDay,
    seaShallow: '#3fa8bd',
    skyTop: '#5f9ed0',
    skyHorizon: '#cbe4f6',
    foamOpacity: 0.85,
    sunDiscColor: '#fff7e6',
    sunDiscOpacity: 0.95,
  },
  night: {
    sky: '#060c18',
    fog: '#0a1426',
    fogNear: 300,
    fogFar: 1180,
    sunColor: '#7ca7ff',
    sunIntensity: 1.0,
    sunPosition: [-185, 290, -165],
    hemiSky: '#1b3054',
    hemiGround: '#0a111d',
    hemiIntensity: 0.58,
    exposure: 1.08,
    windowEmissive: 1.45,
    neonEmissive: 2.35,
    lampEmissive: 2.1,
    seaColor: PALETTE.seaNight,
    seaShallow: '#10394b',
    skyTop: '#050b1a',
    skyHorizon: '#16273f',
    foamOpacity: 0.55,
    sunDiscColor: '#cfe0ff',
    sunDiscOpacity: 0.88,
  },
};

export const CAMERA_PRESETS = {
  overview: {
    label: 'Visão Geral',
    position: [215, 380, 620],
    target: [32, 8, 18],
  },
  skyscrapers: {
    label: 'Arranha-Céus',
    position: [78, 120, 180],
    target: [12, 22, -18],
  },
  commerce: {
    label: 'Comércio',
    position: [280, 100, 280],
    target: [64, 8, 62],
  },
  residential: {
    label: 'Residencial',
    position: [-280, 100, -220],
    target: [-68, 5, -52],
  },
  airport: {
    label: 'Aeroporto',
    position: [480, 120, 280],
    target: [184, 10, 0],
  },
  amusement: {
    label: 'Parque de Diversões',
    position: [130, 150, 760],
    target: [8, 18, 440],
  },
  mall: {
    label: 'Shopping Central',
    position: [0, 100, 0],
    target: [0, 15, 0],
  },
};
