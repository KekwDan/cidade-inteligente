import * as THREE from 'three';

// Caminho fechado amostrado por uma lista de pontos. O tráfego percorre o
// caminho por distância de arco, então o fim do percurso coincide exatamente
// com o início: o carro nunca é teleportado nem escondido no meio da via.
export function createClosedPath(points) {
  const pts = points.slice();
  if (pts.length > 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z) < 1e-4) {
      pts.pop();
    }
  }

  const count = pts.length;
  const cumulative = new Float64Array(count + 1);
  for (let i = 1; i <= count; i += 1) {
    const a = pts[i - 1];
    const b = pts[i % count];
    cumulative[i] = cumulative[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  const length = Math.max(1e-3, cumulative[count]);

  const here = new THREE.Vector3();
  const before = new THREE.Vector3();
  const after = new THREE.Vector3();

  function rawPoint(distance, target) {
    let d = distance % length;
    if (d < 0) d += length;

    let low = 0;
    let high = count;
    while (low + 1 < high) {
      const middle = (low + high) >> 1;
      if (cumulative[middle] <= d) low = middle;
      else high = middle;
    }

    const a = pts[low];
    const b = pts[(low + 1) % count];
    const span = cumulative[low + 1] - cumulative[low];
    const t = span > 1e-6 ? (d - cumulative[low]) / span : 0;
    target.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
    return target;
  }

  const pose = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, yaw: 0, pitch: 0 };

  function at(distance, target = pose) {
    rawPoint(distance, here);
    rawPoint(distance - 0.6, before);
    rawPoint(distance + 0.6, after);

    target.x = here.x;
    target.y = here.y;
    target.z = here.z;

    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const dz = after.z - before.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    target.dx = dx / len;
    target.dy = dy / len;
    target.dz = dz / len;
    target.yaw = Math.atan2(target.dx, target.dz);
    target.pitch = -Math.asin(Math.max(-1, Math.min(1, target.dy)));
    return target;
  }

  return { length, at, points: pts };
}
