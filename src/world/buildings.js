import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { mergeToMesh } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { buildCommerceBlock } from './sectors/commerce.js';
import { buildPlazaBlock } from './sectors/plazas.js';
import { buildResidentialBlock } from './sectors/residential.js';
import { buildSkyscrapersBlock } from './sectors/skyscrapers.js';
import { buildMallBlock } from './sectors/mall.js';
import { buildHistoricBlock } from './sectors/historic.js';
import { buildWaterfrontBlock } from './sectors/waterfront.js';

function addSlotMesh(group, geometries, material, name, castShadow = true) {
  if (geometries.length === 0) return null;
  const mesh = mergeToMesh(geometries, material, name);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// Fachadas divididas em três faixas de emissão: à noite nem toda janela acende
// igual. Cada volume cai numa variante, o que dá leitura heterogênea à cidade
// sem custo de material por prédio.
const WINDOW_VARIANTS = [0.55, 1, 1.55];

function addSlotMeshVariants(group, geometries, materials, name, castShadow = true) {
  if (geometries.length === 0) return null;
  const groups = [[], [], []];
  geometries.forEach((geometry, index) => groups[index % WINDOW_VARIANTS.length].push(geometry));

  for (let i = 0; i < groups.length; i += 1) {
    if (groups[i].length === 0) continue;
    const mesh = mergeToMesh(groups[i], materials[i], `${name}-v${i}`);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return groups;
}

export function createBuildings(layout, textures, lighting) {
  const random = mulberry32(layout.config.seed + 91);
  const group = new THREE.Group();
  group.name = 'buildings';

  const buckets = {
    techWalls: [],
    commercialWalls: [],
    residentialWalls: [],
    historicWalls: [],
    tileRoof: [],
    trim: [],
    roof: [],
    roofFabric: [],
    emissive: [],
    foliage: [],
  };

  const buildingRects = [];
  const base = layout.curbHeight + 0.016;

  for (const block of layout.blocks) {
    switch (block.zone) {
      case 'skyscrapers':
        buildSkyscrapersBlock(block, base, random, buckets, buildingRects);
        break;
      case 'mall':
        buildMallBlock(block, base, random, buckets, buildingRects);
        break;
      case 'commerce':
        buildCommerceBlock(block, base, random, buckets, buildingRects);
        break;
      case 'plaza':
        buildPlazaBlock(block, base, buckets, buildingRects);
        break;
      case 'historic':
        buildHistoricBlock(block, base, random, buckets, buildingRects);
        break;
      case 'waterfront':
        buildWaterfrontBlock(block, base, random, buckets, buildingRects);
        break;
      // Marco Zero e Porto Digital são construídos pelo módulo de marcos.
      case 'marcozero':
      case 'portodigital':
        break;
      default:
        buildResidentialBlock(block, base, random, buckets, buildingRects);
        break;
    }
  }

  // Expõe retângulos ocupados para que árvores/postes não invadam edifícios.
  layout.buildingRects = buildingRects;

  // Vidro espelhado: metalness alto + mapa de ambiente do céu gera o reflexo azul.
  const facadeVariants = (params) =>
    WINDOW_VARIANTS.map(
      (factor) =>
        new THREE.MeshStandardMaterial({
          ...params,
          emissiveIntensity: (params.emissiveIntensity ?? 1) * factor,
        }),
    );

  const techMats = facadeVariants({
    map: textures.techFacade,
    emissive: '#ffffff',
    emissiveMap: textures.techEmissive,
    emissiveIntensity: 0.22,
    vertexColors: true,
    roughness: 0.14,
    metalness: 0.72,
  });
  const commercialMats = facadeVariants({
    map: textures.commercialFacade,
    emissive: '#ffffff',
    emissiveMap: textures.commercialEmissive,
    emissiveIntensity: 0.22,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.2,
  });
  const residentialMats = facadeVariants({
    map: textures.residentialFacade,
    emissive: '#ffffff',
    emissiveMap: textures.residentialEmissive,
    emissiveIntensity: 0.22,
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.12,
  });
  const historicMats = facadeVariants({
    map: textures.historicFacade,
    emissive: '#ffffff',
    emissiveMap: textures.historicEmissive,
    emissiveIntensity: 0.2,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.03,
  });
  const tileRoofMat = new THREE.MeshStandardMaterial({
    map: textures.tileRoof,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.05,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.56,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.25,
  });
  const roofFabricMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const emissiveMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#ffffff',
    emissiveIntensity: 1.0,
    vertexColors: true,
    roughness: 0.25,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.02,
  });

  if (lighting) {
    for (const material of [...techMats, ...commercialMats, ...residentialMats, ...historicMats]) {
      lighting.registerEmissive(material, 'window');
    }
    lighting.registerEmissive(emissiveMat, 'neon');
  }

  addSlotMeshVariants(group, buckets.techWalls, techMats, 'sector-skyscrapers');
  addSlotMeshVariants(group, buckets.commercialWalls, commercialMats, 'sector-commerce');
  addSlotMeshVariants(group, buckets.residentialWalls, residentialMats, 'sector-residential');
  addSlotMeshVariants(group, buckets.historicWalls, historicMats, 'sector-historic');
  addSlotMesh(group, buckets.tileRoof, tileRoofMat, 'building-tile-roofs');
  addSlotMesh(group, buckets.trim, trimMat, 'building-trims');
  addSlotMesh(group, buckets.roof, roofMat, 'building-roofs');
  addSlotMesh(group, buckets.roofFabric, roofFabricMat, 'building-fabric-roofs');
  addSlotMesh(group, buckets.emissive, emissiveMat, 'building-emissives', false);
  addSlotMesh(group, buckets.foliage, foliageMat, 'building-foliage');

  return group;
}
