import * as THREE from 'three';
import { ISLAND, PALETTE, THEMES } from '../config.js';
import { ringRibbon, scaleUV } from '../lib/geometry.js';
import { TILE } from '../textures.js';
import { islandOffsetAt, islandRadiusAt } from './islandShape.js';

export { WATER_Y };

// Raio externo da esplanada onde começa a borda da ilha.
const COAST_BASE = ISLAND.landRadius + ISLAND.boardwalkWidth;

// Acostamento / muralha de contenção ao redor de toda a ilha:
// onde não há praia (leste, norte e oeste), desce direto até o mar sem areia.
const SEAWALL_PROFILE = [
  { r: 0, y: ISLAND.deckHeight },
  { r: 0.9, y: ISLAND.deckHeight },
  { r: 1.6, y: -0.75 },
  { r: 4.5, y: -0.95 },
  { r: 5.4, y: -2.0 },
  { r: 7.2, y: WATER_Y - 1.2 },
];

// Faixa de praia sul ampliada; perfil e superfície vêm do módulo `beach.js`.
import {
  BEACH_ARC_END,
  BEACH_ARC_START,
  BEACH_ROWS,
  BEACH_SEGMENTS,
  WATER_ROW,
  WATER_Y,
  beachRowPoint,
  seabedDepthAt,
} from './beach.js';

const SAND_DRY = new THREE.Color(1.04, 1.0, 0.93);
const SAND_WET = new THREE.Color(0.58, 0.61, 0.65);

function createSouthBeachGeometry(segments = BEACH_SEGMENTS, rows = BEACH_ROWS) {
  const cols = segments + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const colors = new Float32Array(cols * rows * 3);
  const color = new THREE.Color();

  for (let c = 0; c < cols; c += 1) {
    const u = c / segments;
    const theta = THREE.MathUtils.lerp(BEACH_ARC_START, BEACH_ARC_END, u);
    // Variação sutil de tom ao longo da praia (não altera o relevo).
    const grain = 1 + 0.045 * Math.sin(theta * 11.3) + 0.03 * Math.sin(theta * 29.7);

    for (let r = 0; r < rows; r += 1) {
      const idx = c * rows + r;
      const point = beachRowPoint(theta, r);
      const dry = THREE.MathUtils.smoothstep(point.y, WATER_Y + 0.02, WATER_Y + 1.05);

      positions[idx * 3] = point.x;
      positions[idx * 3 + 1] = point.y;
      positions[idx * 3 + 2] = point.z;
      uvs[idx * 2] = point.x / TILE.sand;
      uvs[idx * 2 + 1] = point.z / TILE.sand;

      color.copy(SAND_WET).lerp(SAND_DRY, dry).multiplyScalar(grain);
      colors[idx * 3] = color.r;
      colors[idx * 3 + 1] = color.g;
      colors[idx * 3 + 2] = color.b;
    }
  }

  const indices = [];
  for (let c = 0; c < cols - 1; c += 1) {
    for (let r = 0; r < rows - 1; r += 1) {
      const a = c * rows + r;
      const b = (c + 1) * rows + r;
      const d = c * rows + r + 1;
      const e = (c + 1) * rows + r + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Espuma acompanhando exatamente a linha d'água calculada no perfil.
function createSouthFoamGeometry(segments = 96) {
  const cols = segments + 1;
  const rows = 2;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  for (let c = 0; c < cols; c += 1) {
    const u = c / segments;
    const theta = THREE.MathUtils.lerp(BEACH_ARC_START + 0.02, BEACH_ARC_END - 0.02, u);

    for (let r = 0; r < rows; r += 1) {
      const idx = c * rows + r;
      const point = beachRowPoint(theta, r === 0 ? WATER_ROW - 2.4 : WATER_ROW + 2.2);
      positions[idx * 3] = point.x;
      positions[idx * 3 + 1] = WATER_Y + 0.05;
      positions[idx * 3 + 2] = point.z;
      uvs[idx * 2] = u * 18;
      uvs[idx * 2 + 1] = r;
    }
  }

  const indices = [];
  for (let c = 0; c < cols - 1; c += 1) {
    const a = c * rows;
    const b = (c + 1) * rows;
    const d = c * rows + 1;
    const e = (c + 1) * rows + 1;
    indices.push(a, b, d, b, e, d);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// --- Oceano --------------------------------------------------------------
// Malha polar com densidade concentrada perto da ilha: os vértices do shader
// deslocam a superfície e as ondas curtas somem no horizonte.
const OCEAN_NEAR_RINGS = 88;
const OCEAN_NEAR_RADIUS = 980;
const OCEAN_FAR_RINGS = 30;
const OCEAN_FAR_RADIUS = 4200;
const OCEAN_SEGMENTS = 240;

function oceanRadii() {
  const radii = [];
  for (let i = 0; i <= OCEAN_NEAR_RINGS; i += 1) {
    const t = i / OCEAN_NEAR_RINGS;
    radii.push(6 + (OCEAN_NEAR_RADIUS - 6) * t);
  }
  for (let i = 1; i <= OCEAN_FAR_RINGS; i += 1) {
    const t = i / OCEAN_FAR_RINGS;
    radii.push(OCEAN_NEAR_RADIUS * Math.pow(OCEAN_FAR_RADIUS / OCEAN_NEAR_RADIUS, t));
  }
  return radii;
}

function createOceanGeometry() {
  const radii = oceanRadii();
  const rows = radii.length;
  const cols = OCEAN_SEGMENTS + 1;
  const positions = new Float32Array(cols * rows * 3);
  const shores = new Float32Array(cols * rows);
  const depths = new Float32Array(cols * rows);
  const TAU = Math.PI * 2;

  for (let c = 0; c < cols; c += 1) {
    const theta = (c / OCEAN_SEGMENTS) * TAU;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const edgeR = islandRadiusAt(theta) + ISLAND.boardwalkWidth;

    for (let r = 0; r < rows; r += 1) {
      const idx = c * rows + r;
      const radius = radii[r];
      positions[idx * 3] = cos * radius;
      positions[idx * 3 + 1] = 0;
      positions[idx * 3 + 2] = sin * radius;
      shores[idx] = radius - edgeR;
      depths[idx] = seabedDepthAt(theta, radius);
    }
  }

  const indices = [];
  for (let c = 0; c < cols - 1; c += 1) {
    for (let r = 0; r < rows - 1; r += 1) {
      const a = c * rows + r;
      const b = (c + 1) * rows + r;
      const d = c * rows + r + 1;
      const e = (c + 1) * rows + r + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aShore', new THREE.BufferAttribute(shores, 1));
  geometry.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
  geometry.setIndex(indices);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), OCEAN_FAR_RADIUS);
  return geometry;
}

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveAmp;

  attribute float aShore;
  attribute float aDepth;

  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vShore;
  varying float vShallow;
  varying float vFogDepth;

  void addWave(vec2 p, vec2 dir, float amp, float len, float speed, float t, inout float h, inout vec2 grad) {
    float k = 6.2831853 / len;
    float phase = dot(dir, p) * k - t * speed * k;
    h += amp * sin(phase);
    grad += dir * (amp * k * cos(phase));
  }

  void main() {
    vec3 pos = position;
    float shore = max(aShore, 0.0);
    float shoreFade = smoothstep(5.0, 48.0, shore);
    float farFade = 1.0 - smoothstep(1500.0, 2800.0, length(pos.xz));
    float amp = uWaveAmp * shoreFade * farFade;

    float h = 0.0;
    vec2 grad = vec2(0.0);
    addWave(pos.xz, normalize(vec2(0.86, 0.51)), 0.55, 36.0, 1.05, uTime, h, grad);
    addWave(pos.xz, normalize(vec2(-0.42, 0.91)), 0.34, 22.0, 1.40, uTime, h, grad);
    addWave(pos.xz, normalize(vec2(0.97, -0.24)), 0.17, 11.0, 1.85, uTime, h, grad);
    addWave(pos.xz, normalize(vec2(-0.75, -0.66)), 0.08, 6.0, 2.40, uTime, h, grad);

    pos.y += h * amp;
    vNormalW = normalize(vec3(-grad.x * amp, 1.0, -grad.y * amp));

    vec4 world = modelMatrix * vec4(pos, 1.0);
    vWorldPos = world.xyz;
    vShore = shore;
    vShallow = clamp(1.0 - aDepth * 0.85, 0.0, 1.0);

    vec4 mvPosition = viewMatrix * world;
    vFogDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyTopColor;
  uniform vec3 uSkyHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDirection;
  uniform vec3 uFoamColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uSunIntensity;
  uniform float uNight;
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vShore;
  varying float vShallow;
  varying float vFogDepth;

  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);

    // Detalhe fino que quebra a regularidade das ondas grandes.
    float detail = sin(vWorldPos.x * 1.6 + uTime * 2.1) * sin(vWorldPos.z * 2.2 - uTime * 1.6);
    normal = normalize(normal + vec3(detail * 0.035, 0.0, detail * 0.03));

    // Reflexo do céu com Fresnel.
    vec3 reflectDir = reflect(-viewDir, normal);
    float skyMix = pow(clamp(reflectDir.y, 0.0, 1.0), 0.55);
    vec3 sky = mix(uSkyHorizonColor, uSkyTopColor, skyMix);

    float fresnel = pow(1.0 - clamp(dot(normal, viewDir), 0.0, 1.0), 4.0);
    float reflectance = clamp(0.025 + 0.975 * fresnel, 0.0, 1.0);

    // Cor do corpo d'água: turquesa rasa -> azul profundo.
    vec3 body = mix(uDeepColor, uShallowColor, vShallow * vShallow);
    body *= 0.74 + 0.26 * max(dot(normal, uSunDirection), 0.0);

    // Brilho especular do sol (lobo estreito + halo largo).
    vec3 halfDir = normalize(uSunDirection + viewDir);
    float ndh = max(dot(normal, halfDir), 0.0);
    float specular = pow(ndh, 240.0) * 1.7 + pow(ndh, 28.0) * 0.1;
    vec3 color = mix(body, sky, reflectance) + uSunColor * specular * uSunIntensity;

    // Espuma sutil onde a água encontra a areia.
    float bands = sin(vShore * 0.9 - uTime * 1.9 + sin(vWorldPos.x * 0.06 + vWorldPos.z * 0.05) * 1.6);
    float shoreFoam = smoothstep(14.0, 0.5, vShore) * smoothstep(-0.15, 0.9, bands);
    float foam = clamp(shoreFoam * (1.0 - 0.35 * uNight), 0.0, 1.0);
    color = mix(color, uFoamColor, foam * 0.8);

    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    color = mix(color, uFogColor, fogFactor);

    // Transparência leve junto à margem, para revelar o fundo de areia.
    float alpha = mix(0.62, 0.97, 1.0 - vShallow);
    alpha = max(alpha, foam * 0.9);
    alpha = mix(alpha, 1.0, fogFactor);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const coastOptions = { baseRadius: COAST_BASE, radiusAt: islandOffsetAt };

export function createCoast(textures, lighting, scene) {
  const group = new THREE.Group();
  group.name = 'coast';

  // --- Acostamento / muralha de contenção ao redor da ilha ----------------\r
  const wall = ringRibbon(SEAWALL_PROFILE, ISLAND.segments, coastOptions);
  scaleUV(wall.geometry, 1 / 8, 1 / 4);
  const wallMesh = new THREE.Mesh(
    wall.geometry,
    new THREE.MeshStandardMaterial({
      color: PALETTE.seawall,
      roughness: 0.72,
      metalness: 0.18,
    }),
  );
  wallMesh.name = 'island-seawall';
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  // --- Praia de areia apenas no lado do parque (sul) -----------------------
  // O relevo vem de uma spline e as cores por vértice separam areia seca
  // (duna mais clara) da areia molhada (mais escura, na faixa da maré).
  const beachMesh = new THREE.Mesh(
    createSouthBeachGeometry(BEACH_SEGMENTS, BEACH_ROWS),
    new THREE.MeshStandardMaterial({
      map: textures.sand,
      vertexColors: true,
      roughness: 0.98,
      metalness: 0,
    }),
  );
  beachMesh.name = 'island-south-beach';
  beachMesh.receiveShadow = true;
  group.add(beachMesh);

  // --- Oceano com ondas em GLSL -------------------------------------------
  const dayTheme = THEMES.day;
  const oceanUniforms = {
    uTime: { value: 0 },
    uWaveAmp: { value: 0.34 },
    uDeepColor: { value: new THREE.Color(dayTheme.seaColor) },
    uShallowColor: { value: new THREE.Color(dayTheme.seaShallow) },
    uSkyTopColor: { value: new THREE.Color(dayTheme.skyTop) },
    uSkyHorizonColor: { value: new THREE.Color(dayTheme.skyHorizon) },
    uSunColor: { value: new THREE.Color(dayTheme.sunColor) },
    uSunDirection: { value: new THREE.Vector3(...dayTheme.sunPosition).normalize() },
    uSunIntensity: { value: dayTheme.sunIntensity * 0.85 },
    uNight: { value: 0 },
    uFoamColor: { value: new THREE.Color(PALETTE.foam) },
    uFogColor: { value: new THREE.Color(dayTheme.fog) },
    uFogNear: { value: dayTheme.fogNear },
    uFogFar: { value: dayTheme.fogFar },
  };

  const seaMaterial = new THREE.ShaderMaterial({
    uniforms: oceanUniforms,
    vertexShader: OCEAN_VERTEX_SHADER,
    fragmentShader: OCEAN_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: true,
  });

  const water = new THREE.Mesh(createOceanGeometry(), seaMaterial);
  water.position.y = WATER_Y;
  water.name = 'sea';
  water.receiveShadow = false;
  water.frustumCulled = false;
  group.add(water);

  // --- Espuma da praia apenas no trecho sul com areia ----------------------
  const foamMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.foam,
    map: textures.foam,
    transparent: true,
    opacity: THEMES.day.foamOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const foamMesh = new THREE.Mesh(createSouthFoamGeometry(96), foamMaterial);
  foamMesh.name = 'foam';
  foamMesh.renderOrder = 1;
  group.add(foamMesh);

  if (lighting) {
    lighting.registerWater(seaMaterial, foamMaterial);
  }

  let elapsed = 0;
  const update = (delta) => {
    elapsed += delta;
    oceanUniforms.uTime.value = elapsed;

    // Maré/arrebentação rolando na direção da areia.
    textures.foam.offset.y = (textures.foam.offset.y + delta * 0.17) % 1;
    foamMesh.position.y = Math.sin(elapsed * 1.4) * 0.02;

    if (scene && scene.fog) {
      oceanUniforms.uFogColor.value.copy(scene.fog.color);
      oceanUniforms.uFogNear.value = scene.fog.near;
      oceanUniforms.uFogFar.value = scene.fog.far;
    }
  };

  return { group, update, water, foam: foamMesh, baseWaterY: WATER_Y };
}
