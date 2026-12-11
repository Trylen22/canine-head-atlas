// Optional offline bake. Run on the unmodified, whole specimen after finishBone.
// One byte per vertex for each of the closed and open skull, in GLB traversal order.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';

export function bake(stage) {
  const skull = mergeGeometries(stage.parts.filter(p => p.tag === 'skull').map(p => p.geometry));
  const tree = new MeshBVH(skull);
  const { position, normal } = skull.attributes;
  const result = new Uint8Array(position.count * 2);
  const ray = new THREE.Ray(), n = new THREE.Vector3(), t = n.clone(), b = n.clone();
  const samples = 48;
  const shade = (near, enclosed) => Math.round(255 * (1 - near / samples) ** 1.55 *
    (1 - .72 * (enclosed / samples) ** 2));
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(normal, i);
    ray.origin.fromBufferAttribute(position, i).addScaledVector(n, .0025);
    t.set(n.y, -n.x, 0);
    if (t.lengthSq() < 1e-4) t.set(0, n.z, -n.y);
    t.normalize();
    b.crossVectors(n, t);
    let near = 0, enclosed = 0, openNear = 0, openEnclosed = 0;
    // Cosine-weighted Fibonacci hemisphere. Exclude the lifted lid for the Floor view.
    for (let j = 0; j < samples; j++) {
      const u = (j + .5) / samples, a = j * 2.39996323;
      ray.direction.copy(n).multiplyScalar(Math.sqrt(1 - u))
        .addScaledVector(t, Math.sqrt(u) * Math.cos(a))
        .addScaledVector(b, Math.sqrt(u) * Math.sin(a));
      const hit = tree.raycastFirst(ray, THREE.DoubleSide, 0, 1.4);
      if (!hit) continue;
      const weight = Math.max(0, 1 - hit.distance / .22);
      near += weight;
      enclosed++;
      if (stage.floorPlane.distanceToPoint(hit.point) >= 0) {
        openNear += weight;
        openEnclosed++;
      }
    }
    result[2 * i] = shade(near, enclosed);
    result[2 * i + 1] = shade(openNear, openEnclosed);
  }
  return result;
}
