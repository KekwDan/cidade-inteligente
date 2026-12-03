import * as THREE from 'three';
import { RENDER, THEMES } from '../config.js';

// Sistema único de iluminação Dia / Noite Futurística.
// Apenas a luz direcional principal projeta sombras para manter o FPS alto.
// Céu tropical em degradê: domo com shader próprio no lugar da cor chapada.
function createSkyDome(dayTheme) {
  const uniforms = {
    uTop: { value: new THREE.Color(dayTheme.skyTop) },
    uHorizon: { value: new THREE.Color(dayTheme.skyHorizon) },
    uSunColor: { value: new THREE.Color(dayTheme.sunColor) },
    uSunDir: { value: new THREE.Vector3(0.6, 0.55, 0.4).normalize() },
    uNight: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uNight;
      varying vec3 vDir;

      void main() {
        vec3 dir = normalize(vDir);
        float height = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(height, 0.55));

        float sun = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sun, 320.0) * (1.0 - uNight) * 1.35;
        col += uSunColor * pow(sun, 9.0) * (1.0 - uNight) * 0.18;

        // Névoa quente do horizonte, típica de litoral tropical.
        col = mix(col, uHorizon * 1.02, pow(1.0 - height, 8.0) * 0.55);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2100, 40, 22), material);
  mesh.name = 'sky-dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return { mesh, uniforms };
}

// Mapa de ambiente gerado a partir de um degradê equiretangular: dá reflexos
// de céu aos vidros espelhados das torres sem carregar nenhum HDR externo.
function createSkyEnvironment(renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#1f6fbe');
  gradient.addColorStop(0.38, '#79c2ea');
  gradient.addColorStop(0.5, '#d9eefb');
  gradient.addColorStop(0.56, '#cdbb96');
  gradient.addColorStop(1, '#3f5c4a');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 256);

  const glow = ctx.createRadialGradient(96, 74, 0, 96, 74, 92);
  glow.addColorStop(0, 'rgba(255, 250, 232, 1)');
  glow.addColorStop(1, 'rgba(255, 250, 232, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromEquirectangular(texture).texture;
  pmrem.dispose();
  texture.dispose();
  return envMap;
}

export function createLighting(scene, renderer, extent) {
  const group = new THREE.Group();
  group.name = 'lighting';

  const dayTheme = THEMES.day;
  const nightTheme = THEMES.night;

  const sky = createSkyDome(dayTheme);
  group.add(sky.mesh);

  scene.environment = createSkyEnvironment(renderer);
  scene.environmentIntensity = dayTheme.environmentIntensity ?? 0.6;

  const hemi = new THREE.HemisphereLight(
    dayTheme.hemiSky,
    dayTheme.hemiGround,
    dayTheme.hemiIntensity,
  );
  group.add(hemi);

  const sun = new THREE.DirectionalLight(dayTheme.sunColor, dayTheme.sunIntensity);
  sun.position.set(...dayTheme.sunPosition);
  sun.castShadow = true;

  sun.shadow.mapSize.set(RENDER.shadowMapSize, RENDER.shadowMapSize);
  sun.shadow.camera.left = -extent;
  sun.shadow.camera.right = extent;
  sun.shadow.camera.top = extent;
  sun.shadow.camera.bottom = -extent;
  sun.shadow.camera.near = 40;
  sun.shadow.camera.far = 920;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.24;
  sun.shadow.camera.updateProjectionMatrix();

  sun.target.position.set(28, 0, 20);
  group.add(sun, sun.target);

  // Astro visível no céu alinhado com a direção exata da luz direcional.
  const discGeometry = new THREE.SphereGeometry(22, 16, 12);
  const discMaterial = new THREE.MeshBasicMaterial({
    color: dayTheme.sunDiscColor,
    transparent: true,
    opacity: dayTheme.sunDiscOpacity,
    fog: false,
  });
  const celestialDisc = new THREE.Mesh(discGeometry, discMaterial);
  celestialDisc.name = 'celestial-disc';
  group.add(celestialDisc);

  // Registro de materiais que respondem à transição dia/noite.
  const registeredMaterials = [];
  let seaMaterial = null;
  let foamMaterial = null;

  function registerEmissive(material, category = 'neon') {
    registeredMaterials.push({
      material,
      category,
      baseIntensity: material.emissiveIntensity ?? 1,
    });
    return material;
  }

  // Aceita o ShaderMaterial do oceano (uniforms) ou um material padrão (color).
  function registerWater(seaMat, foamMat) {
    seaMaterial = seaMat;
    foamMaterial = foamMat;
  }

  let targetBlend = 0; // 0 = dia, 1 = noite futurística
  let currentBlend = 0;

  const tmpColorA = new THREE.Color();
  const tmpColorB = new THREE.Color();
  const tmpVecA = new THREE.Vector3();
  const tmpVecB = new THREE.Vector3();

  function lerpInto(target, hexDay, hexNight, t) {
    tmpColorA.set(hexDay);
    tmpColorB.set(hexNight);
    target.copy(tmpColorA).lerp(tmpColorB, t);
  }

  function applyBlend(t) {
    // Céu, névoa e exposição
    lerpInto(scene.background, dayTheme.sky, nightTheme.sky, t);
    lerpInto(scene.fog.color, dayTheme.fog, nightTheme.fog, t);
    scene.fog.near = THREE.MathUtils.lerp(dayTheme.fogNear, nightTheme.fogNear, t);
    scene.fog.far = THREE.MathUtils.lerp(dayTheme.fogFar, nightTheme.fogFar, t);

    renderer.toneMappingExposure = THREE.MathUtils.lerp(dayTheme.exposure, nightTheme.exposure, t);
    scene.environmentIntensity = THREE.MathUtils.lerp(
      dayTheme.environmentIntensity ?? 0.6,
      nightTheme.environmentIntensity ?? 0.2,
      t,
    );

    // Domo atmosférico
    lerpInto(sky.uniforms.uTop.value, dayTheme.skyTop, nightTheme.skyTop, t);
    lerpInto(sky.uniforms.uHorizon.value, dayTheme.skyHorizon, nightTheme.skyHorizon, t);
    sky.uniforms.uSunColor.value.copy(sun.color);
    sky.uniforms.uSunDir.value.copy(sun.position).normalize();
    sky.uniforms.uNight.value = t;

    // Luz hemisférica
    lerpInto(hemi.color, dayTheme.hemiSky, nightTheme.hemiSky, t);
    lerpInto(hemi.groundColor, dayTheme.hemiGround, nightTheme.hemiGround, t);
    hemi.intensity = THREE.MathUtils.lerp(dayTheme.hemiIntensity, nightTheme.hemiIntensity, t);

    // Luz principal (sol -> lua)
    lerpInto(sun.color, dayTheme.sunColor, nightTheme.sunColor, t);
    sun.intensity = THREE.MathUtils.lerp(dayTheme.sunIntensity, nightTheme.sunIntensity, t);

    tmpVecA.set(...dayTheme.sunPosition);
    tmpVecB.set(...nightTheme.sunPosition);
    sun.position.lerpVectors(tmpVecA, tmpVecB, t);
    celestialDisc.position.copy(sun.position).normalize().multiplyScalar(1100);

    lerpInto(discMaterial.color, dayTheme.sunDiscColor, nightTheme.sunDiscColor, t);
    discMaterial.opacity = THREE.MathUtils.lerp(dayTheme.sunDiscOpacity, nightTheme.sunDiscOpacity, t);

    // Emissivos da cidade
    for (const entry of registeredMaterials) {
      const dayMult =
        entry.category === 'window'
          ? dayTheme.windowEmissive
          : entry.category === 'lamp'
            ? dayTheme.lampEmissive
            : dayTheme.neonEmissive;
      const nightMult =
        entry.category === 'window'
          ? nightTheme.windowEmissive
          : entry.category === 'lamp'
            ? nightTheme.lampEmissive
            : nightTheme.neonEmissive;
      entry.material.emissiveIntensity =
        entry.baseIntensity * THREE.MathUtils.lerp(dayMult, nightMult, t);
    }

    // Mar e espuma
    if (seaMaterial) {
      if (seaMaterial.uniforms?.uDeepColor) {
        const uniforms = seaMaterial.uniforms;
        lerpInto(uniforms.uDeepColor.value, dayTheme.seaColor, nightTheme.seaColor, t);
        lerpInto(uniforms.uShallowColor.value, dayTheme.seaShallow, nightTheme.seaShallow, t);
        lerpInto(uniforms.uSkyTopColor.value, dayTheme.skyTop, nightTheme.skyTop, t);
        lerpInto(uniforms.uSkyHorizonColor.value, dayTheme.skyHorizon, nightTheme.skyHorizon, t);
        lerpInto(uniforms.uSunColor.value, dayTheme.sunColor, nightTheme.sunColor, t);
        uniforms.uSunIntensity.value = sun.intensity * 0.85;
        uniforms.uSunDirection.value.copy(sun.position).normalize();
        uniforms.uNight.value = t;
      } else if (seaMaterial.color) {
        lerpInto(seaMaterial.color, dayTheme.seaColor, nightTheme.seaColor, t);
      }
    }
    if (foamMaterial) {
      foamMaterial.opacity = THREE.MathUtils.lerp(dayTheme.foamOpacity, nightTheme.foamOpacity, t);
    }
  }

  function setMode(mode) {
    targetBlend = mode === 'night' ? 1 : 0;
  }

  function getMode() {
    return targetBlend >= 0.5 ? 'night' : 'day';
  }

  // Fração contínua dia (0) -> noite (1), usada por efeitos que acompanham a
  // transição (globo holográfico, onda de inundação, hoverboards).
  function getBlend() {
    return currentBlend;
  }

  function update(delta) {
    if (Math.abs(currentBlend - targetBlend) > 0.0005) {
      const rate = 1 - Math.exp(-delta * 3.8);
      currentBlend = THREE.MathUtils.lerp(currentBlend, targetBlend, rate);
      applyBlend(currentBlend);
    }
  }

  applyBlend(0);

  return {
    group,
    sky,
    sun,
    hemi,
    registerEmissive,
    registerWater,
    setMode,
    getMode,
    getBlend,
    update,
    syncNow: () => applyBlend(currentBlend),
  };
}
