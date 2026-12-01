// Parâmetros globais da cidade. Tudo em metros (1 unidade = 1 m).
export const CITY = {
  seed: 20261201,

  // Envelope retangular da cidade dentro da ilha
  cityWidth: 244,
  cityDepth: 244,

  // Hierarquia viária: cada nível de subdivisão abre uma via mais estreita.
  // Avenida -> rua -> viela -> beco.
  avenueWidth: 14,
  streetWidth: 9,
  laneWidth: 5.5,
  alleyWidth: 4,

  // Faixa de rolamento usada na pintura das vias largas
  trafficLane: 3.5,

  // Quarteirões: tamanho mínimo de lote e recuos
  minBlock: 17,
  sidewalkWidth: 4.5,
  curbHeight: 0.16,
  cornerRadius: 8,

  // Extensão mínima das vias para fora da malha; na prática cada uma segue
  // até encontrar o calçadão (calculado a partir do contorno da ilha).
  stubLength: 26,
};

// Ilha: a malha retangular da cidade fica no centro e a borda do terreno é
// circular. Do centro para fora: cidade, calçadão, areia e mar.
export const ISLAND = {
  landRadius: 192, // raio mínimo do terreno (cobre os cantos da malha e as vias)
  radiusBias: 26, // irregularidade da borda: enseadas e pontas
  boardwalkWidth: 16, // largura do calçadão de madeira
  deckHeight: 0.16, // altura do deck sobre o terreno
  beachWidth: 34, // faixa de areia entre o calçadão e a água
  beachCrest: 0.42, // altura da duna
  segments: 256, // segmentos do círculo (suavidade da borda)
  waterSize: 4800, // diâmetro do mar
};

// Mobiliário do calçadão.
export const BOARDWALK = {
  benches: 48,
  benchInset: 3, // recuo da borda do mar (bancos olhando a praia)
  stalls: 24,
  stallInset: 6, // recuo da borda da cidade (barracas de frente para o mar)
};

export const RENDER = {
  maxPixelRatio: 2,
  shadowMapSize: 2048,
  fogNear: 380,
  fogFar: 1300,
};

export const PALETTE = {
  sky: '#a9c4d8',
  fog: '#b6cbda',
  marking: '#e9e7df',
  centerLine: '#d2b04c',
  curb: '#a8a29a',
  sea: '#1f5468',
  foam: '#eaf2f4',
  wood: '#8a5f3c',
  benchMetal: '#3c4045',
  stallPaint: '#eee8dc',
  stallMetal: '#565c62',
  canopy: ['#c05a45', '#2f7d8a', '#d9a24a', '#4f8a5b'],
  roofTile: '#a9573c',
  flatRoof: '#7d7c76',
};
