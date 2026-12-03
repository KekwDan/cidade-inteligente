import * as THREE from 'three';
import { CITY } from './config.js';
import { createCityTextures } from './textures.js';
import { createSceneSetup } from './scene/setup.js';
import { createLighting } from './scene/lighting.js';
import { createLayout } from './world/layout.js';
import { createGround } from './world/ground.js';
import { createCoast } from './world/coast.js';
import { createBoardwalk } from './world/boardwalk.js';
import { createOrla } from './world/orla.js';
import { createBeachAccess } from './world/beachAccess.js';
import { createRoadNetwork } from './world/roads.js';
import { createAirportBypass } from './world/airportBypass.js';
import { createBlocks } from './world/blocks.js';
import { createBuildings } from './world/buildings.js';
import { createWalkways } from './world/walkways.js';
import { createAmusementPark } from './world/amusementPark.js';
import { createAirport } from './world/airport.js';
import { createUrbanLife } from './world/life.js';
import { createLandmarks } from './world/landmarks.js';
import { createBlockPlazas } from './world/plazas.js';
import { createStreetCafes } from './world/cafes.js';
import { createViaduct } from './world/viaduct.js';
import { createCrowd } from './world/crowd.js';
import { createTrafficNetwork } from './world/traffic.js';
import { createSkyTraffic } from './world/skyTraffic.js';
import { createHolograms } from './world/holograms.js';
import { createHyperloop } from './world/hyperloop.js';
import { createHoverboards } from './world/hoverboards.js';
import { createSkyGlobe } from './world/skyGlobe.js';
import { createSkyBillboard } from './world/skyBillboard.js';
import { createChase } from './world/chase.js';
import { createFloodSystem } from './world/flood.js';
import { planVertiports, createVertiports } from './world/vertiports.js';
import { createControlsUI } from './ui/controls.js';

const canvas = document.querySelector('#scene');
const setup = createSceneSetup(canvas);
const { renderer, scene, camera, controls } = setup;

const layout = createLayout(CITY);
// Planeja os vertiportos da orla antes das quadras: a frente da praia reserva
// o terreno e os setores se ajustam à plataforma de 5 vagas.
planVertiports(layout);
const textures = createCityTextures(renderer);

// Cobre a malha urbana e a ala leste exclusiva do aeroporto (x até ~380 m).
const shadowExtent = 400;
const lighting = createLighting(scene, renderer, shadowExtent);
scene.add(lighting.group);

const coast = createCoast(textures, lighting, scene);
const boardwalk = createBoardwalk(layout, textures, lighting);
const orla = createOrla(layout, textures, lighting);
const amusement = createAmusementPark(layout, lighting);
const airport = createAirport(layout, textures, lighting);

scene.add(createGround(textures));
scene.add(coast.group);
scene.add(createRoadNetwork(layout, textures, lighting));

// Contorno do aeroporto: anel viário por fora da cerca, ligado ao acesso.
const airportBypass = createAirportBypass(layout, textures, lighting);
scene.add(airportBypass.group);
scene.add(createBlocks(layout, textures));
scene.add(createBuildings(layout, textures, lighting));
// createBuildings substitui a lista de ocupações; a reserva das plataformas
// entra agora para praças, árvores e postes não invadirem o deque de pouso.
for (const site of layout.vertiports) layout.buildingRects.push(site.rect);
const plazas = createBlockPlazas(layout, lighting);
scene.add(plazas.group);
const landmarks = createLandmarks(layout, textures, lighting);
scene.add(landmarks.group);
const cafes = createStreetCafes(layout, lighting);
scene.add(cafes.group);
const viaduct = createViaduct(layout, lighting);
scene.add(viaduct.group);
scene.add(createWalkways(layout, lighting));
scene.add(amusement.group);
scene.add(airport.group);
scene.add(boardwalk);
scene.add(orla.group);

// Acessos da orla para a areia (passarelas, cercas baixas e vegetação costeira).
const beachAccess = createBeachAccess(layout, lighting, orla.promenadeYAt);
scene.add(beachAccess);

// Trem-bala em tubo: criado antes da multidão para as estações receberem
// passageiros à espera do embarque.
const hyperloop = createHyperloop(layout, lighting);
scene.add(hyperloop.group);

const traffic = createTrafficNetwork(layout, lighting);
const crowd = createCrowd(layout, lighting, traffic);
const life = createUrbanLife(layout, lighting);
scene.add(traffic.group);
scene.add(crowd.group);
scene.add(life.group);

// Camada futurista: tráfego aéreo e hologramas.
const skyTraffic = createSkyTraffic(layout, lighting);
scene.add(skyTraffic.group);
const holograms = createHolograms(layout, lighting);
scene.add(holograms.group);

// Pilotos em hoverboards pelas calçadas e globo holográfico do céu.
const hoverboards = createHoverboards(layout, lighting);
scene.add(hoverboards.group);
const skyGlobe = createSkyGlobe(layout, lighting);
scene.add(skyGlobe.group);

// Outdoor voador com a foto do projeto: paira acima dos corredores aéreos.
const skyBillboard = createSkyBillboard(layout, lighting, renderer);
scene.add(skyBillboard.group);

// Perseguição aérea ligada ao outdoor: fugitivo + 3 viaturas em loop fechado.
const chase = createChase(layout, lighting);
scene.add(chase.group);

// Onda de inundação e drenagem (acionada pelo painel da UI).
const flood = createFloodSystem({ layout, coast, lighting, textures });
scene.add(flood.group);

// Vertiportos com rodízio de 5 vagas, reaproveitando a frota do tráfego aéreo.
const vertiports = createVertiports(layout, lighting);
scene.add(vertiports.group);

lighting.syncNow();

const ui = createControlsUI({
  initialMode: 'day',
  onSelectPreset: (presetKey) => setup.focusPreset(presetKey),
  onToggleTheme: (mode) => lighting.setMode(mode),
  onTriggerFlood: () => flood.trigger(),
});

let lastTime = performance.now();

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const delta = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  coast.update(delta);
  orla.update(delta);
  landmarks.update(delta);
  viaduct.update(delta);
  amusement.update(delta);
  airport.update(delta);
  traffic.update(delta);
  crowd.update(delta);
  life.update(delta);
  skyTraffic.update(delta);
  holograms.update(delta);
  hyperloop.update(delta);
  hoverboards.update(delta);
  skyGlobe.update(delta);
  skyBillboard.update(delta);
  chase.update(delta);
  flood.update(delta);
  vertiports.update(delta);
  ui.setFloodActive(flood.isActive());
  lighting.update(delta);
  setup.update(delta);

  renderer.render(scene, camera);
});

window.__cidade = {
  THREE,
  scene,
  camera,
  renderer,
  controls,
  layout,
  lighting,
  ui,
  traffic,
  crowd,
  skyTraffic,
  holograms,
  hyperloop,
  hoverboards,
  skyGlobe,
  skyBillboard,
  chase,
  flood,
  vertiports,
  airportBypass,
  orla,
  amusement,
  landmarks,
  plazas,
  cafes,
  viaduct,
};
