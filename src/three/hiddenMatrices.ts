import * as THREE from 'three';

// Before each drawing Three works out where everything in the scene stands, what is hidden too: over
// three thousand nodes of soldiers far off or buried, each frame. Within a scene given to `skipHidden`
// what is hidden is passed over, with all it holds, until it is shown. Only that walk is changed:
// whoever asks where something hidden is (getWorldPosition, updateMatrixWorld on it) is still told.

let drawing = false;
const update = THREE.Object3D.prototype.updateMatrixWorld;

THREE.Object3D.prototype.updateMatrixWorld = function (force) {
  // A bone may hold up a skin that is seen though the bone is not.
  if (drawing && !this.visible && !(this as THREE.Bone).isBone) {
    // What it hangs from may move meanwhile: worked out again, with all it holds, once shown.
    this.matrixWorldNeedsUpdate = true;
    return;
  }
  update.call(this, force);
};

export function skipHidden(scene: THREE.Scene): void {
  scene.updateMatrixWorld = function (force) {
    const before = drawing;
    drawing = true;
    try { update.call(this, force); } finally { drawing = before; }
  };
}
