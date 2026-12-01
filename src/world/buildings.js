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

function addSlotMesh(group, geometries, material, name, castShadow = true) {
  if (geometries.length === 0) return null;
  const mesh = mergeToMesh(geometries, material, name);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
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
    emissive: [],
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
  const techMat = new THREE.MeshStandardMaterial({
    map: textures.techFacade,
    emissive: '#ffffff',
    emissiveMap: textures.techEmissive,
    emissiveIntensity: 0.2,
    vertexColors: true,
    roughness: 0.14,
    metalness: 0.72,
  });
  const commercialMat = new THREE.MeshStandardMaterial({
    map: textures.commercialFacade,
    emissive: '#ffffff',
    emissiveMap: textures.commercialEmissive,
    emissiveIntensity: 0.2,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.2,
  });
  const residentialMat = new THREE.MeshStandardMaterial({
    map: textures.residentialFacade,
    emissive: '#ffffff',
    emissiveMap: textures.residentialEmissive,
    emissiveIntensity: 0.2,
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.12,
  });
  const historicMat = new THREE.MeshStandardMaterial({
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
  const emissiveMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#ffffff',
    emissiveIntensity: 1.0,
    vertexColors: true,
    roughness: 0.25,
  });

  if (lighting) {
    lighting.registerEmissive(techMat, 'window');
    lighting.registerEmissive(commercialMat, 'window');
    lighting.registerEmissive(residentialMat, 'window');
    lighting.registerEmissive(historicMat, 'window');
    lighting.registerEmissive(emissiveMat, 'neon');
  }

  addSlotMesh(group, buckets.techWalls, techMat, 'sector-skyscrapers');
  addSlotMesh(group, buckets.commercialWalls, commercialMat, 'sector-commerce');
  addSlotMesh(group, buckets.residentialWalls, residentialMat, 'sector-residential');
  addSlotMesh(group, buckets.historicWalls, historicMat, 'sector-historic');
  addSlotMesh(group, buckets.tileRoof, tileRoofMat, 'building-tile-roofs');
  addSlotMesh(group, buckets.trim, trimMat, 'building-trims');
  addSlotMesh(group, buckets.roof, roofMat, 'building-roofs');
  addSlotMesh(group, buckets.emissive, emissiveMat, 'building-emissives', false);

  return group;
}
