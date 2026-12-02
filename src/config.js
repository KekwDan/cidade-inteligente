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
    sky: '#8fc6e8',
    fog: '#cfe4ee',
    fogNear: 950,
    fogFar: 3400,
    sunColor: '#fff2d8',
    sunIntensity: 2.45,
    sunPosition: [250, 360, 190],
    hemiSky: '#77bff0',
    hemiGround: '#d9c9a8',
    hemiIntensity: 0.85,
    exposure: 0.98,
    windowEmissive: 0.1,
    neonEmissive: 0.5,
    lampEmissive: 0.32,
    seaColor: '#1b7f9a',
    seaShallow: '#4fc6cf',
    skyTop: '#2d86cf',
    skyHorizon: '#d5ebf7',
    foamOpacity: 0.85,
    sunDiscColor: '#fffdf4',
    sunDiscOpacity: 0.95,
    environmentIntensity: 0.5,
  },
  night: {
    sky: '#050a14',
    fog: '#0d1524',
    fogNear: 420,
    fogFar: 1600,
    sunColor: '#8fb0e8',
    sunIntensity: 0.5,
    sunPosition: [-185, 290, -165],
    hemiSky: '#22335a',
    hemiGround: '#0a111d',
    hemiIntensity: 0.4,
    exposure: 1.02,
    windowEmissive: 1.25,
    neonEmissive: 1.85,
    lampEmissive: 1.9,
    seaColor: PALETTE.seaNight,
    seaShallow: '#10394b',
    skyTop: '#050b1a',
    skyHorizon: '#1a2a42',
    foamOpacity: 0.5,
    sunDiscColor: '#cfe0ff',
    sunDiscOpacity: 0.85,
    environmentIntensity: 0.14,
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
    position: [96, 118, 140],
    target: [0, 30, -50],
  },
  commerce: {
    label: 'Comércio',
    position: [236, 96, 300],
    target: [110, 8, 190],
  },
  residential: {
    label: 'Residencial',
    position: [-286, 108, -206],
    target: [-120, 8, -80],
  },
  orla: {
    label: 'Orla e Praia',
    position: [-150, 96, 470],
    target: [-40, 6, 250],
  },
  airport: {
    label: 'Aeroporto',
    position: [486, 122, 190],
    target: [332, 10, -60],
  },
  amusement: {
    label: 'Parque de Diversões',
    position: [130, 150, 740],
    target: [0, 18, 420],
  },
  mall: {
    label: 'Shopping Central',
    position: [-41, 96, 70],
    target: [-41, 18, -39],
  },
  marcozero: {
    label: 'Marco Zero',
    position: [118, 108, 344],
    target: [212, 8, 241],
  },
  portodigital: {
    label: 'Porto Digital',
    position: [110, 118, 40],
    target: [212, 30, 118],
  },
  ponte: {
    label: 'Ponte Estaiada',
    position: [206, 74, 252],
    target: [301, 22, 160],
  },
};
