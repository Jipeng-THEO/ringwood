// 小人、卷尺
import * as THREE from 'three';
import { U } from './materials.js';

/** 1.75 m 的素色小人，只用来看比例 */
export class Walker {
  constructor(scene) {
    const m = new THREE.MeshStandardMaterial({ color: '#cfccc6', roughness: .8, envMapIntensity: .6 }), g = this.root = new THREE.Group(); const part = (geo, y, x = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, 0); o.castShadow = true; return o; };
    g.add(part(new THREE.SphereGeometry(.105, 20, 14).scale(1, 1.2, 1), 1.624), part(new THREE.CapsuleGeometry(.15, .36, 6, 16).scale(1.18, 1, .72), 1.18), part(new THREE.CylinderGeometry(.05, .055, .1, 12), 1.47));
    this.limbs = [[-.09, .86, .078, .76], [.09, .86, .078, .76], [-.222, 1.40, .042, .56], [.222, 1.40, .042, .56]].map(([x, y, r, l]) => { const p = new THREE.Group(); p.position.set(x, y, 0); const o = part(new THREE.CapsuleGeometry(r, l, 4, 12), -l / 2 - r * .2); p.add(o); g.add(p); return p; });
    this.t = 0; this.amp = 0; g.visible = false; scene.add(g);
  }
  set(x, y, z, yaw, moved, dt) { this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.t += moved * 4.4; const want = dt > 0 && moved / dt > .2 ? .55 : 0; this.amp += (want - this.amp) * Math.min(1, dt * 9); const s = Math.sin(this.t) * this.amp; this.limbs[0].rotation.x = s; this.limbs[1].rotation.x = -s; this.limbs[2].rotation.x = -s * .7; this.limbs[3].rotation.x = s * .7; return this.amp > .01; }
}

/** 卷尺：点两下 */
export class Tape {
  constructor(scene, tag) {
    this.tag = tag; this.on = false; this.a = this.b = null; this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root);
    const y = new THREE.MeshBasicMaterial({ color: '#ffcf33', depthTest: false, transparent: true, toneMapped: false }), k = new THREE.MeshBasicMaterial({ color: '#13222c', depthTest: false, transparent: true, toneMapped: false });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), y); this.edge = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), k); this.p = [0, 1].map(() => { const s = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), k); s.renderOrder = 92; this.root.add(s); return s; }); this.edge.renderOrder = 90; this.bar.renderOrder = 91; this.root.add(this.edge, this.bar);
  }
  toggle(v = !this.on) { this.on = v; this.a = this.b = this.live = null; this.root.visible = false; this.tag.hidden = true; }
  add(p) { if (!this.a || this.b) { this.a = p.clone(); this.b = null; } else this.b = p.clone(); }
  text() { const a = this.a, b = this.b || this.live; if (!a || !b) return ''; const mm = v => Math.round(v * 1000), d = a.distanceTo(b), h = Math.hypot(a.x - b.x, a.z - b.z), v = Math.abs(a.y - b.y); return `${mm(d)} mm` + (h > .02 && v > .02 ? `（平 ${mm(h)}，高 ${mm(v)}）` : ''); }
  update(cam, w, h) {
    const a = this.a, b = this.b || this.live; this.root.visible = this.on && !!a; if (!this.root.visible) { this.tag.hidden = true; return; } const size = p => p.distanceTo(cam.position) * Math.tan(cam.fov * Math.PI / 360) * 2 / h;
    this.p[0].position.copy(a); this.p[0].scale.setScalar(size(a) * 5); this.p[1].visible = !!b; if (!b) { this.bar.visible = this.edge.visible = false; this.tag.hidden = true; return; }
    this.p[1].position.copy(b); this.p[1].scale.setScalar(size(b) * 5); const mid = a.clone().add(b).multiplyScalar(.5), len = a.distanceTo(b), s = size(mid);
    for (const [m, k] of [[this.bar, 4], [this.edge, 7]]) { m.visible = len > .001; m.position.copy(mid); m.scale.set(s * k, s * k, len); m.lookAt(b); }
    const q = mid.clone().project(cam); this.tag.hidden = q.z > 1 || len < .001; if (!this.tag.hidden) { this.tag.textContent = this.text(); const x = Math.min(w - 90, Math.max(90, (q.x * .5 + .5) * w)), y = Math.min(h - 130, Math.max(80, (-q.y * .5 + .5) * h)); this.tag.style.transform = `translate(${x}px,${y - 26}px) translate(-50%,-100%)`; }
  }
}

/** 灯亮时每盏灯的光晕 */
export class Glow {
  constructor(scene, lamps) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lamps.flatMap(l => l.pos)), 3)); this.k = { value: 0 }; this.h = { value: 600 };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: this.k, uH: this.h, uTopY: U.uTopY, uCut: U.uCut },
      vertexShader: 'uniform float uH; varying vec3 vW; void main(){ vW=position; vec4 p=viewMatrix*vec4(position,1.); float d=max(-p.z,.3); p.xyz*=1.-.06/d; gl_Position=projectionMatrix*p; gl_PointSize=min(uH*.42/d,uH*.5); }',
      fragmentShader: 'uniform float uK,uTopY; uniform vec4 uCut; varying vec3 vW; void main(){ if(vW.y>uTopY||dot(uCut.xyz,vW)<uCut.w) discard; float r=length(gl_PointCoord-.5)*2.; float a=pow(max(1.-r,0.),2.6); gl_FragColor=vec4(vec3(1.,.82,.58)*a*uK,1.); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 30; scene.add(this.mesh);
  }
}
