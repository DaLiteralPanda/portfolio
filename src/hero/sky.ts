import * as THREE from 'three'

/** Camera rest pose (keep in sync with Ocean's POSE_A). */
export const CAM_REST = new THREE.Vector3(-9, 1.9, 3.4)

// The sun sits on a bearing just left of the view centre: over open water, between the name
// (lower left) and the umbrella (right).
const BEARING = THREE.MathUtils.degToRad(-10)
const dir = new THREE.Vector2(Math.cos(BEARING), Math.sin(BEARING))
const at = (d: number, y: number) => new THREE.Vector3(CAM_REST.x + dir.x * d, y, CAM_REST.z + dir.y * d)

/** Below this height (at sky distance) things are hidden behind the sea's visible horizon. */
export const HORIZON_Y = -1.0

export const SUN_R = 8.5
export const SUN = at(72, HORIZON_Y + 0.4) // centre on the horizon: half sunk

/** Unit vectors spanning the plane facing the resting camera, for billboarded sky objects. */
export function facingBasis(center: THREE.Vector3) {
  const view = center.clone().sub(CAM_REST).normalize()
  const right = new THREE.Vector3().crossVectors(view, new THREE.Vector3(0, 1, 0)).normalize()
  const up = new THREE.Vector3().crossVectors(right, view).normalize()
  return { right, up, view }
}
