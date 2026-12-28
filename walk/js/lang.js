// 中英文切换。程序里照旧写中文；英文时，凡是放到页面上的中文字都在这里换成英文，切回来再换回去
const HAS = /[\u4e00-\u9fff]/, KEY = 'ringwood-lang', LV = { 一楼: 'Ground floor', 二楼: 'First floor', 三楼: 'Second floor' }, LS = { 一楼: 'G', 二楼: 'L1', 三楼: 'L2' };
const ROOM = { 食品间: 'Pantry', 餐厅: 'Dining', 洗衣房: 'Laundry', 车库: 'Garage', 卫生间: 'Bathroom', 走廊: 'Corridor', 起居: 'Retreat', 主卫: 'Ensuite', 步入衣柜: 'Walk-in robe', 客厅: 'Living', 厨房: 'Kitchen', 门厅: 'Entry', 小厕所: 'Powder room', 书房: 'Study', 卧室: 'Bed' };
const DOOR = { 车库门: 'garage door', 柜门: 'robe door', 院门: 'gate', 淋浴门: 'shower door', 大门: 'front door', 推拉门: 'sliding door', 门: 'door' };
const DIRS = { 北: 'north', 东北: 'north-east', 东: 'east', 东南: 'south-east', 南: 'south', 西南: 'south-west', 西: 'west', 西北: 'north-west' };
const LAY = { 外面: 'outside', 室内: 'inside', 门: 'doors', 木架: 'framing', 钢梁: 'steel', 水管: 'plumbing', 电线空调: 'electrical and AC', 保温: 'insulation', 场地: 'site', 地下: 'underground', 墙里面的东西: 'what is inside the walls', 全部透视: 'the full see-through view', 构件资料: 'part details' };
const EN = {
  'Ringwood 八套 走进去看': 'Ringwood: walk through 8 homes', '点一套，就站在它的大门口。': 'Pick a home to stand at its front door.', '点一套，就站在它的大门口。左手摇杆走路，右手拖动看。': 'Pick a home to stand at its front door. Left stick to walk, drag on the right to look.', '点一套，就站在它的大门口。WASD 走路，鼠标看，E 开门。': 'Pick a home to stand at its front door. WASD to walk, mouse to look, E to open doors.',
  '供核对用，未经工程师、建筑师和认证师批准': 'For checking only. Not approved by the engineer, architect or certifier.', '积水模拟为估算，未经工程师批准，不能作为排水设计依据': 'Ponding is an estimate, not engineer-approved, not for drainage design.', 积水: 'Ponding', 看渲染图: 'Rendered pictures', 车道: 'Driveway', '回到八套总图': 'Back to all 8 homes', 换房间: 'Change room', 楼层: 'Floor', '小地图，点开看房间': 'Map. Tap for the room list', 透视: 'X-ray', 升高: 'Up', 降低: 'Down', 这是: 'What is', 什么: 'this?', '3D 画面': '3D view', 语言: 'Language',
  视角: 'View', 房间: 'Rooms', 光线: 'Light', 全部开门: 'Open doors', 全部关门: 'Close doors', 卷尺: 'Tape', 更多: 'More', 渲染图: 'Rendered pictures', 'Blender 渲染图': 'Blender renders', 关闭: 'Close', 上一张: 'Previous', 下一张: 'Next', 重试: 'Try again',
  第一人称: 'First person', 第三人称: 'Third person', 无人机: 'Drone', 俯视剖开: 'Doll house', 正常: 'Normal', 看木架: 'Framing', 看钢梁: 'Steel', 看水管: 'Plumbing', 看电线空调: 'Electrical, AC', 看保温: 'Insulation', 全部透视: 'All layers', 透视镜: 'X-ray lens', 剖切: 'Cut',
  剖到: 'Cut at', 视野: 'Field of view', '眼睛 65°': 'Eye 65°', '广角 90°': 'Wide 90°', 镜子大小: 'Lens size', 看穿多深: 'Depth', 也看保温: 'Show insulation', 切在前面: 'Cut ahead', 换一套: 'Change home', 几点: 'Time', 开灯: 'Lights', 下雨: 'Rain',
  '走路，按住 Shift 快走': 'Walk, hold Shift to go faster', 'WASD / 方向键': 'WASD / arrow keys', 鼠标: 'Mouse', '看四周；锁不住就按住拖动': 'Look around; if it will not lock, hold and drag', 开门关门: 'Open or close a door', 这是什么: 'What is this?', 换视角: 'Change view', '5 到 0，-': '5 to 0, -', '透视镜 / 剖切': 'X-ray lens / cut', '卷尺 / 全部开门': 'Tape / open all doors', '无人机降 / 升': 'Drone down / up', 放开鼠标: 'Release the mouse',
  回到总图: 'All homes', 画质: 'Picture quality', 流畅: 'Smooth', 清晰: 'Sharp', 怎么用: 'How to use', '左边摇杆走路，推到头是快走。右边拖动看四周。点一下东西，看它是什么。两指捏合调远近。': 'Left stick to walk, push it all the way to go faster. Drag on the right to look around. Tap a thing to see what it is. Pinch to zoom.', '墙面、地板、砖的花纹只是为了好看，不代表真实产品。': 'Wall, floor and tile patterns are for looks only. They do not show the real products.',
  外面: 'Outside', 场地: 'Site', 材料: 'Material', 尺寸依据: 'Size from', 状态: 'Status', 说明: 'Notes', 注意: 'Take note', 在哪: 'Where', 框架模型: 'framing model', 按框架模型: 'From the framing model', 没写: 'Not stated', 图纸上有: 'On the drawings', 按标准定的: 'Set from the standard', 按厂家资料: 'From maker information', '推算的，要核对': 'Worked out, needs checking', '待定，图纸没给': 'To be confirmed, not on the drawings',
  '正在读走路用的数据，等几秒': 'Loading walking data, a few seconds', 正在打开: 'Opening', '无人机：穿墙，右边按钮升降': 'Drone: flies through walls, buttons on the right for up and down', '无人机：能穿墙，E 升 Q 降': 'Drone: flies through walls, E up, Q down', '俯视剖开：拖动转，滚轮远近，滑块换高度': 'Doll house: drag to turn, scroll to zoom, slider for the cut height', 全部打开了: 'All open', 全部关上了: 'All closed',
  '点两个地方，量中间多长': 'Tap two places to measure between them', '对准一点按一下，再对准另一点按一下': 'Aim at one point and click, then aim at the other and click', '这里没有东西，换个地方点': 'Nothing here, try another place', 没对准东西: 'Not aimed at anything', 正在读构件资料: 'Loading part details', '构件资料没读到，再点一次': 'Part details did not load, tap again', 这块没有资料: 'No details for this part',
  '这台设备打不开 3D': 'This device cannot show 3D', '浏览器的 3D（WebGL）没开，或者不支持。换新版 Safari 或 Chrome 再试。': '3D (WebGL) is off or not supported in this browser. Try a current Safari or Chrome.', '3D 画面断了': 'The 3D view stopped', '显存可能不够。点重试；还不行，在“更多”里选“流畅”。': 'Graphics memory may be short. Try again; if it still stops, choose "Smooth" under More.', 有文件没读到: 'A file did not load', 画面出错了: 'Something went wrong with the view', 打不开: 'Could not open', '3D 程序没打开': 'The 3D program did not start',
  '全场鸟瞰（从北东看）': 'Whole site from the north-east', '全场鸟瞰（从南西看）': 'Whole site from the south-west', '街景：Greenwood Ave（上午 9 点）': 'Street view: Greenwood Ave (9 am)',
};
const CAP = [[/ 外观/, ' outside'], [/ 后院/, ' backyard'], [/ 客厅、挑空和楼梯/, ' living room, void and stairs'], [/ 客厅和厨房/, ' living room and kitchen'], [/ 楼梯口和起居（二层）/, ' stair landing and retreat (first floor)'], [/ 二层楼梯口/, ' stair landing (first floor)'], [/ 二层卫生间/, ' first floor bathroom'], [/ 主卧/, ' main bedroom'], [/ 主卫/, ' ensuite'], [/ 揭开屋顶/, ' with the roof lifted off'], [/ 纵剖面：木框架、水管、电线、保温（右半边拆了石膏板）/, ' long section: framing, pipes, cables, insulation (plasterboard off on the right half)'], [/ 只看木框架和钢/, ' framing and steel only'], [/ 车库/, ' garage'], [/ 楼梯/, ' stairs'], [/一层楼上，/, 'first floor, '], [/上午 (\d+) 点/, '$1 am'], [/中午 12 点/, '12 noon'], [/下午 (\d+) 点/, '$1 pm'], [/开灯/, 'lights on'], [/（/g, ' ('], [/）/g, ')'], [/，/g, ', ']];
const MAT = [[/^屋面板 Klip-lok/, 'Klip-lok roofing,'], [/^彩钢泛水 Flashing/, 'Colorbond flashing,'], [/^檐沟 Gutter/, 'Gutter,'], [/^Hebel /, 'Hebel panel, '], [/^横挂板 /, 'Weatherboard cladding, '], [/^竖纹木板 /, 'Vertical timber-look cladding, '], [/^檐底板 /, 'Soffit lining, '], [/^铝遮阳 /, 'Aluminium shade, '], [/^铝窗框 /, 'Aluminium window frame, '], [/^玻璃 /, 'Glass, '], [/^外门 /, 'External door, '], [/^车库门 /, 'Garage door, '], [/^LVL/, 'LVL']];
const cap1 = s => s.replace(/^[a-z]/, c => c.toUpperCase()), low = s => LAY[s] || t(s);
/** 门：开大门 / 关柜门；房间：卧室 2、起居 乙；其他带数字的句子 */
const PAT = [
  [/^(开|关)(车库门|柜门|院门|淋浴门|大门|推拉门|门)$/, m => (m[1] === '开' ? 'Open ' : 'Close ') + DOOR[m[2]]],
  [/^(食品间|餐厅|洗衣房|车库|卫生间|走廊|起居|主卫|步入衣柜|客厅|厨房|门厅|小厕所|书房|卧室)(?: (\d))?(?: ([甲乙丙丁戊]))?$/, m => ROOM[m[1]] + (m[2] ? ' ' + m[2] : '') + (m[3] ? ' ' + 'ABCDE'['甲乙丙丁戊'.indexOf(m[3])] : '')],
  [/^([一二三]楼) (-?[\d.]+ m)$/, m => `${LS[m[1]]} ${m[2]}`], [/^([一二三]楼)$/, m => LV[m[1]]],
  [/^正在打开(墙里面的东西)$/, m => 'Opening ' + LAY[m[1]]], [/^正在打开(保温)$/, () => 'Opening insulation'], [/^正在打开 ?(\S.*?)( [\d.]+ \/ [\d.]+ MB)?$/, m => 'Opening ' + (HAS.test(m[1]) ? low(m[1]) : m[1]) + (m[2] || '')], [/^正在打开( [\d.]+ \/ [\d.]+ MB)$/, m => 'Opening' + m[1]], [/^正在读构件资料( .*)$/, m => 'Loading part details' + m[1]],
  [/^接着上次：(.+)$/, m => 'Carry on in ' + m[1]], [/^(U\d|场地) (.+)$/, m => LAY[m[2]] && `${m[1] === '场地' ? 'Site' : m[1]}, ${LAY[m[2]]}`],
  [/^太阳在(.+?)边，高 (-?\d+)°。按 Ringwood\s*1 月 15 日（夏天）算。$/, m => `The sun is in the ${DIRS[m[1]]}, ${m[2]}° up. Worked out for Ringwood, 15 January (summer).`], [/^太阳下山了。按 Ringwood\s*1 月 15 日（夏天）算。$/, () => 'The sun has set. Worked out for Ringwood, 15 January (summer).'],
  [/^注意：模型里这扇门开到 (\d+)° 就碰到(.*)$/, m => `Take note: in the model this door stops at ${m[1]}°, it hits ${{ 踢脚板: 'a kickboard' }[m[2]] || 'the wall lining'}`],
  [/^(.*)。检查网络，再点重试。$/, m => `${t(m[1])}. Check the connection, then try again.`], [/^点重试再打开。（(.*)）$/, m => `Try again to reopen it. (${m[1]})`], [/^网络可能断了，或者浏览器太旧。连上网后点重试。(?:（(.*)）)?$/, m => 'The connection may be down, or the browser is too old. Get online, then try again.' + (m[1] ? ` (${m[1]})` : '')],
  [/^这个浏览器太旧，解不开模型文件。请更新系统或换新版 Safari \/ Chrome。?$/, () => 'This browser is too old to unpack the model files. Update it, or use a current Safari or Chrome'], [/^(.*)（网络断了）$/, m => `${m[1]} (connection lost)`], [/^(.*)（(\d+|[^\u4e00-\u9fff]+)）$/, m => HAS.test(m[1]) ? null : `${m[1]} (${m[2]})`],
  [/^(\d+ mm)（平 (\d+)，高 (\d+)）$/, m => `${m[1]} (across ${m[2]}, up ${m[3]})`],
];

/* ---------- 构件名和说明：data/en.json，英文时才读 ---------- */
let D = null, job = null; const RUN = /[\u4e00-\u9fff][\u4e00-\u9fff、，（）()/·+\-]*[\u4e00-\u9fff]|[\u4e00-\u9fff]/g;
const half = s => s.replace(/（/g, ' (').replace(/）/g, ') ').replace(/，/g, ', ').replace(/、/g, ', ').replace(/：/g, ': ').replace(/；/g, '; ').replace(/。/g, '. ').replace(/[“”「」]/g, '"').replace(/×/g, 'x').replace(/→/g, ' → ');
const tidy = s => s.replace(/\b(upper|lower) flight,?\s*\1\b/g, '$1 flight').replace(/\(\s*[,;]?\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,;.):])/g, '$1').replace(/\(\s+/g, '(').replace(/([,;])(?:\s*[,;])+/g, '$1').replace(/^[\s,;:]+|[\s,;:]+$/g, '');
export function partName(s) { if (!D) return s; return cap1(tidy(half(s.replace(RUN, r => r in D.n ? ` ${D.n[r]} ` : r)))) || s; }
const clause = c => { const v = []; const k = c.replace(/\d+(?:\.\d+)?/g, x => { v.push(x); return `{${v.length}}`; }), e = D.s[k]; return e === undefined ? null : e.replace(/\{(\d+)\}/g, (_, i) => v[i - 1]); };
export function note(s) { if (!D) return s; return tidy(half(s.split(/( \| |；|。|;\s)/).map(c => { if (/^( \| |；|;\s)$/.test(c)) return '; '; if (c === '。') return '. '; const q = c.trim(); if (!HAS.test(q)) return c; const e = clause(q); return e === null ? partName(c) : e; }).join(''))); }
const matName = s => { for (const [a, b] of MAT) if (a.test(s)) return s.replace(a, b); return null; };

/* ---------- 换字 ---------- */
export let lang = (() => { const q = new URLSearchParams(location.search).get('lang'); if (q === 'en' || q === 'zh') return q; let v = null; try { v = localStorage.getItem(KEY); } catch { /* 没有本地存储 */ } return v || window.__lang || (/^zh/i.test(navigator.language || '') ? 'zh' : 'en'); })();
export function t(s) {
  if (lang !== 'en' || !HAS.test(s)) return s; const k = s.trim(); if (k in EN) return s.replace(k, EN[k]); for (const [a, f] of PAT) { const m = k.match(a), r = m && f(m); if (r) return r; } if (/^U\d /.test(k)) { let r = k; for (const [a, b] of CAP) r = r.replace(a, b); if (!HAS.test(r)) return r.trim(); } return s;
}
const memo = new WeakMap();
function text(n) {
  const v = n.nodeValue; if (!HAS.test(v)) return; const p = n.parentElement; if (!p || p.closest('[data-keep],script,style')) return; let e;
  if (p.closest('#levels')) e = LS[v.trim()] || t(v); else if (p.closest('#card')) { if (p.tagName === 'H3') e = partName(v); else { e = t(v); if (e === v && p.tagName === 'DD') e = p.dataset.mat ? matName(p.dataset.mat) || p.dataset.en : note(v); } } else e = t(v);
  if (e && e !== v) { memo.set(n, [v, e]); n.nodeValue = e; }
}
function attr(el) { for (const a of ['aria-label', 'alt']) { const v = el.getAttribute && el.getAttribute(a); if (v && HAS.test(v)) { const e = t(v); if (e !== v) { el.setAttribute('data-zh-' + a, v); el.setAttribute(a, e); } } } }
function walk(root) { if (root.nodeType === 3) return text(root); if (root.nodeType !== 1) return; const w = document.createTreeWalker(root, 5); let n = root; do { if (n.nodeType === 3) text(n); else attr(n); } while ((n = w.nextNode())); }
function back() { const w = document.createTreeWalker(document.body, 5); let n; while ((n = w.nextNode())) { if (n.nodeType === 3) { const m = memo.get(n); if (m && n.nodeValue === m[1]) n.nodeValue = m[0]; } else for (const a of ['aria-label', 'alt']) { const z = n.getAttribute('data-zh-' + a); if (z) { n.setAttribute(a, z); n.removeAttribute('data-zh-' + a); } } } }
const obs = new MutationObserver(list => { if (lang !== 'en') return; for (const m of list) { if (m.type === 'characterData') text(m.target); else if (m.type === 'attributes') { attr(m.target); } else m.addedNodes.forEach(walk); } });
function dict() { return D || job || (job = fetch('./data/en.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => { D = d; const c = document.getElementById('card'); if (lang === 'en' && c) walk(c); }).catch(() => { job = null; })); }
export const ready = () => lang === 'en' ? Promise.resolve(dict()) : Promise.resolve();
const subs = new Set(); export const onLang = f => subs.add(f);
function apply() { document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'; document.title = lang === 'en' ? 'Ringwood: walk through 8 homes' : 'Ringwood 八套 走进去看'; document.querySelectorAll('[data-lang]').forEach(b => { b.classList.toggle('on', b.dataset.lang === lang); b.setAttribute('aria-pressed', b.dataset.lang === lang); }); if (lang === 'en') { dict(); walk(document.body); } else back(); subs.forEach(f => f(lang)); }
export function setLang(v) { if (v === lang) return; lang = v; try { localStorage.setItem(KEY, v); } catch { /* 存不了就算了 */ } apply(); }
obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label'] });
document.addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b) { setLang(b.dataset.lang); b.blur(); } });
apply();
