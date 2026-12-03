import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { boxAt, mergeToMesh, paintGeometry } from '../lib/geometry.js';
import { buildFlyingCarGeometries } from './skyTraffic.js';

// Vertiportos de bairro: plataformas de pouso com exatamente 5 vagas numeradas.
// Cada vaga roda um ciclo próprio (aproximação -> espera -> decolagem) e só é
// liberada quando o veículo anterior já subiu acima da altura de segurança, o
// que garante que dois carros nunca disputem a mesma vaga.
//
// A frota é a mesma do tráfego aéreo (geometria e paleta reaproveitadas): dois
// lotes de 5 carros por vertiporto se alternam, sempre com 5 em solo/chegada e
// 5 aguardando a vez.

const SLOTS = 5;
const SLOT_PITCH = 4.8;
const PAD_W = SLOTS * SLOT_PITCH + 4.4;
const PAD_D = 14;
const DECK_H = 0.34;

// Topo do deque e centro do veículo pousado. A folga entre a base do carro
// (~0.39 m abaixo do centro) e a placa da vaga é de 0.185 m: encosta sem
// afundar e sem ficar alto demais.
const CAR_CLEARANCE = 0.68;
const CAR_BOTTOM = 0.39;

// Temporizações do rodízio (segundos), todas avançadas por deltaTime.
const APPROACH = 9;
const HOLD = 6.4;
const DEPART = 8.6;
const STAGGER = 0.3;
const HANDOVER = 0.45;
const APPROACH_ALT = 96;
const RELEASE_Y = 18;

// Os quatro vertiportos ficam na orla, nas quadras da frente da praia. São
// lotes largos, abertos para o mar e sem torre na frente — o oposto do miolo
// de quadra fechado por prédios que antes abrigava as plataformas. Com isso o
// miolo daquelas quadras volta a receber praça, árvores e mobiliário.
const PAD_EDGE = 4.2; // distância do deque à borda da quadra (faixa da areia)
const PAD_MARGIN = 2.4; // folga reservada em volta da plataforma

const SITE_NAMES = [
  'VP-01 Orla Oeste',
  'VP-02 Orla Centro-Oeste',
  'VP-03 Orla Centro',
  'VP-04 Orla Leste',
];

const CAR_COLORS = ['#dfe9f2', '#a9d8e8', '#2f3d4f', '#f2c14e', '#e8792f', '#7fd8e8', '#f4efe6'];

const clamp01 = (value) => Math.max(0, Math.min(1, value));

function localToWorld(site, lx, lz) {
  return {
    x: site.x + lx * site.cos + lz * site.sin,
    z: site.z - lx * site.sin + lz * site.cos,
  };
}

// --- 1. Planejamento: onde ficam os vertiportos ---------------------------
// Uma plataforma de 5 vagas por quadra da orla, na faixa sul do lote, virada
// para a areia. O deck da praia já serve de pátio e o mobiliário se desloca
// para as laterais (ver sectors/waterfront.js).
export function planVertiports(layout) {
  if (layout.vertiports) return layout.vertiports;

  const blocks = layout.blocks
    .filter((block) => block.zone === 'waterfront' && !block.eastBank)
    .sort((a, b) => a.centerX - b.centerX);

  const sites = blocks.slice(0, 4).map((block, index) => {
    const lot = block.lot;
    const x = (lot.minX + lot.maxX) / 2;
    const maxZ = lot.maxZ - PAD_EDGE;
    const minZ = maxZ - PAD_D;
    const pad = { minX: x - PAD_W / 2, maxX: x + PAD_W / 2, minZ, maxZ };

    // O setor da orla consulta a plataforma para afastar pérgula, espreguiçadeiras
    // e bancos do tabuleiro de pouso.
    block.vertiportPad = pad;

    return {
      index,
      name: SITE_NAMES[index] ?? `VP-0${index + 1} Orla`,
      blockId: block.id,
      x,
      z: (minZ + maxZ) / 2,
      // Plataforma paralela à praia: pousa de frente para o mar e decola para a
      // cidade, sem cruzar prédios.
      rot: 0,
      cos: 1,
      sin: 0,
      // O carro nasce com o nariz em +Z; pousa virado para -Z local.
      parkedYaw: Math.PI,
      pad,
      rect: {
        minX: pad.minX - PAD_MARGIN,
        maxX: pad.maxX + PAD_MARGIN,
        minZ: pad.minZ - PAD_MARGIN,
        maxZ: pad.maxZ + PAD_MARGIN,
      },
    };
  });

  layout.vertiports = sites;
  return sites;
}

// --- 2. Textura do número das vagas (atlas 1..5) --------------------------
function createSlotNumberTexture() {
  const cell = 256;
  const canvas = document.createElement('canvas');
  canvas.width = cell * SLOTS;
  canvas.height = cell;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < SLOTS; i += 1) {
    const x = i * cell;
    ctx.fillStyle = 'rgba(8, 22, 32, 0.72)';
    ctx.fillRect(x + 22, 22, cell - 44, cell - 44);
    ctx.strokeStyle = 'rgba(80, 240, 255, 0.9)';
    ctx.lineWidth = 8;
    ctx.strokeRect(x + 22, 22, cell - 44, cell - 44);

    ctx.fillStyle = '#f2ffff';
    ctx.font = '700 148px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x + cell / 2, cell / 2 + 4);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function numberedPlate(index) {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setX(i, (index + uv.getX(i)) / SLOTS);
  }
  uv.needsUpdate = true;
  return geometry;
}

// --- 3. Construção --------------------------------------------------------
export function createVertiports(layout, lighting, plannedSites = null) {
  const sites = plannedSites ?? planVertiports(layout);
  const group = new THREE.Group();
  group.name = 'vertiports';

  const base = layout.curbHeight;
  const deckTop = base + DECK_H;
  const carY = deckTop + CAR_CLEARANCE;
  const markingY = deckTop + 0.125;
  const numberY = deckTop + 0.142;

  const structureMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.42,
  });
  const markingMat = new THREE.MeshStandardMaterial({
    color: '#d8feff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.05,
    roughness: 0.3,
    metalness: 0.1,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: '#ffe3ae',
    emissive: '#ffb347',
    emissiveIntensity: 1.25,
    roughness: 0.24,
  });
  if (lighting) {
    lighting.registerEmissive(markingMat, 'neon');
    lighting.registerEmissive(beaconMat, 'neon');
  }

  const numberTexture = createSlotNumberTexture();
  const numberMat = new THREE.MeshStandardMaterial({
    map: numberTexture,
    transparent: true,
    depthWrite: false,
    roughness: 0.55,
    metalness: 0,
    emissive: '#ffffff',
    emissiveMap: numberTexture,
    emissiveIntensity: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  if (lighting) lighting.registerEmissive(numberMat, 'lamp');

  const numberPlanes = [];
  const statusSpots = [];

  for (const site of sites) {
    site.delay = site.index * 4.6;
    const padGroup = new THREE.Group();
    padGroup.name = `vertiport-${site.index + 1}`;
    padGroup.position.set(site.x, 0, site.z);
    padGroup.rotation.y = site.rot;

    const metal = [];
    const glow = [];
    const amber = [];

    // Saia estrutural e tabuleiro.
    metal.push(paintGeometry(boxAt(PAD_W + 0.8, 0.16, PAD_D + 0.8, 0, base + 0.08, 0), '#2b333d'));
    metal.push(paintGeometry(boxAt(PAD_W, DECK_H, PAD_D, 0, base + DECK_H / 2, 0), '#3a4553'));
    metal.push(
      paintGeometry(boxAt(PAD_W - 1.2, 0.06, PAD_D - 1.2, 0, deckTop + 0.03, 0), '#242b36'),
    );

    for (let i = 0; i < SLOTS; i += 1) {
      const sx = (i - (SLOTS - 1) / 2) * SLOT_PITCH;

      // Placa escura da vaga.
      metal.push(paintGeometry(boxAt(4.2, 0.05, 9.2, sx, deckTop + 0.08, 0), '#1b212b'));

      // Contorno luminoso da vaga (2 trilhos + 2 travessas).
      for (const side of [-1, 1]) {
        glow.push(boxAt(0.13, 0.02, 9.2, sx + side * 2.25, markingY, 0));
        glow.push(boxAt(4.63, 0.02, 0.13, sx, markingY, side * 4.6));
      }

      // Número pintado no piso, atrás do nariz do carro.
      const plate = numberedPlate(i);
      plate.rotateX(-Math.PI / 2);
      plate.translate(sx, numberY, -3.4);
      plate.applyMatrix4(
        new THREE.Matrix4().makeRotationY(site.rot).setPosition(site.x, 0, site.z),
      );
      numberPlanes.push(plate);

      statusSpots.push({ site, slotIndex: i });
    }

    // Moldura do perímetro.
    glow.push(boxAt(PAD_W - 0.9, 0.02, 0.16, 0, markingY, PAD_D / 2 - 0.55));
    glow.push(boxAt(PAD_W - 0.9, 0.02, 0.16, 0, markingY, -PAD_D / 2 + 0.55));
    glow.push(boxAt(0.16, 0.02, PAD_D - 1.1, PAD_W / 2 - 0.55, markingY, 0));
    glow.push(boxAt(0.16, 0.02, PAD_D - 1.1, -PAD_W / 2 + 0.55, markingY, 0));

    // Setas de aproximação na borda de entrada (+Z).
    for (const dx of [-1.3, 0, 1.3]) {
      const chevron = boxAt(0.16, 0.02, 1.1, 0, 0, 0);
      chevron.rotateY(dx * 0.32);
      chevron.translate(PAD_W / 2 - 3.4 + dx, markingY, PAD_D / 2 - 1.5);
      glow.push(chevron);
    }

    // Mastro de sinalização com barra luminosa âmbar.
    const mastX = PAD_W / 2 - 0.9;
    const mastZ = -PAD_D / 2 + 0.9;
    metal.push(paintGeometry(boxAt(0.34, 4.6, 0.34, mastX, base + 2.3, mastZ), '#46525f'));
    metal.push(paintGeometry(boxAt(0.5, 0.16, 0.5, mastX, base + 4.66, mastZ), '#2e3843'));
    amber.push(boxAt(0.24, 0.24, 1.5, mastX, base + 4.5, mastZ + 0.85));

    // Balizas de canto, uma base metálica + um topo emissivo.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bx = sx * (PAD_W / 2 - 0.85);
        const bz = sz * (PAD_D / 2 - 0.85);
        metal.push(
          paintGeometry(new THREE.CylinderGeometry(0.3, 0.34, 0.22, 8).translate(bx, deckTop + 0.11, bz), '#4c5867'),
        );
        amber.push(
          new THREE.CylinderGeometry(0.17, 0.2, 0.44, 8).translate(bx, deckTop + 0.42, bz),
        );
      }
    }

    const metalMesh = mergeToMesh(metal, structureMat, `vertiport-${site.index + 1}-deck`);
    metalMesh.castShadow = true;
    metalMesh.receiveShadow = true;

    const glowMesh = mergeToMesh(glow, markingMat, `vertiport-${site.index + 1}-markings`);

    const amberMesh = mergeToMesh(amber, beaconMat, `vertiport-${site.index + 1}-beacons`);

    padGroup.add(metalMesh, glowMesh, amberMesh);
    group.add(padGroup);

    // --- Curvas de aproximação e saída, em coordenadas de mundo -----------
    site.slots = [];
    for (let i = 0; i < SLOTS; i += 1) {
      const sx = (i - (SLOTS - 1) / 2) * SLOT_PITCH;
      const point = (lx, y, lz) => {
        const world = localToWorld(site, lx, lz);
        return new THREE.Vector3(world.x, y, world.z);
      };

      // Coluna de descida à frente da vaga, deslizando para dentro nos últimos
      // metros. Tudo dentro do tabuleiro: nenhum prédio intercepta o pouso.
      const approachCurve = new THREE.CatmullRomCurve3(
        [
          point(sx, APPROACH_ALT, 7),
          point(sx, 62, 6.8),
          point(sx, 26, 6.2),
          point(sx, carY + 7.5, 4.6),
          point(sx, carY + 2.4, 2.2),
          point(sx, carY, 0),
        ],
        false,
        'catmullrom',
        0.4,
      );

      // Saída pela borda oposta (-Z), separada da coluna de chegada.
      const departCurve = new THREE.CatmullRomCurve3(
        [
          point(sx, carY, 0),
          point(sx, carY + 1.6, -1),
          point(sx, 16, -2.6),
          point(sx, 34, -4.4),
          point(sx * 0.7, 64, -8),
          point(sx * 0.5, APPROACH_ALT, -16),
        ],
        false,
        'catmullrom',
        0.4,
      );

      const parked = localToWorld(site, sx, 0);
      site.slots.push({
        index: i,
        phase: 'idle',
        t: 0,
        // Cada vertiporto entra no ciclo com um atraso próprio; dentro dele as
        // 5 vagas descem em cascata curta (STAGGER).
        wait: site.delay + 0.2 + i * STAGGER,
        car: null,
        departing: null,
        next: 0,
        cars: [],
        lampColor: '',
        lampIndex: 0,
        approachCurve,
        departCurve,
        parkedX: parked.x,
        parkedZ: parked.z,
      });
    }
  }

  // --- 4. Frota reaproveitada do tráfego aéreo ---------------------------
  const { body, glow } = buildFlyingCarGeometries();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.24,
    metalness: 0.72,
  });
  const carGlowMat = new THREE.MeshStandardMaterial({
    color: '#d8fbff',
    emissive: PALETTE.cyan,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  if (lighting) lighting.registerEmissive(carGlowMat, 'neon');

  const cars = [];
  for (const site of sites) {
    for (const slot of site.slots) {
      for (let batch = 0; batch < 2; batch += 1) {
        const car = {
          index: cars.length,
          slot,
          batch,
          color: CAR_COLORS[(cars.length + batch * 3) % CAR_COLORS.length],
          pitch: 0,
          visible: false,
        };
        cars.push(car);
        slot.cars.push(car);
      }
    }
  }

  const hidden = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001);
  const bodies = new THREE.InstancedMesh(
    body,
    bodyMat,
    cars.length,
  );
  bodies.name = 'vertiport-car-bodies';
  const lights = new THREE.InstancedMesh(glow, carGlowMat, cars.length);
  lights.name = 'vertiport-car-lights';
  const color = new THREE.Color();
  for (const car of cars) {
    bodies.setMatrixAt(car.index, hidden);
    lights.setMatrixAt(car.index, hidden);
    color.set(car.color);
    bodies.setColorAt(car.index, color);
  }
  bodies.instanceMatrix.needsUpdate = true;
  if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  lights.instanceMatrix.needsUpdate = true;
  bodies.castShadow = false;
  group.add(bodies, lights);

  // --- 5. Lâmpadas de estado das vagas (livre / aproximação / em solo) ----
  const lampGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#ffffff',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  if (lighting) lighting.registerEmissive(lampMat, 'neon');
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, statusSpots.length);
  lamps.name = 'vertiport-slot-lamps';
  const lampDummy = new THREE.Object3D();
  const lampColor = new THREE.Color();
  for (let i = 0; i < statusSpots.length; i += 1) {
    const spot = statusSpots[i];
    const sx = (spot.slotIndex - (SLOTS - 1) / 2) * SLOT_PITCH;
    const world = localToWorld(spot.site, sx, 5.5);
    lampDummy.position.set(world.x, deckTop + 0.18, world.z);
    lampDummy.updateMatrix();
    lamps.setMatrixAt(i, lampDummy.matrix);
    lampColor.set('#7ff4ff');
    lamps.setColorAt(i, lampColor);
    spot.site.slots[spot.slotIndex].lampIndex = i;
  }
  lamps.instanceMatrix.needsUpdate = true;
  if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
  group.add(lamps);

  const numbers = mergeToMesh(numberPlanes, numberMat, 'vertiport-slot-numbers');
  numbers.receiveShadow = false;
  group.add(numbers);

  // --- 6. Ciclo de rodízio ----------------------------------------------
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const LAMP_IDLE = '#7ff4ff';
  const LAMP_APPROACH = '#ffc46b';
  const LAMP_HOLD = '#2ee3b5';

  function writeCar(car, x, y, z, yaw, pitch, scale = 1) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(pitch, yaw, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    bodies.setMatrixAt(car.index, dummy.matrix);
    lights.setMatrixAt(car.index, dummy.matrix);
    car.visible = true;
  }

  function hideCar(car) {
    bodies.setMatrixAt(car.index, hidden);
    lights.setMatrixAt(car.index, hidden);
    car.visible = false;
  }

  function syncLamp(slot) {
    const next =
      slot.phase === 'approach' ? LAMP_APPROACH : slot.phase === 'hold' ? LAMP_HOLD : LAMP_IDLE;
    if (next === slot.lampColor) return;
    slot.lampColor = next;
    lampColor.set(next);
    lamps.setColorAt(slot.lampIndex, lampColor);
    lamps.instanceColor.needsUpdate = true;
  }

  function beginApproach(slot) {
    const car = slot.cars[slot.next];
    slot.next = 1 - slot.next;
    if (!car) return;
    slot.car = car;
    slot.phase = 'approach';
    slot.t = 0;
    car.pitch = 0;
    syncLamp(slot);
  }

  const stats = { sites: sites.length, slots: sites.length * SLOTS, cars: cars.length, landings: 0 };

  function update(delta) {
    const dt = Math.min(delta, 0.08);

    for (const site of sites) {
      for (const slot of site.slots) {
        // Carro que já liberou a vaga e ainda está subindo.
        if (slot.departing) {
          const ghost = slot.departing;
          ghost.t += dt;
          const u = clamp01(ghost.t / DEPART);
          slot.departCurve.getPointAt(Math.pow(u, 2.2), point);
          slot.departCurve.getTangentAt(Math.pow(u, 2.2), tangent);
          const targetPitch = -Math.asin(THREE.MathUtils.clamp(tangent.y, -1, 1)) * 0.32;
          ghost.car.pitch += (targetPitch - ghost.car.pitch) * Math.min(1, dt * 3.2);
          // Some suavemente no alto da subida, já fora da rota visível.
          const fade = 1 - clamp01((u - 0.8) / 0.2);
          writeCar(ghost.car, point.x, point.y, point.z, site.parkedYaw, ghost.car.pitch, fade);
          if (u >= 1) {
            hideCar(ghost.car);
            slot.departing = null;
          }
        }

        switch (slot.phase) {
          case 'idle': {
            slot.t += dt;
            if (slot.t >= slot.wait) beginApproach(slot);
            break;
          }
          case 'approach': {
            slot.t += dt;
            const u = clamp01(slot.t / APPROACH);
            const eased = 1 - Math.pow(1 - u, 2.4);
            slot.approachCurve.getPointAt(eased, point);
            slot.approachCurve.getTangentAt(eased, tangent);
            const targetPitch = -Math.asin(THREE.MathUtils.clamp(tangent.y, -1, 1)) * 0.32;
            if (slot.car) {
              slot.car.pitch += (targetPitch - slot.car.pitch) * Math.min(1, dt * 3.4);
              writeCar(
                slot.car,
                point.x,
                point.y,
                point.z,
                site.parkedYaw,
                slot.car.pitch,
                clamp01(u / 0.1),
              );
            }
            if (u >= 1) {
              slot.phase = 'hold';
              slot.t = 0;
              stats.landings += 1;
              syncLamp(slot);
            }
            break;
          }
          case 'hold': {
            slot.t += dt;
            if (slot.car) {
              slot.car.pitch += (0 - slot.car.pitch) * Math.min(1, dt * 4);
              writeCar(slot.car, slot.parkedX, carY, slot.parkedZ, site.parkedYaw, slot.car.pitch);
            }
            if (slot.t >= HOLD) {
              slot.phase = 'depart';
              slot.t = 0;
              syncLamp(slot);
            }
            break;
          }
          case 'depart': {
            slot.t += dt;
            const u = clamp01(slot.t / DEPART);
            const eased = Math.pow(u, 2.2);
            slot.departCurve.getPointAt(eased, point);
            slot.departCurve.getTangentAt(eased, tangent);
            const targetPitch = -Math.asin(THREE.MathUtils.clamp(tangent.y, -1, 1)) * 0.32;
            if (slot.car) {
              slot.car.pitch += (targetPitch - slot.car.pitch) * Math.min(1, dt * 3.2);
              writeCar(slot.car, point.x, point.y, point.z, site.parkedYaw, slot.car.pitch);
            }
            // Acima da altura de segurança a vaga já pode receber o próximo
            // carro: a nova descida começa enquanto este ainda sobe.
            if (point.y >= RELEASE_Y || u >= 1) {
              slot.departing = { car: slot.car, t: u * DEPART };
              slot.car = null;
              slot.phase = 'idle';
              slot.t = 0;
              slot.wait = HANDOVER + slot.index * STAGGER;
              syncLamp(slot);
            }
            break;
          }
          default:
            break;
        }
      }
    }

    bodies.instanceMatrix.needsUpdate = true;
    lights.instanceMatrix.needsUpdate = true;
  }

  update(0);

  return {
    group,
    update,
    sites,
    stats,
    getStatus: () =>
      sites.map((site) => ({
        name: site.name,
        x: site.x,
        z: site.z,
        slots: site.slots.map((slot) => ({
          slot: slot.index + 1,
          phase: slot.phase,
          occupied: Boolean(slot.car || slot.departing),
        })),
      })),
  };
}
