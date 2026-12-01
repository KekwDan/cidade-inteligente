import * as THREE from 'three';
import { PALETTE } from '../../config.js';
import { paintGeometry, boxAt } from '../../lib/geometry.js';
import { mulberry32 } from '../../lib/random.js';

const METRO_HEIGHT = 14; // altura dos trilhos acima do solo
const STATION_HEIGHT = 6; // altura da plataforma da estação
const TRACK_WIDTH = 1.8;
const BEAM_HEIGHT = 1.2;
const BEAM_WIDTH = 2.4;

const LINE_COLORS = [
  { name: 'Linha Azul', color: PALETTE.cyan, hex: '#38e8ff' },
  { name: 'Linha Magenta', color: PALETTE.magenta, hex: '#ff4f93' },
  { name: 'Linha Âmbar', color: PALETTE.amber, hex: '#ffb347' },
  { name: 'Linha Verde', color: PALETTE.teal, hex: '#1ee3b5' },
];

function createMetroBeam(length, color) {
  const geometry = new THREE.BoxGeometry(BEAM_WIDTH, BEAM_HEIGHT, length);
  paintGeometry(geometry, color);
  return geometry;
}

function createTrack(length, color) {
  const geometry = new THREE.BoxGeometry(TRACK_WIDTH, 0.25, length);
  paintGeometry(geometry, '#1a1f2e');
  return geometry;
}

function createSupportColumn(height, x, z, color) {
  const geometry = new THREE.CylinderGeometry(0.6, 0.8, height, 8);
  geometry.translate(x, height / 2, z);
  paintGeometry(geometry, color);
  return geometry;
}

function createStationPlatform(width, depth, x, z, y, color) {
  const group = new THREE.Group();

  // Plataforma principal
  const platform = boxAt(width, 0.3, depth, x, y + 0.15, z);
  paintGeometry(platform, '#3a4555');
  group.add(platform);

  // Piso tátil
  const tactile = boxAt(width, 0.05, 1.2, x, y + 0.33, z - depth / 2 + 0.6);
  paintGeometry(tactile, '#ffcc00');
  group.add(tactile);
  const tactile2 = boxAt(width, 0.05, 1.2, x, y + 0.33, z + depth / 2 - 0.6);
  paintGeometry(tactile2, '#ffcc00');
  group.add(tactile2);

  // Cobertura da estação
  const roof = boxAt(width + 2, 0.2, depth + 4, x, y + STATION_HEIGHT + 0.1, z);
  paintGeometry(roof, color);
  group.add(roof);

  // Colunas de sustentação da cobertura
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = new THREE.CylinderGeometry(0.35, 0.45, STATION_HEIGHT, 8);
      col.translate(x + sx * (width / 2 + 0.5), y + STATION_HEIGHT / 2, z + sz * (depth / 2 + 1));
      paintGeometry(col, color);
      group.add(col);
    }
  }

  // Painéis de vidro nas laterais
  for (const side of [-1, 1]) {
    const glass = boxAt(width + 1, STATION_HEIGHT * 0.7, 0.15, x, y + STATION_HEIGHT * 0.5, z + side * (depth / 2 + 2.1));
    paintGeometry(glass, '#a8d0e6');
    group.add(glass);
  }

  // Letreiro da estação
  const sign = boxAt(8, 1.5, 0.2, x, y + STATION_HEIGHT + 1.5, z);
  paintGeometry(sign, color);
  group.add(sign);

  // Luzes da plataforma
  for (let i = 0; i < 6; i++) {
    const lx = x - width / 2 + 2 + i * (width - 4) / 5;
    const light = new THREE.CylinderGeometry(0.15, 0.15, 0.4, 8);
    light.translate(lx, y + 0.5, z - depth / 2 + 1.5);
    paintGeometry(light, '#fff8e7');
    group.add(light);

    const light2 = new THREE.CylinderGeometry(0.15, 0.15, 0.4, 8);
    light2.translate(lx, y + 0.5, z + depth / 2 - 1.5);
    paintGeometry(light2, '#fff8e7');
    group.add(light2);
  }

  return group;
}

function createTrainCar(length, width, height, x, y, z, color, isHead = false) {
  const group = new THREE.Group();

  // Corpo do vagão
  const body = boxAt(length - 0.3, height, width, x, y + height / 2, z);
  paintGeometry(body, color);
  group.add(body);

  // Teto arredondado
  const roof = new THREE.CylinderGeometry(width / 2 + 0.1, width / 2 + 0.1, length - 0.3, 8, 1, true);
  roof.rotateZ(Math.PI / 2);
  roof.translate(x, y + height, z);
  paintGeometry(roof, '#2a3542');
  group.add(roof);

  // Janelas
  const windowCount = Math.floor(length / 2.5);
  for (let i = 0; i < windowCount; i++) {
    const wx = x - length / 2 + 1.2 + i * (length - 2.4) / (windowCount - 1 || 1);
    const win = boxAt(1.6, 1.4, 0.1, wx, y + height * 0.55, z + width / 2 + 0.05);
    paintGeometry(win, '#88ccff');
    group.add(win);
    const win2 = boxAt(1.6, 1.4, 0.1, wx, y + height * 0.55, z - width / 2 - 0.05);
    paintGeometry(win2, '#88ccff');
    group.add(win2);
  }

  // Faróis se for cabeça
  if (isHead) {
    const headlight = new THREE.CylinderGeometry(0.2, 0.2, 0.15, 8);
    headlight.rotateX(Math.PI / 2);
    headlight.translate(x + (isHead === 'front' ? 1 : -1) * (length / 2 + 0.1), y + height * 0.4, z);
    paintGeometry(headlight, '#fff8e7');
    group.add(headlight);

    const headlight2 = new THREE.CylinderGeometry(0.2, 0.2, 0.15, 8);
    headlight2.rotateX(Math.PI / 2);
    headlight2.translate(x + (isHead === 'front' ? 1 : -1) * (length / 2 + 0.1), y + height * 0.4, z + 0.5);
    paintGeometry(headlight2, '#fff8e7');
    group.add(headlight2);

    const headlight3 = new THREE.CylinderGeometry(0.2, 0.2, 0.15, 8);
    headlight3.rotateX(Math.PI / 2);
    headlight3.translate(x + (isHead === 'front' ? 1 : -1) * (length / 2 + 0.1), y + height * 0.4, z - 0.5);
    paintGeometry(headlight3, '#fff8e7');
    group.add(headlight3);
  }

  // Luzes traseiras
  const tailLight = new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8);
  tailLight.rotateX(Math.PI / 2);
  tailLight.translate(x - length / 2 - 0.05, y + height * 0.4, z);
  paintGeometry(tailLight, '#ff3333');
  group.add(tailLight);

  return group;
}

function createTrain(cars, color) {
  const group = new THREE.Group();
  const carLength = 14;
  const carWidth = 2.8;
  const carHeight = 3.2;

  for (let i = 0; i < cars; i++) {
    const isHead = i === 0 ? 'front' : (i === cars - 1 ? 'rear' : false);
    const car = createTrainCar(carLength, carWidth, carHeight, 0, 0, 0, color, isHead);
    group.add(car);
  }
  return group;
}

export function createMetroSystem(layout, lighting) {
  const random = mulberry32(layout.config.seed + 555);
  const group = new THREE.Group();
  group.name = 'metro-system';

  const { minX, maxX, minZ, maxZ, blocks } = layout;
  const cityCenterX = (minX + maxX) / 2;
  const cityCenterZ = (minZ + maxZ) / 2;
  const cityRadius = Math.min(maxX - minX, maxZ - minZ) / 2;

  // Encontrar blocos centrais para estações principais
  const centerBlocks = blocks
    .filter(b => Math.hypot(b.centerX - cityCenterX, b.centerZ - cityCenterZ) < cityRadius * 0.5)
    .sort((a, b) => Math.hypot(a.centerX - cityCenterX, a.centerZ - cityCenterZ) - Math.hypot(b.centerX - cityCenterX, b.centerZ - cityCenterZ))
    .slice(0, 8);

  // Definir linhas do metrô
  const lines = [
    {
      name: 'Linha 1 - Norte/Sul (Azul)',
      color: PALETTE.cyan,
      stations: [
        { x: cityCenterX, z: minZ + 30, name: 'Norte' },
        { x: cityCenterX, z: cityCenterZ - 80, name: 'Centro Norte' },
        { x: cityCenterX, z: cityCenterZ, name: 'Shopping Central' },
        { x: cityCenterX, z: cityCenterZ + 80, name: 'Centro Sul' },
        { x: cityCenterX, z: maxZ - 30, name: 'Sul/Parque' },
      ],
    },
    {
      name: 'Linha 2 - Leste/Oeste (Magenta)',
      color: PALETTE.magenta,
      stations: [
        { x: minX + 30, z: cityCenterZ, name: 'Oeste/Residencial' },
        { x: cityCenterX - 80, z: cityCenterZ, name: 'Centro Oeste' },
        { x: cityCenterX, z: cityCenterZ, name: 'Shopping Central' },
        { x: cityCenterX + 80, z: cityCenterZ, name: 'Centro Leste' },
        { x: maxX - 50, z: cityCenterZ, name: 'Leste/Aeroporto' },
      ],
    },
    {
      name: 'Linha 3 - Circular (Âmbar)',
      color: PALETTE.amber,
      stations: [
        { x: cityCenterX, z: cityCenterZ, name: 'Shopping Central' },
        { x: cityCenterX + 100, z: cityCenterZ - 50, name: 'Tecnológico' },
        { x: cityCenterX + 80, z: cityCenterZ + 60, name: 'Comercial' },
        { x: cityCenterX - 60, z: cityCenterZ + 80, name: 'Residencial Sul' },
        { x: cityCenterX - 100, z: cityCenterZ - 30, name: 'Residencial Norte' },
        { x: cityCenterX, z: cityCenterZ, name: 'Shopping Central' },
      ],
    },
    {
      name: 'Linha 4 - Diagonal (Verde)',
      color: PALETTE.teal,
      stations: [
        { x: minX + 40, z: maxZ - 40, name: 'Sudoeste' },
        { x: cityCenterX - 60, z: cityCenterZ + 20, name: 'Residencial' },
        { x: cityCenterX, z: cityCenterZ, name: 'Shopping Central' },
        { x: cityCenterX + 70, z: cityCenterZ - 60, name: 'Tecnológico' },
        { x: maxX - 60, z: minZ + 40, name: 'Nordeste' },
      ],
    },
  ];

  const stationGroups = {};
  const trackGeometries = [];
  const beamGeometries = [];
  const supportGeometries = [];
  const stationMeshes = [];

  // Criar estações e trilhos
  for (const line of lines) {
    const stations = line.stations;
    
    for (let i = 0; i < stations.length; i++) {
      const station = stations[i];
      const key = `${station.x.toFixed(0)},${station.z.toFixed(0)}`;
      
      if (!stationGroups[key]) {
        // Criar estação
        const stationGroup = createStationPlatform(18, 12, station.x, station.z, METRO_HEIGHT - 0.5, line.color);
        stationGroup.name = `station-${station.name}`;
        stationGroup.userData = { lineColor: line.color, lineName: line.name, stationName: station.name };
        group.add(stationGroup);
        stationGroups[key] = { mesh: stationGroup, lines: [line.name], pos: { x: station.x, z: station.z } };
        stationMeshes.push(stationGroup);
      } else {
        stationGroups[key].lines.push(line.name);
      }

      // Conectar com próxima estação
      if (i < stations.length - 1) {
        const next = stations[i + 1];
        const dx = next.x - station.x;
        const dz = next.z - station.z;
        const dist = Math.hypot(dx, dz);
        const angle = Math.atan2(dz, dx);
        
        const midX = (station.x + next.x) / 2;
        const midZ = (station.z + next.z) / 2;

        // Viga de sustentação
        const beam = createMetroBeam(dist + 4, line.color);
        beam.translate(midX, METRO_HEIGHT - BEAM_HEIGHT / 2, midZ);
        beam.rotateY(angle);
        beamGeometries.push(beam);

        // Trilhos (duplo)
        const track1 = createTrack(dist + 4, line.color);
        track1.translate(midX, METRO_HEIGHT + 0.15, midZ + 1.2);
        track1.rotateY(angle);
        trackGeometries.push(track1);

        const track2 = createTrack(dist + 4, line.color);
        track2.translate(midX, METRO_HEIGHT + 0.15, midZ - 1.2);
        track2.rotateY(angle);
        trackGeometries.push(track2);

        // Colunas de sustentação a cada ~15m
        const numSupports = Math.floor(dist / 15);
        for (let s = 1; s <= numSupports; s++) {
          const t = s / (numSupports + 1);
          const sx = station.x + dx * t;
          const sz = station.z + dz * t;
          const col = createSupportColumn(METRO_HEIGHT, sx, sz, line.color);
          supportGeometries.push(col);
        }
      }
    }
  }

  // Mesclar geometrias
  const beamMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0.3,
  });
  const trackMaterial = new THREE.MeshStandardMaterial({
    color: '#1a1f2e',
    roughness: 0.8,
    metalness: 0.2,
  });
  const supportMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.25,
  });

  // Usar merge para otimizar
  const mergeBuffers = (geoms, material, name) => {
    if (geoms.length === 0) return null;
    const merged = new THREE.BufferGeometry();
    const attrs = ['position', 'normal', 'color', 'uv'];
    for (const attr of attrs) {
      const arrays = geoms.map(g => g.attributes[attr]).filter(a => a);
      if (arrays.length > 0) {
        const concat = THREE.BufferGeometry.prototype.concat ? 
          THREE.BufferGeometry.concat(arrays) : 
          concatBufferAttributes(arrays);
        merged.setAttribute(attr, concat);
      }
    }
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  function concatBufferAttributes(arrays) {
    const itemSize = arrays[0].itemSize;
    const totalCount = arrays.reduce((sum, a) => sum + a.count, 0);
    const result = new THREE.Float32BufferAttribute(totalCount * itemSize, itemSize);
    let offset = 0;
    for (const arr of arrays) {
      result.set(arr.array, offset * itemSize);
      offset += arr.count;
    }
    return result;
  }

  const beamMesh = mergeBuffers(beamGeometries, beamMaterial, 'metro-beams');
  const trackMesh = mergeBuffers(trackGeometries, trackMaterial, 'metro-tracks');
  const supportMesh = mergeBuffers(supportGeometries, supportMaterial, 'metro-supports');

  if (beamMesh) group.add(beamMesh);
  if (trackMesh) group.add(trackMesh);
  if (supportMesh) group.add(supportMesh);

  // Criar trens animados
  const trains = [];
  for (const line of lines) {
    const stations = line.stations;
    if (stations.length < 2) continue;

    // 2 trens por linha (um em cada direção)
    for (let trainIdx = 0; trainIdx < 2; trainIdx++) {
      const trainGroup = new THREE.Group();
      trainGroup.name = `train-${line.name}-${trainIdx}`;
      
      const train = createTrain(4, line.color);
      trainGroup.add(train);
      trainGroup.userData = {
        line,
        progress: trainIdx * 0.5, // espaçar os trens
        speed: 0.008 + random() * 0.004, // velocidade variada
        direction: 1,
        segmentIndex: 0,
        cars: 4,
      };
      
      // Posicionar no primeiro segmento
      const startStation = stations[0];
      const nextStation = stations[1];
      trainGroup.position.set(startStation.x, METRO_HEIGHT + 2, startStation.z);
      trainGroup.rotation.y = Math.atan2(nextStation.z - startStation.z, nextStation.x - startStation.x);
      
      group.add(trainGroup);
      trains.push(trainGroup);
    }
  }

  // Sistema de iluminação para trilhos
  if (lighting) {
    // Luzes nas estações
    for (const station of stationMeshes) {
      const pos = new THREE.Vector3();
      station.getWorldPosition(pos);
      // Luzes são tratadas via emissive materials
    }
  }

  // Função de atualização para animação dos trens
  group.update = (delta) => {
    for (const train of trains) {
      const { line, progress, speed, direction, segmentIndex, cars } = train.userData;
      const stations = line.stations;
      
      if (stations.length < 2) continue;

      let currentProgress = progress + speed * direction * delta * 60;
      let currentSegment = segmentIndex;

      // Verificar se chegou ao fim do segmento
      while (currentProgress >= 1 && direction > 0) {
        currentProgress -= 1;
        currentSegment++;
        if (currentSegment >= stations.length - 1) {
          // Inverter direção no final da linha
          direction = -1;
          currentSegment = stations.length - 2;
          currentProgress = 1 - currentProgress;
        }
      }
      while (currentProgress <= 0 && direction < 0) {
        currentProgress += 1;
        currentSegment--;
        if (currentSegment < 0) {
          direction = 1;
          currentSegment = 0;
          currentProgress = -currentProgress;
        }
      }

      // Interpolar posição
      const start = stations[currentSegment];
      const end = stations[currentSegment + (direction > 0 ? 1 : -1)];
      const x = start.x + (end.x - start.x) * currentProgress;
      const z = start.z + (end.z - start.z) * currentProgress;
      const angle = Math.atan2(end.z - start.z, end.x - start.x);

      train.position.set(x, METRO_HEIGHT + 2, z);
      train.rotation.y = angle;

      train.userData.progress = currentProgress;
      train.userData.direction = direction;
      train.userData.segmentIndex = currentSegment;
    }
  };

  return { group, trains, lines, stations: stationMeshes };
}