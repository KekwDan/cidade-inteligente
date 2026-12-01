import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { mergeToMesh, scaleUV } from '../lib/geometry.js';
import { roundedRectShape } from '../lib/shapes.js';
import { TILE } from '../textures.js';

// Quarteirões agrupados em malhas mescladas por camada (3 draw calls no total!)
// mantendo cantos arredondados e altura uniforme sem Z-fighting.
export function createBlocks(layout, textures) {
  const group = new THREE.Group();
  group.name = 'blocks';

  const curbEdge = 0.14;
  const curveSegments = 8;

  const slabs = [];
  const pavings = [];
  const lots = [];

  for (const block of layout.blocks) {
    const width = block.maxX - block.minX;
    const depth = block.maxZ - block.minZ;
    const radius = block.radius ?? 0;

    // Laje / meio-fio
    const slabGeometry = new THREE.ExtrudeGeometry(
      roundedRectShape(width, depth, radius),
      { depth: layout.curbHeight, bevelEnabled: false, curveSegments },
    );
    slabGeometry.rotateX(-Math.PI / 2);
    slabGeometry.translate(block.centerX, 0, block.centerZ);
    slabs.push(slabGeometry);

    // Calçada externa
    const pavingGeometry = new THREE.ShapeGeometry(
      roundedRectShape(
        width - curbEdge * 2,
        depth - curbEdge * 2,
        Math.max(0.8, radius - curbEdge),
      ),
      curveSegments,
    );
    pavingGeometry.rotateX(-Math.PI / 2);
    pavingGeometry.translate(block.centerX, layout.curbHeight + 0.008, block.centerZ);
    scaleUV(pavingGeometry, 1 / TILE.sidewalk, 1 / TILE.sidewalk);
    pavings.push(pavingGeometry);

    // Lote interno (base dos edifícios ou praças)
    const lotWidth = block.lot.maxX - block.lot.minX;
    const lotDepth = block.lot.maxZ - block.lot.minZ;
    const lotGeometry = new THREE.ShapeGeometry(
      roundedRectShape(lotWidth, lotDepth, Math.max(1, radius - block.sidewalk)),
      curveSegments,
    );
    lotGeometry.rotateX(-Math.PI / 2);
    lotGeometry.translate(
      (block.lot.minX + block.lot.maxX) / 2,
      layout.curbHeight + 0.016,
      (block.lot.minZ + block.lot.maxZ) / 2,
    );
    scaleUV(lotGeometry, 1 / TILE.lot, 1 / TILE.lot);
    lots.push(lotGeometry);
  }

  const slabMesh = mergeToMesh(
    slabs,
    new THREE.MeshStandardMaterial({
      color: PALETTE.curb,
      roughness: 0.78,
      metalness: 0.2,
    }),
    'block-curbs',
  );
  slabMesh.castShadow = true;
  slabMesh.receiveShadow = true;

  const pavingMesh = mergeToMesh(
    pavings,
    new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      roughness: 0.84,
      metalness: 0.05,
    }),
    'block-sidewalks',
  );
  pavingMesh.receiveShadow = true;

  const lotMesh = mergeToMesh(
    lots,
    new THREE.MeshStandardMaterial({
      map: textures.lot,
      roughness: 0.88,
      metalness: 0.08,
    }),
    'block-lots',
  );
  lotMesh.receiveShadow = true;

  group.add(slabMesh, pavingMesh, lotMesh);
  return group;
}
