import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { mergeToMesh } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { buildCommerceBlock } from './sectors/commerce.js';
import { buildPlazaBlock } from './sectors/plazas.js';
import { buildResidentialBlock } from './sectors/residential.js';
import { buildSkyscrapersBlock } from './sectors/skyscrapers.js';
import { buildMallBlock } from './sectors/mall.js';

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
      default:
        buildResidentialBlock(block, base, random, buckets, buildingRects);
        break;
    }
  }

  // Expõe retângulos ocupados para que árvores/postes não invadam edifícios.
  layout.buildingRects = buildingRects;

  const techMat = new THREE.MeshStandardMaterial({
    map: textures.techFacade,
    emissive: '#ffffff',
    emissiveMap: textures.techEmissive,
    emissiveIntensity: 0.2,
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.35,
  });
  const commercialMat = new THREE.MeshStandardMaterial({
    map: textures.commercialFacade,
    emissive: '#ffffff',
    emissiveMap: textures.commercialEmissive,
    emissiveIntensity: 0.2,
    vertexColors: true,
    roughness: 0.45,
    metalness: 0.22,
  });
  const residentialMat = new THREE.MeshStandardMaterial({
    map: textures.residentialFacade,
    emissive: '#ffffff',
    emissiveMap: textures.residentialEmissive,
    emissiveIntensity: 0.2,
    vertexColors: true,
    roughness: 0.65,
    metalness: 0.08,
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
    lighting.registerEmissive(emissiveMat, 'neon');
  }

  addSlotMesh(group, buckets.techWalls, techMat, 'sector-skyscrapers');
  addSlotMesh(group, buckets.commercialWalls, commercialMat, 'sector-commerce');
  addSlotMesh(group, buckets.residentialWalls, residentialMat, 'sector-residential');
  addSlotMesh(group, buckets.trim, trimMat, 'building-trims');
  addSlotMesh(group, buckets.roof, roofMat, 'building-roofs');
  addSlotMesh(group, buckets.emissive, emissiveMat, 'building-emissives', false);

  return group;
}
