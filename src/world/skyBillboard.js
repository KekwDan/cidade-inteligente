import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, mergeToMesh, paintGeometry } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Outdoor retro-futurista flutuante (inspiração Hill Valley): painel gigante com
// a foto do projeto, moldura industrial escura, letreiro arqueado "WELCOME",
// insígnias neon e três propulsores anti-gravidade com exaustão pulsante.
//
// Ele paira sobre o eixo da Avenida Central, acima dos corredores do tráfego
// aéreo (92/112/132 m), então nunca cruza as rotas dos carros voadores e
// continua no céu em qualquer setor ou modo de iluminação.

const PHOTO_URL = '/outdoor/procurados.webp';

// Proporção nativa da foto (1312 x 1199): o painel é dimensionado por ela para
// a imagem aparecer inteira, sem esticar.
const PHOTO_ASPECT = 1312 / 1199;
const PANEL_W = 64;
const PANEL_H = PANEL_W / PHOTO_ASPECT;
const HALF_W = PANEL_W / 2;
const HALF_H = PANEL_H / 2;

const ANCHOR = { x: -10, y: 210, z: 30 };
// Patrulha lenta em torno do ponto de guarda (metros / rad/s).
// O eixo Z fica deslocado para o norte para manter o painel longe do corredor comercial.
const PATROL = { x: 13, zCenterOffset: -2.5, z: 1.5, speed: 0.115, yaw: 0.022 };
const YAW = 0.36; // encara a câmera da visão geral
const TILT = -0.2; // topo para trás: a tela olha um pouco para cima

const NEON = {
  amber: '#ffb347',
  red: '#ff5a4f',
  green: '#35e08a',
  blue: '#3fb6ff',
};

// --- Texturas desenhadas em canvas (fonte nítida, sem assets externos) ------
function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function radialText(ctx, text, cx, cy, radius, from, to, size, color) {
  ctx.save();
  ctx.font = `bold ${size}px "Arial Black", Impact, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const step = (to - from) / Math.max(1, text.length - 1);
  for (let i = 0; i < text.length; i += 1) {
    const angle = from + step * i;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillText(text[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function welcomeTexture() {
  return canvasTexture(1536, 200, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#1c242c');
    gradient.addColorStop(0.55, '#101820');
    gradient.addColorStop(1, '#0a0f14');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = NEON.amber;
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.font = 'bold 132px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe7b8';
    ctx.shadowColor = NEON.amber;
    ctx.shadowBlur = 28;
    for (let pass = 0; pass < 2; pass += 1) {
      ctx.fillText('WELCOME', w / 2, h / 2 + 6);
    }
  });
}

function sealTexture({ ring, core, sub, tone }) {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);

    ctx.beginPath();
    ctx.arc(cx, cy, 244, 0, Math.PI * 2);
    ctx.fillStyle = '#0b141c';
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = tone;
    ctx.stroke();

    ctx.lineWidth = 3;
    for (let i = 0; i < 48; i += 1) {
      const angle = (i / 48) * Math.PI * 2;
      const inner = i % 4 === 0 ? 208 : 224;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * 236, cy + Math.sin(angle) * 236);
      ctx.stroke();
    }

    ctx.shadowColor = tone;
    ctx.shadowBlur = 16;
    radialText(ctx, ring, cx, cy, 196, -Math.PI * 0.84, -Math.PI * 0.16, 34, tone);

    ctx.font = 'bold 108px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8f1e2';
    ctx.shadowBlur = 26;
    ctx.fillText(core, cx, cy + 10);

    ctx.font = 'bold 34px "Arial Black", Impact, sans-serif';
    ctx.fillStyle = tone;
    ctx.shadowBlur = 14;
    ctx.fillText(sub, cx, cy + 108);
  });
}

function posterTexture() {
  return canvasTexture(512, 460, (ctx, w, h) => {
    ctx.fillStyle = '#121b24';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = NEON.red;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.font = 'bold 66px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe0d6';
    ctx.shadowColor = NEON.red;
    ctx.shadowBlur = 22;
    ctx.fillText('PROCURADOS', w / 2, 92);
    ctx.font = 'bold 42px "Arial Black", Impact, sans-serif';
    ctx.shadowBlur = 12;
    ctx.fillStyle = NEON.amber;
    ctx.fillText('NOVA ILHA', w / 2, 232);
    ctx.fillStyle = '#dff6ff';
    ctx.font = 'bold 30px "Arial Black", Impact, sans-serif';
    ctx.fillText('PROJETO JUNTOS', w / 2, 288);
    ctx.font = 'bold 80px "Arial Black", Impact, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 24;
    ctx.fillText('★', w / 2, 372);
  });
}

function placeholderTexture() {
  return canvasTexture(512, 468, (ctx, w, h) => {
    ctx.fillStyle = '#0d1620';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = PALETTE.cyan;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.font = 'bold 52px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d9f6ff';
    ctx.fillText('NOVA ILHA', w / 2, h / 2 - 18);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillText('CARREGANDO OUTDOOR', w / 2, h / 2 + 40);
  });
}

function exhaustSpriteTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, 'rgba(255, 246, 214, 0.95)');
    gradient.addColorStop(0.35, 'rgba(255, 172, 72, 0.55)');
    gradient.addColorStop(1, 'rgba(255, 120, 32, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  });
}

// Faixa curva (arco) usada no letreiro; as UVs seguem a curva e o texto não
// aparece espelhado (u cresce da esquerda para a direita na vista frontal).
function arcBandGeometry(radius, height, angle, segments = 44) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const inner = radius;
  const outer = radius + height;

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const a = Math.PI / 2 - angle / 2 + angle * t;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    positions.push(cos * inner, sin * inner, 0);
    positions.push(cos * outer, sin * outer, 0);
    uvs.push(1 - t, 0, 1 - t, 1);
  }

  for (let i = 0; i < segments; i += 1) {
    const base = i * 2;
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createSkyBillboard(layout, lighting, renderer) {
  const random = mulberry32((layout?.config?.seed ?? 1) + 90210);

  const group = new THREE.Group();
  group.name = 'sky-billboard';
  group.position.set(ANCHOR.x, ANCHOR.y, ANCHOR.z);
  group.rotation.y = YAW;

  // O palco carrega inclinação + flutuação; o grupo guarda posição e rumo.
  const stage = new THREE.Group();
  stage.rotation.x = TILT;
  group.add(stage);

  // Escala final do conjunto: painel de ~86 m de largura (um quarteirão).
  const rig = new THREE.Group();
  rig.scale.setScalar(1.35);
  stage.add(rig);

  // --- 1. Painel principal ------------------------------------------------
  const placeholder = placeholderTexture();
  const screenMat = new THREE.MeshStandardMaterial({
    map: placeholder,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: placeholder,
    emissiveIntensity: 0.85,
    roughness: 0.52,
    metalness: 0.05,
  });

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), screenMat);
  screen.name = 'sky-billboard-screen';
  screen.position.z = 0.62;
  rig.add(screen);

  // A foto entra como arquivo estático e mantém a proporção nativa do painel.
  const loader = new THREE.TextureLoader();
  loader.load(
    PHOTO_URL,
    (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 4);
      screenMat.map = texture;
      screenMat.emissiveMap = texture;
      screenMat.emissiveIntensity = 0.9;
      screenMat.needsUpdate = true;
      placeholder.dispose();
    },
    undefined,
    () => {
      // Sem a foto o painel continua legível com o cartaz desenhado.
      screenMat.map = placeholder;
      screenMat.emissiveMap = placeholder;
    },
  );

  // --- 2. Estrutura industrial -------------------------------------------
  const metal = [];
  const amber = [];
  const red = [];
  const green = [];
  const blue = [];
  const nozzles = [];
  const exhausts = [];

  const beam = (bucket, length, thickness, x, y, z, rotZ = 0, color = '#39434f') => {
    const geometry = new THREE.BoxGeometry(length, thickness, thickness);
    if (rotZ) geometry.rotateZ(rotZ);
    geometry.translate(x, y, z);
    bucket.push(paintGeometry(geometry, color));
  };

  // Traseira opaca: o painel tem frente única, então de costas vê-se a caixa.
  metal.push(paintGeometry(boxAt(PANEL_W + 1.4, PANEL_H + 1.4, 1.5, 0, 0, -0.42), '#232c36'));

  // Moldura perimetral.
  metal.push(paintGeometry(boxAt(PANEL_W + 6.4, 3.2, 3.2, 0, HALF_H + 1.6, 0), '#39434f'));
  metal.push(paintGeometry(boxAt(PANEL_W + 6.4, 3.2, 3.2, 0, -HALF_H - 1.6, 0), '#39434f'));
  metal.push(paintGeometry(boxAt(3.2, PANEL_H + 6.4, 3.2, -HALF_W - 1.6, 0, 0), '#39434f'));
  metal.push(paintGeometry(boxAt(3.2, PANEL_H + 6.4, 3.2, HALF_W + 1.6, 0, 0), '#39434f'));

  // Contraventos em "X" na borda frontal: leem como ferragem industrial.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      beam(metal, 8.4, 1.1, sx * (HALF_W + 0.2), sy * (HALF_H - 2.2), 1.35, sx * sy * 0.78, '#4a5563');
      beam(metal, 8.4, 1.1, sx * (HALF_W + 0.2), sy * (HALF_H - 2.2), 1.35, -sx * sy * 0.78, '#3d4753');
    }
  }

  // Braços de reforço saindo das quatro esquinas.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const arm = new THREE.CylinderGeometry(0.55, 0.42, 11, 8);
      arm.rotateZ(sx * sy * 0.79);
      arm.translate(sx * (HALF_W + 6.6), sy * (HALF_H + 6.2), -1.8);
      metal.push(paintGeometry(arm, '#4d5866'));
      amber.push(
        paintGeometry(new THREE.SphereGeometry(0.85, 8, 6).translate(sx * (HALF_W + 10.5), sy * (HALF_H + 10.1), -1.8), NEON.amber),
      );
    }
  }

  // Cantoneiras diagonais nos quatro cantos.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const plate = new THREE.BoxGeometry(9.6, 1.9, 3.4);
      plate.rotateZ(sx * sy * Math.PI * 0.25);
      plate.translate(sx * (HALF_W - 2.4), sy * (HALF_H - 2.4), 0.6);
      metal.push(paintGeometry(plate, '#4a5563'));
    }
  }

  // Treliça traseira (vigas, montantes e diagonais) — dá volume ao conjunto.
  for (const sy of [-1, 1]) {
    metal.push(paintGeometry(boxAt(PANEL_W + 9, 1.3, 1.3, 0, sy * HALF_H * 0.52, -4.0), '#323c47'));
  }
  for (const sx of [-1, 1]) {
    metal.push(paintGeometry(boxAt(1.2, PANEL_H * 1.02, 1.2, sx * HALF_W * 0.58, 0, -4.0), '#323c47'));
  }
  for (let i = -2; i <= 2; i += 1) {
    for (const sy of [-1, 1]) {
      beam(metal, PANEL_H * 0.46, 0.7, i * 12.5, sy * HALF_H * 0.26, -4.0, (i % 2 === 0 ? 1 : -1) * 0.62, '#2c353f');
    }
  }

  // Torres laterais: seguram as insígnias, antenas e holofotes.
  for (const sx of [-1, 1]) {
    metal.push(paintGeometry(boxAt(3.2, PANEL_H * 0.96, 2.8, sx * (HALF_W + 5.6), 0, -0.6), '#39434f'));
    for (const sy of [-0.34, 0.34]) {
      beam(metal, 7.6, 1.0, sx * (HALF_W + 2.6), sy * PANEL_H, -0.6, sx * 0.72, '#4a5563');
    }
  }

  // Faixa neon interna e frisos externos.
  for (const sy of [-1, 1]) {
    amber.push(paintGeometry(boxAt(PANEL_W - 1.2, 0.34, 0.34, 0, sy * (HALF_H - 0.9), 0.9), NEON.amber));
  }
  for (const sx of [-1, 1]) {
    amber.push(paintGeometry(boxAt(0.34, PANEL_H - 1.2, 0.34, sx * (HALF_W - 0.9), 0, 0.9), NEON.amber));
    blue.push(paintGeometry(boxAt(0.3, PANEL_H * 0.98, 0.3, sx * (HALF_W + 7.4), 0, 0.8), NEON.blue));
  }

  // --- 3. Letreiro arqueado "WELCOME" -------------------------------------
  const archRadius = 46;
  const archHeight = 7;
  const archAngle = 1.35;
  const archY = -2;
  const archTexture = welcomeTexture();
  const archMat = new THREE.MeshStandardMaterial({
    map: archTexture,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: archTexture,
    emissiveIntensity: 0.85,
    roughness: 0.5,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const arch = new THREE.Mesh(arcBandGeometry(archRadius, archHeight, archAngle), archMat);
  arch.name = 'sky-billboard-welcome';
  arch.position.set(0, archY, -0.4);
  rig.add(arch);

  // Pernas do arco até a moldura superior.
  const archLegX = archRadius * Math.sin(archAngle / 2);
  const archLegTop = archY + archRadius * Math.cos(archAngle / 2);
  for (const sx of [-1, 1]) {
    metal.push(
      paintGeometry(
        boxAt(1.8, archLegTop - HALF_H - 1.6, 1.5, sx * archLegX, (archLegTop + HALF_H + 1.6) / 2, -0.4),
        '#4a5563',
      ),
    );
    amber.push(paintGeometry(new THREE.SphereGeometry(0.5, 8, 6).translate(sx * archLegX, archLegTop + 1.1, -0.4), NEON.amber));
  }

  // --- 4. Insígnias circulares e hexagonais ------------------------------
  const sealA = sealTexture({ ring: 'NOVA ILHA · PROCURADOS', core: 'NI', sub: 'PROJETO JUNTOS', tone: NEON.amber });
  const sealB = sealTexture({ ring: 'CIDADE FUTURÍSTICA', core: '2026', sub: 'ARQUIPÉLAGO', tone: PALETTE.cyan });
  const poster = posterTexture();

  const badge = (texture, x, y, radius, side) => {
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: texture,
      emissiveIntensity: 0.9,
      roughness: 0.55,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 36), material);
    mesh.position.set(x, y, 1.4);
    rig.add(mesh);
    // Braço de fixação até a torre lateral.
    beam(metal, Math.abs(x) - HALF_W - 3.4, 1.0, (x + side * (HALF_W + 4.4)) / 2, y, -0.2, 0, '#39434f');
    return mesh;
  };

  badge(sealA, -(HALF_W + 10.5), 8.5, 7.2, -1);
  badge(sealB, HALF_W + 10.5, 8.5, 6.4, 1);
  badge(poster, HALF_W + 9.6, -13.5, 5.4, 1);

  // Hexágonos neon (usados como selos de dados).
  const hexSpecs = [
    { x: -(HALF_W + 9.4), y: -12.5, r: 4.2, color: NEON.green, bucket: green },
    { x: -(HALF_W + 4.6), y: 22.5, r: 3.0, color: NEON.red, bucket: red },
    { x: HALF_W + 4.6, y: -23.5, r: 3.4, color: NEON.blue, bucket: blue },
  ];
  for (const hex of hexSpecs) {
    const geometry = new THREE.CylinderGeometry(hex.r, hex.r, 0.7, 6);
    geometry.rotateX(Math.PI / 2);
    geometry.translate(hex.x, hex.y, 1.6);
    hex.bucket.push(paintGeometry(geometry, hex.color));
    hex.bucket.push(paintGeometry(boxAt(hex.r * 1.1, 0.28, 0.3, hex.x, hex.y + hex.r * 0.42, 1.98), '#ffffff'));
  }

  // --- 5. Antenas, holofotes e luzes de serviço --------------------------
  for (const sx of [-1, 1]) {
    const baseX = sx * (HALF_W + 5.6);
    metal.push(paintGeometry(new THREE.CylinderGeometry(0.22, 0.34, 13, 6).translate(baseX, HALF_H + 9, -1.2), '#4a5563'));
    red.push(paintGeometry(new THREE.SphereGeometry(0.55, 8, 6).translate(baseX, HALF_H + 15.8, -1.2), NEON.red));
    blue.push(paintGeometry(new THREE.SphereGeometry(0.34, 8, 6).translate(baseX + sx * 1.1, HALF_H + 5.4, -1.2), NEON.blue));
  }

  const floodlight = (x, y) => {
    const can = new THREE.CylinderGeometry(0.62, 0.72, 1.9, 10);
    can.rotateX(0.64);
    can.translate(x, y, 2.1);
    metal.push(paintGeometry(can, '#2f3843'));
    blue.push(
      paintGeometry(new THREE.CircleGeometry(0.5, 10).rotateX(0.64 + Math.PI).translate(x, y - 0.86, 2.66), '#dff6ff'),
    );
    const cone = new THREE.ConeGeometry(1.7, 8, 12, 1, true);
    cone.rotateX(0.64);
    cone.translate(x, y - 4.4, 1.4);
    exhausts.push(cone);
  };
  for (const x of [-26, -13, 13, 26]) floodlight(x, HALF_H + 4.2);

  // Fileiras de lâmpadas ao longo das torres laterais.
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 7; i += 1) {
      const color = i % 2 === 0 ? NEON.amber : NEON.red;
      const bucket = i % 2 === 0 ? amber : red;
      bucket.push(
        paintGeometry(boxAt(1.0, 0.6, 0.4, sx * (HALF_W + 7.25), -HALF_H + 8 + i * 6.2, 1.0), color),
      );
    }
  }

  // --- 6. Propulsores anti-gravidade -------------------------------------
  const thrusterSpread = 21;
  for (const x of [-thrusterSpread, 0, thrusterSpread]) {
    const top = -HALF_H - 3.5;
    const bodyY = -HALF_H - 21;

    // Mastro e berço.
    metal.push(paintGeometry(boxAt(2.0, 12, 1.6, x, top - 4.5, -1.2), '#39434f'));
    metal.push(paintGeometry(boxAt(9.2, 1.3, 4.2, x, -HALF_H - 12.2, -1.2), '#4a5563'));

    // Cápsula: corpo torneado + cúpula + cintas.
    metal.push(paintGeometry(new THREE.CylinderGeometry(4.3, 4.7, 8.6, 16).translate(x, bodyY, 0), '#39434f'));
    metal.push(
      paintGeometry(new THREE.SphereGeometry(4.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, bodyY + 4.3, 0), '#4d5866'),
    );
    for (const ry of [-3.1, 0, 3.1]) {
      metal.push(paintGeometry(new THREE.TorusGeometry(4.86, 0.34, 6, 20).rotateX(Math.PI / 2).translate(x, bodyY + ry, 0), '#5c6875'));
    }

    // Grade de proteção da boca do propulsor.
    for (let i = -2; i <= 2; i += 1) {
      metal.push(paintGeometry(boxAt(0.4, 0.6, 8.4, x + i * 1.7, bodyY - 4.6, 0), '#2b333c'));
    }

    // Boca incandescente (disco voltado para baixo).
    nozzles.push(
      paintGeometry(new THREE.CircleGeometry(3.7, 20).rotateX(Math.PI / 2).translate(x, bodyY - 4.95, 0), '#ffd9a0'),
    );
    nozzles.push(
      paintGeometry(new THREE.TorusGeometry(4.0, 0.32, 6, 20).rotateX(Math.PI / 2).translate(x, bodyY - 4.9, 0), '#ff9a3c'),
    );

    // Cone de exaustão que desce do propulsor.
    exhausts.push(new THREE.ConeGeometry(4.4, 15, 16, 1, true).translate(x, bodyY - 12.6, 0));
  }

  // Halos aditivos sob as bocas: leem como o brilho quente do empuxo.
  const exhaustSprite = exhaustSpriteTexture();
  const halos = [];
  for (const x of [-thrusterSpread, 0, thrusterSpread]) {
    const halo = new THREE.PlaneGeometry(17, 17);
    halo.rotateX(Math.PI / 2);
    halo.translate(x, -HALF_H - 21 - 5.5, 0);
    halos.push(halo);
  }
  const haloMat = new THREE.MeshBasicMaterial({
    map: exhaustSprite,
    color: '#ffb15c',
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const haloMesh = mergeToMesh(halos, haloMat, 'sky-billboard-halos');
  haloMesh.renderOrder = 2;

  const metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.74 });
  const metalMesh = mergeToMesh(metal, metalMat, 'sky-billboard-structure');
  metalMesh.castShadow = false;

  const neonBuckets = [
    { bucket: amber, color: NEON.amber, name: 'sky-billboard-neon-amber' },
    { bucket: red, color: NEON.red, name: 'sky-billboard-neon-red' },
    { bucket: green, color: NEON.green, name: 'sky-billboard-neon-green' },
    { bucket: blue, color: NEON.blue, name: 'sky-billboard-neon-blue' },
  ];
  const neonMeshes = neonBuckets.map(({ bucket, color, name }) => {
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: '#ffffff',
      emissive: color,
      emissiveIntensity: 1.5,
      roughness: 0.28,
      metalness: 0.2,
    });
    if (lighting) lighting.registerEmissive(material, 'neon');
    return mergeToMesh(bucket, material, name);
  });

  const nozzleMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#ffffff',
    emissive: '#ff8a1e',
    emissiveIntensity: 2.2,
    roughness: 0.3,
    metalness: 0.1,
  });
  const nozzleMesh = mergeToMesh(nozzles, nozzleMat, 'sky-billboard-nozzles');

  const exhaustMat = new THREE.MeshBasicMaterial({
    color: '#ff9a3c',
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const exhaustMesh = mergeToMesh(exhausts, exhaustMat, 'sky-billboard-exhaust');
  exhaustMesh.renderOrder = 2;

  rig.add(metalMesh, ...neonMeshes, nozzleMesh, exhaustMesh, haloMesh);
  // --- 7. Partículas de exaustão -----------------------------------------
  const PARTICLE_COUNT = 132;
  const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
  const particleData = [];
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    const x = [-thrusterSpread, 0, thrusterSpread][i % 3];
    particleData.push({
      x,
      y: -HALF_H - 27 - random() * 26,
      z: (random() - 0.5) * 6,
      fall: 3.2 + random() * 3.6,
      drift: 0.35 + random() * 0.7,
      phase: random() * Math.PI * 2,
    });
  }

  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particleMat = new THREE.PointsMaterial({
    map: exhaustSprite,
    color: '#ffb35c',
    size: 6.0,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const particles = new THREE.Points(particleGeometry, particleMat);
  particles.name = 'sky-billboard-exhaust-particles';
  particles.frustumCulled = false;
  rig.add(particles);

  // --- 8. Animação --------------------------------------------------------
  let elapsed = 0;
  const particleTop = -HALF_H - 25;
  const particleBottom = -HALF_H - 46;

  function update(delta) {
    elapsed += delta;
    const t = elapsed;
    const blend = lighting?.getBlend?.() ?? 0;

    // Patrulha: desliza ~26 m no eixo da avenida, volta e vira levemente.
    const swing = Math.sin(t * PATROL.speed);
    group.position.x = ANCHOR.x + swing * PATROL.x;
    group.position.z = ANCHOR.z + PATROL.zCenterOffset + swing * PATROL.z;
    stage.rotation.y = Math.cos(t * PATROL.speed) * PATROL.yaw;

    // Flutuação lenta: o conjunto sobe/desce e inclina menos de 1,2°.
    stage.position.y = Math.sin(t * 0.42) * 1.9;
    stage.rotation.z = Math.sin(t * 0.31) * 0.02;
    stage.rotation.x = TILT + Math.sin(t * 0.37) * 0.012;

    // Brilho do painel: constante à noite, realçado pelo sol durante o dia.
    screenMat.emissiveIntensity = 0.72 + blend * 0.4;

    // Propulsores pulsando em fases levemente diferentes.
    nozzleMat.emissiveIntensity = 1.85 + Math.sin(t * 3.1) * 0.45 + blend * 0.6;
    exhaustMat.opacity = 0.18 + Math.sin(t * 2.6 + 0.6) * 0.05 + blend * 0.06;
    haloMat.opacity = 0.42 + Math.sin(t * 2.9 + 1.1) * 0.12 + blend * 0.16;

    // Insígnias respiram devagar.
    archMat.emissiveIntensity = 0.78 + Math.sin(t * 1.4) * 0.1;
    for (let i = 0; i < neonMeshes.length; i += 1) {
      neonMeshes[i].material.emissiveIntensity = 1.3 + Math.sin(t * 1.7 + i * 1.3) * 0.28 + blend * 0.35;
    }

    // Exaustão: partículas caem, esfriam e reaparecem na boca dos propulsores.
    const attr = particleGeometry.attributes.position;
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const p = particleData[i];
      p.y -= p.fall * delta;
      if (p.y < particleBottom) p.y = particleTop;
      const sway = Math.sin(t * p.drift * 2.4 + p.phase) * 1.5;
      attr.setXYZ(i, p.x + sway, p.y, p.z + Math.cos(t * p.drift * 1.8 + p.phase) * 1.1);
    }
    attr.needsUpdate = true;
    particleMat.opacity = 0.55 + Math.sin(t * 2.2) * 0.12 + blend * 0.12;
  }

  update(0);

  return {
    group,
    stage,
    screen,
    update,
    stats: {
      panel: { width: PANEL_W, height: PANEL_H },
      altitude: ANCHOR.y,
      position: { ...ANCHOR },
      patrol: { ...PATROL, metersX: PATROL.x * 2, periodSeconds: +(2 * Math.PI / PATROL.speed).toFixed(1) },
    },
  };
}
