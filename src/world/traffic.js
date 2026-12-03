import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, mergeToMesh, paintGeometry } from '../lib/geometry.js';
import { createVehicleFlow } from './vehicleFlow.js';

// Rede de trânsito urbano: semáforos sincronizados por eixo, controlador
// inteligente com extensão de verde por demanda, filas sem colisão e
// pedestres atravessando apenas no sinal vermelho dos veículos. Os veículos
// rodam em circuitos fechados (vehicleFlow), então nenhum carro desaparece no
// fim de uma via.

const GREEN_BASE = 14;
const GREEN_EXTENDED = 21;
const AMBER_TIME = 2.6;
const DETECTION = 46;
const STOP_MARGIN = 1.6;

function streetKindAt(layout, axis, offset) {
  let kind = null;
  for (const street of layout.streets) {
    if (street.axis === axis && Math.abs(street.offset - offset) < 1) {
      if (!kind || street.kind === 'avenue') kind = street.kind;
    }
  }
  return kind;
}

function collectIntersections(layout) {
  // As ruas são recortadas nos cruzamentos, então usamos os segmentos de
  // asfalto e uma tolerância de meio lote viário para achar cada esquina.
  const vertical = layout.roadSegments.filter((segment) => segment.axis === 'z');
  const horizontal = layout.roadSegments.filter((segment) => segment.axis === 'x');
  const candidates = [];
  const seen = new Set();
  const JUNCTION_TOLERANCE = 12;

  for (const v of vertical) {
    const vFrom = Math.min(v.from, v.to) - JUNCTION_TOLERANCE;
    const vTo = Math.max(v.from, v.to) + JUNCTION_TOLERANCE;
    for (const h of horizontal) {
      const hFrom = Math.min(h.from, h.to) - JUNCTION_TOLERANCE;
      const hTo = Math.max(h.from, h.to) + JUNCTION_TOLERANCE;

      if (h.offset < vFrom || h.offset > vTo) continue;
      if (v.offset < hFrom || v.offset > hTo) continue;

      const vKind = streetKindAt(layout, 'z', v.offset);
      const hKind = streetKindAt(layout, 'x', h.offset);
      const major = vKind === 'avenue' || hKind === 'avenue';
      const secondary = vKind !== 'lane' || hKind !== 'lane';
      if (!major && !secondary) continue;
      if (vKind === 'alley' || hKind === 'alley') continue;

      const key = `${Math.round(v.offset)}:${Math.round(h.offset)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const score =
        (vKind === 'avenue' ? 120 : 0) +
        (hKind === 'avenue' ? 120 : 0) +
        v.width +
        h.width -
        Math.hypot(v.offset, h.offset) * 0.05;

      candidates.push({
        x: v.offset,
        z: h.offset,
        vWidth: v.width,
        hWidth: h.width,
        vKind,
        hKind,
        score,
        kind: 'street',
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // Distribui os semáforos pelos cruzamentos principais, evitando aglomerar.
  const chosen = [];
  for (const candidate of candidates) {
    if (chosen.length >= 16) break;
    if (chosen.some((other) => Math.hypot(other.x - candidate.x, other.z - candidate.z) < 24)) continue;
    chosen.push(candidate);
  }

  // Portal da avenida da orla, na chegada à esplanada sul.
  const avenue = layout.streets.find((street) => street.axis === 'z' && street.kind === 'avenue');
  if (avenue) {
    chosen.push({
      x: avenue.offset,
      z: layout.maxZ + 1.5,
      vWidth: avenue.width,
      hWidth: 15,
      kind: 'orla',
    });
  }

  return chosen;
}

function createSignals(layout, lighting) {
  const intersections = collectIntersections(layout);
  const group = new THREE.Group();
  group.name = 'traffic-signals';

  const poleParts = [];
  const headParts = [];
  const lampGeometry = new THREE.SphereGeometry(0.11, 8, 6);

  const lampMaterials = {
    red: new THREE.MeshStandardMaterial({ color: '#ff8d8d', emissive: '#ff2d3f', emissiveIntensity: 1.3, roughness: 0.3 }),
    amber: new THREE.MeshStandardMaterial({ color: '#ffe1a0', emissive: PALETTE.amber, emissiveIntensity: 1.2, roughness: 0.3 }),
    green: new THREE.MeshStandardMaterial({ color: '#a6ffe0', emissive: PALETTE.teal, emissiveIntensity: 1.3, roughness: 0.3 }),
  };
  if (lighting) {
    lighting.registerEmissive(lampMaterials.red, 'neon');
    lighting.registerEmissive(lampMaterials.amber, 'neon');
    lighting.registerEmissive(lampMaterials.green, 'neon');
  }

  const signals = intersections.map((intersection, index) => {
    const { x, z, vWidth, hWidth } = intersection;
    const vHalf = vWidth / 2;
    const hHalf = hWidth / 2;

    const corners = [
      [x - vHalf - 1.25, z - hHalf - 1.25],
      [x + vHalf + 1.25, z - hHalf - 1.25],
      [x - vHalf - 1.25, z + hHalf + 1.25],
      [x + vHalf + 1.25, z + hHalf + 1.25],
    ];

    const lampBuckets = {
      z: { red: [], amber: [], green: [] },
      x: { red: [], amber: [], green: [] },
    };

    for (const [px, pz] of corners) {
      poleParts.push(paintGeometry(new THREE.CylinderGeometry(0.09, 0.12, 3.9, 6).translate(px, 1.95, pz), '#39434f'));

      // Cabeça do eixo Z (frente para +/-Z) e do eixo X (frente para +/-X)
      headParts.push(paintGeometry(boxAt(0.3, 1.12, 0.24, px, 3.5, pz + 0.14), '#222a33'));
      headParts.push(paintGeometry(boxAt(0.24, 1.12, 0.3, px + 0.14, 3.5, pz), '#222a33'));

      for (let level = 0; level < 3; level += 1) {
        const y = 3.82 - level * 0.33;
        const key = level === 0 ? 'red' : level === 1 ? 'amber' : 'green';
        const lampZ = lampGeometry.clone();
        lampZ.translate(px, y, pz + 0.29);
        lampBuckets.z[key].push(lampZ);

        const lampX = lampGeometry.clone();
        lampX.translate(px + 0.29, y, pz);
        lampBuckets.x[key].push(lampX);
      }
    }

    const visual = {
      z: {},
      x: {},
    };
    for (const axis of ['z', 'x']) {
      for (const color of ['red', 'amber', 'green']) {
        const mesh = new THREE.Mesh(
          mergeToMesh(lampBuckets[axis][color], null).geometry,
          lampMaterials[color],
        );
        mesh.name = `traffic-lamp-${axis}-${color}-${index}`;
        group.add(mesh);
        visual[axis][color] = mesh;
      }
    }

    return {
      x,
      z,
      vWidth,
      hWidth,
      index,
      phase: index % 4 === 0 ? 'xGreen' : 'zGreen',
      timer: -(index % 5) * 3.2,
      extension: 0,
      demand: { z: 0, x: 0 },
      pedDemand: { z: 0, x: 0 },
      visual,
      offset: (index % 5) * 3.2,
    };
  });

  const poles = mergeToMesh(poleParts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.6 }), 'traffic-light-poles');
  poles.castShadow = true;
  const heads = mergeToMesh(headParts, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.45 }), 'traffic-light-heads');
  heads.castShadow = true;
  group.add(poles, heads);

  return { group, signals, intersections };
}

function colorFor(signal, axis) {
  if (axis === 'z') {
    if (signal.phase === 'zGreen') return 'green';
    if (signal.phase === 'zAmber') return 'amber';
    return 'red';
  }
  if (signal.phase === 'xGreen') return 'green';
  if (signal.phase === 'xAmber') return 'amber';
  return 'red';
}

function updateSignal(signal, delta) {
  signal.timer += delta;

  const greenTime = GREEN_BASE + signal.extension;
  if (signal.phase === 'zGreen' || signal.phase === 'xGreen') {
    const axis = signal.phase === 'zGreen' ? 'z' : 'x';
    const other = axis === 'z' ? 'x' : 'z';

    // Detecta fluxo: carros aguardando no eixo oposto ou pedestres esperando.
    if (signal.timer > GREEN_BASE - 1 && signal.timer < GREEN_EXTENDED + 0.5) {
      const waiting = signal.demand[other] > 0 || signal.pedDemand[other] > 0;
      if (waiting && signal.extension === 0) signal.extension = GREEN_EXTENDED - GREEN_BASE;
    }

    if (signal.timer >= greenTime) {
      signal.phase = axis === 'z' ? 'zAmber' : 'xAmber';
      signal.timer = 0;
    }
  } else if (signal.phase === 'zAmber' || signal.phase === 'xAmber') {
    if (signal.timer >= AMBER_TIME) {
      signal.phase = signal.phase === 'zAmber' ? 'xGreen' : 'zGreen';
      signal.timer = 0;
      signal.extension = 0;
    }
  }

  for (const axis of ['z', 'x']) {
    const color = colorFor(signal, axis);
    signal.visual[axis].red.visible = color === 'red';
    signal.visual[axis].amber.visible = color === 'amber';
    signal.visual[axis].green.visible = color === 'green';
  }
}

export function createTrafficNetwork(layout, lighting) {
  const { group: signalGroup, signals } = createSignals(layout, lighting);
  const flow = createVehicleFlow(layout, lighting, signals);
  const group = new THREE.Group();
  group.name = 'traffic-system';
  group.add(signalGroup, flow.group);

  function canCrossAt(signal, axis) {
    return (
      colorFor(signal, axis) === 'red' &&
      colorFor(signal, axis === 'z' ? 'x' : 'z') === 'green'
    );
  }

  function canCross(axis) {
    return signals.some((signal) => canCrossAt(signal, axis));
  }

  function requestPedestrianAt(signal, axis) {
    signal.pedDemand[axis] += 1;
  }

  // Tempo restante de verde no eixo perpendicular: janela segura para o
  // pedestre concluir a travessia antes do amarelo.
  function pedestrianWindow(signal, axis) {
    const phaseAxis = axis === 'z' ? 'x' : 'z';
    if (signal.phase !== `${phaseAxis}Green`) return 0;
    return Math.max(0, GREEN_BASE + signal.extension - signal.timer);
  }

  function requestPedestrian(axis) {
    for (const signal of signals) requestPedestrianAt(signal, axis);
  }

  function update(delta) {
    for (const signal of signals) {
      updateSignal(signal, delta);
      // Demanda é consumida a cada passo; carros e pedestres re-registram.
      signal.demand.z = 0;
      signal.demand.x = 0;
      signal.pedDemand.z = 0;
      signal.pedDemand.x = 0;
    }

    flow.update(delta);
  }

  update(0);

  return {
    group,
    update,
    signals,
    canCross,
    canCrossAt,
    requestPedestrian,
    requestPedestrianAt,
    pedestrianWindow,
    debug: { lanes: flow.circuits, signals },
    stats: {
      signals: signals.length,
      circuits: flow.stats.circuits,
      vehicles: flow.stats.vehicles,
      buses: flow.stats.buses,
      trucks: flow.stats.trucks,
      stops: flow.stats.stops,
    },
  };
}
