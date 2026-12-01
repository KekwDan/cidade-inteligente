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
  // Paleta tropical de Recife: casarios do Recife Antigo e fachadas modernas.
  historic: ['#2fb3b0', '#e8b63c', '#d9694f', '#9fd9c8', '#f4efe6', '#e79a8f', '#5fb6dd'],
  beige: ['#e8ddc6', '#dfd2b8', '#efe6d2', '#d8cbb0'],
  glass: ['#8fd8ea', '#a8e6d6', '#7fb8d8', '#cfe8f2'],
  roofTile: '#c9613c',
};

export const THEMES = {
  day: {
    sky: '#8ecdf3',
    fog: '#cfe8f5',
    fogNear: 700,
    fogFar: 2400,
    sunColor: '#fff5e0',
    sunIntensity: 3.2,
    sunPosition: [240, 330, 200],
    hemiSky: '#6ec6ff',
    hemiGround: '#e8d8c0',
    hemiIntensity: 1.05,
    exposure: 1.05,
    windowEmissive: 0.12,
    neonEmissive: 0.55,
    lampEmissive: 0.3,
    seaColor: '#1a7f9c',
    seaShallow: '#48c4cf',
    skyTop: '#2f8fd8',
    skyHorizon: '#d8eefa',
    foamOpacity: 0.9,
    sunDiscColor: '#fffdf4',
    sunDiscOpacity: 0.98,
    environmentIntensity: 0.62,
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
    environmentIntensity: 0.16,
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
  marcozero: {
    label: 'Marco Zero',
    position: [128, 118, 372],
    target: [220, 8, 218],
  },
  portodigital: {
    label: 'Porto Digital',
    position: [196, 104, 46],
    target: [220, 26, 146],
  },
  ponte: {
    label: 'Ponte Estaiada',
    position: [176, 92, 340],
    target: [302, 20, 214],
  },
};
