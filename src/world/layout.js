import { CITY } from '../config.js';

// Calcula toda a malha da cidade e devolve os dados que os outros módulos
// (pistas, calçadas, e depois prédios/pedestres/semáforos) vão consumir.
export function createLayout(config = CITY) {
  const {
    blocksX,
    blocksZ,
    blockSize,
    roadWidth,
    sidewalkWidth,
    curbHeight,
    laneWidth,
    cornerRadius = 0,
    stubLength,
  } = config;

  const pitch = blockSize + roadWidth;
  const width = blocksX * pitch + roadWidth;
  const depth = blocksZ * pitch + roadWidth;
  const minX = -width / 2;
  const minZ = -depth / 2;

  const roadCenterX = (i) => minX + i * pitch + roadWidth / 2;
  const roadCenterZ = (j) => minZ + j * pitch + roadWidth / 2;
  const blockMinX = (i) => minX + i * pitch + roadWidth;
  const blockMinZ = (j) => minZ + j * pitch + roadWidth;

  const intersections = [];
  for (let i = 0; i <= blocksX; i += 1) {
    for (let j = 0; j <= blocksZ; j += 1) {
      intersections.push({
        i,
        j,
        x: roadCenterX(i),
        z: roadCenterZ(j),
        size: roadWidth,
      });
    }
  }

  const blocks = [];
  for (let i = 0; i < blocksX; i += 1) {
    for (let j = 0; j < blocksZ; j += 1) {
      const x0 = blockMinX(i);
      const z0 = blockMinZ(j);
      blocks.push({
        i,
        j,
        minX: x0,
        maxX: x0 + blockSize,
        minZ: z0,
        maxZ: z0 + blockSize,
        centerX: x0 + blockSize / 2,
        centerZ: z0 + blockSize / 2,
        // Área interna do quarteirão: onde os prédios vão entrar.
        lot: {
          minX: x0 + sidewalkWidth,
          maxX: x0 + blockSize - sidewalkWidth,
          minZ: z0 + sidewalkWidth,
          maxZ: z0 + blockSize - sidewalkWidth,
        },
      });
    }
  }

  const roadRects = [];
  const roadSegments = [];

  // Vias no eixo Z (tráfego sobe/desce)
  for (let i = 0; i <= blocksX; i += 1) {
    const x = roadCenterX(i);
    roadRects.push({ x, z: minZ - stubLength / 2, w: roadWidth, d: stubLength });
    roadRects.push({ x, z: minZ + depth + stubLength / 2, w: roadWidth, d: stubLength });
    roadSegments.push({ axis: 'z', offset: x, from: minZ - stubLength, to: minZ });
    roadSegments.push({ axis: 'z', offset: x, from: minZ + depth, to: minZ + depth + stubLength });

    for (let j = 0; j < blocksZ; j += 1) {
      const z0 = blockMinZ(j);
      roadRects.push({ x, z: z0 + blockSize / 2, w: roadWidth, d: blockSize });
      roadSegments.push({ axis: 'z', offset: x, from: z0, to: z0 + blockSize });
    }
  }

  // Vias no eixo X (tráfego esquerda/direita)
  for (let j = 0; j <= blocksZ; j += 1) {
    const z = roadCenterZ(j);
    roadRects.push({ x: minX - stubLength / 2, z, w: stubLength, d: roadWidth });
    roadRects.push({ x: minX + width + stubLength / 2, z, w: stubLength, d: roadWidth });
    roadSegments.push({ axis: 'x', offset: z, from: minX - stubLength, to: minX });
    roadSegments.push({ axis: 'x', offset: z, from: minX + width, to: minX + width + stubLength });

    for (let i = 0; i < blocksX; i += 1) {
      const x0 = blockMinX(i);
      roadRects.push({ x: x0 + blockSize / 2, z, w: blockSize, d: roadWidth });
      roadSegments.push({ axis: 'x', offset: z, from: x0, to: x0 + blockSize });
    }
  }

  // Cruzamentos fecham o piso sem sobreposição
  for (const intersection of intersections) {
    roadRects.push({
      x: intersection.x,
      z: intersection.z,
      w: roadWidth,
      d: roadWidth,
    });
  }

  // O canto arredondado do quarteirão descobre o asfalto: cobre esse recorte
  // com piso, encostando no cruzamento sem sobrepor a pista existente.
  const cornerPatch = Math.min(cornerRadius, blockSize / 2);
  if (cornerPatch > 0.5) {
    for (const block of blocks) {
      roadRects.push({
        x: block.minX + cornerPatch / 2,
        z: block.minZ + cornerPatch / 2,
        w: cornerPatch,
        d: cornerPatch,
      });
      roadRects.push({
        x: block.maxX - cornerPatch / 2,
        z: block.minZ + cornerPatch / 2,
        w: cornerPatch,
        d: cornerPatch,
      });
      roadRects.push({
        x: block.minX + cornerPatch / 2,
        z: block.maxZ - cornerPatch / 2,
        w: cornerPatch,
        d: cornerPatch,
      });
      roadRects.push({
        x: block.maxX - cornerPatch / 2,
        z: block.maxZ - cornerPatch / 2,
        w: cornerPatch,
        d: cornerPatch,
      });
    }
  }

  return {
    config,
    blocksX,
    blocksZ,
    blockSize,
    roadWidth,
    sidewalkWidth,
    curbHeight,
    laneWidth,
    cornerRadius,
    pitch,
    width,
    depth,
    minX,
    minZ,
    maxX: minX + width,
    maxZ: minZ + depth,
    radius: Math.hypot(width, depth) / 2,
    roadCenterX,
    roadCenterZ,
    blockMinX,
    blockMinZ,
    intersections,
    blocks,
    roadRects,
    roadSegments,
  };
}
