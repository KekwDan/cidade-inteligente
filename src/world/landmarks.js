import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, createInstancedMesh, mergeToMesh, paintGeometry, profileSweep } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Marcos urbanos de Recife integrados ao tecido da cidade: o complexo do Porto
// Digital com praça e ciclovia, o Marco Zero à beira do canal e a ponte
// estaiada que liga a Avenida do Porto ao bairro da margem leste.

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

// --- 1. Complexo do Porto Digital ----------------------------------------
// A frente do lote é praça e entrada, não bloco chapado: o pódio tem térreo
// envidraçado, toldo de acesso e letreiro fixado no toldo. A torre de
// referência sobe recuada, com bandas de pavimento e montantes. Os volumes
// grandes que ficavam na frente viraram anexos baixos ao fundo do campus.
function buildPortoDigital(lot, base, group, materials, lighting) {
  const lw = lot.maxX - lot.minX;
  const ld = lot.maxZ - lot.minZ;

  const concrete = [];
  const glass = [];
  const white = [];
  const glow = [];
  const paving = [];
  const foliage = [];
  const add = (bucket, geometry, color) => bucket.push(paintGeometry(geometry, color));

  // Piso contínuo do campus, no mesmo nível da calçada.
  add(paving, boxAt(lw, 0.1, ld, (lot.minX + lot.maxX) / 2, base + 0.02, (lot.minZ + lot.maxZ) / 2), '#d8d2c3');

  // --- Pódio --------------------------------------------------------------
  const podiumW = 40;
  const podiumD = 25;
  const podiumX = 193;
  const podiumZ = 112; // frente em z = 124,5: 23 m de praça até a avenida
  const podiumH = 8.6;

  // Térreo de vidro com montantes (a fachada principal é permeável, não cega)
  add(glass, boxAt(podiumW - 1.6, 3.9, podiumD - 1.6, podiumX, base + 1.95, podiumZ), '#a9d2dd');
  add(white, boxAt(podiumW, 0.35, podiumD, podiumX, base + 4.02, podiumZ), '#f3edde');
  for (let i = 0; i <= 12; i += 1) {
    const mx = podiumX - podiumW / 2 + 0.8 + (i / 12) * (podiumW - 1.6);
    add(white, boxAt(0.2, 3.9, 0.2, mx, base + 1.95, podiumZ + podiumD / 2 - 0.8), '#f6f0e2');
  }
  for (let i = 0; i <= 6; i += 1) {
    const mz = podiumZ - podiumD / 2 + 0.8 + (i / 6) * (podiumD - 1.6);
    for (const side of [-1, 1]) {
      add(white, boxAt(0.2, 3.9, 0.2, podiumX + side * (podiumW / 2 - 0.8), base + 1.95, mz), '#f6f0e2');
    }
  }

  // Volume superior do pódio, com janelas em fita e cimalha.
  add(concrete, boxAt(podiumW - 1.2, 3.9, podiumD - 1.2, podiumX, base + 6.0, podiumZ), '#ece5d3');
  for (const side of [-1, 1]) {
    add(glass, boxAt(podiumW - 3.4, 1.6, 0.24, podiumX, base + 6.1, podiumZ + side * (podiumD / 2 - 0.55)), '#8fbfcb');
  }
  add(concrete, boxAt(podiumW + 1.4, 0.6, podiumD + 1.4, podiumX, base + 8.2, podiumZ), '#f2ecdd');

  // --- Torre de referência -------------------------------------------------
  const towerW = 23;
  const towerD = 19;
  const towerX = 193;
  const towerZ = 110;
  const towerH = 54;
  const towerBase = base + 8.5;

  add(glass, boxAt(towerW, towerH, towerD, towerX, towerBase + towerH / 2, towerZ), '#8ec3d4');

  // Bandas horizontais por pavimento: a torre deixa de ser um caixão de vidro.
  const floors = Math.floor(towerH / 3.4);
  for (let f = 1; f < floors; f += 1) {
    const y = towerBase + f * 3.4;
    add(white, boxAt(towerW + 0.5, 0.18, towerD + 0.5, towerX, y, towerZ), '#f0e9d8');
  }
  // Montantes verticais nas quatro faces.
  const finX = 8;
  for (let i = 0; i <= finX; i += 1) {
    const fx = towerX - towerW / 2 + (i / finX) * towerW;
    for (const side of [-1, 1]) {
      add(white, boxAt(0.24, towerH, 0.55, fx, towerBase + towerH / 2, towerZ + side * (towerD / 2 + 0.28)), '#f7f1e2');
    }
  }
  const finZ = 6;
  for (let i = 0; i <= finZ; i += 1) {
    const fz = towerZ - towerD / 2 + (i / finZ) * towerD;
    for (const side of [-1, 1]) {
      add(white, boxAt(0.55, towerH, 0.24, towerX + side * (towerW / 2 + 0.28), towerBase + towerH / 2, fz), '#f7f1e2');
    }
  }

  // Coroa técnica e mastro com baliza luminosa.
  add(concrete, boxAt(towerW * 0.62, 3.2, towerD * 0.62, towerX, towerBase + towerH + 1.6, towerZ), '#e4ddcc');
  add(white, new THREE.CylinderGeometry(0.12, 0.3, 7, 6).translate(towerX, towerBase + towerH + 6.6, towerZ), '#e8ecef');
  add(glow, new THREE.SphereGeometry(0.34, 8, 6).translate(towerX, towerBase + towerH + 10.2, towerZ), PALETTE.cyan);

  // --- Anexos baixos, ao fundo do lote (não escondem a frente) -------------
  const northW = 27;
  const northD = 9;
  const northX = 186;
  const northZ = 94.5;
  add(glass, boxAt(northW, 7.4, northD, northX, base + 3.7, northZ), '#a5cdd8');
  add(white, boxAt(northW + 1, 0.45, northD + 1, northX, base + 7.6, northZ), '#f2ecdd');
  add(foliage, boxAt(northW - 3, 0.6, northD - 3, northX, base + 8.0, northZ), '#3f8f66');
  add(concrete, boxAt(northW, 0.26, 3, northX, base + 0.13, northZ + northD / 2 + 1.5), '#ded7c6');

  const eastW = 13;
  const eastD = 16;
  const eastX = 243;
  const eastZ = 104;
  add(glass, boxAt(eastW, 7.2, eastD, eastX, base + 3.6, eastZ), '#8fbecd');
  add(concrete, boxAt(eastW + 1, 0.5, eastD + 1, eastX, base + 7.25, eastZ), '#ece5d4');
  for (let i = 0; i < 4; i += 1) {
    add(white, boxAt(eastW + 1.2, 0.16, 0.24, eastX, base + 1.6 + i * 1.6, eastZ + eastD / 2 - 0.1), '#f4efe2');
  }

  // --- Praça frontal, toldo de entrada e letreiro -------------------------
  // Caminho de acesso da calçada até a porta principal.
  add(paving, boxAt(11, 0.06, 21, podiumX, base + 0.09, 135), '#e8dfcc');

  // Toldo de acesso, apoiado em dois pilares, com o letreiro no friso.
  const canopyZ = 127;
  add(white, boxAt(12.4, 0.5, 5, podiumX, base + 5.15, canopyZ), '#f6f1e4');
  for (const cx of [podiumX - 5.4, podiumX + 5.4]) {
    add(white, boxAt(0.34, 4.9, 0.34, cx, base + 2.45, 129.1), '#f4efe2');
  }
  add(concrete, boxAt(12.4, 1.35, 0.3, podiumX, base + 5.95, 129.45), '#e9e1cf');

  // Porta principal: vidro escuro recuado, com folhas e batentes claros.
  add(glass, boxAt(8.4, 3.5, 0.24, podiumX, base + 1.78, podiumZ + podiumD / 2 + 0.16), '#24424e');
  for (let i = 0; i <= 4; i += 1) {
    add(white, boxAt(0.16, 3.5, 0.3, podiumX - 4.2 + i * 2.1, base + 1.78, podiumZ + podiumD / 2 + 0.2), '#f4efe2');
  }

  // Plinto de entrada e rampa de acesso.
  add(concrete, boxAt(14, 0.16, 3.6, podiumX, base + 0.08, 126.6), '#e2dac7');
  add(concrete, boxAt(5, 0.16, 2.4, podiumX + 9.4, base + 0.08, 126.6), '#e2dac7');

  // Praça de convivência a leste do acesso: pergolado, bancos e canteiros.
  const plazaX = 232;
  const plazaZ = 135.5;
  const plazaW = 28;
  const plazaD = 15;
  add(paving, boxAt(plazaW, 0.06, plazaD, plazaX, base + 0.08, plazaZ), '#e7dcc4');
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(white, boxAt(0.24, 3.1, 0.24, plazaX + sx * (plazaW / 2 - 1.8), base + 1.55, plazaZ + sz * (plazaD / 2 - 1.8)), '#f4f1e8');
    }
  }
  for (let i = 0; i < 5; i += 1) {
    add(white, boxAt(plazaW - 2.4, 0.16, 0.18, plazaX, base + 3.2, plazaZ - plazaD / 2 + 1.9 + i * 2.8), '#f7f3e8');
  }
  for (let i = 0; i < 3; i += 1) {
    add(white, boxAt(2.2, 0.14, 0.6, plazaX - 7 + i * 7, base + 0.53, plazaZ + plazaD / 2 - 2.2), '#e6dcc4');
    add(white, boxAt(2.2, 0.46, 0.14, plazaX - 7 + i * 7, base + 0.3, plazaZ + plazaD / 2 - 2.5), '#c9bfa6');
  }

  // Canteiros com vegetação ladeando a entrada.
  for (const planter of [{ x: 178, z: 133 }, { x: 208, z: 133 }, { x: 219, z: 121 }]) {
    add(concrete, boxAt(4, 0.5, 4, planter.x, base + 0.25, planter.z), '#d7d0bf');
    add(foliage, new THREE.SphereGeometry(1.9, 8, 6).translate(planter.x, base + 2.4, planter.z), '#3d8a5f');
    add(foliage, new THREE.SphereGeometry(1.35, 7, 5).translate(planter.x + 1.1, base + 1.9, planter.z + 0.8), '#4a9c6c');
  }

  // Ciclovia na testada sul, entre o campus e a Avenida do Porto.
  add(paving, boxAt(lw - 4, 0.03, 2.4, (lot.minX + lot.maxX) / 2, base + 0.16, lot.maxZ - 1.4), '#a8402f');
  add(white, boxAt(lw - 4, 0.03, 0.12, (lot.minX + lot.maxX) / 2, base + 0.17, lot.maxZ - 2.55), '#f2efe2');

  // Letreiro fixado no friso do toldo — apoiado, não flutuando.
  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture('PORTO DIGITAL', '#123039', '#eafcff'),
    emissiveMap: signTexture('PORTO DIGITAL', '#123039', '#bfefff'),
    emissive: '#ffffff',
    emissiveIntensity: 1.05,
    roughness: 0.45,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  if (lighting) lighting.registerEmissive(signMat, 'neon');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 1.15), signMat);
  sign.position.set(podiumX, base + 5.95, 129.62);
  sign.name = 'porto-digital-sign';
  group.add(sign);

  group.add(
    mergeToMesh(concrete, materials.concrete, 'porto-digital-concrete'),
    mergeToMesh(glass, materials.glass, 'porto-digital-glass'),
    mergeToMesh(white, materials.white, 'porto-digital-white'),
    mergeToMesh(paving, materials.paving, 'porto-digital-paving'),
    mergeToMesh(foliage, materials.foliage, 'porto-digital-foliage'),
    mergeToMesh(glow, materials.glow, 'porto-digital-beacon'),
  );

  return {
    x: podiumX,
    z: 134,
    height: 73,
    rects: [
      { minX: 173, maxX: 213, minZ: 99.5, maxZ: 124.5 },
      { minX: 172.5, maxX: 199.5, minZ: 90, maxZ: 99 },
      { minX: 237.5, maxX: 248.5, minZ: 96, maxZ: 112 },
      { minX: 218, maxX: 246, minZ: 128, maxZ: 143 },
    ],
  };
}

// --- 2. Marco Zero -------------------------------------------------------
function buildMarcoZero(lot, base, random, group, materials, textures, lighting) {
  const cx = (lot.minX + lot.maxX) / 2;
  const cz = (lot.minZ + lot.maxZ) / 2;

  const paving = [];
  const walls = [];
  const roofs = [];
  const trims = [];
  const glow = [];
  const add = (bucket, geometry, color) => bucket.push(paintGeometry(geometry, color));

  // Piso de pedra clara da praça, no mesmo nível da calçada.
  add(paving, boxAt(lot.maxX - lot.minX, 0.18, lot.maxZ - lot.minZ, cx, base + 0.02, cz), '#ddcfb4');

  // Rosa dos Ventos de Cícero Dias, voltada para o canal.
  const rosaX = lot.minX + 17;
  add(trims, new THREE.CylinderGeometry(12.2, 12.4, 0.16, 56).translate(rosaX, base + 0.14, cz), '#c9b99c');
  const rosa = new THREE.CircleGeometry(11.6, 72);
  rosa.rotateX(-Math.PI / 2);
  rosa.translate(rosaX, base + 0.24, cz);
  const rosaMesh = new THREE.Mesh(
    rosa,
    new THREE.MeshStandardMaterial({ map: textures.rosa, roughness: 0.86, metalness: 0.04 }),
  );
  rosaMesh.name = 'marco-zero-rosa';
  rosaMesh.receiveShadow = true;
  group.add(rosaMesh);

  // Coreto de ferro no eixo da praça.
  const coretoX = cx + 4;
  add(trims, new THREE.CylinderGeometry(4.2, 4.5, 0.6, 10).translate(coretoX, base + 0.3, cz), '#e8ddc6');
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    add(trims, boxAt(0.22, 3.2, 0.22, coretoX + Math.cos(angle) * 3.8, base + 2.2, cz + Math.sin(angle) * 3.8), '#33424a');
  }
  add(roofs, new THREE.ConeGeometry(5.4, 2.3, 10).translate(coretoX, base + 5, cz), '#c9613c');
  add(glow, new THREE.SphereGeometry(0.24, 8, 6).translate(coretoX, base + 4.2, cz), PALETTE.amber);

  // Fileira de casarios históricos no alinhamento norte da quadra, a leste do
  // coreto e sem invadir a Rosa dos Ventos.
  const tones = ['#2fb3b0', '#e8b63c', '#e79a8f', '#f4efe6'];
  const rowZ = lot.minZ + 5.6;
  let cursor = cx + 19;
  for (let i = 0; i < 2; i += 1) {
    const width = 10 + random() * 1.6;
    const height = 10 + random() * 4;
    const px = Math.min(cursor + width / 2, lot.maxX - width / 2 - 0.5);
    add(walls, boxAt(width, height, 10.5, px, base + height / 2, rowZ), tones[i % tones.length]);
    add(trims, boxAt(width + 0.6, 0.7, 11.1, px, base + height + 0.1, rowZ), '#f7f1e2');
    add(roofs, boxAt(width + 1, 1.2, 11.5, px, base + height + 0.9, rowZ), '#b9532f');
    for (let c = 0; c < 3; c += 1) {
      add(trims, boxAt(0.5, 3.4, 0.6, px - width / 2 + 1.6 + c * 2.8, base + 1.7, rowZ + 5.1), '#f7f1e2');
    }
    cursor += width + 0.8;
  }

  // Armazém portuário no canto sudeste, com telhado de duas águas.
  const whX = lot.maxX - 9.5;
  const whZ = lot.maxZ - 5.5;
  add(walls, boxAt(18, 7.2, 9, whX, base + 3.6, whZ), '#d8d2c4');
  add(roofs, boxAt(19.2, 1.5, 10.2, whX, base + 7.9, whZ), '#c9613c');
  add(roofs, boxAt(9.6, 0.9, 9, whX, base + 8.9, whZ), '#b9532f');
  add(trims, boxAt(0.4, 4.8, 6, whX - 9.2, base + 2.4, whZ), '#3c4148');

  // Mastro e letreiro em pórtico, voltados para o mar.
  add(trims, new THREE.CylinderGeometry(0.1, 0.14, 11, 6).translate(lot.maxX - 4, base + 5.5, lot.maxZ - 3), '#f2ece0');

  const signX = rosaX + 12;
  const signZ = lot.maxZ - 2.2;
  for (const postX of [signX - 5.6, signX + 5.6]) {
    add(trims, boxAt(0.24, 5.6, 0.24, postX, base + 2.8, signZ), '#e8e0cd');
  }
  add(trims, boxAt(11.8, 0.3, 0.34, signX, base + 5.62, signZ), '#f2ece0');

  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture('MARCO ZERO', '#123a44', '#ffe9be'),
    emissiveMap: signTexture('MARCO ZERO', '#123a44', '#ffe9be'),
    emissive: '#ffffff',
    emissiveIntensity: 1,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  if (lighting) lighting.registerEmissive(signMat, 'neon');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(11, 2), signMat);
  sign.position.set(signX, base + 4.55, signZ + 0.18);
  sign.name = 'marco-zero-sign';
  group.add(sign);

  group.add(
    mergeToMesh(paving, materials.paving, 'marco-zero-floor'),
    mergeToMesh(walls, materials.historic, 'marco-zero-buildings'),
    mergeToMesh(roofs, materials.tile, 'marco-zero-roofs'),
    mergeToMesh(trims, materials.white, 'marco-zero-trims'),
    mergeToMesh(glow, materials.glow, 'marco-zero-glow'),
  );

  return {
    x: rosaX,
    z: cz,
    rects: [
      { minX: rosaX - 13, maxX: rosaX + 13, minZ: cz - 13, maxZ: cz + 13 },
      { minX: cx + 18, maxX: lot.maxX, minZ: lot.minZ, maxZ: lot.minZ + 12 },
      { minX: whX - 9.5, maxX: whX + 9.5, minZ: whZ - 5, maxZ: whZ + 5 },
    ],
  };
}

// --- 3. Canal, cais e ponte estaiada -------------------------------------
// A ponte é uma malha contínua (tabuleiro + rampas + muretas) varrida sobre um
// perfil que nasce no asfalto da Avenida do Porto e termina exatamente na rua
// da margem leste. Os pilares descem no canal e nas margens; os carros seguem o
// mesmo perfil, sem flutuar nem cortar a estrutura.
function buildCanalAndBridge(layout, base, group, materials, random, lighting) {
  const canal = layout.landmarks.canal;
  const bridge = layout.landmarks.bridge;
  const span = canal.maxZ - canal.minZ;
  const cz = (canal.minZ + canal.maxZ) / 2;
  const canalCx = (canal.minX + canal.maxX) / 2;
  const deckY = bridge.deckY;

  const DECK_W = 13;
  const FOOT_W = bridge.fromX; // 260: fim do asfalto da avenida
  const DECK_W0 = 282; // início do trecho plano
  const DECK_W1 = 322; // fim do trecho plano
  const FOOT_E = bridge.toX; // 353: borda da rua da margem leste

  const stone = [];
  const white = [];
  const asphalt = [];
  const markings = [];
  const glow = [];
  const add = (bucket, geometry, color) => bucket.push(paintGeometry(geometry, color));

  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const heightAt = (x) => {
    if (x <= DECK_W0) {
      const t = clamp01((x - FOOT_W) / (DECK_W0 - FOOT_W));
      return 0.06 + (deckY - 0.06) * smooth(t);
    }
    if (x >= DECK_W1) {
      const t = clamp01((x - DECK_W1) / (FOOT_E - DECK_W1));
      return deckY - (deckY - 0.06) * smooth(t);
    }
    return deckY;
  };

  const stations = [];
  for (let x = FOOT_W; x <= FOOT_E + 0.001; x += 2) {
    const s = Math.min(x, FOOT_E);
    stations.push({ s, y: heightAt(s) });
  }
  if (stations[stations.length - 1].s < FOOT_E) {
    stations.push({ s: FOOT_E, y: heightAt(FOOT_E) });
  }

  // Água do canal de maré.
  const water = new THREE.PlaneGeometry(canal.maxX - canal.minX, span);
  water.rotateX(-Math.PI / 2);
  water.translate(canalCx, canal.waterY, cz);
  const waterMesh = new THREE.Mesh(
    water,
    new THREE.MeshStandardMaterial({
      color: '#1d8aa6',
      roughness: 0.08,
      metalness: 0.7,
      transparent: true,
      opacity: 0.94,
    }),
  );
  waterMesh.name = 'canal-water';
  group.add(waterMesh);

  // Cais de pedra dos dois lados, com faixa de granito no topo.
  for (const x of [canal.minX, canal.maxX]) {
    add(stone, boxAt(1.7, 0.9, span, x + (x === canal.minX ? 0.45 : -0.45), base + 0.35, cz), '#c9bda4');
    add(stone, boxAt(1.9, 0.16, span, x + (x === canal.minX ? 0.45 : -0.45), base + 0.88, cz), '#e6dbc4');
  }
  // Cabeceira norte do canal.
  add(stone, boxAt(canal.maxX - canal.minX, 0.7, 3.4, canalCx, base + 0.35, canal.minZ), '#c9bda4');

  // Passeio público dos dois lados do canal (sob a ponte incluído). O cais
  // leste estreita junto à Rua do Cais para a via correr à beira d'água.
  add(stone, boxAt(9, 0.18, span, canal.minX - 4.5, base + 0.05, cz), '#d4c9b2');
  add(stone, boxAt(3.5, 0.18, span, canal.maxX + 1.75, base + 0.05, cz), '#d4c9b2');
  // Largo do cais em frente à quadra da margem leste, ao norte da rua.
  add(stone, boxAt(9, 0.18, 43, canal.maxX + 4.5, base + 0.05, 189.5), '#d9cdb6');
  for (const run of [
    { x: canal.minX - 1.6, color: '#f2ede0' },
    { x: canal.maxX + 1.6, color: '#f2ede0' },
  ]) {
    for (let z = canal.minZ + 4; z <= canal.maxZ - 4; z += 5.5) {
      add(white, boxAt(0.12, 1.0, 0.12, run.x, base + 0.55, z), run.color);
    }
    add(white, boxAt(0.09, 0.09, span - 8, run.x, base + 1.05, cz), '#f6f1e4');
  }

  // --- Tabuleiro e rampas: uma única malha ---------------------------------
  asphalt.push(
    profileSweep(stations, {
      axis: 'x',
      lateral: bridge.z,
      width: DECK_W,
      height: 0.6,
      yOffset: -0.6,
      color: '#2b3038',
    }),
  );
  for (const side of [-1, 1]) {
    white.push(
      profileSweep(stations, {
        axis: 'x',
        lateral: bridge.z + side * (DECK_W / 2 + 0.3),
        width: 0.6,
        height: 1.0,
        yOffset: -0.9,
        color: '#f1ece0',
      }),
    );
    white.push(
      profileSweep(stations, {
        axis: 'x',
        lateral: bridge.z + side * (DECK_W / 2 - 0.15),
        width: 0.4,
        height: 1.15,
        color: '#f6f2e7',
      }),
    );
    white.push(
      profileSweep(stations, {
        axis: 'x',
        lateral: bridge.z + side * (DECK_W / 2 - 0.15),
        width: 0.62,
        height: 0.14,
        yOffset: 1.15,
        color: '#fbf8ef',
      }),
    );
    glow.push(
      profileSweep(stations, {
        axis: 'x',
        lateral: bridge.z + side * (DECK_W / 2 - 0.42),
        width: 0.09,
        height: 0.09,
        yOffset: 0.6,
        color: PALETTE.cyan,
      }),
    );
    markings.push(
      profileSweep(stations, {
        axis: 'x',
        lateral: bridge.z + side * 0.2,
        width: 0.13,
        height: 0.03,
        yOffset: 0.012,
        color: '#f2c531',
      }),
    );
    markings.push(
      profileSweep(stations, {
        axis: 'x',
        lateral: bridge.z + side * (DECK_W / 2 - 1.15),
        width: 0.14,
        height: 0.03,
        yOffset: 0.012,
        color: '#e9e5d8',
      }),
    );
  }

  // --- Pilares no canal, nas margens e sob as rampas ----------------------
  for (const px of [canal.minX + 0.6, canalCx, canal.maxX - 0.6]) {
    const top = deckY - 1.3;
    stone.push(paintGeometry(boxAt(2.4, top + 1.7, 3.4, px, (top - 1.7) / 2, bridge.z), '#cbc3b0'));
    white.push(paintGeometry(boxAt(3.4, 0.8, 9.2, px, top - 0.4, bridge.z), '#efeade'));
  }
  for (const px of [270, 336]) {
    const top = heightAt(px) - 0.62;
    if (top < 0.8) continue;
    stone.push(paintGeometry(boxAt(2.0, top + 0.2, 3.2, px, (top - 0.2) / 2, bridge.z), '#cfc7b4'));
    white.push(paintGeometry(boxAt(2.8, 0.55, 6.4, px, top - 0.22, bridge.z), '#efeade'));
  }

  // --- Torre em "A" com cabos em leque -------------------------------------
  const towerX = bridge.towerX;
  const towerTop = deckY + 30;
  for (const side of [-1, 1]) {
    const leg = new THREE.BoxGeometry(1.5, 31, 1.5);
    leg.rotateX(side * 0.12);
    leg.translate(towerX, deckY + 15.5, bridge.z + side * 4.8);
    add(white, leg, '#f7f4ec');
  }
  add(white, boxAt(3.2, 2.1, 11.2, towerX, towerTop - 1.2, bridge.z), '#f7f4ec');
  add(white, boxAt(2.2, 1.4, 9.2, towerX, deckY + 6.5, bridge.z), '#f7f4ec');
  add(glow, boxAt(1.1, 0.45, 1.1, towerX, towerTop + 0.6, bridge.z), PALETTE.cyan);

  const cableAnchors = [
    { x: canal.minX + 3, t: 24 },
    { x: canal.minX + 9, t: 20 },
    { x: canal.maxX - 9, t: 20 },
    { x: canal.maxX - 3, t: 24 },
  ];
  for (const cable of cableAnchors) {
    for (const side of [-1, 1]) {
      const dx = cable.x - towerX;
      const dy = deckY + 0.9 - (deckY + cable.t);
      const length = Math.hypot(dx, dy);
      const geo = new THREE.BoxGeometry(0.09, length, 0.09);
      geo.rotateZ(Math.atan2(dx, -dy));
      geo.translate((towerX + cable.x) / 2, (deckY + cable.t + deckY + 0.9) / 2, bridge.z + side * 4.6);
      add(white, geo, '#dfe4e8');
    }
  }

  // --- Iluminação do tabuleiro --------------------------------------------
  for (let x = DECK_W0 + 6; x <= DECK_W1 - 6; x += 12) {
    for (const side of [-1, 1]) {
      const pz = bridge.z + side * (DECK_W / 2 - 0.55);
      add(white, boxAt(0.14, 3.2, 0.14, x, deckY + 1.6, pz), '#e8e4d6');
      add(glow, new THREE.SphereGeometry(0.18, 6, 5).translate(x, deckY + 3.3, pz), '#ffd9a0');
    }
  }

  group.add(
    mergeToMesh(stone, materials.stone, 'canal-quays'),
    mergeToMesh(white, materials.white, 'bridge-structure'),
    mergeToMesh(asphalt, materials.asphalt, 'bridge-deck'),
    mergeToMesh(markings, materials.marking, 'bridge-markings'),
    mergeToMesh(glow, materials.glow, 'bridge-lights'),
  );

  // --- Tráfego da ponte: preso ao perfil, com inclinação real ---------------
  const carBody = mergeToMesh(
    [boxAt(1.7, 0.6, 3.8, 0, 0.38, 0), boxAt(1.4, 0.45, 2, 0, 0.83, -0.15)],
    null,
  ).geometry;
  const palette = ['#e4ecf4', '#f2c14e', '#d9694f', '#2fb3b0', '#3e5266', '#f4efe6', '#5fb6dd'];
  const cars = [];
  for (let i = 0; i < 12; i += 1) {
    cars.push({
      offset: i / 12 + random() * 0.03,
      dir: i % 2 === 0 ? 1 : -1,
      lane: i % 2 === 0 ? 3 : -3,
      speed: 0.045 + random() * 0.02,
      color: palette[i % palette.length],
    });
  }
  const carMesh = createInstancedMesh(
    carBody,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.62 }),
    cars.map(() => new THREE.Matrix4()),
    cars.map((car) => car.color),
    'bridge-vehicles',
  );
  carMesh.castShadow = true;
  group.add(carMesh);

  const dummy = new THREE.Object3D();
  const forward = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const AXIS_Z = new THREE.Vector3(0, 0, 1);
  const routeLength = FOOT_E - FOOT_W;
  let elapsed = 0;

  function update(delta) {
    elapsed += delta;
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const t = (((car.offset + elapsed * car.speed * car.dir) % 1) + 1) % 1;
      const x = car.dir > 0 ? FOOT_W + t * routeLength : FOOT_E - t * routeLength;
      const y = heightAt(x);
      const lookX = THREE.MathUtils.clamp(x + car.dir * 0.9, FOOT_W, FOOT_E);
      forward.set(car.dir * 0.9, heightAt(lookX) - y, 0).normalize();
      quaternion.setFromUnitVectors(AXIS_Z, forward);
      dummy.position.set(x, y - 0.08, bridge.z + car.lane);
      dummy.quaternion.copy(quaternion);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carMesh.setMatrixAt(i, dummy.matrix);
    }
    carMesh.instanceMatrix.needsUpdate = true;
  }

  update(0);

  return { update, water: waterMesh, span: { from: FOOT_W, to: FOOT_E, deckY } };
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
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.6 }),
    white: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.18 }),
    stone: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.04 }),
    paving: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.03 }),
    asphalt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.08 }),
    marking: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.04 }),
    foliage: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 }),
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
  for (const mesh of Object.values(materials)) mesh.userData.landmark = true;

  const marks = {};
  const reserva = [];

  const portoBlock = layout.blocks.find((block) => block.zone === 'portodigital');
  if (portoBlock) {
    marks.portoDigital = buildPortoDigital(portoBlock.lot, base, group, materials, lighting);
    reserva.push(...marks.portoDigital.rects);
  }

  const marcoBlock = layout.blocks.find((block) => block.zone === 'marcozero');
  if (marcoBlock) {
    marks.marcoZero = buildMarcoZero(marcoBlock.lot, base, random, group, materials, textures, lighting);
    reserva.push(...marks.marcoZero.rects);
  }

  const bridge = buildCanalAndBridge(layout, base, group, materials, random, lighting);

  // Palmeiras do cais da margem leste e do mirante do Marco Zero.
  const canal = layout.landmarks.canal;
  const bank = layout.landmarks.eastBank;
  createPalms(
    [
      { x: canal.maxX + 2.3, z0: canal.minZ + 26, z1: canal.maxZ - 16, count: 6 },
      { x: bank.minX + 8, z0: bank.minZ + 14, z1: bank.maxZ - 14, count: 6 },
      { x: canal.minX - 5, z0: canal.minZ + 30, z1: canal.maxZ - 18, count: 5 },
    ],
    base,
    group,
  );

  // Pontos de convivência usados pela multidão.
  const spots = [];
  if (marks.marcoZero) {
    spots.push({ x: marks.marcoZero.x, z: marks.marcoZero.z, y: base, radius: 14, reg: 'urban', weight: 10 });
  }
  if (marks.portoDigital) {
    spots.push({ x: marks.portoDigital.x, z: marks.portoDigital.z, y: base, radius: 13, reg: 'urban', weight: 8 });
  }
  spots.push({
    x: (bank.minX + bank.maxX) / 2,
    z: (bank.minZ + bank.maxZ) / 2,
    y: base,
    radius: 12,
    reg: 'urban',
    weight: 4,
  });

  // Evita arborização sobre os marcos.
  layout.buildingRects = layout.buildingRects ?? [];
  for (const rect of reserva) layout.buildingRects.push(rect);

  layout.marcos = { ...marks, spots, bridge };
  layout.bridgeDeck = {
    x1: bridge.span.from,
    x2: bridge.span.to,
    z: layout.landmarks.bridge.z,
    y: bridge.span.deckY,
  };

  return {
    group,
    update: (delta) => bridge.update(delta),
    marks,
    spots,
    water: bridge.water,
  };
}
