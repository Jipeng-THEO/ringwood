// 天空、太阳、环境反射、雨
import * as THREE from 'three';

const RAD = Math.PI / 180;
/** 太阳位置。hour = 墨尔本当地时间。返回 {el, az}（度，az 从北顺时针） */
export function sunAt(sun, hour) {
  const { lat, lon, tz, day } = sun;
  const g = 2 * Math.PI / 365 * (day - 1 + (hour - 12) / 24);
  const eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
  const dec = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
  const ha = ((hour * 60 + eq + 4 * lon - 60 * tz) / 4 - 180) * RAD, la = lat * RAD;
  const s = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha), el = Math.asin(s);
  const az = Math.atan2(-Math.cos(dec) * Math.sin(ha), Math.cos(la) * Math.sin(dec) - Math.sin(la) * Math.cos(dec) * Math.cos(ha));
  return { el: el / RAD, az: (az / RAD + 360) % 360 };
}

const lerp = (a, b, t) => a + (b - a) * t, sat = x => Math.min(1, Math.max(0, x));
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

export const SKY_FRAG = /* glsl */`
uniform vec3 uTop, uHor, uGnd, uSunDir, uSunCol; uniform float uCloud, uStars, uFlat; varying vec3 vD;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.1+3.)*.27+vn(p*4.3+7.)*.15+vn(p*8.7)*.08; }
void main(){
  vec3 d=normalize(vD); float y=d.y;
  vec3 c=mix(uHor,uTop,pow(clamp(y,0.,1.),.55));
  float s=max(dot(d,uSunDir),0.);
  c+=uSunCol*(pow(s,900.)*6.+pow(s,24.)*.12+pow(s,5.)*.06);
  if(y>.015){ vec2 p=d.xz/(y+.12)*1.15; float k=smoothstep(.62-uCloud*.5,.95-uCloud*.35,fbm(p+4.))*smoothstep(.015,.22,y);
    vec3 cc=mix(uHor*1.12,uTop,.12)+uSunCol*(.10+.25*pow(s,6.)); c=mix(c,cc,k*.8);
    if(uStars>0.){ vec2 q=floor(d.xz/(y+.3)*160.); c+=uStars*step(.9965,h2(q))*h2(q+3.)*.8*(1.-k); } }
  c=mix(c,uGnd,smoothstep(.0,-.06,y));
  gl_FragColor=vec4(c,1.);
  #ifdef VIEW
  #include <tonemapping_fragment>
  #endif
  #include <colorspace_fragment>
}`;

export class Sky {
  constructor(scene, renderer, sunInfo) {
    this.scene = scene; this.renderer = renderer; this.sunInfo = sunInfo;
    this.u = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uCloud: { value: .3 }, uStars: { value: 0 }, uFlat: { value: 0 } };
    const mk = view => new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: false, defines: view ? { VIEW: 1 } : {},
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }', fragmentShader: SKY_FRAG });
    const geo = new THREE.SphereGeometry(10, 32, 20);
    this.dome = new THREE.Mesh(geo, mk(true)); this.dome.frustumCulled = false; this.dome.renderOrder = -100; scene.add(this.dome);
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(geo, mk(false)));
    this.pmrem = new THREE.PMREMGenerator(renderer); this.envKey = '';
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; scene.add(this.sun, this.sun.target);
    this.ambient = new THREE.Color(); this.dayness = 1; this.shadowPos = new THREE.Vector3(1e9, 0, 0); this.shadowR = 0;
  }
  /** 按时间和天气算颜色。返回是否变了 */
  set(hour, rain) {
    const { el, az } = sunAt(this.sunInfo, hour), u = this.u;
    const day = sat((el + 6) / 14), high = sat(el / 35), dusk = sat(1 - Math.abs(el - 1) / 11) * (rain ? .25 : 1);
    this.el = el; this.az = az; this.dayness = day; this.rain = rain;
    const a = az * RAD, e = Math.max(el, -8) * RAD;
    u.uSunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    const top = mix('#050a16', rain ? '#6f7f8c' : '#2f74bd', day), hor = mix('#0e1626', rain ? '#a9b4bb' : '#c3dbea', day);
    if (dusk > 0) { hor.lerp(new THREE.Color('#f3a468'), dusk * .75); top.lerp(new THREE.Color('#4a5f94'), dusk * .45); }
    u.uTop.value.copy(top); u.uHor.value.copy(hor); u.uGnd.value.copy(mix('#0a0c0f', '#8d8a80', day));
    const sunC = mix('#ff9a55', '#fff3e0', sat(el / 25)); const strong = sat((el + 1) / 8) * (rain ? .06 : 1);
    u.uSunCol.value.copy(sunC).multiplyScalar(strong); u.uCloud.value = rain ? 1.1 : .32; u.uStars.value = rain ? 0 : sat((-el - 5) / 6);
    this.sun.color.copy(sunC); this.sun.intensity = strong * lerp(2.6, 5.4, high); this.sun.visible = this.sun.intensity > .02;
    // 天光（烘好的天光通道 = 255 时的颜色）
    this.ambient.copy(mix('#2c3f62', rain ? '#b4bbc0' : '#bccbd9', day)).lerp(new THREE.Color('#c98f78'), dusk * .3 * day).multiplyScalar(lerp(1, rain ? .8 : 1.15, day));
  }
  updateEnv() {
    const key = [this.el.toFixed(0), this.rain ? 1 : 0].join(); if (key === this.envKey) return; this.envKey = key;
    const old = this.env; this.env = this.pmrem.fromScene(this.envScene, 0, .1, 100); this.scene.environment = this.env.texture; if (old) old.dispose();
  }
  /** 影子只在玩家身边算；走远了才重算 */
  updateShadow(p, r, size, force) {
    const L = this.sun; if (!L.visible) return false;
    if (!force && this.shadowR === r && p.distanceTo(this.shadowPos) < r * .12) return false;
    this.shadowPos.copy(p); this.shadowR = r;
    if (L.shadow.mapSize.x !== size) { L.shadow.mapSize.set(size, size); if (L.shadow.map) { L.shadow.map.dispose(); L.shadow.map = null; } }
    const d = this.u.uSunDir.value, texel = 2 * r / size;
    // 对齐到像素，走动时影子边不抖
    const right = new THREE.Vector3(0, 1, 0).cross(d).normalize(), up = d.clone().cross(right), c = p.clone();
    const a = c.dot(right), b = c.dot(up); c.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
    L.target.position.copy(c); L.position.copy(c).addScaledVector(d, 60); L.target.updateMatrixWorld(); L.updateMatrixWorld();
    const s = L.shadow, k = s.camera; k.left = k.bottom = -r; k.right = k.top = r; k.near = 1; k.far = 130; k.updateProjectionMatrix();
    s.bias = -.0004; s.normalBias = Math.max(.02, texel * 1.4); this.renderer.shadowMap.needsUpdate = true; return true;
  }
}

/** 雨丝：只画在屋外（按屋顶高度图挡住） */
export class Rain {
  constructor(scene, roof, count) {
    const pos = new Float32Array(count * 6), seed = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) { const x = Math.random(), z = Math.random(), y = Math.random(), s = Math.random(); pos.set([x, y, z, x, y, z], i * 6); seed.set([s, s + 2], i * 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const tex = new THREE.DataTexture(roof.data, roof.w, roof.h, THREE.RedFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    this.u = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uRoof: { value: tex }, uRB: { value: new THREE.Vector4(roof.x0, roof.z0, 1 / (roof.w * roof.cell), 1 / (roof.h * roof.cell)) }, uCol: { value: new THREE.Color(.75, .82, .88) } };
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`attribute float seed; uniform float uT; uniform vec3 uC; uniform sampler2D uRoof; uniform vec4 uRB; varying float vA;
        void main(){ float tail=step(1.5,seed), s=seed-2.*tail; vec3 B=vec3(18.,9.,18.); vec3 p=position*B; p.y-=uT*(8.+3.*s);
          vec3 o=uC-B*vec3(.5,.35,.5); p=o+mod(p-o,B); p.x+=(p.y-uC.y)*.06;
          float r=texture2D(uRoof,(p.xz-uRB.xy)*uRB.zw).r; vec3 q=p; q.y+=tail*.42; q.x+=tail*.025;
          vA=(p.y<r?0.:1.)*(1.-tail*.8)*smoothstep(9.,4.,distance(p.xz,uC.xz)); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ if(vA<.01) discard; gl_FragColor=vec4(uCol,vA*.5); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 50; this.mesh.visible = false; scene.add(this.mesh);
  }
}
