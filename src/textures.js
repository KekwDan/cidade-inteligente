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

  ctx.fillStyle = '#252b36';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 14);
  paintBlotches(ctx, size, random, 10, '14, 18, 24', 0.18);

  // Microtextura sutil de pavimento composto
  for (let i = 0; i < 900; i += 1) {
    const x = random() * size;
    const y = random() * size;
    const r = 0.5 + random() * 1.1;
    const v = Math.round(48 + random() * 44);
    ctx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 12}, 0.2)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function createSidewalkCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);
  const cells = 4;
  const step = size / cells;

  ctx.fillStyle = '#b4bcc6';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 10);

  for (let x = 0; x < cells; x += 1) {
    for (let y = 0; y < cells; y += 1) {
      const tone = Math.round((random() - 0.5) * 12);
      ctx.fillStyle = `rgba(${176 + tone}, ${184 + tone}, ${196 + tone}, 0.2)`;
      ctx.fillRect(x * step, y * step, step, step);
    }
  }

  ctx.strokeStyle = 'rgba(72, 82, 96, 0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= cells; i += 1) {
    const p = Math.min(size - 1.5, i * step);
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

  const techPair = createFacadePair(CITY.seed + 101, {
    cols: 2,
    rows: 2,
    baseHex: '#cfd9e3',
    glassTop: '#244963',
    glassBottom: '#172b3d',
    glowColors: ['#70eeff', '#a8f6ff', '#ffe29c', '#5ce0d8'],
    litChance: 0.62,
  });

  const commercialPair = createFacadePair(CITY.seed + 202, {
    cols: 2,
    rows: 2,
    baseHex: '#dce2e8',
    glassTop: '#2e5870',
    glassBottom: '#1c3647',
    glowColors: ['#8cf2ff', '#ffd584', '#ff98be', '#9effe8'],
    litChance: 0.72,
  });

  const residentialPair = createFacadePair(CITY.seed + 303, {
    cols: 2,
    rows: 2,
    baseHex: '#e6e9ec',
    glassTop: '#3e5e73',
    glassBottom: '#293e4e',
    glowColors: ['#ffdfa6', '#ffe9c2', '#a8efff'],
    litChance: 0.56,
  });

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
    waterNormal: linearFromCanvas(createWaterNormalCanvas(CITY.seed + 66)),
    foam: fromCanvas(createFoamCanvas()),
  };
}
