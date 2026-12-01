import * as THREE from 'three';
import { mulberry32 } from './lib/random.js';
import { CITY } from './config.js';

// Quantos metros cada repetição de textura cobre no mundo.
export const TILE = {
  asphalt: 7,
  sidewalk: 4,
  lot: 8,
  ground: 14,
  sand: 8,
  boardwalk: 5,
};

function createCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function paintGrain(ctx, size, random, amount) {
  const image = ctx.getImageData(0, 0, size, size);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (random() - 0.5) * amount;
    data[i] = Math.max(0, Math.min(255, data[i] + n));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
  }
  ctx.putImageData(image, 0, 0);
}

function paintBlotches(ctx, size, random, count, color, alpha) {
  for (let i = 0; i < count; i += 1) {
    const radius = size * (0.06 + random() * 0.16);
    const x = radius + random() * (size - radius * 2);
    const y = radius + random() * (size - radius * 2);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(${color}, ${(alpha * (0.6 + random() * 0.6)).toFixed(3)})`);
    gradient.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function createAsphaltCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  // Asfalto escuro e encorpado, com agregado visível e manchas de desgaste.
  ctx.fillStyle = '#1d2127';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 16);
  paintBlotches(ctx, size, random, 14, '12, 15, 19', 0.22);
  paintBlotches(ctx, size, random, 8, '58, 62, 70', 0.1);

  for (let i = 0; i < 2400; i += 1) {
    const x = random() * size;
    const y = random() * size;
    const r = 0.4 + random() * 1.3;
    const v = Math.round(58 + random() * 60);
    ctx.fillStyle = `rgba(${v}, ${v + 3}, ${v + 8}, ${(0.12 + random() * 0.2).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

// Calçada portuguesa: mosaico de pedra clara com ondas em basalto escuro.
function createSidewalkCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  ctx.fillStyle = '#e6dcc6';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 12);

  // Desenho de ondas (motivo clássico das calçadas de Recife e Copacabana).
  for (const phase of [0, Math.PI]) {
    ctx.strokeStyle = 'rgba(52, 52, 56, 0.62)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 3) {
      const y = size / 2 + Math.sin((x / size) * Math.PI * 3 + phase) * size * 0.24;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Juntas entre as pedras
  ctx.strokeStyle = 'rgba(140, 130, 110, 0.22)';
  ctx.lineWidth = 1;
  const cells = 8;
  const step = size / cells;
  for (let i = 0; i <= cells; i += 1) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  return canvas;
}

function createLotCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  ctx.fillStyle = '#8b94a0';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 12);

  ctx.strokeStyle = 'rgba(54, 62, 74, 0.24)';
  ctx.lineWidth = 2;
  const step = size / 4;
  for (let i = 0; i <= 4; i += 1) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  return canvas;
}

function createGroundCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  ctx.fillStyle = '#3f5a50';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 16);
  paintBlotches(ctx, size, random, 14, '28, 44, 38', 0.16);
  paintBlotches(ctx, size, random, 10, '72, 110, 92', 0.14);
  return canvas;
}

// Deck tecnológico da esplanada costeira: painéis modulares compostos.
function createBoardwalkCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);
  const planks = 8;
  const step = size / planks;

  ctx.fillStyle = '#7b8794';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < planks; i += 1) {
    const tone = Math.round((random() - 0.5) * 14);
    ctx.fillStyle = `rgb(${120 + tone}, ${132 + tone}, ${146 + tone})`;
    ctx.fillRect(0, i * step, size, step);
  }
  paintGrain(ctx, size, random, 10);

  ctx.strokeStyle = 'rgba(42, 52, 64, 0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < planks; i += 1) {
    const y = i * step;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    const joint = i % 2 === 0 ? size * 0.5 : size * 0.25;
    ctx.beginPath();
    ctx.moveTo(joint, y);
    ctx.lineTo(joint, y + step);
    ctx.stroke();
  }
  return canvas;
}

// Areia natural de praia (amarelo dourado realista com variação de grãos).
function createSandCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  ctx.fillStyle = '#e4cb8e';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 22);
  paintBlotches(ctx, size, random, 14, '196, 166, 102', 0.2);
  paintBlotches(ctx, size, random, 10, '246, 232, 188', 0.18);

  for (let i = 0; i < 1400; i += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 0.4 + random() * 1.0;
    const v = 218 + Math.round(random() * 34);
    ctx.fillStyle = `rgba(${v}, ${v - 20}, ${v - 68}, ${(0.16 + random() * 0.26).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

// Fachada modular futurística: gera par albedo + mapa emissivo sincronizado
// para que janelas acendam seletivamente no modo noturno sem iluminar pilares.
function createFacadePair(seed, { cols, rows, baseHex, glassTop, glassBottom, glowColors, litChance }) {
  const size = 256;
  const albedo = createCanvas(size);
  const emissive = createCanvas(size);
  const actx = albedo.getContext('2d');
  const ectx = emissive.getContext('2d');
  const random = mulberry32(seed);

  actx.fillStyle = baseHex;
  actx.fillRect(0, 0, size, size);
  paintGrain(actx, size, random, 6);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  const cw = size / cols;
  const ch = size / rows;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const padX = cw * 0.15;
      const padY = ch * 0.17;
      const wx = c * cw + padX;
      const wy = r * ch + padY;
      const ww = cw - padX * 2;
      const wh = ch - padY * 2;

      const grad = actx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, glassTop);
      grad.addColorStop(1, glassBottom);
      actx.fillStyle = grad;
      actx.fillRect(wx, wy, ww, wh);

      // Moldura metálica sutil
      actx.strokeStyle = 'rgba(220, 234, 246, 0.28)';
      actx.lineWidth = 2;
      actx.strokeRect(wx, wy, ww, wh);

      if (random() < litChance) {
        const glow = glowColors[Math.floor(random() * glowColors.length)];
        ectx.fillStyle = glow;
        ectx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }

  return { albedo, emissive };
}

// Casario histórico (Recife Antigo): reboco claro, janelas altas com venezianas
// e cimalha. A textura é neutra de propósito: a cor vem do vertexColor de cada
// fachada (turquesa, ocre, terracota, verde-água, branco).
function createHistoricPair(seed) {
  const size = 256;
  const albedo = createCanvas(size);
  const emissive = createCanvas(size);
  const actx = albedo.getContext('2d');
  const ectx = emissive.getContext('2d');
  const random = mulberry32(seed);

  actx.fillStyle = '#f6f0e4';
  actx.fillRect(0, 0, size, size);
  paintGrain(actx, size, random, 8);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  const cols = 3;
  const rows = 2;
  const cw = size / cols;
  const ch = size / rows;

  // Cimalha / cornija superior
  actx.fillStyle = '#e9e0cd';
  actx.fillRect(0, 0, size, size * 0.07);
  actx.fillStyle = 'rgba(120, 108, 88, 0.35)';
  actx.fillRect(0, size * 0.07, size, 3);

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const ww = cw * 0.42;
      const wh = ch * 0.56;
      const wx = c * cw + (cw - ww) / 2;
      const wy = r * ch + ch * 0.26;

      // Moldura branca
      actx.fillStyle = '#fbf7ec';
      actx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);

      // Vidro escuro
      const grad = actx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      grad.addColorStop(0, '#3d5561');
      grad.addColorStop(0.55, '#26363f');
      grad.addColorStop(1, '#1b262d');
      actx.fillStyle = grad;
      actx.fillRect(wx, wy, ww, wh);

      // Venezianas semiabertas
      actx.fillStyle = 'rgba(58, 74, 78, 0.95)';
      actx.fillRect(wx, wy, ww * 0.26, wh);
      actx.fillRect(wx + ww * 0.74, wy, ww * 0.26, wh);
      actx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      actx.lineWidth = 1;
      for (let k = 0; k < 6; k += 1) {
        const ly = wy + (k / 6) * wh;
        actx.beginPath();
        actx.moveTo(wx, ly);
        actx.lineTo(wx + ww * 0.26, ly);
        actx.stroke();
      }

      // Peitoril
      actx.fillStyle = '#e2d7c2';
      actx.fillRect(wx - 6, wy + wh + 4, ww + 12, 4);

      if (random() < 0.45) {
        ectx.fillStyle = random() < 0.5 ? '#ffd89a' : '#ffe9c6';
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }

  return { albedo, emissive };
}

// Telhas cerâmicas laranja em fiadas sobrepostas.
function createTileRoofCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);
  const rows = 8;
  const rowH = size / rows;

  ctx.fillStyle = '#b5532f';
  ctx.fillRect(0, 0, size, size);

  for (let r = 0; r < rows; r += 1) {
    const y = r * rowH;
    const cols = 10;
    const colW = size / cols;
    const offset = (r % 2) * colW * 0.5;
    for (let c = -1; c <= cols; c += 1) {
      const x = c * colW + offset;
      const tone = 0.82 + random() * 0.36;
      const red = Math.round(201 * tone);
      const green = Math.round(96 * tone);
      const blue = Math.round(58 * tone);
      const grad = ctx.createLinearGradient(x, y, x, y + rowH);
      grad.addColorStop(0, `rgb(${Math.min(255, red + 26)}, ${Math.min(255, green + 20)}, ${blue + 14})`);
      grad.addColorStop(0.7, `rgb(${red}, ${green}, ${blue})`);
      grad.addColorStop(1, `rgb(${Math.round(red * 0.72)}, ${Math.round(green * 0.68)}, ${Math.round(blue * 0.7)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x + 1, y, colW - 2, rowH + 2, [0, 0, colW * 0.28, colW * 0.28]);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(72, 34, 20, 0.28)';
    ctx.fillRect(0, y + rowH - 2, size, 2);
  }

  paintGrain(ctx, size, random, 10);
  return canvas;
}

// Armazém portuário: chapa metálica ondulada com portões e faixa de cais.
function createWarehouseCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  ctx.fillStyle = '#d8d2c4';
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 8) {
    const shade = 0.9 + random() * 0.16;
    ctx.fillStyle = `rgba(${Math.round(150 * shade)}, ${Math.round(146 * shade)}, ${Math.round(136 * shade)}, 0.42)`;
    ctx.fillRect(x, 0, 4, size);
  }
  paintGrain(ctx, size, random, 10);

  // Portões metálicos escuros
  for (const [gx, gw] of [[size * 0.1, size * 0.24], [size * 0.58, size * 0.3]]) {
    ctx.fillStyle = '#3c4148';
    ctx.fillRect(gx, size * 0.34, gw, size * 0.6);
    ctx.strokeStyle = 'rgba(220, 226, 232, 0.28)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 5; k += 1) {
      const ly = size * 0.34 + (k / 5) * size * 0.6;
      ctx.beginPath();
      ctx.moveTo(gx, ly);
      ctx.lineTo(gx + gw, ly);
      ctx.stroke();
    }
  }

  ctx.fillStyle = 'rgba(60, 58, 52, 0.35)';
  ctx.fillRect(0, size * 0.3, size, 4);
  return canvas;
}

// Rosa dos Ventos de Cícero Dias (Marco Zero): mosaico radial colorido.
function createRosaCanvas(seed) {
  const size = 512;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#efe6d3';
  ctx.fillRect(0, 0, size, size);

  const rings = [
    { r: 0.5, color: '#2f8fb5' },
    { r: 0.44, color: '#f0e2c4' },
    { r: 0.38, color: '#d9694f' },
    { r: 0.3, color: '#f3e7cd' },
    { r: 0.22, color: '#e8b63c' },
    { r: 0.14, color: '#2fb3b0' },
    { r: 0.07, color: '#f7f1e0' },
  ];
  for (const ring of rings) {
    ctx.fillStyle = ring.color;
    ctx.beginPath();
    ctx.arc(cx, cy, size * ring.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Raios do mosaico
  const wedgeColors = ['#2fb3b0', '#e8b63c', '#d9694f', '#5fb6dd', '#9fd9c8', '#f4efe6'];
  for (let i = 0; i < 60; i += 1) {
    const a0 = (i / 60) * Math.PI * 2;
    const a1 = ((i + 1) / 60) * Math.PI * 2;
    ctx.fillStyle = wedgeColors[i % wedgeColors.length];
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, size * 0.5, a0, a1);
    ctx.closePath();
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Rosa dos ventos de oito pontas
  for (let k = 0; k < 8; k += 1) {
    const angle = (k / 8) * Math.PI * 2 - Math.PI / 2;
    const length = k % 2 === 0 ? size * 0.46 : size * 0.3;
    const half = k % 2 === 0 ? size * 0.045 : size * 0.028;
    const tipX = cx + Math.cos(angle) * length;
    const tipZ = cy + Math.sin(angle) * length;
    const perpX = Math.cos(angle + Math.PI / 2) * half;
    const perpZ = Math.sin(angle + Math.PI / 2) * half;
    ctx.fillStyle = k % 2 === 0 ? '#f6efe0' : '#2b4a55';
    ctx.beginPath();
    ctx.moveTo(tipX, tipZ);
    ctx.lineTo(cx + perpX, cy + perpZ);
    ctx.lineTo(cx - perpX, cy - perpZ);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#f7f1e0';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.05, 0, Math.PI * 2);
  ctx.fill();

  // Junta das pedras do mosaico
  ctx.strokeStyle = 'rgba(70, 62, 50, 0.16)';
  ctx.lineWidth = 1.5;
  for (let r = size * 0.06; r < size * 0.5; r += size * 0.05) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  paintGrain(ctx, size, random, 8);
  return canvas;
}

function createWaterNormalCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  const waves = [];
  for (const freq of [3, 5, 8]) {
    waves.push({ freq, axis: 'x', amp: 0.4 + random() * 0.5, phase: random() * Math.PI * 2 });
  }
  for (const freq of [2, 4, 7]) {
    waves.push({ freq, axis: 'y', amp: 0.4 + random() * 0.5, phase: random() * Math.PI * 2 });
  }

  const TAU = Math.PI * 2;
  const height = (x, y) => {
    let h = 0;
    for (const wave of waves) {
      const phase = wave.axis === 'x'
        ? (TAU * wave.freq * x) / size
        : (TAU * wave.freq * y) / size;
      h += wave.amp * Math.sin(phase + wave.phase);
    }
    return h;
  };

  const image = ctx.createImageData(size, size);
  const strength = 2.2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const nx = (height(x - 1, y) - height(x + 1, y)) * strength;
      const ny = (height(x, y - 1) - height(x, y + 1)) * strength;
      const nz = 1;
      const length = Math.hypot(nx, ny, nz);
      const index = (y * size + x) * 4;
      image.data[index] = Math.round(((nx / length) * 0.5 + 0.5) * 255);
      image.data[index + 1] = Math.round(((ny / length) * 0.5 + 0.5) * 255);
      image.data[index + 2] = Math.round(((nz / length) * 0.5 + 0.5) * 255);
      image.data[index + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function createFoamCanvas() {
  const width = 64;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, 'rgba(220, 250, 255, 0)');
  gradient.addColorStop(0.35, 'rgba(220, 250, 255, 0.78)');
  gradient.addColorStop(0.55, 'rgba(235, 252, 255, 0.92)');
  gradient.addColorStop(0.75, 'rgba(200, 244, 255, 0.42)');
  gradient.addColorStop(1, 'rgba(200, 244, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  return canvas;
}

export function createCityTextures(renderer) {
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  const fromCanvas = (canvas) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, maxAnisotropy);
    return texture;
  };

  const linearFromCanvas = (canvas) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, maxAnisotropy);
    return texture;
  };

  // Fachadas neutras: o vertexColor de cada volume define o tom final, então
  // vidro espelhado, concreto claro e casario colorido compartilham a textura.
  const techPair = createFacadePair(CITY.seed + 101, {
    cols: 2,
    rows: 3,
    baseHex: '#eef3f7',
    glassTop: '#d5e7f2',
    glassBottom: '#b3ccdb',
    glowColors: ['#ffd9a0', '#ffe9c6', '#bfe9ff', '#ffe0b8'],
    litChance: 0.6,
  });

  const commercialPair = createFacadePair(CITY.seed + 202, {
    cols: 2,
    rows: 2,
    baseHex: '#f6f0e4',
    glassTop: '#b9ccd6',
    glassBottom: '#94aab8',
    glowColors: ['#ffd89a', '#ffe6bf', '#ffc9d6', '#c8f2ec'],
    litChance: 0.7,
  });

  const residentialPair = createFacadePair(CITY.seed + 303, {
    cols: 2,
    rows: 2,
    baseHex: '#f3ece0',
    glassTop: '#c3d4dd',
    glassBottom: '#a3b8c4',
    glowColors: ['#ffdfa6', '#ffe9c2', '#ffeccd'],
    litChance: 0.54,
  });

  const historicPair = createHistoricPair(CITY.seed + 404);

  return {
    asphalt: fromCanvas(createAsphaltCanvas(CITY.seed + 11)),
    sidewalk: fromCanvas(createSidewalkCanvas(CITY.seed + 22)),
    lot: fromCanvas(createLotCanvas(CITY.seed + 33)),
    ground: fromCanvas(createGroundCanvas(CITY.seed + 44)),
    sand: fromCanvas(createSandCanvas(CITY.seed + 55)),
    boardwalk: fromCanvas(createBoardwalkCanvas(CITY.seed + 77)),
    techFacade: fromCanvas(techPair.albedo),
    techEmissive: fromCanvas(techPair.emissive),
    commercialFacade: fromCanvas(commercialPair.albedo),
    commercialEmissive: fromCanvas(commercialPair.emissive),
    residentialFacade: fromCanvas(residentialPair.albedo),
    residentialEmissive: fromCanvas(residentialPair.emissive),
    historicFacade: fromCanvas(historicPair.albedo),
    historicEmissive: fromCanvas(historicPair.emissive),
    tileRoof: fromCanvas(createTileRoofCanvas(CITY.seed + 505)),
    warehouse: fromCanvas(createWarehouseCanvas(CITY.seed + 606)),
    rosa: fromCanvas(createRosaCanvas(CITY.seed + 707)),
    waterNormal: linearFromCanvas(createWaterNormalCanvas(CITY.seed + 66)),
    foam: fromCanvas(createFoamCanvas()),
  };
}
