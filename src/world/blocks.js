import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { scaleUV } from '../lib/geometry.js';
import { roundedRectShape } from '../lib/shapes.js';
import { TILE } from '../textures.js';

// Quarteirões com raio de concordância nos cantos: a calçada curva no
// cruzamento, como nas esquinas reais, e o lote interno também arredonda.
// Cada quadra informa o próprio recuo, então vielas e becos ficam com
// calçada estreita e as avenidas com calçada larga.
export function createBlocks(layout, textures) {
  const group = new THREE.Group();
  group.name = 'blocks';

  const curbMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.curb,
    roughness: 0.92,
  });
  const pavingMaterial = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.88,
  });
  const lotMaterial = new THREE.MeshStandardMaterial({
    map: textures.lot,
    roughness: 0.95,
  });

  const curbEdge = 0.12;
  const curveSegments = 10;

  for (const block of layout.blocks) {
    const width = block.maxX - block.minX;
    const depth = block.maxZ - block.minZ;
    const radius = block.radius ?? 0;

    // Laje: a lateral exposta é a guia da calçada.
    const slabGeometry = new THREE.ExtrudeGeometry(
      roundedRectShape(width, depth, radius),
      { depth: layout.curbHeight, bevelEnabled: false, curveSegments },
    );
    slabGeometry.rotateX(-Math.PI / 2);
    slabGeometry.translate(block.centerX, 0, block.centerZ);

    const slab = new THREE.Mesh(slabGeometry, curbMaterial);
    slab.castShadow = true;
    slab.receiveShadow = true;
    slab.name = `block-slab-${block.id}`;
    group.add(slab);

    // Pavimento da calçada, recuado para deixar a guia visível.
    const pavingGeometry = new THREE.ShapeGeometry(
      roundedRectShape(
        width - curbEdge * 2,
        depth - curbEdge * 2,
        Math.max(0.8, radius - curbEdge),
      ),
      curveSegments,
    );
    pavingGeometry.rotateX(-Math.PI / 2);
    pavingGeometry.translate(block.centerX, layout.curbHeight + 0.004, block.centerZ);
    scaleUV(pavingGeometry, 1 / TILE.sidewalk, 1 / TILE.sidewalk);

    const paving = new THREE.Mesh(pavingGeometry, pavingMaterial);
    paving.receiveShadow = true;
    paving.name = `paving-${block.id}`;
    group.add(paving);

    // Lote interno: área livre para os edifícios.
    const lotWidth = block.lot.maxX - block.lot.minX;
    const lotDepth = block.lot.maxZ - block.lot.minZ;
    const lotGeometry = new THREE.ShapeGeometry(
      roundedRectShape(lotWidth, lotDepth, Math.max(1, radius - block.sidewalk)),
      curveSegments,
    );
    lotGeometry.rotateX(-Math.PI / 2);
    lotGeometry.translate(
      (block.lot.minX + block.lot.maxX) / 2,
      layout.curbHeight + 0.01,
      (block.lot.minZ + block.lot.maxZ) / 2,
    );
    scaleUV(lotGeometry, 1 / TILE.lot, 1 / TILE.lot);

    const lot = new THREE.Mesh(lotGeometry, lotMaterial);
    lot.receiveShadow = true;
    lot.name = `lot-${block.id}`;
    group.add(lot);
  }

  return group;
}
