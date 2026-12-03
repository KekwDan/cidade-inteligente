import * as THREE from 'three';
import { PALETTE } from '../../config.js';
import { boxAt, paintGeometry } from '../../lib/geometry.js';

// Orla sul: calçadão contínuo, quiosques, pérgulas e mobiliário de praia, sem
// torres na frente do mar. A quadra também abriga o vertiporto de 5 vagas, por
// isso o mobiliário se organiza nas faixas laterais e a plataforma fica com
// folga limpa em volta.
export function buildWaterfrontBlock(block, base, random, buckets, buildingRects) {
  const lot = block.lot;
  const w = lot.maxX - lot.minX;
  const d = lot.maxZ - lot.minZ;
  if (w < 12 || d < 9) return;

  const cx = (lot.minX + lot.maxX) / 2;
  const cz = (lot.minZ + lot.maxZ) / 2;
  const pad = block.vertiportPad ?? null;

  // Deck do calçadão, recuado da rua para deixar a faixa de caminhada livre.
  buckets.trim.push(paintGeometry(boxAt(w, 0.16, d - 3, cx, base + 0.07, cz + 1.6), '#ddd5c4'));

  // Quiosques alinhados à rua (norte), preservando o visual da praia.
  const kioskW = Math.min(6.4, Math.max(4.6, w * 0.14));
  const spots = [-0.32, 0.02, 0.34];
  spots.forEach((offset, i) => {
    const kx = cx + offset * w;
    const kz = lot.minZ + 4.4;
    const tone = i % 2 === 0 ? '#e8ddc6' : '#dfd2b8';

    buckets.residentialWalls.push(paintGeometry(boxAt(kioskW, 3.1, 4.6, kx, base + 1.55, kz), tone));
    buckets.roof.push(paintGeometry(boxAt(kioskW + 1.4, 0.24, 5.8, kx, base + 3.2, kz), '#8f6a45'));
    buckets.emissive.push(
      paintGeometry(boxAt(kioskW * 0.78, 0.2, 0.14, kx, base + 2.55, kz + 2.4), '#ffe4b3'),
    );
    buildingRects.push({
      minX: kx - kioskW / 2 - 0.6,
      maxX: kx + kioskW / 2 + 0.6,
      minZ: kz - 2.4,
      maxZ: kz + 2.4,
    });
  });

  // Pérgula sombreada e espreguiçadeiras: com vertiporto na quadra, elas vão
  // para a faixa lateral oeste, fora do tabuleiro de pouso.
  const pergX = pad
    ? Math.max(lot.minX + 4.6, pad.minX - 6.6)
    : cx - w * 0.12;
  const pergZ = pad ? Math.min(cz + 3.4, pad.maxZ - 0.4) : cz + 3.4;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      buckets.trim.push(
        paintGeometry(boxAt(0.26, 2.9, 0.26, pergX + sx * 3.2, base + 1.45, pergZ + sz * 1.8), '#556272'),
      );
    }
  }
  buckets.roof.push(paintGeometry(boxAt(7.4, 0.18, 4.2, pergX, base + 2.95, pergZ), '#a9825a'));

  for (let i = 0; i < 3; i += 1) {
    buckets.trim.push(
      paintGeometry(boxAt(2.1, 0.12, 0.58, pergX - 5.2 + i * 5, base + 0.5, pergZ - 2.4), '#e6dcc4'),
    );
    buckets.trim.push(
      paintGeometry(boxAt(2.1, 0.44, 0.12, pergX - 5.2 + i * 5, base + 0.26, pergZ - 2.7), '#c9bfa6'),
    );
  }

  // Bancos voltados para o mar, no eixo da plataforma.
  const benchZ = pad ? pad.minZ - 2.6 : cz + 2.4;
  const benchSpots = pad ? [cx - 8.4, cx, cx + 8.4] : [cx - 7.2, cx + 7.2];
  for (const bx of benchSpots) {
    if (bx < lot.minX + 2.6 || bx > lot.maxX - 2.6) continue;
    buckets.trim.push(paintGeometry(boxAt(2.4, 0.12, 0.62, bx, base + 0.5, benchZ), '#d9cbb0'));
    buckets.trim.push(paintGeometry(boxAt(2.4, 0.48, 0.12, bx, base + 0.74, benchZ - 0.27), '#c6b795'));
    for (const sx of [-1, 1]) {
      buckets.trim.push(paintGeometry(boxAt(0.14, 0.5, 0.56, bx + sx * 0.95, base + 0.25, benchZ), '#7c8794'));
    }
  }

  // Canteiro lateral com grama, arbustos e palmeira: vegetação concentrada na
  // faixa leste, longe do pouso.
  if (pad) {
    const px = Math.min(lot.maxX - 3.2, pad.maxX + 4.4);
    const pz = pad.minZ + 3.2;
    buckets.trim.push(paintGeometry(boxAt(3.4, 0.52, 5.6, px, base + 0.26, pz), '#8d8578'));
    buckets.foliage.push(paintGeometry(boxAt(2.9, 0.16, 5.1, px, base + 0.56, pz), '#4c7f4a'));
    for (let i = 0; i < 3; i += 1) {
      buckets.foliage.push(
        paintGeometry(
          new THREE.SphereGeometry(0.62, 7, 5).translate(px + (i - 1) * 0.95, base + 0.95, pz - 1.5),
          '#3f7048',
        ),
      );
    }
    buckets.foliage.push(
      paintGeometry(new THREE.CylinderGeometry(0.16, 0.24, 4.4, 6).translate(px, base + 2.5, pz + 1.3), '#8a6a4a'),
    );
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const frond = new THREE.ConeGeometry(0.42, 2.6, 4)
        .rotateZ(Math.PI / 2.6)
        .rotateY(angle)
        .translate(px + Math.cos(angle) * 1.05, base + 4.5, pz + 1.3 + Math.sin(angle) * 1.05);
      buckets.foliage.push(paintGeometry(frond, '#3d7a4c'));
    }

    // Balizas de deck junto à areia, fechando a iluminação da faixa.
    for (const lx of [pad.minX - 4, pad.maxX + 4]) {
      buckets.trim.push(paintGeometry(boxAt(0.16, 1.05, 0.16, lx, base + 0.52, lot.maxZ - 2.8), '#46525f'));
      buckets.emissive.push(
        paintGeometry(new THREE.SphereGeometry(0.19, 7, 5).translate(lx, base + 1.12, lot.maxZ - 2.8), '#ffd9a0'),
      );
    }
  }

  // Bicicletário e lixeiras junto ao acesso.
  const rackX = cx + w * 0.42;
  for (let i = 0; i < 4; i += 1) {
    buckets.trim.push(
      paintGeometry(boxAt(0.08, 0.75, 1.5, rackX + i * 0.9, base + 0.38, cz - 1.2), '#9aa7b5'),
    );
  }
  buckets.trim.push(paintGeometry(boxAt(2.6, 0.9, 0.9, cx - w * 0.44, base + 0.45, cz - 2.6), '#4a5a68'));

  // Faixa de areia na frente do calçadão, já na transição para a praia.
  buckets.roof.push(paintGeometry(boxAt(w, 0.06, 2.2, cx, base + 0.04, lot.maxZ - 1.2), PALETTE.dry ?? '#e6dcc4'));
}
