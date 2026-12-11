// 3D mesh for the 1.70 m scale-reference person (position comes from state.scaleHuman).
import { makeLabelSprite } from './textures.js';

export const HUMAN_HEIGHT = 1.7;

export function buildHumanFigure(THREE) {
  const group = new THREE.Group();
  group.name = 'scale-human';
  const mat = new THREE.MeshStandardMaterial({ color: '#8b9ba6', roughness: 0.72, metalness: 0.02 });

  const add = (geo, x, y, z, sx = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, 1, sz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // Body faces -X (toward the entry wall); shoulders span Z.
  const legGeo = new THREE.CapsuleGeometry(0.062, 0.72, 4, 10);
  add(legGeo, 0, 0.43, 0.085);
  add(legGeo, 0, 0.43, -0.085);
  add(new THREE.CapsuleGeometry(0.165, 0.36, 4, 14), 0, 1.13, 0, 0.62, 1);
  const armGeo = new THREE.CapsuleGeometry(0.043, 0.56, 4, 8);
  add(armGeo, 0, 1.06, 0.215);
  add(armGeo, 0, 1.06, -0.215);
  add(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 10), 0, 1.47, 0);
  // Head: top at 1.70 m, nose bump marks facing direction
  add(new THREE.SphereGeometry(0.105, 18, 14), 0, 1.595, 0, 0.92, 0.85);
  add(new THREE.SphereGeometry(0.022, 8, 6), -0.1, 1.58, 0);

  const label = makeLabelSprite(THREE, '1.70 m', '#4b6470');
  label.position.set(0, HUMAN_HEIGHT + 0.16, 0);
  label.renderOrder = 10;
  group.add(label);

  group.userData.isScaleHuman = true;
  return group;
}
