import * as THREE from "three";

// Separate the body, raised lids, and right-side medicine trays to keep framing close to the actual silhouette.
export const medboxFramePoints = [
  { xs: [-4.5, 4.5], ys: [-0.1, 2], zs: [-3.2, 3.25] },
  { xs: [-4.1, 4.1], ys: [2, 4.05], zs: [-3.1, 1.2] },
  { xs: [4.95, 9.85], ys: [0, 0.7], zs: [-2.95, 2.95] },
].flatMap(({ xs, ys, zs }) =>
  xs.flatMap((x) =>
    ys.flatMap((y) => zs.map((z) => new THREE.Vector3(x, y, z))),
  ),
);

export function getMedboxFrameDistance(
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
  width: number,
  height: number,
) {
  const direction = camera.position.clone().sub(target).normalize();
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  // Reserve clear space for the floating view switch and instructions.
  const horizontalSpace = 1 - (2 * Math.min(32, width * 0.06)) / width;
  const verticalSpace = 1 - (2 * Math.min(width < 700 ? 120 : 80, height * 0.22)) / height;
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let distance = 0;
  for (const point of medboxFramePoints) {
    const offset = point.clone().sub(target);
    distance = Math.max(
      distance,
      offset.dot(direction) +
        Math.abs(offset.dot(right)) /
          (tangent * camera.aspect * horizontalSpace),
      offset.dot(direction) +
        Math.abs(offset.dot(up)) / (tangent * verticalSpace),
    );
  }
  return distance * 1.03;
}
