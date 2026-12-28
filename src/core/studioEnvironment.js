import * as THREE from 'three';

// A photo-studio light box with true HDR intensities (softboxes well above 1),
// baked once into a prefiltered environment map: image-based light for the
// scene and something bright to reflect for metals and glass.
export function createStudioEnvironment(renderer){
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x2c3036);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mats = [];
  const panel = (x, y, z, w, h, d, color, power) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.scale.set(w, h, d);
    mats.push(mat); room.add(m);
  };
  panel(0, 6, 0, 5, 0.1, 5, 0xfff6ea, 7);            // overhead softbox
  for (let i = -1; i <= 1; i++) panel(i * 3.4, 5.4, -4, 0.35, 0.1, 6, 0xffffff, 11); // strip lights
  panel(-7, 2.4, 2, 0.1, 4.2, 3.2, 0xfff0dc, 5);     // warm key
  panel(7, 2.2, -1, 0.1, 3.6, 2.2, 0xdce8ff, 3.6);   // cool fill
  panel(1.5, 2.6, 7.5, 6, 1.1, 0.1, 0xffffff, 2.6);  // front window
  panel(0, 2, -8, 7, 0.4, 0.1, 0xe8f0ff, 4);         // rim
  panel(0, -4, 0, 24, 0.1, 24, 0x15171b, 1);         // dark floor
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(room, 0.03, 0.1, 60).texture;
  pmrem.dispose(); geo.dispose(); mats.forEach(m => m.dispose());
  return texture;
}
