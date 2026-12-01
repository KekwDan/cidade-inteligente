import * as THREE from 'three';
import { RENDER, THEMES } from '../config.js';

// Sistema único de iluminação Dia / Noite Futurística.
// Apenas a luz direcional principal projeta sombras para manter o FPS alto.
export function createLighting(scene, renderer, extent) {
  const group = new THREE.Group();
  group.name = 'lighting';

  const dayTheme = THEMES.day;
  const nightTheme = THEMES.night;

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
    sun,
    hemi,
    registerEmissive,
    registerWater,
    setMode,
    getMode,
    update,
    syncNow: () => applyBlend(currentBlend),
  };
}
