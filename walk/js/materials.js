// 材质：贴图用代码画，按世界坐标铺；光 = 烘好的天光/灯光 + 太阳；透视镜和剖切都在这里做
import * as THREE from 'three';

/** 所有材质共用的开关和颜色 */
export const U = {
  uSky: { value: new THREE.Color(1, 1, 1) }, uSkyIn: { value: new THREE.Color(1, 1, 1) }, uLamp: { value: new THREE.Color(0, 0, 0) }, uLift: { value: 0 }, uEnv: { value: 1 },
  uLens: { value: new THREE.Vector4(0, 0, 0, 0) },       // 圆心 x,y（像素），半径，能看穿多深（米）
  uCut: { value: new THREE.Vector4(0, 0, 0, -1e6) },     // 剖切面：dot(xyz, p) < w 的都不画
  uTopY: { value: 1e6 }, uWet: { value: 0 }, uXray: { value: 0 }, uGhost: { value: 1 },
  uGhostCol: { value: new THREE.Color('#a9c9de') }, uInsul: { value: .55 },
};

const DISCARD_PARS = 'uniform vec4 uLens,uCut; uniform float uTopY;';
const DISCARD = 'if(vW.y>uTopY||dot(uCut.xyz,vW)<uCut.w) discard;';
const LENS = 'if(uLens.z>0.&&distance(gl_FragCoord.xy,uLens.xy)<uLens.z&&distance(vW,cameraPosition)<uLens.w) discard;';

/* ---------- 贴图（灰度，0.5 = 不变） ---------- */
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function canvas(n, base = 128) { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.fillStyle = `rgb(${base},${base},${base})`; x.fillRect(0, 0, n, n); return [c, x]; }
function speckle(c, x, amp, seed, blocks = [1]) {
  const n = c.width, im = x.getImageData(0, 0, n, n), d = im.data, r = rng(seed);
  for (const b of blocks) { const m = Math.ceil(n / b), g = new Float32Array(m * m); for (let i = 0; i < g.length; i++) g[i] = (r() - .5) * 2 * amp;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const fx = i / b, fy = j / b, x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, x1 = (x0 + 1) % m, y1 = (y0 + 1) % m;
      const v = b === 1 ? g[y0 * m + x0] : (g[y0 * m + x0] * (1 - tx) + g[y0 * m + x1] * tx) * (1 - ty) + (g[y1 * m + x0] * (1 - tx) + g[y1 * m + x1] * tx) * ty;
      const k = (j * n + i) * 4; d[k] += v; d[k + 1] += v; d[k + 2] += v; } }
  x.putImageData(im, 0, 0);
}
function grain(c, x, seed, x0, x1, y0, y1, amp, base) {          // 竖向木纹
  const r = rng(seed); x.save(); x.beginPath(); x.rect(x0, y0, x1 - x0, y1 - y0); x.clip(); x.fillStyle = `rgb(${base},${base},${base})`; x.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (let i = 0; i < (x1 - x0) * .55; i++) { const p = x0 + r() * (x1 - x0), s = (r() - .5) * 2 * amp, w = .6 + r() * 2.4, bend = (r() - .5) * 7; x.strokeStyle = s < 0 ? `rgba(0,0,0,${-s})` : `rgba(255,255,255,${s})`; x.lineWidth = w;
    x.beginPath(); x.moveTo(p, y0 - 4); x.bezierCurveTo(p + bend, y0 + (y1 - y0) * .33, p - bend, y0 + (y1 - y0) * .66, p, y1 + 4); x.stroke(); }
  x.restore();
}
const DRAW = {
  floor() { const [c, x] = canvas(1024); const w = 1024 / 8, r = rng(7);           // 8 条板
    for (let i = 0; i < 8; i++) { const off = r() * 1024; for (const y of [off - 1024, off]) grain(c, x, 11 + i * 3 + (y > 0 ? 1 : 0), i * w, (i + 1) * w, y, y + 1024, .10, 108 + r() * 40);
      x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(i * w, 0, 1.6, 1024); x.fillRect(i * w, off, w, 1.8); } return c; },
  timber() { const [c, x] = canvas(512); grain(c, x, 5, 0, 512, 0, 512, .10, 128); speckle(c, x, 5, 3); return c; },
  tile() { const [c, x] = canvas(512); speckle(c, x, 5, 9, [64, 3]); x.strokeStyle = 'rgba(70,68,64,.55)'; x.lineWidth = 3; x.strokeRect(0, 0, 512, 512); return c; },
  carpet() { const [c, x] = canvas(256); speckle(c, x, 34, 21, [1, 3]); speckle(c, x, 8, 22, [32]); return c; },
  concrete() { const [c, x] = canvas(512); speckle(c, x, 8, 31, [1, 128]); speckle(c, x, 7, 33, [40, 8]); return c; },
  aggregate() { const [c, x] = canvas(512); const r = rng(41); for (let i = 0; i < 5200; i++) { const v = 80 + r() * 110 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.ellipse(r() * 512, r() * 512, 1.5 + r() * 3.5, 1.5 + r() * 2.5, r() * 3, 0, 7); x.fill(); } return c; },
  paint() { const [c, x] = canvas(256); speckle(c, x, 3.2, 51, [2, 5]); return c; },
  render() { const [c, x] = canvas(512); speckle(c, x, 9, 61, [2, 4]); speckle(c, x, 4, 62, [90]); return c; },
  soil() { const [c, x] = canvas(512); speckle(c, x, 20, 71, [2, 6, 24, 120]); return c; },
  grass() { const [c, x] = canvas(512); const r = rng(81); for (let i = 0; i < 9000; i++) { const v = 60 + r() * 150 | 0; x.strokeStyle = `rgba(${v},${v},${v},.55)`; const a = r() * 512, b = r() * 512; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (r() - .5) * 7, b - 3 - r() * 7); x.stroke(); } speckle(c, x, 10, 82, [100]); return c; },
  metal() { const [c, x] = canvas(256); speckle(c, x, 2.5, 91, [1, 60]); return c; },
  stone() { const [c, x] = canvas(512); speckle(c, x, 4, 95, [1, 3, 80]); return c; },
};
const texCache = new Map(); let aniso = 4;
export function setAnisotropy(n) { aniso = n; }
function texture(kind) {
  if (!kind) return null; if (texCache.has(kind)) return texCache.get(kind);
  const t = new THREE.CanvasTexture(DRAW[kind]()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = aniso; texCache.set(kind, t); return t;
}

/* ---------- 每种材料怎么画：[名字, 贴图, 一张贴图多少米, 粗糙度, 金属感, 凹凸] ---------- */
const LOOK = [
  [/远处玻璃/, null, 1, .08, .55, 0],
  [/木地板/, 'floor', 1.44, .42, 0, .25], [/木平台/, 'timber', .7, .78, 0, .3], [/框架木|加的木|龙骨|竖纹木板|外门|楼梯木|扶手|挡土墙|围栏/, 'timber', .45, .62, 0, .25],
  [/地砖/, 'tile', .6, .32, 0, .6], [/墙砖|瓷砖/, 'tile', .6, .16, 0, .5], [/地毯/, 'carpet', .22, 1, 0, .8], [/透水/, 'aggregate', .6, .95, 0, .8], [/路面/, 'aggregate', .45, .9, 0, .5], [/混凝土/, 'concrete', 1.6, .9, 0, .3],
  [/墙漆|天花漆|石膏板|内门|线条|柜/, 'paint', .35, .72, 0, .12], [/Hebel|横挂板|檐底板|纤维/, 'render', .9, .86, 0, .35], [/土面/, 'soil', 2.2, 1, 0, .8], [/草地/, 'grass', 1.1, 1, 0, .8],
  [/台面/, 'stone', .5, .22, 0, 0], [/洁具/, null, 1, .1, 0, 0], [/镜子/, null, 1, .3, 0, 0], [/龙头|五金/, null, 1, .22, .9, 0], [/胶合板|刨花板|LVL/, 'timber', .6, .7, 0, .2], [/防火墙板|灌浆/, 'render', .9, .9, 0, .2], [/屋面|泛水|檐沟|落水|反射膜/, 'metal', .8, .42, .35, 0], [/钢材|钉|护板/, 'metal', .5, .5, .5, 0],
  [/铝/, 'metal', .5, .4, .4, 0], [/车库门|栏杆|电器/, 'metal', .8, .42, .15, 0], [/空调|面板|烟感|灯具/, null, 1, .4, 0, 0],
];
export function lookOf(name) { for (const [re, tex, size, rough, metal, bump] of LOOK) if (re.test(name)) return { tex, size, rough, metal, bump }; return { tex: 'metal', size: .5, rough: .7, metal: 0, bump: 0 }; }
export const isGlass = name => !/远处/.test(name) && /玻璃|淋浴屏|Glass|glass/.test(name) && !/镜子/.test(name);

const color = rgb => new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);

// 模型里用标记色的东西（弱电、烟感、灯），真实画面里按常见的白色画
const PLAIN = [[/镜子/, [176, 186, 190]], [/弱电/, [240, 240, 238]], [/烟感/, [244, 244, 242]], [/灯具/, [250, 246, 234]]];
/** 真实材质 */
export function realMaterial(m, inside) {
  if (/内门|柜门|柜体|镜子|淋浴屏|线条/.test(m.name)) inside = true;   // 屋里的门扇用屋里的光，不然发蓝
  const L = lookOf(m.name), glass = isGlass(m.name), lamp = /灯具/.test(m.name), roof = /屋面|泛水/.test(m.name);
  const mat = new THREE.MeshStandardMaterial({ name: m.name, color: color((PLAIN.find(([re]) => re.test(m.name)) || [0, m.rgb])[1]), roughness: glass ? .06 : L.rough, metalness: L.metal, side: THREE.DoubleSide,
    transparent: glass, opacity: glass ? (/Frosted/.test(m.name) ? .8 : /Fire/.test(m.name) ? .32 : .2) : 1, depthWrite: !glass, shadowSide: THREE.DoubleSide });
  if (glass) mat.color.lerp(new THREE.Color(1, 1, 1), .25);
  const tex = glass ? null : texture(L.tex), size = { value: 1 / L.size }, ground = /路面|透水|木平台|土面|混凝土/.test(m.name);
  const defs = [tex ? '#define TEX' : '', L.bump && tex ? '#define BUMP ' + L.bump.toFixed(2) : '', glass ? '#define GLASS' : '', lamp ? '#define LAMP' : '', /远处/.test(m.name) ? '#define WINDOW' : '', ground || roof ? '#define OUTSIDE' : '', inside ? '#define INSIDE' : ''].join('\n');
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uTex: { value: tex }, uTexS: size });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 blight; varying vec3 vB, vW, vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=blight; vW=(modelMatrix*vec4(position,1.)).xyz; vWN=mat3(modelMatrix)*(objectNormal/max(dot(modelMatrix[0].xyz,modelMatrix[0].xyz),1e-12));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${defs}\n${DISCARD_PARS}
      uniform vec3 uSky,uSkyIn,uLamp; uniform float uLift,uEnv,uWet; uniform sampler2D uTex; uniform float uTexS; varying vec3 vB,vW,vWN;
      vec2 boxUV(){ vec3 a=abs(vWN); return (a.y>max(a.x,a.z)?vW.xz:(a.x>a.z?vW.zy:vW.xy))*uTexS; }`)
      .replace('#include <clipping_planes_fragment>', `${DISCARD}\n${LENS}`)
      .replace('#include <map_fragment>', `#ifdef TEX\n vec2 tuv=boxUV(); float tt=texture2D(uTex,tuv).r; diffuseColor.rgb*=.12+tt*1.76;\n#endif
        #ifdef OUTSIDE\n float wet=uWet*smoothstep(.55,.9,vB.x); diffuseColor.rgb*=1.-.38*wet;\n#endif`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness;\n#ifdef TEX\n roughnessFactor=clamp(roughnessFactor*(1.25-tt*.5),.03,1.);\n#endif\n#ifdef OUTSIDE\n roughnessFactor=mix(roughnessFactor,.18,wet*.8);\n#endif`)
      .replace('#include <normal_fragment_maps>', `#ifdef BUMP
        { float h=tt*BUMP*.008; vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1);
          float fade=smoothstep(9.,2.,length(vViewPosition)); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); normal=normalize(abs(det)*normal-g*fade); }\n#endif`)
      .replace('#include <lights_fragment_maps>', `float day=vB.x, ao=vB.z; 
#ifdef INSIDE
 vec3 sk=uSkyIn; day=max(day,.075);
#else
 vec3 sk=uSky;
#endif
 vec3 baked=sk*(day*(1.-uLift)+uLift)*mix(1.,ao,.55)+uLamp*vB.y; irradiance+=baked*PI;
        #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
          radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*uEnv*max(smoothstep(.0,.75,day),.10)+uLamp*vB.y*.25;
        #endif`)
      .replace('#include <opaque_fragment>', `#ifdef GLASS
          float fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),4.); diffuseColor.a=clamp(diffuseColor.a+fr*.6,0.,1.); outgoingLight+=reflectedLight.indirectSpecular*.8;\n#endif
        #ifndef GLASS\n if(!gl_FrontFacing&&(uCut.w>-1e5||uTopY<1e5)) outgoingLight=vec3(.028,.036,.045);\n #ifdef INSIDE\n else if(!gl_FrontFacing) outgoingLight*=.2;\n #endif\n#endif\n        #ifdef WINDOW\n if(abs(normalize(vWN).y)<.5) outgoingLight+=uLamp*(.16+.30*max(sin(vW.x*.9+floor(vW.y/3.)*2.1)*sin(vW.z*.8),0.));\n#endif\n        #ifdef LAMP\n outgoingLight+=diffuseColor.rgb*uLamp*1.6;\n#endif\n#include <opaque_fragment>`);
    s.vertexShader = s.vertexShader.replace('#include <clipping_planes_vertex>', '');
  };
  mat.customProgramCacheKey = () => 'real' + defs;
  return mat;
}

/* ---------- 结构和管线：固定的亮光，什么时候都看得清 ---------- */
const SYS = [[/加的木/, '#ff9d2e'], [/框架木/, '#e2b878'], [/龙骨|垫块/, '#cfa873'], [/胶合板/, '#cfae78'], [/刨花板/, '#dcc593'], [/LVL/, '#c07a35'], [/钢材/, '#ff5a43'], [/螺栓|护板|镀锌|连接件/, '#ffb09c'], [/钢筋/, '#c8643c'], [/灌浆|防火墙/, '#b9bcb8'], [/污水|管箍|地漏/, '#d98a3a'], [/雨水/, '#7fb7ea'], [/冷水/, '#2f7bff'], [/热水/, '#ff4536'],
  [/电线/, '#ffd92e'], [/冷媒/, '#35d0a5'], [/弱电/, '#b07bff'], [/电箱|电气|管卡/, '#ffe98a'], [/空调/, '#8fe3cf'], [/保温管/, '#6a7078'], [/保温棉/, '#ffb7c4'], [/反射膜|透气膜/, '#cfe3ee'], [/混凝土/, '#a9adab']];
export function sysMaterial(m, layer) {
  const hit = SYS.find(([re]) => re.test(m.name)); const col = hit ? new THREE.Color(hit[1]) : color(m.rgb);
  const wood = layer === 'frame' || /木/.test(m.name), tex = wood ? texture('timber') : null, soft = layer === 'insul';
  return new THREE.ShaderMaterial({ name: m.name, side: THREE.DoubleSide, transparent: soft, depthWrite: !soft,
    uniforms: { ...U, uCol: { value: col }, uTex: { value: tex }, uTexS: { value: 1 / .45 } }, defines: { ...(tex ? { TEX: 1 } : {}), ALPHA: soft ? 'uInsul' : '1.' },
    vertexShader: 'varying vec3 vW,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `${DISCARD_PARS} uniform vec3 uCol; uniform sampler2D uTex; uniform float uTexS,uInsul; varying vec3 vW,vN;
      void main(){ ${DISCARD} vec3 n=normalize(vN), v=normalize(cameraPosition-vW); if(dot(n,v)<0.) n=-n; vec3 a=abs(n); vec3 c=uCol;
        #ifdef TEX\n c*=.2+1.6*texture2D(uTex,(a.y>max(a.x,a.z)?vW.xz:(a.x>a.z?vW.zy:vW.xy))*uTexS).r;\n#endif
        float l=.62+.30*max(n.y,0.)+.16*a.x+.24*max(dot(n,v),0.)-.16*max(-n.y,0.); c*=l; if(!gl_FrontFacing&&uCut.w>-1e5) c*=.6;
        gl_FragColor=vec4(c,ALPHA);\n#include <colorspace_fragment>\n}` });
}

/* ---------- 墙变成薄玻璃 ---------- */
export const ghostFill = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U },
  vertexShader: 'varying vec3 vW,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `${DISCARD_PARS} uniform vec3 uGhostCol; uniform float uGhost; varying vec3 vW,vN; void main(){ ${DISCARD} vec3 v=cameraPosition-vW; float d=length(v), f=pow(1.-abs(dot(normalize(vN),v/d)),3.);
    gl_FragColor=vec4(uGhostCol,(.010+.10*f)*uGhost*smoothstep(.1,.6,d));\n#include <colorspace_fragment>\n}` });
export const ghostLine = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U },
  vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `${DISCARD_PARS} uniform vec3 uGhostCol; uniform float uGhost; varying vec3 vW; void main(){ ${DISCARD} float d=distance(vW,cameraPosition); gl_FragColor=vec4(uGhostCol,uGhost*mix(.26,.05,smoothstep(1.,16.,d)));\n#include <colorspace_fragment>\n}` });

/** 影子用：俯视剖开时，切掉的部分不投影 */
export const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
depthMaterial.onBeforeCompile = s => { s.uniforms.uTopY = U.uTopY;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY=(modelMatrix*vec4(position,1.)).y;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY; uniform float uTopY;').replace('#include <clipping_planes_fragment>', 'if(vY>uTopY) discard;'); };
