import * as THREE from 'three';
import { PALETTE } from '../config.js';

// Globo holográfico suspenso sobre a cidade (inspiração Megamente): esfera
// translúcida com meridianos procedurais, anéis orbitais, arcos de interface e
// marcadores de sol/lua que percorrem a órbita conforme o ciclo dia/noite.

const CENTER = new THREE.Vector3(-238, 296, -338);
const RADIUS = 64;

const GLOBE_VERTEX = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying vec3 vWorld;

  void main() {
    vLocal = normalize(position);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const GLOBE_FRAGMENT = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uSunDirection;
  uniform float uTime;
  uniform float uNight;
  uniform float uOpacity;

  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying vec3 vWorld;

  void main() {
    vec3 n = normalize(vNormalW);
    vec3 viewDir = normalize(cameraPosition - vWorld);

    float lon = atan(vLocal.z, vLocal.x);
    float lat = asin(clamp(vLocal.y, -1.0, 1.0));

    // Malha de meridianos/paralelos finos (interface holográfica).
    float meridians = smoothstep(0.9, 1.0, abs(cos(lon * 18.0)));
    float parallels = smoothstep(0.9, 1.0, abs(cos(lat * 18.0)));
    float grid = clamp(meridians + parallels, 0.0, 1.0);

    // Linha de varredura subindo pelo globo.
    float scan = smoothstep(0.988, 1.0, sin(lat * 26.0 - uTime * 1.5));

    float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.4);
    float daySide = smoothstep(-0.3, 0.75, dot(n, normalize(uSunDirection)));

    vec3 color = mix(uColorA, uColorB, 0.35 + daySide * 0.65);
    float alpha = (0.045 + grid * 0.5 + fresnel * 0.85 + scan * 0.22) * uOpacity;
    alpha *= 0.8 + uNight * 0.45;

    gl_FragColor = vec4(color * alpha, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function marker(radius, color, haloOpacity) {
  const group = new THREE.Group();

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 12, 10),
    new THREE.MeshBasicMaterial({ color, fog: false }),
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 3.1, 12, 10),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: haloOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  group.add(core, halo);
  return group;
}

// Anel de marcações de interface (traços radiais) ao redor do globo.
function tickRing(radius, count, color) {
  const group = new THREE.Group();
  const tick = new THREE.BoxGeometry(0.5, 2.6, 0.5);
  const major = new THREE.BoxGeometry(0.55, 4.4, 0.55);
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const mesh = new THREE.Mesh(i % 6 === 0 ? major : tick, material);
    mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    mesh.rotation.z = angle - Math.PI / 2;
    group.add(mesh);
  }
  return group;
}

export function createSkyGlobe(layout, lighting) {
  const group = new THREE.Group();
  group.name = 'sky-globe';
  group.position.copy(CENTER);
  group.rotation.set(0.06, -0.5, -0.12);

  const globeMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uColorA: { value: new THREE.Color('#1a6f9c') },
      uColorB: { value: new THREE.Color(PALETTE.cyan) },
      uSunDirection: { value: new THREE.Vector3(0.6, 0.6, 0.4).normalize() },
      uTime: { value: 0 },
      uNight: { value: 0 },
      uOpacity: { value: 0.9 },
    },
    vertexShader: GLOBE_VERTEX,
    fragmentShader: GLOBE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const globe = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 48, 32), globeMaterial);
  globe.name = 'sky-globe-sphere';
  group.add(globe);

  // Anéis orbitais inclinados, cada um girando num eixo próprio.
  const ringSpecs = [
    { radius: RADIUS * 1.1, tube: 0.45, color: PALETTE.cyan, tilt: 0.22, speed: 0.12 },
    { radius: RADIUS * 1.28, tube: 0.3, color: PALETTE.teal, tilt: -0.55, speed: -0.08 },
    { radius: RADIUS * 1.46, tube: 0.2, color: PALETTE.violet, tilt: 1.05, speed: 0.05 },
  ];
  const rings = ringSpecs.map((spec) => {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(spec.radius, spec.tube, 4, 120),
      new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    mesh.rotation.x = Math.PI / 2 + spec.tilt;
    mesh.rotation.y = spec.tilt * 0.6;
    group.add(mesh);
    return { mesh, speed: spec.speed };
  });

  // Arcos de interface: leituras parciais girando em sentidos opostos.
  const arcs = [0, 1].map((index) => {
    const radius = RADIUS * (1.34 + index * 0.16);
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.12, 4, 90, Math.PI * 0.72),
      new THREE.MeshBasicMaterial({
        color: index === 0 ? PALETTE.amber : PALETTE.magenta,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    mesh.rotation.x = 0.9 + index * 0.35;
    mesh.rotation.z = index * 1.4;
    group.add(mesh);
    return { mesh, speed: index === 0 ? 0.3 : -0.22 };
  });

  const ticks = tickRing(RADIUS * 1.2, 36, PALETTE.cyan);
  ticks.rotation.x = Math.PI / 2;
  group.add(ticks);

  // Órbita sol/lua: plano inclinado com os dois marcadores em oposição.
  const orbit = new THREE.Group();
  orbit.rotation.x = Math.PI / 2 - 0.36;
  group.add(orbit);

  const orbitRadius = RADIUS * 1.22;
  const sunMarker = marker(3.4, '#ffd26a', 0.28);
  const moonMarker = marker(2.7, '#cfe4ff', 0.22);
  orbit.add(sunMarker, moonMarker);

  const trail = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius, 0.08, 4, 96),
    new THREE.MeshBasicMaterial({
      color: '#9fe8ff',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  orbit.add(trail);

  // Feixe de projeção bem tênue ligando o globo ao céu da cidade.
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(RADIUS * 0.42, 130, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: PALETTE.cyan,
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  beam.position.y = -RADIUS - 60;
  group.add(beam);

  const sunDirection = new THREE.Vector3();
  let elapsed = 0;

  function update(delta) {
    elapsed += delta;
    const blend = lighting?.getBlend?.() ?? 0;

    globe.rotation.y += delta * 0.07;
    globeMaterial.uniforms.uTime.value = elapsed;
    globeMaterial.uniforms.uNight.value = blend;
    globeMaterial.uniforms.uOpacity.value = 0.72 + blend * 0.42;

    for (const ring of rings) {
      ring.mesh.rotation.z += delta * ring.speed;
    }
    for (const arc of arcs) {
      arc.mesh.rotation.z += delta * arc.speed;
    }
    ticks.rotation.z += delta * 0.14;
    beam.material.opacity = 0.035 + blend * 0.05;

    // Sol e lua percorrem a órbita conforme o modo de iluminação.
    const angle = 0.35 + blend * Math.PI;
    sunMarker.position.set(Math.cos(angle) * orbitRadius, Math.sin(angle) * orbitRadius, 0);
    moonMarker.position.set(Math.cos(angle + Math.PI) * orbitRadius, Math.sin(angle + Math.PI) * orbitRadius, 0);

    const pulse = 1 + Math.sin(elapsed * 1.6) * 0.06;
    sunMarker.scale.setScalar(pulse);
    moonMarker.scale.setScalar(2 - pulse);

    if (lighting?.sun) {
      sunDirection.copy(lighting.sun.position).sub(CENTER).normalize();
    } else {
      sunDirection.set(0.6, 0.6, 0.4).normalize();
    }
    globeMaterial.uniforms.uSunDirection.value.copy(sunDirection);
  }

  update(0);

  return {
    group,
    update,
    stats: { radius: RADIUS, position: CENTER.clone() },
  };
}
