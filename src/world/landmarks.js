import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, mergeToMesh, paintGeometry, createInstancedMesh } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Pontos icônicos de Recife: Porto Digital, Marco Zero com a Rosa dos Ventos,
// o canal do porto com a ponte estaiada e o bairro histórico da margem leste.

function signTexture(text, background = '#0d1b24', color = '#ffffff') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = color;
  ctx.font = 'bold 116px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 102);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function palmGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.22, 0.4, 7.4, 7);
  trunk.translate(0, 3.7, 0);
  parts.push(paintGeometry(trunk, '#8d7358'));

  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    const frond = new THREE.ConeGeometry(0.52, 3.6, 4);
    frond.rotateZ(Math.PI / 2.15);
    frond.rotateY(angle);
    frond.translate(Math.cos(angle) * 1.55, 7.5 + Math.sin(i) * 0.16, Math.sin(angle) * 1.55);
    parts.push(paintGeometry(frond, i % 2 === 0 ? '#2f8f57' : '#3aa567'));
  }
  const crown = new THREE.SphereGeometry(0.55, 7, 5);
  crown.translate(0, 7.45, 0);
  parts.push(paintGeometry(crown, '#356b4a'));

  return mergeToMesh(parts, null).geometry;
}

function buildPortoDigital(lot, base, group, materials, lighting) {
  const cx = (lot.minX + lot.maxX) / 2;
  const cz = (lot.minZ + lot.maxZ) / 2;

  const concrete = [];
  const glass = [];
  const white = [];
  const orange = [];
  const glow = [];

  const add = (bucket, geometry, color) => bucket.push(paintGeometry(geometry, color));

  // 1. Pódio brutalista de concreto claro com escadaria monumental
  add(concrete, boxAt(40, 9, 26, cx, base + 4.5, cz + 4), '#e9e4d6');
  add(concrete, boxAt(44, 0.9, 30, cx, base + 9.1, cz + 4), '#ded7c6');
  add(concrete, boxAt(20, 1.1, 5, cx, base + 0.6, cz + 19), '#d9d2c1');

  // 2. Corpo principal em concreto com brises verticais
  add(concrete, boxAt(29, 28, 21, cx, base + 23, cz), '#e4dfd1');
  for (let i = 0; i < 9; i += 1) {
    const fx = cx - 13 + i * 3.2;
    add(concrete, boxAt(0.7, 27, 1.2, fx, base + 23, cz + 11), '#f1ece0');
    add(concrete, boxAt(0.7, 27, 1.2, fx, base + 23, cz - 11), '#f1ece0');
  }

  // 3. Fachada angular de vidro espelhado escuro (marca do edifício)
  add(glass, boxAt(17, 24, 17, cx + 2, base + 38, cz - 1), '#5d7f8f');
  const wedge = boxAt(13, 22, 13, cx - 9, base + 40, cz + 3);
  const wedgeMesh = new THREE.Matrix4().makeRotationY(0.34);
  wedge.applyMatrix4(wedgeMesh);
  add(glass, wedge, '#6f95a6');

  // 4. Coroa e mastro de telecomunicações
  add(concrete, boxAt(19, 1.4, 15, cx + 1, base + 50.4, cz - 1), '#f1ece0');
  add(white, new THREE.CylinderGeometry(0.14, 0.34, 9, 6).translate(cx + 1, base + 55.6, cz - 1), '#e8ecef');
  add(glow, new THREE.SphereGeometry(0.42, 8, 6).translate(cx + 1, base + 60.3, cz - 1), PALETTE.cyan);

  // 5. Letreiro luminoso "PORTO DIGITAL" no topo
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 4.9),
    new THREE.MeshStandardMaterial({
      map: signTexture('PORTO DIGITAL', '#0e2530', '#eafcff'),
      emissiveMap: signTexture('PORTO DIGITAL', '#0e2530', '#bfefff'),
      emissive: '#ffffff',
      emissiveIntensity: 1.3,
      roughness: 0.4,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
  );
  panel.position.set(cx + 1, base + 45.6, cz + 11.2);
  panel.name = 'porto-digital-sign';
  if (lighting) lighting.registerEmissive(panel.material, 'neon');
  group.add(panel);

  // 6. Praça de convivência + anexos de escala compatível (polo integrado)
  add(concrete, boxAt(46, 0.16, 12, cx, base + 0.08, cz + 17), '#ded4bd');
  add(concrete, boxAt(30, 0.2, 5, cx, base + 0.12, cz + 22), '#e9e0cb');

  // Anexo oeste (incubadora) e anexo leste (auditório/escritórios)
  add(concrete, boxAt(12, 16, 26, lot.minX + 8, base + 8, cz + 3), '#e2dbcb');
  add(glass, boxAt(12.4, 7.5, 18, lot.minX + 8, base + 10.5, cz + 3), '#6f95a6');
  add(glass, boxAt(9, 13, 5, lot.maxX - 6, base + 6.5, cz - 4), '#7aa0af');
  add(white, boxAt(9.6, 0.7, 5.6, lot.maxX - 6, base + 13.4, cz - 4), '#f1ece0');

  // Pérgula sombreada, bancos e ciclovia de acesso
  for (const sx of [-1, 1]) {
    add(white, boxAt(0.3, 3.2, 0.3, cx + sx * 6, base + 1.6, cz + 19), '#f4f1e8');
  }
  add(white, boxAt(13.4, 0.22, 4.4, cx, base + 3.3, cz + 19), '#f7f3e8');
  for (let i = 0; i < 4; i += 1) {
    add(white, boxAt(2.4, 0.12, 0.6, cx - 7.5 + i * 5, base + 0.55, cz + 15.2), '#e6dcc4');
    add(white, boxAt(2.4, 0.5, 0.12, cx - 7.5 + i * 5, base + 0.3, cz + 14.9), '#c9bfa6');
  }
  add(orange, boxAt(46, 0.08, 2.2, cx, base + 0.12, cz + 24), '#a8402f');

  // 7. Guarda-corpo laranja e branco apenas na frente do cais, com abertura central
  for (const segment of [{ from: cx - 23, to: cx - 4 }, { from: cx + 4, to: cx + 23 }]) {
    for (let x = segment.from; x <= segment.to; x += 3) {
      const isOrange = Math.round((x - segment.from) / 3) % 2 === 0;
      add(isOrange ? orange : white, boxAt(0.2, 1.1, 0.2, x, base + 0.55, lot.maxZ - 1.2), isOrange ? '#e8792f' : '#f4f1e8');
    }
    add(orange, boxAt(segment.to - segment.from, 0.14, 0.18, (segment.from + segment.to) / 2, base + 1.15, lot.maxZ - 1.2), '#e8792f');
  }

  group.add(
    mergeToMesh(concrete, materials.concrete, 'porto-digital-concrete'),
    mergeToMesh(glass, materials.glass, 'porto-digital-glass'),
    mergeToMesh(white, materials.white, 'porto-digital-white'),
    mergeToMesh(orange, materials.orange, 'porto-digital-rails'),
    mergeToMesh(glow, materials.glow, 'porto-digital-beacon'),
  );

  return { x: cx, z: cz, height: 60 };
}

function buildMarcoZero(lot, base, random, group, materials, textures, lighting) {
  const cx = (lot.minX + lot.maxX) / 2;
  const cz = (lot.minZ + lot.maxZ) / 2;

  const floorParts = [];
  const walls = [];
  const roofs = [];
  const trims = [];
  const glow = [];
  const add = (bucket, geometry, color) => bucket.push(paintGeometry(geometry, color));

  // 1. Piso da praça em pedra clara
  const plaza = new THREE.PlaneGeometry(lot.maxX - lot.minX, lot.maxZ - lot.minZ);
  plaza.rotateX(-Math.PI / 2);
  plaza.translate(cx, base + 0.02, cz);
  add(floorParts, plaza, '#ddcfb4');

  // 2. Rosa dos Ventos de Cícero Dias
  const ring = new THREE.CylinderGeometry(21.4, 21.6, 0.22, 56);
  ring.translate(cx - 4, base + 0.12, cz - 10);
  add(trims, ring, '#c9b99c');

  const rosa = new THREE.CircleGeometry(20.4, 72);
  rosa.rotateX(-Math.PI / 2);
  rosa.translate(cx - 4, base + 0.26, cz - 10);
  const rosaMesh = new THREE.Mesh(
    rosa,
    new THREE.MeshStandardMaterial({ map: textures.rosa, roughness: 0.86, metalness: 0.04 }),
  );
  rosaMesh.name = 'marco-zero-rosa';
  rosaMesh.receiveShadow = true;
  group.add(rosaMesh);

  // 3. Casarios históricos amarelos e rosados com cúpulas ao norte da praça
  const northZ = lot.minZ + 15;
  const tones = ['#e8b63c', '#e79a8f', '#f4efe6', '#d9694f'];
  for (let i = 0; i < 3; i += 1) {
    const width = 22 + random() * 6;
    const px = lot.minX + 16 + i * 28;
    const height = 15 + random() * 6;
    const tone = tones[i % tones.length];
    add(walls, boxAt(width, height, 20, px, base + height / 2, northZ), tone);
    add(trims, boxAt(width + 1, 0.9, 21, px, base + height + 0.2, northZ), '#f7f1e2');
    add(roofs, boxAt(width + 1.4, 1.6, 21.4, px, base + height + 1.2, northZ), '#b9532f');
    // Arcada no térreo
    for (let c = 0; c < 5; c += 1) {
      const ox = px - width / 2 + 3 + c * ((width - 6) / 4);
      add(trims, boxAt(0.6, 4.4, 0.8, ox, base + 2.2, northZ + 10), '#f7f1e2');
    }
    add(trims, boxAt(width, 0.7, 1.1, px, base + 4.8, northZ + 10), '#f7f1e2');

    // Cúpula nos edifícios de canto
    if (i !== 1) {
      const drum = new THREE.CylinderGeometry(3.4, 3.2, 3.2, 12);
      drum.translate(px + (i === 0 ? -3 : 3), base + height + 2.4, northZ);
      add(trims, drum, '#f7f1e2');
      const dome = new THREE.SphereGeometry(3.5, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2);
      dome.translate(px + (i === 0 ? -3 : 3), base + height + 4, northZ);
      add(roofs, dome, '#c9613c');
    }
  }

  // 4. Armazéns portuários com telhado laranja na borda oeste
  for (let i = 0; i < 2; i += 1) {
    const wz = lot.minZ + 26 + i * 34;
    add(walls, boxAt(16, 9.5, 30, lot.minX + 9, base + 4.75, wz), '#d8d2c4');
    add(roofs, boxAt(17.4, 1.9, 31.4, lot.minX + 9, base + 10.4, wz), '#c9613c');
    add(roofs, boxAt(9, 1.1, 26, lot.minX + 9, base + 11.7, wz), '#b9532f');
    add(trims, boxAt(0.4, 6.4, 12, lot.minX + 17.2, base + 3.2, wz), '#3c4148');
  }

  // 5. Coreto de ferro no centro da praça
  const coretoX = cx + 18;
  const coretoZ = cz + 12;
  const deck = new THREE.CylinderGeometry(4.6, 4.9, 0.7, 10);
  deck.translate(coretoX, base + 0.35, coretoZ);
  add(trims, deck, '#e8ddc6');
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const px = coretoX + Math.cos(angle) * 4.2;
    const pz = coretoZ + Math.sin(angle) * 4.2;
    add(trims, boxAt(0.24, 3.4, 0.24, px, base + 2.4, pz), '#33424a');
  }
  const coretoRoof = new THREE.ConeGeometry(5.9, 2.5, 10);
  coretoRoof.translate(coretoX, base + 5.4, coretoZ);
  add(roofs, coretoRoof, '#c9613c');
  add(glow, new THREE.SphereGeometry(0.26, 8, 6).translate(coretoX, base + 4.6, coretoZ), PALETTE.amber);

  // 6. Mastro e letreiro do Marco Zero
  add(trims, new THREE.CylinderGeometry(0.12, 0.16, 12, 6).translate(lot.maxX - 12, base + 6, lot.maxZ - 14), '#f2ece0');

  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture('MARCO ZERO', '#123a44', '#ffe9be'),
    emissiveMap: signTexture('MARCO ZERO', '#123a44', '#ffe9be'),
    emissive: '#ffffff',
    emissiveIntensity: 1.1,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  if (lighting) lighting.registerEmissive(signMat, 'neon');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.4), signMat);
  sign.position.set(cx - 4, base + 2.4, lot.maxZ - 3.4);
  sign.name = 'marco-zero-sign';
  group.add(sign);

  group.add(
    mergeToMesh(floorParts, materials.paving, 'marco-zero-floor'),
    mergeToMesh(walls, materials.historic, 'marco-zero-buildings'),
    mergeToMesh(roofs, materials.tile, 'marco-zero-roofs'),
    mergeToMesh(trims, materials.white, 'marco-zero-trims'),
    mergeToMesh(glow, materials.glow, 'marco-zero-glow'),
  );

  return { x: cx - 4, z: cz - 10 };
}

function buildCanalAndBridge(layout, base, group, materials, random) {
  const canal = layout.landmarks.canal;
  const bridge = layout.landmarks.bridge;
  const span = canal.maxZ - canal.minZ;
  const cz = (canal.minZ + canal.maxZ) / 2;

  const stone = [];
  const white = [];
  const orange = [];
  const glow = [];
  const add = (bucket, geometry, color) => bucket.push(paintGeometry(geometry, color));

  // 1. Água do canal (superfície de maré)
  const water = new THREE.PlaneGeometry(canal.maxX - canal.minX, span);
  water.rotateX(-Math.PI / 2);
  water.translate((canal.minX + canal.maxX) / 2, canal.waterY, cz);
  const waterMesh = new THREE.Mesh(
    water,
    new THREE.MeshStandardMaterial({
      color: '#1d8aa6',
      roughness: 0.08,
      metalness: 0.72,
      transparent: true,
      opacity: 0.94,
    }),
  );
  waterMesh.name = 'canal-water';
  group.add(waterMesh);

  // 2. Cais de pedra dos dois lados + faixa de granito
  for (const x of [canal.minX, canal.maxX]) {
    add(stone, boxAt(3.2, 1.3, span, x, base + 0.55, cz), '#c9bda4');
    add(stone, boxAt(3.6, 0.28, span, x, base + 1.24, cz), '#e6dbc4');
  }
  add(stone, boxAt(canal.maxX - canal.minX, 0.5, 3.2, (canal.minX + canal.maxX) / 2, base + 0.6, canal.minZ), '#c9bda4');
  add(stone, boxAt(canal.maxX - canal.minX, 0.5, 3.2, (canal.minX + canal.maxX) / 2, base + 0.6, canal.maxZ), '#c9bda4');

  // 3. Tabuleiro da ponte, vigas e guarda-corpos
  const deckY = bridge.deckY;
  const deckLength = bridge.toX - bridge.fromX;
  const deckWidth = 13;
  add(white, boxAt(deckLength, 0.85, deckWidth, (bridge.fromX + bridge.toX) / 2, deckY, bridge.z), '#f4f1e8');
  add(white, boxAt(deckLength, 0.5, deckWidth + 1.4, (bridge.fromX + bridge.toX) / 2, deckY - 0.55, bridge.z), '#e4dfd2');

  for (const side of [-1, 1]) {
    const railZ = bridge.z + side * (deckWidth / 2 - 0.15);
    for (let x = bridge.fromX; x <= bridge.toX; x += 2.4) {
      add(white, boxAt(0.14, 1.15, 0.14, x, deckY + 0.95, railZ), '#f7f4ec');
    }
    add(white, boxAt(deckLength, 0.16, 0.2, (bridge.fromX + bridge.toX) / 2, deckY + 1.5, railZ), '#f7f4ec');
    add(glow, boxAt(deckLength - 2, 0.1, 0.12, (bridge.fromX + bridge.toX) / 2, deckY + 0.55, railZ), PALETTE.cyan);
  }

  // 4. Rampas de acesso inclinadas nas duas cabeceiras
  for (const dir of [-1, 1]) {
    const rampLength = 22;
    const angle = 0.26;
    const startX = dir < 0 ? bridge.fromX : bridge.toX;
    const ramp = new THREE.BoxGeometry(rampLength, 0.6, deckWidth);
    ramp.rotateZ(dir < 0 ? angle : -angle);
    ramp.translate(
      startX + dir * (rampLength / 2) * Math.cos(angle),
      deckY / 2 - 0.1,
      bridge.z,
    );
    add(white, ramp, '#efeade');
  }

  // 5. Torre central em "A" com cabos tensionados
  const towerX = bridge.towerX;
  const towerTop = deckY + 32;
  for (const side of [-1, 1]) {
    const legZ = bridge.z + side * 5.2;
    const leg = new THREE.BoxGeometry(1.7, 34, 1.7);
    leg.rotateX(side * 0.13);
    leg.translate(towerX, deckY + 17, legZ);
    add(white, leg, '#f7f4ec');
  }
  add(white, boxAt(3.4, 2.2, 12, towerX, deckY + 30.5, bridge.z), '#f7f4ec');
  add(white, boxAt(2.2, 1.4, 10, towerX, deckY + 7.5, bridge.z), '#f7f4ec');
  add(glow, boxAt(1.2, 0.5, 1.2, towerX, towerTop + 1.2, bridge.z), PALETTE.cyan);

  // Cabos de aço em leque
  const cablePoints = [
    { x: bridge.fromX + 8, t: 26 },
    { x: bridge.fromX + 18, t: 23 },
    { x: bridge.fromX + 28, t: 19 },
    { x: bridge.toX - 8, t: 26 },
    { x: bridge.toX - 18, t: 23 },
    { x: bridge.toX - 28, t: 19 },
  ];
  for (const cable of cablePoints) {
    for (const side of [-1, 1]) {
      const dx = cable.x - towerX;
      const dy = deckY + 0.9 - (deckY + cable.t);
      const length = Math.hypot(dx, dy);
      const geometry = new THREE.BoxGeometry(0.09, length, 0.09);
      const mesh = new THREE.Matrix4().makeRotationZ(Math.atan2(dx, -dy));
      geometry.applyMatrix4(mesh);
      geometry.translate((towerX + cable.x) / 2, (deckY + cable.t + deckY + 0.9) / 2, bridge.z + side * 5.1);
      add(white, geometry, '#dfe4e8');
    }
  }

  // 6. Pilares do vão central
  for (const side of [-1, 1]) {
    add(stone, boxAt(3.2, deckY - base, 3.2, towerX + side * 26, base + (deckY - base) / 2, bridge.z), '#cfc7b4');
  }

  // 7. Tráfego próprio da ponte
  const carBody = mergeToMesh(
    [boxAt(1.7, 0.6, 3.8, 0, 0.4, 0), boxAt(1.4, 0.45, 2, 0, 0.85, -0.15)],
    null,
  ).geometry;
  const carCount = 10;
  const palette = ['#e4ecf4', '#f2c14e', '#d9694f', '#2fb3b0', '#3e5266', '#f4efe6', '#5fb6dd'];
  const cars = [];
  for (let i = 0; i < carCount; i += 1) {
    cars.push({
      offset: i / carCount + random() * 0.03,
      dir: i % 2 === 0 ? 1 : -1,
      lane: i % 2 === 0 ? 3.1 : -3.1,
      speed: 0.035 + random() * 0.02,
      color: palette[i % palette.length],
    });
  }
  const carMesh = createInstancedMesh(
    carBody,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.30, metalness: 0.62 }),
    cars.map(() => new THREE.Matrix4()),
    cars.map((car) => car.color),
    'bridge-vehicles',
  );
  carMesh.castShadow = true;
  group.add(carMesh);

  group.add(
    mergeToMesh(stone, materials.stone, 'canal-quays'),
    mergeToMesh(white, materials.white, 'bridge-structure'),
    mergeToMesh(glow, materials.glow, 'bridge-lights'),
  );

  const dummy = new THREE.Object3D();
  let elapsed = 0;

  function update(delta) {
    elapsed += delta;
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const t = ((car.offset + elapsed * car.speed * car.dir) % 1 + 1) % 1;
      const x = car.dir > 0
        ? bridge.fromX + t * deckLength
        : bridge.toX - t * deckLength;
      dummy.position.set(x, deckY + 0.42, bridge.z + car.lane);
      dummy.rotation.set(0, car.dir > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carMesh.setMatrixAt(i, dummy.matrix);
    }
    carMesh.instanceMatrix.needsUpdate = true;
  }

  return { update, water: waterMesh };
}

function buildEastBank(layout, base, random, group, materials) {
  const bank = layout.landmarks.eastBank;
  const cx = (bank.minX + bank.maxX) / 2;
  const cz = (bank.minZ + bank.maxZ) / 2;

  const paving = [];
  const walls = [];
  const trims = [];
  const roofs = [];
  const add = (bucket, geometry, color) => bucket.push(paintGeometry(geometry, color));

  // Praça da margem leste
  add(paving, boxAt(bank.maxX - bank.minX, 0.2, bank.maxZ - bank.minZ, cx, base + 0.1, cz), '#ddcfb4');

  // Casarios coloridos de frente para o canal
  const tones = ['#2fb3b0', '#e8b63c', '#e79a8f', '#9fd9c8', '#f4efe6'];
  for (let i = 0; i < 5; i += 1) {
    const height = 11 + random() * 7;
    const width = 13 + random() * 4;
    const px = bank.minX + 16 + i * 15;
    const pz = bank.minZ + 18 + (i % 2) * 10;
    add(walls, boxAt(width, height, 15, px, base + height / 2, pz), tones[i % tones.length]);
    add(trims, boxAt(width + 0.8, 0.8, 15.8, px, base + height + 0.2, pz), '#f7f1e2');
    add(roofs, boxAt(width + 1.2, 1.4, 16.2, px, base + height + 1.1, pz), '#b9532f');
    add(trims, boxAt(0.5, 3.6, 0.5, px - width / 2 + 2, base + 1.8, pz + 7.6), '#f7f1e2');
    add(trims, boxAt(0.5, 3.6, 0.5, px + width / 2 - 2, base + 1.8, pz + 7.6), '#f7f1e2');
  }

  // Guarda-corpo branco do cais da margem leste
  for (let z = bank.minZ + 6; z <= bank.maxZ - 6; z += 3.2) {
    add(trims, boxAt(0.16, 1.2, 0.16, bank.minX + 2, base + 0.95, z), '#f7f1e2');
  }
  add(trims, boxAt(0.2, 0.16, bank.maxZ - bank.minZ - 12, bank.minX + 2, base + 1.55, cz), '#f7f1e2');

  group.add(
    mergeToMesh(paving, materials.paving, 'east-bank-paving'),
    mergeToMesh(walls, materials.historic, 'east-bank-buildings'),
    mergeToMesh(trims, materials.white, 'east-bank-trims'),
    mergeToMesh(roofs, materials.tile, 'east-bank-roofs'),
  );

  return { palms: { x: bank.minX + 7, z0: bank.minZ + 10, z1: bank.maxZ - 10, count: 9 } };
}

function createPalms(spots, base, group) {
  const matrices = [];
  const dummy = new THREE.Object3D();
  for (const spot of spots) {
    for (let i = 0; i < spot.count; i += 1) {
      const t = spot.count === 1 ? 0.5 : i / (spot.count - 1);
      dummy.position.set(spot.x, base, spot.z0 + t * (spot.z1 - spot.z0));
      dummy.rotation.set(0, (i * 1.7) % 6.28, 0);
      const scale = 0.95 + ((i * 37) % 13) * 0.02;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
    }
  }
  if (matrices.length === 0) return null;
  const mesh = createInstancedMesh(
    palmGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    matrices,
    null,
    'landmark-palms',
  );
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

export function createLandmarks(layout, textures, lighting) {
  const random = mulberry32(layout.config.seed + 909);
  const group = new THREE.Group();
  group.name = 'recife-landmarks';

  const base = layout.curbHeight + 0.02;
  const materials = {
    concrete: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 }),
    glass: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.1,
      metalness: 0.85,
    }),
    white: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.18 }),
    orange: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }),
    stone: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.04 }),
    paving: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.03 }),
    historic: new THREE.MeshStandardMaterial({
      map: textures.historicFacade,
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.03,
    }),
    tile: new THREE.MeshStandardMaterial({
      map: textures.tileRoof,
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.05,
    }),
    glow: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 1.2,
      vertexColors: true,
      roughness: 0.3,
    }),
  };
  if (lighting) lighting.registerEmissive(materials.glow, 'neon');

  for (const mesh of Object.values(materials)) {
    mesh.userData.landmark = true;
  }

  const byId = new Map(layout.blocks.map((block) => [block.id, block]));
  const marks = {};

  const portoBlock = byId.get(30);
  if (portoBlock) {
    marks.portoDigital = buildPortoDigital(portoBlock.lot, base, group, materials, lighting);
  }

  const marcoBlock = byId.get(31);
  if (marcoBlock) {
    marks.marcoZero = buildMarcoZero(marcoBlock.lot, base, random, group, materials, textures, lighting);
  }

  const bridge = buildCanalAndBridge(layout, base, group, materials, random);
  const eastBank = buildEastBank(layout, base, random, group, materials);

  createPalms(
    [
      { x: layout.landmarks.eastBank.minX + 12, z0: layout.landmarks.eastBank.minZ + 14, z1: layout.landmarks.eastBank.maxZ - 14, count: 8 },
      { x: layout.landmarks.canal.minX - 6, z0: layout.landmarks.canal.minZ + 30, z1: layout.landmarks.canal.maxZ - 30, count: 7 },
    ],
    base,
    group,
  );

  // Pontos de concentração de pedestres (usados pela multidão).
  const spots = [];
  if (marks.marcoZero) {
    spots.push({ x: marks.marcoZero.x, z: marks.marcoZero.z, y: base, radius: 17, reg: 'urban', weight: 10 });
  }
  if (marks.portoDigital) {
    spots.push({ x: marks.portoDigital.x, z: marks.portoDigital.z + 22, y: base, radius: 11, reg: 'urban', weight: 7 });
  }
  const bank = layout.landmarks.eastBank;
  spots.push({
    x: (bank.minX + bank.maxX) / 2,
    z: (bank.minZ + bank.maxZ) / 2,
    y: base,
    radius: 14,
    reg: 'urban',
    weight: 4,
  });

  // A arborização de calçada não deve invadir os lotes dos marcos.
  layout.buildingRects = layout.buildingRects ?? [];
  for (const block of layout.blocks) {
    if (block.zone === 'marcozero' || block.zone === 'portodigital') {
      layout.buildingRects.push({ ...block.lot });
    }
  }

  layout.marcos = { ...marks, spots, eastBankPalms: eastBank.palms };

  return {
    group,
    update: (delta) => bridge.update(delta),
    marks,
    spots,
    water: bridge.water,
  };
}
