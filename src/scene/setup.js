import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA_PRESETS, ISLAND, RENDER, THEMES } from '../config.js';

export function createSceneSetup(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, RENDER.maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = THEMES.day.exposure;
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap foi removido no three 0.187; PCF é o filtro de borda suave disponível.
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(THEMES.day.sky);
  scene.fog = new THREE.Fog(THEMES.day.fog, THEMES.day.fogNear, THEMES.day.fogFar);

  const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.8,
    2600,
  );
  camera.position.set(...CAMERA_PRESETS.overview.position);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...CAMERA_PRESETS.overview.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.rotateSpeed = 0.72;
  controls.panSpeed = 0.85;
  controls.zoomSpeed = 0.9;
  controls.minDistance = 24;
  controls.maxDistance = 780;
  controls.minPolarAngle = THREE.MathUtils.degToRad(10);
  // Limite para a câmera nunca atravessar o platô nem a água.
  controls.maxPolarAngle = THREE.MathUtils.degToRad(82);

  // Transição suave de câmera ao clicar nos setores da UI.
  const transition = {
    active: false,
    progress: 0,
    duration: 1.15,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
  };

  // Se o usuário interagir manualmente, interrompe o voo automático imediatamente.
  controls.addEventListener('start', () => {
    transition.active = false;
  });

  function focusPreset(key) {
    const preset = CAMERA_PRESETS[key];
    if (!preset) return;
    transition.fromPos.copy(camera.position);
    transition.toPos.set(...preset.position);
    transition.fromTarget.copy(controls.target);
    transition.toTarget.set(...preset.target);
    transition.progress = 0;
    transition.active = true;
  }

  function update(delta) {
    if (transition.active) {
      transition.progress = Math.min(1, transition.progress + delta / transition.duration);
      const t = transition.progress;
      // Ease cubic in-out suave
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      camera.position.lerpVectors(transition.fromPos, transition.toPos, eased);
      controls.target.lerpVectors(transition.fromTarget, transition.toTarget, eased);
      if (transition.progress >= 1) {
        transition.active = false;
      }
    }

    // Garante limites seguros acima do terreno e da água mesmo durante pan/zoom.
    const maxPanRadius = ISLAND.landRadius * 1.95;
    const targetDist = Math.hypot(controls.target.x, controls.target.z);
    if (targetDist > maxPanRadius) {
      const scale = maxPanRadius / targetDist;
      controls.target.x *= scale;
      controls.target.z *= scale;
    }
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.5, 95);

    controls.update();

    const minCamY = ISLAND.waterLevel + 3.2;
    if (camera.position.y < minCamY) {
      camera.position.y = minCamY;
    }
  }

  function handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, RENDER.maxPixelRatio));
    renderer.setSize(width, height, false);
  }

  window.addEventListener('resize', handleResize);

  return {
    renderer,
    scene,
    camera,
    controls,
    focusPreset,
    update,
    dispose: () => {
      window.removeEventListener('resize', handleResize);
      controls.dispose();
    },
  };
}
