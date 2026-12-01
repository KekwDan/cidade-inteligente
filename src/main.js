import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CITY, PALETTE, RENDER } from './config.js';
import { createCityTextures } from './textures.js';
import { createLayout } from './world/layout.js';
import { createGround } from './world/ground.js';
import { createRoadNetwork } from './world/roads.js';
import { createBlocks } from './world/blocks.js';
import { createCoast } from './world/coast.js';
import { createLighting } from './scene/lighting.js';

const canvas = document.querySelector('#scene');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, RENDER.maxPixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.sky);
scene.fog = new THREE.Fog(PALETTE.fog, RENDER.fogNear, RENDER.fogFar);

const layout = createLayout(CITY);
const textures = createCityTextures(renderer);

const coast = createCoast(textures);

scene.add(createGround(layout, textures));
scene.add(coast.group);
scene.add(createRoadNetwork(layout, textures));
scene.add(createBlocks(layout, textures));
scene.add(createLighting(layout));

const camera = new THREE.PerspectiveCamera(
  52,
  window.innerWidth / window.innerHeight,
  0.5,
  2600,
);
// Câmera do lado do mar, olhando a cidade por cima da praia.
camera.position.set(70, 270, 530);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 70);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 14;
controls.maxDistance = Math.max(layout.width, layout.depth) * 3;
controls.maxPolarAngle = THREE.MathUtils.degToRad(86);

function handleResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, RENDER.maxPixelRatio));
  renderer.setSize(width, height, false);
}

window.addEventListener('resize', handleResize);

let lastTime = performance.now();

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const delta = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;
  coast.update(delta);
  controls.update();
  renderer.render(scene, camera);
});

// Acesso rápido para os próximos passos (prédios, pedestres, semáforos).
window.__cidade = { THREE, scene, camera, renderer, controls, layout, textures, coast };
