import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, mergeToMesh } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { WATER_Y } from './beach.js';

// Sistema de onda de inundação e drenagem da cidade.
//
// Ciclo: idle -> surge (onda avança do mar, nível sobe) -> hold (cidade
// alagada) -> drain (comportas/drenos escoam, nível desce) -> idle.
// O nível sobe de forma suave (easing por deltaTime) e ao final tudo volta ao
// estado original: mar em WATER_Y, lâmina d'água oculta, drenos apagados.

const PEAK_LEVEL = 0.95;
const SURGE_TIME = 9;
const HOLD_TIME = 9;
const DRAIN_TIME = 13;

const DEEP_DAY = new THREE.Color('#17566b');
const SHALLOW_DAY = new THREE.Color('#4fbfc9');
const DEEP_NIGHT = new THREE.Color('#061829');
const SHALLOW_NIGHT = new THREE.Color('#103a4c');

const SHEET_RADIUS = 1500;

const SHEET_VERTEX = /* glsl */ `
  varying vec3 vWorld;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const SHEET_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uFoam;
  uniform float uDrain;
  uniform float uNight;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uFoamColor;

  varying vec3 vWorld;

  void main() {
    // p = (x, z) do mundo: p.x é X e p.y é Z.
    vec2 p = vWorld.xz;
    float r = length(p);
    float a = atan(p.y, p.x);

    float swell = sin(p.x * 0.075 - uTime * 0.9) * cos(p.y * 0.062 + uTime * 0.7);
    float ripple = sin(p.x * 0.55 + uTime * 2.1 + swell * 2.0) * sin(p.y * 0.5 - uTime * 1.7);
    float fine = sin((p.x + p.y) * 1.35 - uTime * 3.0);

    vec3 color = mix(uShallow, uDeep, smoothstep(180.0, 780.0, r));
    color += vec3(0.075, 0.1, 0.11) * ripple;
    color += vec3(0.05, 0.07, 0.08) * fine * 0.35;

    // Correntes de escoamento correndo na direção dos drenos durante a drenagem.
    float drainBands = smoothstep(0.7, 1.0, sin(a * 24.0 + r * 0.05 + uTime * 2.2)) * uDrain;

    // Espuma em faixas varridas pela onda + cristas das ondulações.
    float streak = smoothstep(0.55, 1.0, sin(p.x * 0.11 + p.y * 0.05 + uTime * 1.2 + sin(p.y * 0.04) * 3.0));
    float crestFoam = smoothstep(0.72, 1.0, ripple * 0.5 + 0.5) * 0.5;
    float foam = clamp((streak * 0.55 + crestFoam) * uFoam + drainBands * 0.45, 0.0, 1.0);

    color = mix(color, uFoamColor, foam * 0.82);
    color += uFoamColor * drainBands * 0.12;

    float alpha = uOpacity * (0.62 + 0.38 * foam);
    alpha *= 1.0 - smoothstep(1150.0, 1480.0, r);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function drainSpots(layout) {
  // Esquinas baixas da orla (Avenida do Porto e Rua da Alfândega).
  return (layout.intersections ?? [])
    .filter((node) => node.z >= 140 && Math.abs(node.x) <= 170)
    .slice(0, 10);
}

function buildDrains(layout) {
  const spots = drainSpots(layout);
  if (spots.length === 0) return null;

  const baseY = (layout.curbHeight ?? 0.18) + 0.02;
  const grates = [];
  const glows = [];

  for (const node of spots) {
    const x = node.x + node.w / 2 - 1.6;
    const z = node.z + node.d / 2 - 1.6;
    grates.push(boxAt(2.6, 0.1, 1.2, x, baseY, z));
    for (let i = -2; i <= 2; i += 1) {
      glows.push(boxAt(0.3, 0.04, 0.98, x + i * 0.5, baseY + 0.07, z));
    }
  }

  const grateMesh = mergeToMesh(
    grates,
    new THREE.MeshStandardMaterial({ color: '#2a3038', roughness: 0.6, metalness: 0.7 }),
    'flood-drains',
  );
  grateMesh.receiveShadow = true;

  const glowMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.cyan,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const glowMesh = mergeToMesh(glows, glowMaterial, 'flood-drain-glow');
  glowMesh.renderOrder = 3;

  const group = new THREE.Group();
  group.name = 'flood-drains';
  group.add(grateMesh, glowMesh);
  return { group, glowMaterial, count: spots.length };
}

export function createFloodSystem({ layout, coast, lighting, textures }) {
  const group = new THREE.Group();
  group.name = 'flood-system';

  // --- Lâmina d'água que cobre a cidade -----------------------------------
  const sheetMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uFoam: { value: 0 },
      uDrain: { value: 0 },
      uNight: { value: 0 },
      uDeep: { value: DEEP_DAY.clone() },
      uShallow: { value: SHALLOW_DAY.clone() },
      uFoamColor: { value: new THREE.Color(PALETTE.foam) },
    },
    vertexShader: SHEET_VERTEX,
    fragmentShader: SHEET_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sheetGeometry = new THREE.CircleGeometry(SHEET_RADIUS, 160).rotateX(-Math.PI / 2);
  const sheet = new THREE.Mesh(sheetGeometry, sheetMaterial);
  sheet.name = 'flood-sheet';
  sheet.renderOrder = 2;
  sheet.visible = false;
  sheet.frustumCulled = false;
  group.add(sheet);

  // --- Parede da onda que avança do mar para a orla -----------------------
  const crestTexture = textures?.foam ? textures.foam.clone() : null;
  if (crestTexture) {
    crestTexture.wrapS = THREE.RepeatWrapping;
    crestTexture.wrapT = THREE.RepeatWrapping;
    crestTexture.repeat.set(26, 2.4);
    crestTexture.needsUpdate = true;
  }
  const crestMaterial = new THREE.MeshBasicMaterial({
    color: '#e6fbff',
    map: crestTexture,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const crest = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 160, 1, true), crestMaterial);
  crest.name = 'flood-wave-crest';
  crest.visible = false;
  crest.renderOrder = 3;
  crest.frustumCulled = false;
  group.add(crest);

  // --- Drenos/comportas que brilham durante o escoamento ------------------
  const drains = buildDrains(layout);
  if (drains) group.add(drains.group);

  // O oceano real também sobe, para a onda nascer do mar.
  const oceanWater = coast?.water ?? null;
  const oceanBaseY = oceanWater ? oceanWater.position.y : WATER_Y;

  let phase = 'idle';
  let timer = 0;
  let elapsed = 0;
  let level = oceanBaseY;
  let sheetOpacity = 0;
  let foam = 0;
  let drain = 0;
  let crestRadius = 760;
  const random = mulberry32((layout.config?.seed ?? 1) + 5521);

  function applyLevel(y) {
    level = y;
    if (oceanWater) oceanWater.position.y = y;
    sheet.position.y = y + 0.05;
    crest.position.y = y + 1.1;
    crest.scale.set(crestRadius, 3.4, crestRadius);
  }

  function reset() {
    phase = 'idle';
    timer = 0;
    sheetOpacity = 0;
    foam = 0;
    drain = 0;
    crestMaterial.opacity = 0;
    sheet.visible = false;
    crest.visible = false;
    if (drains) drains.glowMaterial.opacity = 0;
    applyLevel(oceanBaseY);
  }

  function trigger() {
    if (phase !== 'idle') return false;
    phase = 'surge';
    timer = 0;
    crestRadius = 760;
    sheet.visible = true;
    crest.visible = true;
    // Cristas começam a espumar em pontos diferentes a cada acionamento.
    if (crestTexture) crestTexture.offset.x = random();
    return true;
  }

  function update(delta) {
    elapsed += delta;

    const blend = lighting?.getBlend?.() ?? 0;
    sheetMaterial.uniforms.uTime.value = elapsed;
    sheetMaterial.uniforms.uNight.value = blend;
    sheetMaterial.uniforms.uDeep.value.copy(DEEP_DAY).lerp(DEEP_NIGHT, blend);
    sheetMaterial.uniforms.uShallow.value.copy(SHALLOW_DAY).lerp(SHALLOW_NIGHT, blend);

    if (crestTexture) {
      crestTexture.offset.x = (crestTexture.offset.x + delta * 0.22) % 1;
      crestTexture.offset.y = (crestTexture.offset.y - delta * 0.05) % 1;
    }

    if (phase === 'idle') {
      // Mantém o mar exatamente no nível original, mesmo após um ciclo.
      if (level !== oceanBaseY) applyLevel(oceanBaseY);
      return;
    }

    timer += delta;

    if (phase === 'surge') {
      const p = Math.min(1, timer / SURGE_TIME);
      const eased = 1 - Math.pow(1 - p, 3);
      applyLevel(oceanBaseY + (PEAK_LEVEL - oceanBaseY) * eased);
      crestRadius = THREE.MathUtils.lerp(760, 335, eased);
      crest.scale.set(crestRadius, 3.4, crestRadius);
      crestMaterial.opacity = Math.min(1, p * 5) * (1 - p * p) * 0.85;
      sheetOpacity = THREE.MathUtils.smoothstep(p, 0.03, 0.42) * 0.92;
      foam = 0.5 + 0.5 * p;
      drain = 0;
      if (p >= 1) {
        phase = 'hold';
        timer = 0;
        crest.visible = false;
        crestMaterial.opacity = 0;
      }
    } else if (phase === 'hold') {
      applyLevel(PEAK_LEVEL + Math.sin(timer * 1.1) * 0.05);
      sheetOpacity = 0.92;
      foam = 0.8;
      drain = 0;
      if (timer >= HOLD_TIME) {
        phase = 'drain';
        timer = 0;
      }
    } else if (phase === 'drain') {
      const p = Math.min(1, timer / DRAIN_TIME);
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      applyLevel(oceanBaseY + (PEAK_LEVEL - oceanBaseY) * (1 - eased));
      sheetOpacity = 0.92 * Math.pow(1 - p, 0.65);
      foam = 0.85 * (1 - p) * (0.65 + 0.35 * Math.sin(timer * 3.2));
      drain = Math.sin(Math.PI * Math.min(1, p * 1.05));
      if (p >= 1) reset();
    }

    // Drenos piscando conforme o escoamento.
    if (drains) drains.glowMaterial.opacity = drain * (0.55 + Math.sin(elapsed * 6) * 0.12);

    sheetMaterial.uniforms.uOpacity.value = sheetOpacity;
    sheetMaterial.uniforms.uFoam.value = foam;
    sheetMaterial.uniforms.uDrain.value = drain;
  }

  reset();

  return {
    group,
    update,
    trigger,
    isActive: () => phase !== 'idle',
    getPhase: () => phase,
    getLevel: () => level,
    stats: { peakLevel: PEAK_LEVEL, drains: drains?.count ?? 0 },
  };
}
