import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, mergeToMesh, paintGeometry } from '../lib/geometry.js';
import { mulberry32 } from '../lib/random.js';

// Hologramas urbanos: projeções aditivas sobre plintos discretos em praças,
// cruzamentos principais e no entorno do polo tecnológico. Cada unidade tem
// anéis giratórios, núcleo pulsante, barras de dados e uma linha de varredura,
// com intensidade controlada pelo modo dia/noite.

const TONES = [PALETTE.cyan, PALETTE.teal, '#8e6bff', '#ff4f93'];

function plazaCenter(core) {
  const rect = core.rect;
  return {
    x: (rect.minX + rect.maxX) / 2,
    z: (rect.minZ + rect.maxZ) / 2,
  };
}

function hologramPositions(layout) {
  const spots = [];
  const cores = layout.plazaCores ?? [];
  for (const core of cores.slice(0, 4)) {
    const center = plazaCenter(core);
    spots.push({ x: center.x, z: center.z, y: 0.2, scale: 1.15 });
  }

  // Cruzamentos de avenida: projeção no canto da calçada, fora do asfalto.
  const nodes = (layout.intersections ?? [])
    .filter((node) => node.vKind === 'avenue' || node.hKind === 'avenue')
    .sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z));
  for (const node of nodes.slice(0, 3)) {
    spots.push({
      x: node.x + node.w / 2 + 5.2,
      z: node.z + node.d / 2 + 5.2,
      y: 0.2,
      scale: 0.9,
    });
  }

  // Polo tecnológico (Porto Digital): projeção alta sobre a frente do campus.
  spots.push({ x: 212, z: 100, y: 0.2, scale: 1.5 });

  return spots.slice(0, 8);
}

function buildHologram(scale, tone, random) {
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const metalParts = [];
  const glowParts = [];
  const additiveParts = [];

  // Plinto metálico e anel luminoso de base.
  metalParts.push(paintGeometry(new THREE.CylinderGeometry(1.25, 1.45, 0.34, 10), '#3c4754'));
  metalParts.push(paintGeometry(new THREE.CylinderGeometry(1.0, 1.0, 0.12, 10).translate(0, 0.23, 0), '#2a333d'));
  glowParts.push(paintGeometry(new THREE.TorusGeometry(1.14, 0.05, 6, 28).rotateX(Math.PI / 2).translate(0, 0.35, 0), tone));

  // Feixe cônico de projeção.
  const beam = new THREE.ConeGeometry(2.1, 4.4, 16, 1, true);
  beam.translate(0, 2.55, 0);
  additiveParts.push(paintGeometry(beam, tone));

  // Anéis holográficos em alturas diferentes.
  const rings = [];
  for (const [radius, y, tilt] of [
    [1.65, 2.25, 0.28],
    [1.25, 3.15, -0.34],
    [0.9, 1.7, 0.16],
  ]) {
    const ring = new THREE.Group();
    const geometry = new THREE.TorusGeometry(radius, 0.035, 5, 30);
    ring.add(new THREE.Mesh(geometry, null));
    ring.position.y = y;
    ring.rotation.x = Math.PI / 2 + tilt;
    group.add(ring);
    rings.push(ring);
  }

  // Núcleo octaédrico pulsante.
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), null);
  core.position.y = 2.55;
  group.add(core);

  // Barras de dados orbitando.
  const bars = new THREE.Group();
  bars.position.y = 3.55;
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.35 + random() * 0.75, 0.05),
      null,
    );
    bar.position.set(Math.cos(angle) * 1.45, 0, Math.sin(angle) * 1.45);
    bars.add(bar);
  }
  group.add(bars);

  // Linha de varredura que sobe e desce.
  const scan = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.02, 4, 30), null);
  scan.rotation.x = Math.PI / 2;
  scan.position.y = 0.6;
  group.add(scan);

  // Painel flutuante com faixas de leitura.
  const panel = new THREE.Group();
  panel.position.set(0.2, 4.35, 0);
  const panelParts = [
    paintGeometry(boxAt(2.5, 1.25, 0.035, 0, 0, 0), tone),
  ];
  for (let i = 0; i < 4; i += 1) {
    panelParts.push(
      paintGeometry(boxAt(1.9 - random() * 0.6, 0.07, 0.02, -0.1, 0.38 - i * 0.24, 0.04), '#e9fdff'),
    );
  }
  panel.add(mergeToMesh(panelParts, null));
  group.add(panel);

  const plinthMesh = mergeToMesh(
    metalParts,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.7 }),
    'hologram-plinth',
  );
  plinthMesh.castShadow = true;
  const glowMesh = mergeToMesh(
    glowParts,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: '#ffffff',
      emissive: tone,
      emissiveIntensity: 1.2,
      roughness: 0.3,
    }),
    'hologram-base-glow',
  );

  const additiveMat = new THREE.MeshStandardMaterial({
    color: tone,
    emissive: tone,
    emissiveIntensity: 1.15,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    roughness: 0.2,
  });
  const beamMesh = mergeToMesh(additiveParts, additiveMat, 'hologram-beam');
  beamMesh.renderOrder = 3;

  const wireMat = new THREE.MeshStandardMaterial({
    color: '#eaffff',
    emissive: tone,
    emissiveIntensity: 1.6,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    roughness: 0.2,
  });
  const barMat = new THREE.MeshStandardMaterial({
    color: tone,
    emissive: tone,
    emissiveIntensity: 1.4,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    roughness: 0.2,
  });

  group.add(plinthMesh, glowMesh, beamMesh);
  // Anéis, núcleo, barras, varredura e painel compartilham o material aditivo.
  for (const mesh of rings) mesh.traverse((child) => { if (child.isMesh) child.material = wireMat; });
  core.material = barMat;
  bars.traverse((child) => { if (child.isMesh) child.material = barMat; });
  scan.material = wireMat;
  panel.traverse((child) => {
    if (!child.isMesh) return;
    child.material = child.geometry.attributes.color
      ? new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: '#ffffff',
        emissive: tone,
        emissiveIntensity: 1.0,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      : barMat;
    child.renderOrder = 3;
  });

  return {
    group,
    rings,
    core,
    bars,
    scan,
    panel,
    wireMat,
    barMat,
    beamMat: additiveMat,
    // fases independentes para o conjunto não pulsar em uníssono
    phase: random() * Math.PI * 2,
    speed: 0.55 + random() * 0.5,
  };
}

export function createHolograms(layout, lighting) {
  const group = new THREE.Group();
  group.name = 'holograms';
  const random = mulberry32((layout.config?.seed ?? 1) + 3341);

  const spots = hologramPositions(layout);
  const units = [];

  spots.forEach((spot, index) => {
    const tone = TONES[index % TONES.length];
    const unit = buildHologram(spot.scale, tone, random);
    unit.group.position.set(spot.x, spot.y, spot.z);
    unit.group.rotation.y = (index / spots.length) * Math.PI * 2;

    // Registra os materiais aditivos no sistema de iluminação (brilham mais à noite).
    if (lighting) {
      lighting.registerEmissive(unit.beamMat, 'neon');
      lighting.registerEmissive(unit.wireMat, 'neon');
      lighting.registerEmissive(unit.barMat, 'neon');
    }

    group.add(unit.group);
    units.push(unit);
  });

  let elapsed = 0;

  function update(delta) {
    elapsed += delta;
    for (const unit of units) {
      const t = elapsed * unit.speed + unit.phase;
      unit.rings[0].rotation.z += delta * 0.55;
      unit.rings[1].rotation.z -= delta * 0.42;
      unit.rings[2].rotation.z += delta * 0.75;
      unit.core.rotation.y += delta * 0.9;
      unit.core.rotation.x = Math.sin(t * 0.7) * 0.25;
      unit.bars.rotation.y += delta * 0.35;
      unit.bars.children.forEach((bar, i) => {
        bar.scale.y = 0.55 + Math.abs(Math.sin(t * 1.4 + i * 0.8)) * 0.8;
      });
      unit.scan.position.y = 0.65 + (Math.sin(t * 0.85) * 0.5 + 0.5) * 3.2;
      unit.panel.rotation.y = Math.sin(t * 0.32) * 0.28;
      unit.panel.position.y = 4.35 + Math.sin(t * 0.8) * 0.09;
    }
  }

  update(0);

  return {
    group,
    update,
    stats: { holograms: units.length },
  };
}
