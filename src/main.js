import * as THREE from 'three';
import { CITY } from './config.js';
import { createCityTextures } from './textures.js';
import { createSceneSetup } from './scene/setup.js';
import { createLighting } from './scene/lighting.js';
import { createLayout } from './world/layout.js';
import { createGround } from './world/ground.js';
import { createCoast } from './world/coast.js';
import { createBoardwalk } from './world/boardwalk.js';
import { createRoadNetwork } from './world/roads.js';
import { createBlocks } from './world/blocks.js';
import { createBuildings } from './world/buildings.js';
import { createWalkways } from './world/walkways.js';
import { createAmusementPark } from './world/amusementPark.js';
import { createAirport } from './world/airport.js';
import { createUrbanLife } from './world/life.js';
import { createMetroSystem } from './world/metro.js';
import { createControlsUI } from './ui/controls.js';

const canvas = document.querySelector('#scene');
const setup = createSceneSetup(canvas);
const { renderer, scene, camera, controls } = setup;

const layout = createLayout(CITY);
const textures = createCityTextures(renderer);

const shadowExtent = 285;
const lighting = createLighting(scene, renderer, shadowExtent);
scene.add(lighting.group);

const coast = createCoast(textures, lighting);
const boardwalk = createBoardwalk(layout, textures, lighting);
const amusement = createAmusementPark(layout, lighting);
const airport = createAirport(layout, textures, lighting);

scene.add(createGround(textures));
scene.add(coast.group);
scene.add(createRoadNetwork(layout, textures, lighting));
scene.add(createBlocks(layout, textures));
scene.add(createBuildings(layout, textures, lighting));
scene.add(createWalkways(layout, lighting));
scene.add(amusement.group);
scene.add(airport.group);
scene.add(boardwalk);

const metro = createMetroSystem(layout, lighting);
scene.add(metro.group);

const life = createUrbanLife(layout, lighting);
scene.add(life.group);

lighting.syncNow();

const ui = createControlsUI({
  initialMode: 'day',
  onSelectPreset: (presetKey) => setup.focusPreset(presetKey),
  onToggleTheme: (mode) => lighting.setMode(mode),
});

let lastTime = performance.now();

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const delta = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  coast.update(delta);
  amusement.update(delta);
  airport.update(delta);
  life.update(delta);
  metro.group.update(delta);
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
  metro,
};
