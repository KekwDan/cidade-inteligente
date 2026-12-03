import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { mergeToMesh } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';
import { WATER_Y } from './beach.js';

// Sistema de onda de inundação e drenagem da cidade.
//
// Ciclo: idle -> surge (onda avança do mar, nível sobe) -> hold (cidade
// alagada) -> drain (comportas/drenos escoam, nível desce) -> idle.
// O nível sobe de forma suave (easing por deltaTime) e ao final tudo volta ao
// estado original: mar em WATER_Y, lâmina d'água oculta, drenos apagados.
//
// Durante o escoamento, cada ralo vira uma sucção de "ralo de pia": a lâmina
// escurece e espirala em direção à boca (fragment shader), um funil dedicado
// desce do nível d'água até a grelha, um cone escuro dá a profundidade e
// bolhas são puxadas em espiral para dentro.

const PEAK_LEVEL = 0.95;
const SURGE_TIME = 9;
const HOLD_TIME = 9;
const DRAIN_TIME = 13;

// Ralos estratégicos: cada âncora é encaixada no cruzamento mais próximo, para
// a grelha ficar sempre no asfalto e nunca no meio de uma via de circulação.
const DRAIN_ANCHORS = [
  { x: 212.5, z: 240.5 }, // borda do Marco Zero
  { x: 8, z: 221 }, // Avenida Central na borda da esplanada
  { x: -155, z: 221 }, // extremo oeste da orla sul
  { x: 327, z: 267 }, // cais leste
  { x: 367, z: 267 }, // eixo da ponte, transição da orla
];
const MAX_DRAINS = 5;
const VORTEX_SEGMENTS = 48;
const VORTEX_RINGS = 12;
const BUBBLE_COUNT = 150;
const TAU = Math.PI * 2;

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
  uniform vec2 uDrainCenters[5];
  uniform float uDrainRadius;
  uniform float uDrainStrength;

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

    // Ralos: a lâmina afunda e gira em espiral em torno de cada boca.
    float sinkDark = 0.0;
    float sinkFoam = 0.0;
    for (int i = 0; i < 5; i++) {
      vec2 d = p - uDrainCenters[i];
      float dist = length(d);
      float near = 1.0 - smoothstep(uDrainRadius * 0.1, uDrainRadius, dist);
      if (near > 0.002) {
        float ang = atan(d.y, d.x);
        float spiral = sin(ang * 3.0 + log(max(dist, 0.6)) * 6.5 + uTime * 3.6);
        sinkDark = max(sinkDark, near);
        sinkFoam = max(sinkFoam, smoothstep(0.15, 0.92, spiral) * near);
      }
    }
    sinkDark *= uDrainStrength;
    sinkFoam *= uDrainStrength;

    // Espuma em faixas varridas pela onda + cristas das ondulações.
    float streak = smoothstep(0.55, 1.0, sin(p.x * 0.11 + p.y * 0.05 + uTime * 1.2 + sin(p.y * 0.04) * 3.0));
    float crestFoam = smoothstep(0.72, 1.0, ripple * 0.5 + 0.5) * 0.5;
    float foam = clamp((streak * 0.55 + crestFoam) * uFoam + drainBands * 0.45 + sinkFoam * 0.65, 0.0, 1.0);

    color = mix(color, uDeep * 0.55, sinkDark * 0.6);
    color = mix(color, uFoamColor, foam * 0.82);
    color += uFoamColor * drainBands * 0.12;
    color += uFoamColor * sinkFoam * 0.12;

    float alpha = uOpacity * (0.62 + 0.38 * foam);
    alpha *= 1.0 - smoothstep(1150.0, 1480.0, r);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const VORTEX_VERTEX = /* glsl */ `
  varying vec2 vP;

  void main() {
    // Coordenadas locais normalizadas: r = 0 no centro, 1 na borda do funil.
    vP = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const VORTEX_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uSpin;
  uniform float uOpacity;
  uniform float uNight;
  uniform vec3 uFoamColor;
  uniform vec3 uDeep;

  varying vec2 vP;

  void main() {
    float r = length(vP);
    float ang = atan(vP.y, vP.x);
    float core = 1.0 - smoothstep(0.0, 1.0, r);

    // Velocidade angular cresce em direção ao centro: é o que dá a leitura
    // de água sendo sugada pelo ralo.
    float omega = 0.75 / (r * r + 0.16);
    float spin = ang * 2.0 + r * 5.5 - uTime * omega * 0.5 + uSpin;

    float arms = smoothstep(0.05, 0.95, sin(spin * 2.0 + r * 3.0));
    float rings = smoothstep(0.55, 1.0, sin((r * 15.0 + uTime * 2.6 + uSpin * 3.0) * 3.14159265));
    float foam = clamp(arms * (0.35 + 0.65 * core) + rings * core * 0.55, 0.0, 1.0);

    float edge = smoothstep(1.0, 0.8, r);
    // Buraco escuro no centro: é o que dá a leitura de boca do ralo.
    float throat = smoothstep(0.04, 0.3, r);
    float alpha = uOpacity * edge * throat * (0.12 + foam * 0.8);
    vec3 color = mix(uDeep * 0.8, uFoamColor, 0.35 + 0.55 * foam);
    color = mix(color, vec3(1.0), core * foam * 0.22);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Grelha circular + aros + barras radiais, tudo plano e rebaixado: não
// atrapalha carros nem pedestres quando a cidade está seca.
function resolveDrainSpots(layout) {
  const nodes = (layout.intersections ?? []).map((node) => ({
    x: node.x + node.w / 2 - 1.9,
    z: node.z + node.d / 2 - 1.9,
  }));
  if (nodes.length === 0) return [];

  const spots = [];
  for (const anchor of DRAIN_ANCHORS) {
    if (spots.length >= MAX_DRAINS) break;
    const near = nodes
      .filter((node) => spots.every((spot) => Math.hypot(spot.x - node.x, spot.z - node.z) > 26))
      .sort((a, b) => Math.hypot(a.x - anchor.x, a.z - anchor.z) - Math.hypot(b.x - anchor.x, b.z - anchor.z));
    if (near[0]) spots.push({ x: near[0].x, z: near[0].z, index: spots.length });
  }
  return spots;
}

function buildDrains(spots, layout) {
  if (spots.length === 0) return null;

  const baseY = (layout.curbHeight ?? 0.18) + 0.02;
  const metal = [];
  const glows = [];

  for (const { x, z } of spots) {
    metal.push(new THREE.CylinderGeometry(2, 2, 0.16, 24).translate(x, baseY, z));
    for (const [radius, tube] of [
      [1.86, 0.14],
      [1.3, 0.1],
      [0.74, 0.09],
    ]) {
      metal.push(new THREE.TorusGeometry(radius, tube, 6, 28).rotateX(Math.PI / 2).translate(x, baseY + 0.1, z));
    }
    for (let i = 0; i < 4; i += 1) {
      metal.push(new THREE.BoxGeometry(0.2, 0.14, 3.6).rotateY((i / 4) * Math.PI).translate(x, baseY + 0.12, z));
    }
    glows.push(new THREE.TorusGeometry(2.04, 0.08, 6, 32).rotateX(Math.PI / 2).translate(x, baseY + 0.18, z));
  }

  const grateMesh = mergeToMesh(
    metal,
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
  return { group, glowMaterial, count: spots.length, topY: baseY + 0.18 };
}

// Funil unitário: y = 0 na borda e y = -1 no centro (escalado por mesh.scale.y).
function funnelGeometry() {
  const positions = [];
  const indices = [];
  for (let ring = 0; ring <= VORTEX_RINGS; ring += 1) {
    const u = ring / VORTEX_RINGS;
    const y = -1 * (1 - u) * (1 - u);
    for (let seg = 0; seg < VORTEX_SEGMENTS; seg += 1) {
      const angle = (seg / VORTEX_SEGMENTS) * TAU;
      positions.push(Math.cos(angle) * u, y, Math.sin(angle) * u);
    }
  }
  for (let ring = 0; ring < VORTEX_RINGS; ring += 1) {
    for (let seg = 0; seg < VORTEX_SEGMENTS; seg += 1) {
      const next = (seg + 1) % VORTEX_SEGMENTS;
      const a = ring * VORTEX_SEGMENTS + seg;
      const b = ring * VORTEX_SEGMENTS + next;
      const c = (ring + 1) * VORTEX_SEGMENTS + seg;
      const d = (ring + 1) * VORTEX_SEGMENTS + next;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

function bubbleTexture() {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.4, 'rgba(196,246,255,0.7)');
  gradient.addColorStop(1, 'rgba(120,220,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Funis + cones de profundidade + bolhas de sucção, um conjunto por ralo.
function createVortexField(spots, random) {
  const group = new THREE.Group();
  group.name = 'flood-vortexes';

  const funnelGeo = funnelGeometry();
  // Base do cone na linha d'água e ponta 1 unidade abaixo (escalada por scale.y).
  const coneGeo = new THREE.ConeGeometry(1, 1, 40, 1, true).rotateX(Math.PI).translate(0, -0.5, 0);
  const coneMaterial = new THREE.MeshBasicMaterial({
    color: '#0a2433',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const units = spots.map((spot, index) => {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSpin: { value: index * 1.7 },
        uOpacity: { value: 0 },
        uNight: { value: 0 },
        uFoamColor: { value: new THREE.Color(PALETTE.foam) },
        uDeep: { value: new THREE.Color('#0d3446') },
      },
      vertexShader: VORTEX_VERTEX,
      fragmentShader: VORTEX_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const funnel = new THREE.Mesh(funnelGeo, material);
    funnel.name = `flood-vortex-${index}`;
    funnel.renderOrder = 3;
    funnel.visible = false;

    // O cone é desenhado antes da lâmina e aparece através dela: lê como a
    // parede do funil descendo até a grelha.
    const cone = new THREE.Mesh(coneGeo, coneMaterial);
    cone.renderOrder = 1;
    cone.visible = false;

    group.add(cone, funnel);
    return { spot, funnel, cone, material };
  });

  const bubblePositions = new Float32Array(BUBBLE_COUNT * 3);
  const bubbleGeometry = new THREE.BufferGeometry();
  bubbleGeometry.setAttribute('position', new THREE.BufferAttribute(bubblePositions, 3));
  const bubbleMaterial = new THREE.PointsMaterial({
    map: bubbleTexture(),
    color: '#e2fbff',
    size: 0.62,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bubbles = new THREE.Points(bubbleGeometry, bubbleMaterial);
  bubbles.name = 'flood-vortex-bubbles';
  bubbles.visible = false;
  bubbles.frustumCulled = false;
  group.add(bubbles);

  const bubbleState = Array.from({ length: BUBBLE_COUNT }, () => ({
    unit: Math.floor(random() * spots.length),
    u: random(),
    angle: random() * TAU,
    speed: 0.7 + random() * 0.9,
  }));

  function update(delta, time, amount, depth, surfaceY, night) {
    const active = amount > 0.015 && depth > 0.02 && spots.length > 0;
    coneMaterial.opacity = active ? 0.34 * amount : 0;

    for (const unit of units) {
      unit.funnel.visible = active;
      unit.cone.visible = active;
      if (!active) continue;

      const radius = 8 + depth * 6;
      unit.funnel.position.set(unit.spot.x, surfaceY, unit.spot.z);
      unit.funnel.scale.set(radius, Math.max(0.02, depth * 0.8), radius);
      unit.cone.position.set(unit.spot.x, surfaceY - 0.01, unit.spot.z);
      unit.cone.scale.set(radius * 0.86, Math.max(0.02, depth * 0.95), radius * 0.86);

      unit.material.uniforms.uTime.value = time;
      unit.material.uniforms.uOpacity.value = amount;
      unit.material.uniforms.uNight.value = night;
    }

    bubbles.visible = active;
    bubbleMaterial.opacity = active ? 0.7 * amount : 0;
    if (!active) return;

    for (let i = 0; i < BUBBLE_COUNT; i += 1) {
      const bubble = bubbleState[i];
      const spot = spots[bubble.unit];
      bubble.u += delta * bubble.speed * 0.85;
      if (bubble.u > 1) {
        bubble.u -= 1;
        bubble.angle = random() * TAU;
      }
      const radius = (8 + depth * 6) * (1 - bubble.u) * 0.92;
      const angle = bubble.angle + bubble.u * 7.5;
      bubblePositions[i * 3] = spot.x + Math.cos(angle) * radius;
      bubblePositions[i * 3 + 1] = surfaceY - 0.04 - bubble.u * (depth + 0.3);
      bubblePositions[i * 3 + 2] = spot.z + Math.sin(angle) * radius;
    }
    bubbleGeometry.attributes.position.needsUpdate = true;
  }

  return { group, update };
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
      uDrainCenters: { value: Array.from({ length: 5 }, () => new THREE.Vector2(1e5, 1e5)) },
      uDrainRadius: { value: 13 },
      uDrainStrength: { value: 0 },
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
  const spots = resolveDrainSpots(layout);
  const drains = buildDrains(spots, layout);
  if (drains) group.add(drains.group);

  const centers = sheetMaterial.uniforms.uDrainCenters.value;
  spots.forEach((spot, index) => centers[index].set(spot.x, spot.z));

  // O oceano real também sobe, para a onda nascer do mar.
  const oceanWater = coast?.water ?? null;
  const oceanBaseY = oceanWater ? oceanWater.position.y : WATER_Y;
  const drainTopY = drains?.topY ?? 0.36;

  const random = mulberry32((layout.config?.seed ?? 1) + 5521);
  const vortexField = spots.length > 0 ? createVortexField(spots, random) : null;
  if (vortexField) group.add(vortexField.group);

  let phase = 'idle';
  let timer = 0;
  let elapsed = 0;
  let level = oceanBaseY;
  let sheetOpacity = 0;
  let foam = 0;
  let drain = 0;
  let crestRadius = 760;

  function applyLevel(y) {
    level = y;
    if (oceanWater) oceanWater.position.y = y;
    sheet.position.y = y + 0.05;
    crest.position.y = y + 1.1;
    crest.scale.set(crestRadius, 3.4, crestRadius);
  }

  // Sucção: a profundidade da lâmina acima da grelha comanda o funil, o
  // vórtice e as bolhas. Ao secar (profundidade ~0) tudo desaparece limpo.
  function applySuction(amount, blend, delta) {
    const surfaceY = level + 0.05;
    const depthAbove = Math.max(0, surfaceY - drainTopY);
    const suction = amount * THREE.MathUtils.smoothstep(depthAbove, 0.02, 0.35);
    sheetMaterial.uniforms.uDrainStrength.value = suction;
    vortexField?.update(delta, elapsed, suction, Math.min(0.6, depthAbove * 0.85), surfaceY, blend);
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
    applySuction(0, 0, 0);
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
      applySuction(0, blend, delta);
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
    applySuction(drain, blend, delta);
  }

  reset();

  return {
    group,
    update,
    trigger,
    isActive: () => phase !== 'idle',
    getPhase: () => phase,
    getLevel: () => level,
    stats: {
      peakLevel: PEAK_LEVEL,
      drains: drains?.count ?? 0,
      drainSpots: spots.map((spot) => ({ x: +spot.x.toFixed(1), z: +spot.z.toFixed(1) })),
      vortices: vortexField ? spots.length : 0,
    },
  };
}
