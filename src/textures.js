import * as THREE from 'three';
import { mulberry32 } from './lib/random.js';
import { CITY } from './config.js';

// Quantos metros cada repetição de textura cobre no mundo.
export const TILE = {
  asphalt: 7,
  sidewalk: 3, // 4x4 lajotas por repetição -> lajota de 0.75 m
  lot: 8,
  ground: 12,
  sand: 6,
  boardwalk: 4,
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
  const size = 512;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  ctx.fillStyle = '#34383d';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 24);
  paintBlotches(ctx, size, random, 18, '18, 20, 24', 0.16);

  // Agregado graúdo
  for (let i = 0; i < 3200; i += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 0.5 + random() * 1.6;
    const value = Math.round(58 + random() * 86);
    ctx.fillStyle = `rgba(${value}, ${value}, ${value + 4}, ${(0.14 + random() * 0.26).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

function createSidewalkCanvas(seed) {
  const size = 512;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);
  const cells = 4;
  const step = size / cells;

  ctx.fillStyle = '#b8b2a7';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 18);

  // Variação de tom por lajota
  for (let x = 0; x < cells; x += 1) {
    for (let y = 0; y < cells; y += 1) {
      const tone = Math.round((random() - 0.5) * 16);
      ctx.fillStyle = `rgba(${128 + tone}, ${124 + tone}, ${116 + tone}, 0.14)`;
      ctx.fillRect(x * step, y * step, step, step);
    }
  }

  // Junta entre lajotas
  ctx.strokeStyle = 'rgba(96, 91, 83, 0.55)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= cells; i += 1) {
    const p = Math.min(size - 2, i * step);
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  paintBlotches(ctx, size, random, 6, '70, 66, 60', 0.1);
  return canvas;
}

function createLotCanvas(seed) {
  const size = 512;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  ctx.fillStyle = '#8d8880';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 22);
  paintBlotches(ctx, size, random, 12, '58, 54, 48', 0.14);
  return canvas;
}

function createGroundCanvas(seed) {
  const size = 512;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  ctx.fillStyle = '#5e6a51';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 26);
  paintBlotches(ctx, size, random, 22, '38, 46, 33', 0.16);
  paintBlotches(ctx, size, random, 10, '108, 118, 84', 0.12);
  return canvas;
}

// Lona do circo: listras verticais que, no cone, saem radiais.
function createCircusCanvas() {
  const width = 256;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const colors = ['#b8473f', '#efe4d3'];
  const stripes = 8;
  const step = width / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = colors[i % 2];
    ctx.fillRect(i * step, 0, step + 1, height);
  }

  const shading = ctx.createLinearGradient(0, 0, 0, height);
  shading.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  shading.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  shading.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  ctx.fillStyle = shading;
  ctx.fillRect(0, 0, width, height);

  return canvas;
}

// Fachada: uma janela por repetição (≈3,2 m de largura por pavimento). A cor
// de cada prédio vem das vertex colors, então a textura fica neutra.
function createFacadeCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  ctx.fillStyle = '#f2eee5';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 8);

  const wx = size * 0.24;
  const wy = size * 0.18;
  const ww = size * 0.52;
  const wh = size * 0.56;

  const glass = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
  glass.addColorStop(0, '#5d6d7a');
  glass.addColorStop(0.55, '#3d4a55');
  glass.addColorStop(1, '#2e3942');
  ctx.fillStyle = glass;
  ctx.fillRect(wx, wy, ww, wh);

  ctx.strokeStyle = '#cfc7b8';
  ctx.lineWidth = 7;
  ctx.strokeRect(wx, wy, ww, wh);
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.45);
  ctx.lineTo(wx + ww, wy + wh * 0.45);
  ctx.stroke();

  ctx.fillStyle = '#ded7c9';
  ctx.fillRect(wx - 8, wy + wh, ww + 16, 9);

  return canvas;
}

// Deck do calçadão: tábuas corridas no sentido do passeio, com juntas curtas
// alternadas para a madeira não parecer uma peça única.
function createBoardwalkCanvas(seed) {
  const size = 512;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);
  const planks = 14;
  const step = size / planks;

  ctx.fillStyle = '#9a6f47';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < planks; i += 1) {
    const tone = Math.round((random() - 0.5) * 28);
    ctx.fillStyle = `rgb(${154 + tone}, ${110 + Math.round(tone * 0.8)}, ${70 + Math.round(tone * 0.6)})`;
    ctx.fillRect(0, i * step, size, step);
  }

  paintGrain(ctx, size, random, 16);

  ctx.strokeStyle = 'rgba(58, 38, 22, 0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i < planks; i += 1) {
    const y = i * step;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    const joint = i % 2 === 0 ? size * 0.5 : size * 0.17;
    ctx.beginPath();
    ctx.moveTo(joint, y);
    ctx.lineTo(joint, y + step);
    ctx.stroke();
  }

  paintBlotches(ctx, size, random, 8, '68, 44, 26', 0.1);
  return canvas;
}

function createSandCanvas(seed) {
  const size = 512;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  ctx.fillStyle = '#d8c8a2';
  ctx.fillRect(0, 0, size, size);
  paintGrain(ctx, size, random, 26);
  paintBlotches(ctx, size, random, 14, '176, 156, 118', 0.2);
  paintBlotches(ctx, size, random, 10, '238, 228, 200', 0.16);

  // Grãos mais claros e conchas
  for (let i = 0; i < 2200; i += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 0.4 + random() * 1.2;
    const v = 210 + Math.round(random() * 40);
    ctx.fillStyle = `rgba(${v}, ${v - 12}, ${v - 40}, ${(0.15 + random() * 0.3).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

// Normal map de ondulação: ondas periódicas em X e Y para repetir sem costura.
function createWaterNormalCanvas(seed) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const random = mulberry32(seed);

  const waves = [];
  const freqsX = [3, 5, 8];
  const freqsY = [2, 4, 7];
  for (const freq of freqsX) {
    waves.push({ freq, axis: 'x', amp: 0.4 + random() * 0.5, phase: random() * Math.PI * 2 });
  }
  for (const freq of freqsY) {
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
  const strength = 2.4;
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

// Espuma: gradiente de alfa atravessando a faixa (some nas duas bordas).
function createFoamCanvas() {
  const width = 64;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gradient.addColorStop(0.34, 'rgba(255, 255, 255, 0.85)');
  gradient.addColorStop(0.52, 'rgba(255, 255, 255, 0.95)');
  gradient.addColorStop(0.72, 'rgba(255, 255, 255, 0.5)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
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

  const normalFromCanvas = (canvas) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, maxAnisotropy);
    return texture;
  };

  return {
    asphalt: fromCanvas(createAsphaltCanvas(CITY.seed + 11)),
    sidewalk: fromCanvas(createSidewalkCanvas(CITY.seed + 22)),
    lot: fromCanvas(createLotCanvas(CITY.seed + 33)),
    ground: fromCanvas(createGroundCanvas(CITY.seed + 44)),
    sand: fromCanvas(createSandCanvas(CITY.seed + 55)),
    boardwalk: fromCanvas(createBoardwalkCanvas(CITY.seed + 77)),
    facade: fromCanvas(createFacadeCanvas(CITY.seed + 88)),
    circus: (() => {
      const texture = fromCanvas(createCircusCanvas());
      texture.repeat.set(5, 1);
      return texture;
    })(),
    waterNormal: normalFromCanvas(createWaterNormalCanvas(CITY.seed + 66)),
    foam: fromCanvas(createFoamCanvas()),
  };
}
