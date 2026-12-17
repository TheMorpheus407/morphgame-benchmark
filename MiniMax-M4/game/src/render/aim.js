// NAHT — aiming indicator: range circle around the Operative plus the shape of the Program at the cursor.
import * as THREE from 'three';
import { TEAM_HEX, DTYPE_HEX } from './palette.js';

export class AimLayer {
  constructor(view) {
    this.view = view;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    const add = (geo, color, opacity) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 6;
      m.visible = false;
      this.group.add(m);
      return m;
    };
    this.range = add(new THREE.RingGeometry(0.988, 1, 128), new THREE.Color(TEAM_HEX[0]).multiplyScalar(1.5), 0.8);
    this.line = add(new THREE.PlaneGeometry(1, 1), new THREE.Color(DTYPE_HEX.tech).multiplyScalar(1.4), 0.42);
    this.circle = add(new THREE.CircleGeometry(1, 64), new THREE.Color(DTYPE_HEX.tech).multiplyScalar(1.4), 0.3);
    this.edge = add(new THREE.RingGeometry(0.96, 1, 64), new THREE.Color(DTYPE_HEX.tech).multiplyScalar(1.8), 0.9);
    this.group.visible = false;
  }

  set(op, id, p, tx, tz) {
    const dx = tx - op.x, dz = tz - op.z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const d = Math.min(len, p.range);
    this.group.visible = true;
    this.range.visible = true;
    this.range.position.set(op.x, 0.07, op.z);
    this.range.scale.setScalar(p.range);
    const line = id === 'prog_bolt' || id === 'prog_lance' || id === 'prog_dash';
    this.line.visible = line;
    this.circle.visible = !line;
    this.edge.visible = !line;
    if (line) {
      const length = id === 'prog_dash' ? p.distance : d;
      const width = id === 'prog_dash' ? 1.1 : p.width;
      const color = id === 'prog_lance' ? DTYPE_HEX.override : id === 'prog_dash' ? TEAM_HEX[0] : DTYPE_HEX.tech;
      this.line.material.color.set(color).multiplyScalar(1.4);
      this.line.position.set(op.x + ux * length / 2, 0.075, op.z + uz * length / 2);
      this.line.rotation.set(-Math.PI / 2, Math.atan2(-uz, ux), 0, 'YXZ');
      this.line.scale.set(length, width, 1);
    } else {
      const cx = op.x + ux * d, cz = op.z + uz * d;
      this.circle.position.set(cx, 0.075, cz);
      this.circle.scale.setScalar(p.radius);
      this.edge.position.set(cx, 0.08, cz);
      this.edge.scale.setScalar(p.radius);
    }
  }

  hide() { this.group.visible = false; }
}
